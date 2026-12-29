import fs from 'node:fs/promises';
import path from 'node:path';
import { format as formatWithOxfmt, type FormatConfig } from 'oxfmt';
import { cacheWrittenDataFile } from './file-cache.ts';
import { reporterFor } from './report.ts';
import { getFormatter } from './schemas.ts';

const report = reporterFor('write-json');

// The `oxfmt` API does not discover `.oxfmtrc.json` like the CLI does, so the
// repo config is loaded and passed explicitly. Without it, files written by
// `writeJSON` drift away from `yarn oxfmt` formatting.
const OXFMT_CONFIG_PATH = path.join(import.meta.dirname, '../../../../.oxfmtrc.json');

let oxfmtConfig: FormatConfig | undefined;

/** Reads the repo's oxfmt config; `writeJSON` needs it before it can format. */
export async function initOxfmtConfig(): Promise<void> {
  try {
    oxfmtConfig = JSON.parse(await fs.readFile(OXFMT_CONFIG_PATH, 'utf8'));
  } catch (error) {
    throw new Error(
      `Could not read the oxfmt config at ${OXFMT_CONFIG_PATH}: ${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    );
  }
}

function loadedOxfmtConfig(): FormatConfig {
  if (!oxfmtConfig) {
    throw new Error('oxfmt config not loaded: call initOxfmtConfig() first');
  }
  return oxfmtConfig;
}

/**
 * The canonical JSON writer, shared by every autofix and stub creation:
 * sorts keys through the schema formatter, formats through the repo oxfmt
 * config, creates parent folders as needed, and fails the run through the
 * shared report when oxfmt cannot format.
 */
export async function writeJSON(filepath: string, data: object): Promise<void> {
  await fs.mkdir(path.dirname(filepath), { recursive: true });
  const sortedData = getFormatter().format(data);
  const jsonContent = `${JSON.stringify(sortedData, null, 2)}
`;
  const { errors, code } = await formatWithOxfmt(
    filepath,
    jsonContent,
    loadedOxfmtConfig(),
  );
  if (errors.length > 0) {
    report.fail(`Could not format ${filepath}: ${errors[0]?.message}`, filepath);
    await fs.writeFile(filepath, jsonContent);
    cacheWrittenDataFile(filepath, jsonContent);
    return;
  }
  await fs.writeFile(filepath, code);
  cacheWrittenDataFile(filepath, code);
}
