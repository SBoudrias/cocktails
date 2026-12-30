#!/usr/bin/env -S node --no-warnings

/**
 * Direct Netlify File Digest REST API uploader for PR preview deploys.
 *
 * Replaces `npx netlify-cli deploy` in `.github/workflows/preview.yml`:
 * - avoids the ~15–22s cold `npx netlify-cli` download on every run
 * - deduplicates identical SHA-1 files before uploading (Netlify's File
 *   Digest API only requires each unique SHA-1 once, skipping ~4,800
 *   duplicate RSC files that `netlify-cli` uploads redundantly)
 * - uploads concurrently with adaptive rate-limit pacing (global
 *   `X-RateLimit-Reset` / `Retry-After` cooldown + AIMD concurrency backoff
 *   on HTTP 429)
 *
 * Note: Netlify's single-request ZIP deploy API stalls server-side on this
 * ~24k-file / ~147 MB export (near Netlify's 25k-file ZIP limit), so File
 * Digest is the only reliable API for this site size.
 *
 * Usage:
 *   node apps/web/tools/deploy-netlify.ts \
 *     --dir apps/web/deploy \
 *     --site-id "$SITE_ID" \
 *     --alias "deploy-preview-123" \
 *     --message "PR #123 @ <sha>"
 *
 * Reads NETLIFY_AUTH_TOKEN from the environment (or --token).
 * Prints `{ deploy_id, deploy_url, ... }` JSON to stdout.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { match, P } from 'ts-pattern';

const API_BASE = 'https://api.netlify.com/api/v1';
const USER_AGENT = 'indexotica-deploy/1.0';
const DEFAULT_CONCURRENCY = 10;
const MIN_CONCURRENCY = 4;
const RECOVERY_STREAK = 1_500;
const DEFAULT_HASH_CONCURRENCY = 64;
const DEFAULT_POLL_INTERVAL_MS = 1_500;
const DEFAULT_TIMEOUT_MS = 12 * 60 * 1_000;
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_RATE_LIMIT_WAIT_MS = 120_000;
const SYNC_FILE_LIMIT = 100;
const MAX_API_RETRIES = 6;
const MAX_UPLOAD_RETRIES = 6;
const MAX_RATE_LIMIT_RETRIES = 60;

const DIFFED_STATES = new Set(['prepared', 'uploading', 'uploaded', 'ready']);
const READY_STATES = new Set(['ready']);

export interface DeployNetlifyOptions {
  dir: string;
  siteId: string;
  token: string;
  alias: string;
  message?: string;
  concurrency?: number;
  pollIntervalMs?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
}

export interface DeployNetlifyResult {
  deployId: string;
  deployUrl: string;
  totalFiles: number;
  uniqueFiles: number;
  uploadedFiles: number;
  retries: number;
  rateLimits: number;
}

interface DeployResponse {
  id: string;
  state: string;
  branch?: string;
  context?: string;
  required?: string[];
  deploy_ssl_url?: string;
  deploy_url?: string;
  error_message?: string;
}

interface HashedEntry {
  relPath: string;
  fullPath: string;
  sha1: string;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseDeployResponse(value: unknown): DeployResponse {
  if (!isRecord(value) || typeof value.id !== 'string') {
    throw new Error(`Unexpected Netlify deploy response: ${JSON.stringify(value)}`);
  }
  return {
    id: value.id,
    state: typeof value.state === 'string' ? value.state : '',
    branch: typeof value.branch === 'string' ? value.branch : undefined,
    context: typeof value.context === 'string' ? value.context : undefined,
    required: Array.isArray(value.required)
      ? value.required.filter((entry): entry is string => typeof entry === 'string')
      : undefined,
    deploy_ssl_url:
      typeof value.deploy_ssl_url === 'string' ? value.deploy_ssl_url : undefined,
    deploy_url: typeof value.deploy_url === 'string' ? value.deploy_url : undefined,
    error_message:
      typeof value.error_message === 'string' ? value.error_message : undefined,
  };
}

/** Encode a relative POSIX file path for Netlify's `/deploys/:id/files/:path` URL. */
export function encodeDeployPath(relPath: string): string {
  return relPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/**
 * Compute how long to wait after an HTTP 429 from Netlify.
 * Netlify sends `X-RateLimit-Reset` as a Unix epoch timestamp in seconds
 * (per `@netlify/api`'s retry logic), and may also send `Retry-After`.
 */
export function parseRateLimitWaitMs(
  headers: Pick<Headers, 'get'>,
  nowMs = Date.now(),
): number | null {
  const resetHeader = headers.get('x-ratelimit-reset');
  if (resetHeader) {
    const resetValue = Number(resetHeader);
    if (Number.isFinite(resetValue) && resetValue > 0) {
      const deltaMs =
        resetValue > 1_000_000_000 ? resetValue * 1_000 - nowMs : resetValue * 1_000;
      return Math.min(MAX_RATE_LIMIT_WAIT_MS, Math.max(1_000, Math.ceil(deltaMs) + 250));
    }
  }
  const retryAfter = headers.get('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(
        MAX_RATE_LIMIT_WAIT_MS,
        Math.max(1_000, Math.ceil(seconds * 1_000)),
      );
    }
    const dateMs = Date.parse(retryAfter);
    if (Number.isFinite(dateMs)) {
      return Math.min(MAX_RATE_LIMIT_WAIT_MS, Math.max(1_000, dateMs - nowMs));
    }
  }
  return null;
}

