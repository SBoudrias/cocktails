import fs from 'node:fs/promises';
import path from 'node:path';
import { getJSONLoader } from '../../globs';
import { PACKAGE_ROOT } from './constants';

declare global {
  var __cocktailsTestRawJsonCache: Map<string, string | null> | undefined;
}

function getTestRawJsonCache(): Map<string, string | null> | undefined {
  if (!process.env.VITEST) return undefined;
  globalThis.__cocktailsTestRawJsonCache ??= new Map();
  return globalThis.__cocktailsTestRawJsonCache;
}

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'ENOENT'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Turn what the loader or node:fs handed back into the file's record, minus
 * the `$schema` pointer the file opens with.
 *
 * The `$schema` pointer is a relative path
 * (`../../schemas/recipe.schema.json`) meant for editors and for check-data,
 * which read the files themselves. In the app it rides into component props
 * and the serialized page payload, where a crawler resolves it against the
 * page URL and fetches a path that doesn't exist
 * (`/recipes/schemas/category.schema.json`). Nothing in the app reads it, so
 * it stops at the loader.
 */
function withoutSchemaPointer<T>(loaded: unknown): T {
  if (!isRecord(loaded)) return loaded as T;

  const record: Record<string, unknown> = { ...loaded };
  delete record.$schema;
  return record as T;
}

export async function readJSONFile<T>(filepath: string): Promise<T | undefined> {
  const data = await readRawJSONFile(filepath);
  return data === undefined ? undefined : withoutSchemaPointer<T>(data);
}

async function readRawJSONFile(filepath: string): Promise<unknown> {
  // Prefer loading through the bundler's module graph so data files
  // participate in dev hot-reload (see ../../globs.ts). Loader results are
  // shared module objects, so clone each one before handing it out.
  const loader = getJSONLoader(path.relative(PACKAGE_ROOT, filepath));
  if (loader) {
    // The bundler resolves a JSON module to its namespace — the file's keys as
    // named exports plus a `default` export holding the record itself — while
    // node:fs hands back the record. Take the record before cloning: the
    // namespace is a shared module object, so every caller needs its own copy,
    // but copying the namespace only to drop its `default` copies it twice.
    const loaded = await loader();
    const record =
      isRecord(loaded) && (isRecord(loaded.default) || Array.isArray(loaded.default))
        ? loaded.default
        : loaded;
    return structuredClone(record);
  }

  // Under Vitest, the data corpus (~4,800 JSON files, ~3.9 MB total) is
  // read-only, while test-file isolation re-imports the data modules and drops
  // memo caches between files. Caching the raw UTF-8 strings per worker thread
  // avoids re-reading thousands of files from disk on every test file while
  // still returning a freshly parsed object per call.
  const testCache = getTestRawJsonCache();
  if (testCache?.has(filepath)) {
    const cached = testCache.get(filepath);
    return cached == null ? undefined : JSON.parse(cached);
  }

  // Fallback for files not (yet) in the module graph, e.g. JSON files created
  // while the dev server is running. Read directly and treat ENOENT as missing
  // instead of issuing a separate fs.access syscall per file.
  try {
    const content = await fs.readFile(filepath, 'utf8');
    testCache?.set(filepath, content);
    return JSON.parse(content);
  } catch (error) {
    if (isNotFoundError(error)) {
      testCache?.set(filepath, null);
      return undefined;
    }
    throw error;
  }
}
