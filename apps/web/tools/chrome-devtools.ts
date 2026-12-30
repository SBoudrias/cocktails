/**
 * The raw Chrome DevTools client the offline harness drives headless Chrome
 * with: finding and launching the binary, one WebSocket connection to the
 * page target (node's built-in WebSocket speaks the protocol directly — no
 * new dependency), and the typed evaluators the checks read the page through.
 */
import { spawn } from 'node:child_process';
import { constants as fsConstants } from 'node:fs';
import { access } from 'node:fs/promises';

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
].filter((candidate): candidate is string => typeof candidate === 'string');

/** Whether a path is a file we can run: it exists and carries the execute bit. */
async function isExecutable(candidate: string): Promise<boolean> {
  try {
    await access(candidate, fsConstants.F_OK | fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** The Chrome/Chromium binary to drive: $CHROME_BIN or the usual installed paths. */
export async function findChrome(
  candidates: readonly string[] = CHROME_CANDIDATES,
): Promise<string> {
  // Candidate by candidate, in order: the first installed binary wins, and the
  // awaits are what make a missing or non-executable path actually skip.
  for (const candidate of candidates) {
    if (await isExecutable(candidate)) return candidate;
  }
  throw new Error(
    `no Chrome/Chromium binary found (tried ${candidates.join(', ')}) — set $CHROME_BIN`,
  );
}

export type Chrome = {
  /** The browser-level DevTools WebSocket URL Chrome printed on start. */
  browserWsUrl: string;
  /** Kill Chrome and wait for the process to be gone. */
  stop(): Promise<void>;
};

/** Start headless Chrome on a throwaway profile and read its DevTools URL. */
export async function launchChrome(
  chromePath: string,
  profileDir: string,
): Promise<Chrome> {
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-sync',
    '--disable-component-update',
    // CI runners run Chrome in a container: no sandbox namespaces and a tiny
    // /dev/shm. Harmless on a laptop, required there.
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--window-size=1280,800',
    'about:blank',
  ]);

  const browserWsUrl = await new Promise<string>((resolve, reject) => {
    let stderrTail = '';
    const timer = setTimeout(() => {
      reject(new Error(`Chrome never printed its DevTools WebSocket URL: ${stderrTail}`));
    }, 20_000);
    chrome.stderr?.setEncoding('utf8');
    chrome.stderr?.on('data', (chunk: string) => {
      stderrTail = `${stderrTail}${chunk}`.slice(-2000);
      const match = chunk.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]!);
      }
    });
    chrome.on('exit', (code) => {
      clearTimeout(timer);
      reject(
        new Error(`Chrome exited before DevTools came up (code ${code}): ${stderrTail}`),
      );
    });
  });

  return {
    browserWsUrl,
    async stop() {
      // Chrome writes its profile asynchronously for a moment after the kill,
      // and the harness must exit with the checks' verdict — not die in
      // cleanup: wait for the process to be gone before its files are removed.
      chrome.kill();
      await new Promise<void>((resolve) => {
        if (chrome.exitCode !== null) return resolve();
        chrome.once('exit', () => resolve());
      });
    },
  };
}

/**
 * A single DevTools protocol connection to the export's page target.
 * Runtime-validated at the boundary where results are consumed: the
 * evaluators throw on shape mismatches instead of trusting the protocol.
 */
export class DevToolsPage {
  private readonly ws: WebSocket;
  private nextId = 1;
  private readonly pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();
  private readonly listeners = new Map<string, Set<(params: unknown) => void>>();
  private readonly scopeUrl: string;

  constructor(url: string, scopeUrl: string) {
    this.scopeUrl = scopeUrl;
    this.ws = new WebSocket(url);
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data) as {
        id?: number;
        method?: string;
        params?: unknown;
        result?: unknown;
        error?: { message: string };
      };
      if (message.id !== undefined) {
        const entry = this.pending.get(message.id);
        if (!entry) return;
        this.pending.delete(message.id);
        if (message.error !== undefined) entry.reject(new Error(message.error.message));
        else entry.resolve(message.result);
        return;
      }
      if (message.method !== undefined) {
        for (const listener of this.listeners.get(message.method) ?? []) {
          listener(message.params);
        }
      }
    });
  }

  get ready(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.ws.readyState === WebSocket.OPEN) return resolve();
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', () =>
        reject(new Error('DevTools socket failed')),
      );
    });
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
    const id = this.nextId++;
    const promise = new Promise<unknown>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
    this.ws.send(JSON.stringify({ id, method, params }));
    return promise;
  }

  on(method: string, listener: (params: unknown) => void): void {
    const listeners = this.listeners.get(method) ?? new Set();
    listeners.add(listener);
    this.listeners.set(method, listeners);
  }

  close(): void {
    this.ws.close();
  }

  /** Load a route of the export (relative to the service worker's scope). */
  navigate(route: string): Promise<unknown> {
    return this.send('Page.navigate', { url: new URL(`.${route}`, this.scopeUrl).href });
  }

  /** Evaluate an expression in the page; the value's runtime type is checked. */
  async evaluateValue(expression: string): Promise<unknown> {
    const result = (await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as {
      result?: { value?: unknown };
      exceptionDetails?: { text?: string; exception?: { description?: string } };
    };
    if (result.exceptionDetails !== undefined) {
      const details = result.exceptionDetails;
      throw new Error(
        `page evaluation threw: ${details.exception?.description ?? details.text ?? 'unknown'}`,
      );
    }
    return result.result?.value;
  }

  async evaluateNumber(expression: string): Promise<number> {
    const value = await this.evaluateValue(expression);
    if (typeof value !== 'number') {
      throw new Error(`expected a number, got ${typeof value}`);
    }
    return value;
  }

  async evaluateString(expression: string): Promise<string> {
    const value = await this.evaluateValue(expression);
    if (typeof value !== 'string') {
      throw new Error(`expected a string, got ${typeof value}`);
    }
    return value;
  }

  async evaluateStrings(expression: string): Promise<string[]> {
    const value = await this.evaluateValue(expression);
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
      throw new Error('expected an array of strings');
    }
    return value;
  }
}

/**
 * Connect to the export's page target: enable the protocol domains the checks
 * read through (documents, evaluation, network failures) and hand back the
 * connection, ready to navigate.
 */
export async function connectPage(
  browserWsUrl: string,
  scopeUrl: string,
): Promise<DevToolsPage> {
  // The DevTools HTTP endpoints live next to the browser WebSocket: same host
  // and port, http scheme instead of ws.
  const devtoolsOrigin = new URL(browserWsUrl).origin.replace(/^ws:/, 'http:');
  const targetsResponse = await fetch(`${devtoolsOrigin}/json/list`);
  if (!targetsResponse.ok) {
    throw new Error(`Chrome's /json/list responded ${targetsResponse.status}`);
  }
  const targets = (await targetsResponse.json()) as {
    type: string;
    url: string;
    webSocketDebuggerUrl?: string;
  }[];
  const pageTarget = targets.find(
    (target) => target.type === 'page' && target.webSocketDebuggerUrl,
  );
  if (!pageTarget?.webSocketDebuggerUrl) {
    throw new Error(`Chrome exposes no page target to drive (${targets.length} targets)`);
  }

  const page = new DevToolsPage(pageTarget.webSocketDebuggerUrl, scopeUrl);
  await page.ready;
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Network.enable');
  return page;
}