function formatRateLimitHeaders(
  headers: Pick<Headers, 'get' | 'entries'>,
  includeAll: boolean,
): string {
  const parts = [
    ['limit', headers.get('x-ratelimit-limit')],
    ['remaining', headers.get('x-ratelimit-remaining')],
    ['reset', headers.get('x-ratelimit-reset')],
    ['retry-after', headers.get('retry-after')],
  ]
    .filter(([, value]) => value !== null)
    .map(([key, value]) => `${key}=${value}`);
  if (parts.length > 0) return parts.join(' ');
  if (includeAll) {
    const all = Array.from(headers.entries())
      .map(([key, value]) => `${key}=${value}`)
      .join('; ');
    return all ? `headers: ${all}` : 'no headers';
  }
  return 'no rate-limit headers';
}

async function listFilesRecursive(currentDir: string): Promise<string[]> {
  const entries = await readdir(currentDir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) return listFilesRecursive(fullPath);
      if (entry.isFile()) return Promise.resolve([fullPath]);
      return Promise.resolve([]);
    }),
  );
  return nested.flat();
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number, workerId: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let nextIndex = 0;

  async function runWorker(workerId: number): Promise<void> {
    while (true) {
      const current = nextIndex;
      if (current >= items.length) return;
      nextIndex++;
      results[current] = await worker(items[current]!, current, workerId);
    }
  }

  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, (_, workerId) => runWorker(workerId)),
  );
  return results;
}

/**
 * Dynamic concurrency gate supporting AIMD (additive increase, multiplicative
 * decrease) so workers back off smoothly if Netlify throttles uploads.
 */
export class AdaptiveLimiter {
  private readonly maxLimit: number;
  private readonly minLimit: number;
  private limit: number;
  private active = 0;
  private readonly waiters: (() => void)[] = [];

  constructor(maxLimit: number, minLimit: number) {
    this.maxLimit = maxLimit;
    this.minLimit = minLimit;
    this.limit = maxLimit;
  }

  get currentLimit(): number {
    return this.limit;
  }

  async acquire(): Promise<void> {
    if (this.active < this.limit) {
      this.active++;
      return;
    }
    // Permit accounting happens in drain() when waking this waiter so
    // `this.active` never exceeds `this.limit` even with many waiters queued.
    await new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
  }

  release(): void {
    this.active--;
    this.drain();
  }

