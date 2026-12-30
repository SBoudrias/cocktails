import path from 'node:path';
import type { SchemaFormatter } from '@cocktails/jsonschema-formatter';
import { format as formatWithOxfmt, type FormatConfig } from 'oxfmt';
import type { DataStore } from './data-store.ts';

/**
 * Writes one data object into the store the way the repo formats it: keys in
 * schema order, then oxfmt with the repo config. The store holds the final
 * bytes, so what a commit writes is what a dump shows. Returns the problem
 * when oxfmt cannot format, after writing the unformatted text.
 */
export type JsonWriter = (
  store: DataStore,
  filepath: string,
  data: unknown,
) => Promise<string | undefined>;

export function createJsonWriter(
  formatter: SchemaFormatter,
  oxfmtConfig: FormatConfig,
): JsonWriter {
  return async (store, filepath, data) => {
    const text = `${JSON.stringify(formatter.format(data), null, 2)}\n`;
    const { errors, code } = await formatWithOxfmt(filepath, text, oxfmtConfig);
    if (errors.length > 0) {
      store.write(filepath, text);
      return `Could not format ${filepath}: ${errors[0]?.message}`;
    }
    store.write(filepath, code);
    return undefined;
  };
}

/**
 * The oxfmt API does not discover `.oxfmtrc.json` like the CLI does, so the
 * repo config is read and passed explicitly: without it, the files the fixes
 * write would drift from `yarn oxfmt`.
 */
export const OXFMT_CONFIG_PATH = path.join(
  import.meta.dirname,
  '../../../../.oxfmtrc.json',
);
