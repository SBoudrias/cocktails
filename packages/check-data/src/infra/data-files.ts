import path from 'node:path';
import dataPackage from '../../../data/package.json' with { type: 'json' };

/**
 * Extensions a data file can carry: `.json` plus the content mapper's
 * one-extension-per-schema set, declared on the data package's
 * `typescript.contentMapper` entry (`.podcast`, for `podcast.schema.json`).
 * Derived from the same manifest `packages/data` reads, so the two packages
 * cannot drift — check-data cannot import `@cocktails/data`, which would make
 * the workspace graph cyclic (`@cocktails/data` devDepends on this package).
 */
const DATA_FILE_EXTENSIONS: readonly string[] = [
  '.json',
  ...dataPackage.typescript.contentMapper.extensions,
];

/** Brace alternation of {@link DATA_FILE_EXTENSIONS}, for `fs.glob` patterns. */
const EXTENSIONS_GLOB = `{${DATA_FILE_EXTENSIONS.join(',')}}`;

/**
 * Widens a data glob to every data file extension: `data/recipes/**\/*.json`
 * becomes `data/recipes/**\/*{.json,.podcast}`.
 */
export const dataFileGlob = (pattern: string): string =>
  pattern.replace(/\.json$/, EXTENSIONS_GLOB);

export const isDataFileName = (fileName: string): boolean =>
  DATA_FILE_EXTENSIONS.includes(path.extname(fileName));

/** The file name without its data extension: the slug for a data file. */
export const dataFileStem = (filePath: string): string =>
  path.basename(filePath, path.extname(filePath));

/** `_source.json`, `_source.podcast`: the file describing its source folder. */
export const isSourceFileName = (fileName: string): boolean =>
  isDataFileName(fileName) && dataFileStem(fileName) === '_source';

/**
 * The extension a file validated against this schema must carry: one schema
 * owns one extension — `.podcast` for `podcast.schema.json`, and `.json` for
 * every schema without a content mapper extension.
 */
export const dataExtensionOfSchema = (schemaBasename: string): string => {
  const extension = `.${schemaBasename.replace(/\.schema\.json$/, '')}`;
  return DATA_FILE_EXTENSIONS.includes(extension) ? extension : '.json';
};