  decrease(): number {
    this.limit = Math.max(this.minLimit, Math.floor(this.limit * 0.8));
    return this.limit;
  }

  increase(): number {
    if (this.limit < this.maxLimit) {
      this.limit++;
      this.drain();
    }
    return this.limit;
  }

  private drain(): void {
    while (this.active < this.limit && this.waiters.length > 0) {
      const next = this.waiters.shift();
      if (next) {
        this.active++;
        next();
      }
    }
  }
}

/** The fetch, sleep and auth every Netlify API call in this script shares. */
interface ApiClient {
  fetchImpl: typeof fetch;
  sleepImpl: (ms: number) => Promise<void>;
  token: string;
}

/** One Netlify API call: where, how, and with what body. */
interface ApiRequest {
  url: string;
  method: string;
  contentType?: string;
  body?: BodyInit;
  timeoutMs?: number;
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error), { cause: error });
}

/** Seconds since a `performance.now()` mark, to one decimal. */
function elapsedSec(since: number): string {
  return ((performance.now() - since) / 1_000).toFixed(1);
}

async function apiRequest(client: ApiClient, request: ApiRequest): Promise<unknown> {
  const { fetchImpl, sleepImpl, token } = client;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    'User-Agent': USER_AGENT,
  };
  if (request.contentType) {
    headers['Content-Type'] = request.contentType;
  }

  for (let attempt = 0; ; attempt++) {
    let status: number | undefined;
    let rateLimitWaitMs: number | null = null;
    let lastError: Error;

    try {
      const response = await fetchImpl(request.url, {
        method: request.method,
        body: request.body,
        signal: AbortSignal.timeout(request.timeoutMs ?? REQUEST_TIMEOUT_MS),
        headers,
      });
      const text = await response.text();
      if (response.ok) {
        return text ? JSON.parse(text) : undefined;
      }
      status = response.status;
      rateLimitWaitMs = parseRateLimitWaitMs(response.headers);
      lastError = new Error(
        `Netlify API ${request.method} ${request.url} failed (${status}): ${text}`,
      );
    } catch (error) {
      lastError = toError(error);
    }

    const retryable = match(status)
      .with(429, 408, P.number.gte(500), undefined, () => true)
      .otherwise(() => false);

    if (!retryable || attempt >= MAX_API_RETRIES) {
      throw lastError;
    }

    const waitMs =
      status === 429
        ? (rateLimitWaitMs ?? Math.min(30_000, 5_000 * (attempt + 1)))
        : Math.min(30_000, 500 * 2 ** attempt);
    await sleepImpl(waitMs);
  }
}

interface DeployPollOptions {
  siteId: string;
  deployId: string;
  targetStates: ReadonlySet<string>;
  pollIntervalMs: number;
  deadlineMs: number;
}

async function pollDeployUntil(
  client: ApiClient,
  options: DeployPollOptions,
): Promise<DeployResponse> {
  const { deployId, targetStates, pollIntervalMs, deadlineMs } = options;
  const url = `${API_BASE}/sites/${encodeURIComponent(options.siteId)}/deploys/${encodeURIComponent(deployId)}`;
  while (Date.now() < deadlineMs) {
    const deploy = parseDeployResponse(await apiRequest(client, { url, method: 'GET' }));
    if (deploy.state === 'error') {
      throw new Error(
        `Netlify deploy ${deployId} entered error state: ${deploy.error_message ?? 'unknown error'}`,
      );
    }
    if (targetStates.has(deploy.state)) {
      return deploy;
    }
    await client.sleepImpl(pollIntervalMs);
  }
  throw new Error(
    `Timed out waiting for Netlify deploy ${deployId} to reach ${Array.from(targetStates).join('/')}`,
  );
}

async function cancelDeployBestEffort(
  client: ApiClient,
  deployId: string,
): Promise<void> {
  await client
    .fetchImpl(`${API_BASE}/deploys/${encodeURIComponent(deployId)}/cancel`, {
      method: 'POST',
      signal: AbortSignal.timeout(15_000),
      headers: {
        Authorization: `Bearer ${client.token}`,
        'User-Agent': USER_AGENT,
      },
    })
    .catch(() => {});
}

/**
 * The upload run's shared state. This is a one-shot script, so the counters it
 * reports, the 429 pacing and the workers that have already staggered live at
 * module scope, where every upload worker reads and writes them.
 */

/** The counters the deploy result reports. */
const uploadProgress = { uploaded: 0, retries: 0, rateLimits: 0 };

/**
 * The 429 pacing of the run: the cooldown workers wait out, the window a 429
 * has already paid for, and the success streak that walks concurrency back up.
 */
const pacing = {
  /** Attempts start after this timestamp, stamped per rate-limit window. */
  cooldownUntil: 0,
  /** The window a 429 has already paid for, so a burst steps down once. */
  lastBackoffWindowUntil: 0,
  consecutiveRateLimitWindows: 0,
  loggedFirst429Headers: false,
  successStreak: 0,
};

/** The workers that have made their first attempt, so each staggers once. */
const startedWorkers = new Set<number>();

/** Start a run's shared state empty, so a second run does not inherit the first. */
function resetUploadRun(): void {
  uploadProgress.uploaded = 0;
  uploadProgress.retries = 0;
  uploadProgress.rateLimits = 0;
  pacing.cooldownUntil = 0;
  pacing.lastBackoffWindowUntil = 0;
  pacing.consecutiveRateLimitWindows = 0;
  pacing.loggedFirst429Headers = false;
  pacing.successStreak = 0;
  startedWorkers.clear();
}

/** Everything one upload worker needs for the whole run. */
interface UploadContext {
  client: ApiClient;
  log: (line: string) => void;
  deployId: string;
  fileCount: number;
  deadlineMs: number;
  uploadStart: number;
  limiter: AdaptiveLimiter;
}

/** What one PUT of a file came back as, before the retry decision is made. */
type UploadOutcome =
  | { kind: 'uploaded' }
  | {
      kind: 'failed';
      status: number | undefined;
      rateLimitWaitMs: number | null;
      rateLimitInfo: string;
      error: Error;
    };

/** Count a file Netlify accepted, and pace recovery off the success streak. */
function recordUploaded(ctx: UploadContext): void {
  uploadProgress.uploaded++;
  if (noteSuccess()) ctx.limiter.increase();
  const { uploaded } = uploadProgress;
  if (uploaded % 1_000 === 0 || uploaded === ctx.fileCount) {
    const elapsed = Math.max(0.1, (performance.now() - ctx.uploadStart) / 1_000);
    const rate = (uploaded / elapsed).toFixed(1);
    ctx.log(
      `netlify-deploy: uploaded ${uploaded}/${ctx.fileCount} (${elapsed.toFixed(1)}s, ${rate} files/s, concurrency=${ctx.limiter.currentLimit}, rateLimits=${uploadProgress.rateLimits})`,
    );
  }
}

/**
 * Account for a file Netlify accepted: count the success streak, rearm the
 * backoff window after 200 successes, and report whether concurrency may step
 * back up.
 */
function noteSuccess(): boolean {
  pacing.successStreak++;
  if (pacing.successStreak >= 200) pacing.consecutiveRateLimitWindows = 0;
  if (pacing.successStreak < RECOVERY_STREAK) return false;
  pacing.successStreak = 0;
  return true;
}

/**
 * One PUT of a file's bytes: take a permit, send, release. An accepted file
 * is counted while the permit is still held, so the limiter's additive
 * increase wakes waiters before this worker's slot frees up.
 */
async function attemptUpload(
  entry: HashedEntry,
  ctx: UploadContext,
  body: Buffer<ArrayBuffer>,
): Promise<UploadOutcome> {
  const fileUrl = `${API_BASE}/deploys/${encodeURIComponent(ctx.deployId)}/files/${encodeDeployPath(entry.relPath)}`;
  let status: number | undefined;
  let rateLimitWaitMs: number | null = null;
  let rateLimitInfo = '';

  await ctx.limiter.acquire();
  try {
    const response = await ctx.client.fetchImpl(fileUrl, {
      method: 'PUT',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${ctx.client.token}`,
        Accept: 'application/json',
        'Content-Type': 'application/octet-stream',
        'User-Agent': USER_AGENT,
      },
      body,
    });
    if (response.ok) {
      recordUploaded(ctx);
      return { kind: 'uploaded' };
    }
    status = response.status;
    rateLimitWaitMs = parseRateLimitWaitMs(response.headers);
    if (status === 429) {
      rateLimitInfo = formatRateLimitHeaders(
        response.headers,
        !pacing.loggedFirst429Headers,
      );
      pacing.loggedFirst429Headers = true;
    }
    const detail = await response.text().catch(() => '');
    return {
      kind: 'failed',
      status,
      rateLimitWaitMs,
      rateLimitInfo,
      error: new Error(`Upload failed for ${entry.relPath} (HTTP ${status}): ${detail}`),
    };
  } catch (error) {
    return {
      kind: 'failed',
      status,
      rateLimitWaitMs,
      rateLimitInfo,
      error: toError(error),
    };
  } finally {
    ctx.limiter.release();
  }
}

/**
 * Pay for an HTTP 429: step concurrency down and move the cooldown forward.
 * Several in-flight workers can hit 429 in the same burst; only the first one
 * past the current window steps down, the others just stretch the cooldown
 * when Netlify said how long to wait.
 */
function applyRateLimit(
  ctx: UploadContext,
  rateLimitWaitMs: number | null,
  rateLimitInfo: string,
): void {
  const now = Date.now();
  if (now >= pacing.lastBackoffWindowUntil) {
    pacing.consecutiveRateLimitWindows++;
    const pauseMs =
      rateLimitWaitMs ??
      Math.min(10_000, 1_000 * Math.min(4, pacing.consecutiveRateLimitWindows));
    pacing.lastBackoffWindowUntil = now + pauseMs;
    pacing.cooldownUntil = Math.max(pacing.cooldownUntil, pacing.lastBackoffWindowUntil);
    pacing.successStreak = 0;
    const nextLimit = ctx.limiter.decrease();
    ctx.log(
      `netlify-deploy: HTTP 429 at ${uploadProgress.uploaded}/${ctx.fileCount} (${rateLimitInfo}) — pausing ${(pauseMs / 1_000).toFixed(1)}s, concurrency -> ${nextLimit}`,
    );
    return;
  }
  if (rateLimitWaitMs !== null) {
    pacing.cooldownUntil = Math.max(pacing.cooldownUntil, now + rateLimitWaitMs);
  }
}

/**
 * Upload one file: wait out any cooldown, put it, then classify what came
 * back and either finish, wait and try again, or give up on it.
 */
async function uploadOne(
  entry: HashedEntry,
  ctx: UploadContext,
  workerId: number,
): Promise<void> {
  // Stagger each worker's first attempt so they don't hit Netlify together.
  if (!startedWorkers.has(workerId)) {
    startedWorkers.add(workerId);
    if (workerId > 0) await ctx.client.sleepImpl(workerId * 25);
  }
  const body = await readFile(entry.fullPath);
  let transientAttempts = 0;
  let rateLimitAttempts = 0;
  let sleptCooldownUntil = 0;

  while (true) {
    const nowBeforeReq = Date.now();
    if (nowBeforeReq >= ctx.deadlineMs) {
      throw new Error(
        `Timed out uploading files to Netlify deploy ${ctx.deployId} after ${uploadProgress.uploaded}/${ctx.fileCount} files`,
      );
    }

    if (
      pacing.cooldownUntil > nowBeforeReq &&
      pacing.cooldownUntil > sleptCooldownUntil
    ) {
      const targetCooldown = pacing.cooldownUntil;
      // Stagger worker wakeups so they don't hit Netlify in a synchronized burst.
      const staggerMs = (workerId % ctx.limiter.currentLimit) * 60;
      await ctx.client.sleepImpl(targetCooldown - nowBeforeReq + staggerMs);
      sleptCooldownUntil = targetCooldown;
    }

    const outcome = await attemptUpload(entry, ctx, body);
    if (outcome.kind === 'uploaded') {
      return;
    }

    const action = match(outcome.status)
      .with(400, 401, 403, 404, 422, () => 'abort' as const)
      .with(429, () => 'rate-limit' as const)
      .with(undefined, 408, P.number.gte(500), () => 'retry' as const)
      .otherwise(() => 'abort' as const);

    if (action === 'abort') {
      throw outcome.error;
    }

    if (action === 'rate-limit') {
      rateLimitAttempts++;
      if (rateLimitAttempts > MAX_RATE_LIMIT_RETRIES) {
        throw outcome.error;
      }
      uploadProgress.retries++;
      uploadProgress.rateLimits++;
      applyRateLimit(ctx, outcome.rateLimitWaitMs, outcome.rateLimitInfo);
      continue;
    }

    transientAttempts++;
    if (transientAttempts > MAX_UPLOAD_RETRIES) {
      throw outcome.error;
    }
    uploadProgress.retries++;
    await ctx.client.sleepImpl(Math.min(30_000, 500 * 2 ** (transientAttempts - 1)));
  }
}

/** Upload every file Netlify asked for, and report what the run cost. */
async function uploadFiles(
  entries: readonly HashedEntry[],
  options: {
    client: ApiClient;
    log: (line: string) => void;
    deployId: string;
    concurrency: number;
    deadlineMs: number;
  },
): Promise<{ uploadedFiles: number; retries: number; rateLimits: number }> {
  const uploadStart = performance.now();
  const limiter = new AdaptiveLimiter(
    options.concurrency,
    Math.min(options.concurrency, MIN_CONCURRENCY),
  );
  resetUploadRun();
  const ctx: UploadContext = {
    client: options.client,
    log: options.log,
    deployId: options.deployId,
    fileCount: entries.length,
    deadlineMs: options.deadlineMs,
    uploadStart,
    limiter,
  };

  await mapWithConcurrency(entries, options.concurrency, (entry, _index, workerId) =>
    uploadOne(entry, ctx, workerId),
  );

  options.log(
    `netlify-deploy: uploaded ${entries.length} files in ${elapsedSec(uploadStart)}s (retries=${uploadProgress.retries}, rateLimits=${uploadProgress.rateLimits})`,
  );
  return {
    uploadedFiles: uploadProgress.uploaded,
    retries: uploadProgress.retries,
    rateLimits: uploadProgress.rateLimits,
  };
}

/** POSIX relative path of a file under the deploy root. */
function toRelPath(absoluteRoot: string, fullPath: string): string {
  return path.relative(absoluteRoot, fullPath).split(path.sep).join('/');
}

/** Every file under the deploy root, refusing anything Netlify cannot take. */
async function listDeployFiles(absoluteRoot: string, dir: string): Promise<string[]> {
  const fullPaths = await listFilesRecursive(absoluteRoot);
  if (fullPaths.length === 0) {
    throw new Error(`Refusing to deploy empty directory: ${dir}`);
  }
  for (const fullPath of fullPaths) {
    const relPath = toRelPath(absoluteRoot, fullPath);
    if (relPath.includes('#') || relPath.includes('?')) {
      throw new Error(
        `Invalid filename "${relPath}": Netlify deploys cannot contain # or ? characters`,
      );
    }
  }
  return fullPaths;
}

/** SHA-1 every file, so identical files upload once. */
async function hashDeployFiles(
  absoluteRoot: string,
  fullPaths: readonly string[],
): Promise<HashedEntry[]> {
  return mapWithConcurrency(
    fullPaths,
    DEFAULT_HASH_CONCURRENCY,
    async (fullPath): Promise<HashedEntry> => {
      const relPath = toRelPath(absoluteRoot, fullPath);
      const content = await readFile(fullPath);
      const sha1 = createHash('sha1').update(content).digest('hex');
      return { relPath, fullPath, sha1 };
    },
  );
}

/** The deploy's file manifest, plus one representative per unique SHA-1. */
function indexBySha(entries: readonly HashedEntry[]): {
  files: Record<string, string>;
  bySha: Map<string, HashedEntry>;
} {
  const files: Record<string, string> = {};
  const bySha = new Map<string, HashedEntry>();
  for (const entry of entries) {
    files[`/${entry.relPath}`] = entry.sha1;
    if (!bySha.has(entry.sha1)) {
      bySha.set(entry.sha1, entry);
    }
  }
  return { files, bySha };
}

/** The entries Netlify's required list asks for, in the order it asked. */
function entriesToUpload(
  required: readonly string[] | undefined,
  bySha: ReadonlyMap<string, HashedEntry>,
): HashedEntry[] {
  const toUpload: HashedEntry[] = [];
  for (const sha of new Set(required)) {
    const entry = bySha.get(sha);
    if (entry) toUpload.push(entry);
  }
  return toUpload;
}

/** The deploy a run asks Netlify to create: the manifest and the alias it names. */
interface DeployRequest {
  siteId: string;
  alias: string;
  message?: string;
  /** The file manifest, keyed by the path Netlify serves each file at. */
  files: Record<string, string>;
  /** How many files the manifest holds, which decides sync vs async diffing. */
  fileCount: number;
}

/**
 * Create the deploy with the whole file manifest and parse what Netlify made
 * of it. Above SYNC_FILE_LIMIT files the create is asynchronous: Netlify
 * answers before it has diffed the manifest, and the caller polls for the
 * hashes it still needs.
 */
async function createDeploy(
  client: ApiClient,
  request: DeployRequest,
): Promise<DeployResponse> {
  const createUrl = new URL(
    `${API_BASE}/sites/${encodeURIComponent(request.siteId)}/deploys`,
  );
  if (request.message) {
    createUrl.searchParams.set('title', request.message);
  }
  return parseDeployResponse(
    await apiRequest(client, {
      url: createUrl.href,
      method: 'POST',
      contentType: 'application/json',
      body: JSON.stringify({
        files: request.files,
        draft: false,
        branch: request.alias,
        async: request.fileCount > SYNC_FILE_LIMIT,
      }),
    }),
  );
}

/**
 * Refuse a deploy that is not the alias's own: preview links that point at
 * another branch, or at production, are worse than no preview at all. The
 * caller cancels the deploy and rethrows.
 */
function assertPreviewDeploy(deploy: DeployResponse, alias: string): void {
  if (deploy.branch && deploy.branch !== alias) {
    throw new Error(
      `Netlify deploy ${deploy.id} ignored branch alias "${alias}" (got "${deploy.branch}")`,
    );
  }
  if (deploy.context === 'production') {
    throw new Error(
      `Netlify deploy ${deploy.id} unexpectedly targeted production context for alias "${alias}"`,
    );
  }
}

/**
 * Deploy a static directory to Netlify as a named alias deploy via the
 * File Digest REST API with SHA-1 deduplication and adaptive concurrency.
 */
export async function deployNetlify(
  options: DeployNetlifyOptions,
): Promise<DeployNetlifyResult> {
  const {
    dir,
    siteId,
    token,
    alias,
    message,
    concurrency = DEFAULT_CONCURRENCY,
    pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    fetchImpl = fetch,
    sleepImpl = defaultSleep,
    log = (line: string) => console.error(line),
  } = options;

  const startedAt = performance.now();
  const deadlineMs = Date.now() + timeoutMs;
  const client: ApiClient = { fetchImpl, sleepImpl, token };

  const absoluteRoot = path.resolve(dir);
  const fullPaths = await listDeployFiles(absoluteRoot, dir);

  const hashStart = performance.now();
  const entries = await hashDeployFiles(absoluteRoot, fullPaths);
  const { files, bySha } = indexBySha(entries);
  log(
    `netlify-deploy: hashed ${entries.length} files (${bySha.size} unique) in ${elapsedSec(hashStart)}s`,
  );

  const diffStart = performance.now();
  const created = await createDeploy(client, {
    siteId,
    alias,
    message,
    files,
    fileCount: entries.length,
  });
  const deployId = created.id;

  try {
    assertPreviewDeploy(created, alias);

    const diffed = DIFFED_STATES.has(created.state)
      ? created
      : await pollDeployUntil(client, {
          siteId,
          deployId,
          targetStates: DIFFED_STATES,
          pollIntervalMs,
          deadlineMs,
        });

    const toUpload = entriesToUpload(diffed.required, bySha);
    log(
      `netlify-deploy: diffed in ${elapsedSec(diffStart)}s — ${toUpload.length} unique files to upload (concurrency=${concurrency})`,
    );

    const uploads = await uploadFiles(toUpload, {
      client,
      log,
      deployId,
      concurrency,
      deadlineMs,
    });

    const readyStart = performance.now();
    const ready = await pollDeployUntil(client, {
      siteId,
      deployId,
      targetStates: READY_STATES,
      pollIntervalMs,
      deadlineMs,
    });
    const deployUrl = ready.deploy_ssl_url ?? ready.deploy_url ?? '';
    if (!deployUrl) {
      throw new Error(
        `Netlify deploy ${deployId} reached ready state with no deploy_url`,
      );
    }
    log(
      `netlify-deploy: ready in ${elapsedSec(readyStart)}s (total ${elapsedSec(startedAt)}s) -> ${deployUrl}`,
    );

    return {
      deployId,
      deployUrl,
      totalFiles: entries.length,
      uniqueFiles: bySha.size,
      uploadedFiles: uploads.uploadedFiles,
      retries: uploads.retries,
      rateLimits: uploads.rateLimits,
    };
  } catch (error) {
    await cancelDeployBestEffort(client, deployId);
    throw error;
  }
}

if (process.argv[1] === import.meta.filename) {
  const { values } = parseArgs({
    options: {
      dir: { type: 'string' },
      'site-id': { type: 'string' },
      alias: { type: 'string' },
      message: { type: 'string' },
      token: { type: 'string' },
      concurrency: { type: 'string' },
    },
  });

  const dir = values.dir;
  const siteId = values['site-id'];
  const alias = values.alias;
  const token = values.token ?? process.env.NETLIFY_AUTH_TOKEN;

  if (!dir || !siteId || !alias || !token) {
    console.error(
      'usage: deploy-netlify.ts --dir <path> --site-id <id> --alias <alias> [--message <msg>] [--concurrency <n>] (requires NETLIFY_AUTH_TOKEN)',
    );
    process.exit(2);
  }

  const concurrencyRaw = values.concurrency ?? process.env.NETLIFY_UPLOAD_CONCURRENCY;
  const concurrency = concurrencyRaw ? Number.parseInt(concurrencyRaw, 10) : undefined;
  if (concurrency !== undefined && (!Number.isInteger(concurrency) || concurrency < 1)) {
    console.error(`invalid concurrency: ${concurrencyRaw}`);
    process.exit(2);
  }

  try {
    const result = await deployNetlify({
      dir,
      siteId,
      token,
      alias,
      message: values.message,
      concurrency,
    });
    console.log(
      JSON.stringify({
        deploy_id: result.deployId,
        deploy_url: result.deployUrl,
        total_files: result.totalFiles,
        unique_files: result.uniqueFiles,
        uploaded_files: result.uploadedFiles,
        retries: result.retries,
        rate_limits: result.rateLimits,
      }),
    );
  } catch (error) {
    console.error(
      `deploy-netlify failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}
