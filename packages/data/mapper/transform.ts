/**
 * The content mapper's work: a data file becomes a TypeScript module typed from
 * its JSON Schema, plus schema diagnostics positioned in the file's own text.
 *
 * One file extension stands for one schema: `.podcast` is `podcast.schema.json`
 * and nothing else. The schema's location comes from the file itself — the
 * `$schema` member check-data requires and keeps pointing at
 * `packages/data/schemas/` — so the same `contentMappers` entry works in every
 * tsconfig that type-checks the data package's sources.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ErrorObject, ValidateFunction } from 'ajv';
import Ajv from 'ajv/dist/2020.js';
import { match } from 'ts-pattern';
import { escapePointer, indexJson } from './json-positions.ts';
import { renderSchemaTypes, typeNameOf } from './schema-type.ts';
import type { SchemaObject, SchemaRegistry } from './schema-type.ts';

type MapperDiagnostic = {
  messageText: string;
  start: number;
  length: number;
  code: number;
};

/** [virtualStart, virtualLength, originalStart, originalLength, kind] */
type SpanMapping = [number, number, number, number, 0];

export type TransformResult = {
  extension: '.ts';
  text: string;
  mappings: SpanMapping[];
  diagnostics: MapperDiagnostic[];
};

export const DIAGNOSTIC_SOURCE = 'data-schema';
/** The file does not match its schema, as Ajv reports it. */
const SCHEMA_DIAGNOSTIC_CODE = 9001;
/** The file is not valid JSON, so no schema check was possible. */
const SYNTAX_DIAGNOSTIC_CODE = 9002;
/** The file's `$schema` is missing, or names another schema than its extension. */
const SCHEMA_REFERENCE_DIAGNOSTIC_CODE = 9003;

const SCHEMA_SUFFIX = '.schema.json';

type SchemaDirectory = {
  registry: SchemaRegistry;
  ajv: Ajv;
};

type SchemaSet = {
  registry: SchemaRegistry;
  validate: ValidateFunction;
  rootSchema: SchemaObject;
  schemaFileName: string;
};

const schemaDirectories = new Map<string, SchemaDirectory>();
const schemaSets = new Map<string, SchemaSet>();

/** Forgets the cached schemas, so the next transform reloads them from disk. */
export function clearSchemaCaches(): void {
  schemaDirectories.clear();
  schemaSets.clear();
}

export const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value))
    : {};

export const readString = (
  record: Record<string, unknown>,
  key: string,
): string | undefined => {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
};

/**
 * The schema file a data file's extension stands for: `.podcast` is
 * `podcast.schema.json`.
 */
export function schemaFileNameOf(fileName: string): string {
  const extension = path.extname(fileName);
  const name = extension.slice(1);
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    throw new Error(
      `${fileName} has no data file extension: expected .<schema>, e.g. .podcast`,
    );
  }
  return `${name}${SCHEMA_SUFFIX}`;
}

/**
 * One Ajv instance and schema registry per schema directory, cached: schemas
 * cross-reference each other by file name, so the directory is loaded whole
 * and the validator is then picked per schema.
 */
function loadSchemaSet(schemaPath: string): SchemaSet {
  const schemaFileName = path.basename(schemaPath);
  const cached = schemaSets.get(schemaPath);
  if (cached !== undefined) {
    return cached;
  }

  const schemaDirectory = path.dirname(schemaPath);
  let directory = schemaDirectories.get(schemaDirectory);
  if (directory === undefined) {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const registry: SchemaRegistry = new Map();
    for (const fileName of fs.readdirSync(schemaDirectory)) {
      if (!fileName.endsWith(SCHEMA_SUFFIX)) {
        continue;
      }
      const schema: SchemaObject = JSON.parse(
        fs.readFileSync(path.join(schemaDirectory, fileName), 'utf8'),
      );
      ajv.addSchema(schema, fileName);
      registry.set(fileName, schema);
    }
    if (registry.size === 0) {
      throw new Error(`No schema files in ${schemaDirectory}`);
    }
    directory = { registry, ajv };
    schemaDirectories.set(schemaDirectory, directory);
  }

  const validate = directory.ajv.getSchema(schemaFileName);
  const rootSchema = directory.registry.get(schemaFileName);
  if (validate === undefined || rootSchema === undefined) {
    throw new Error(`No schema named ${schemaFileName} in ${schemaDirectory}`);
  }

  const schemaSet: SchemaSet = {
    registry: directory.registry,
    validate,
    rootSchema,
    schemaFileName,
  };
  schemaSets.set(schemaPath, schemaSet);
  return schemaSet;
}

const jsonSyntaxPosition = (error: unknown): number => {
  const message = error instanceof Error ? error.message : '';
  const match = /at position (\d+)/.exec(message);
  return match?.[1] === undefined ? 0 : Number(match[1]);
};

/**
 * Position of an Ajv error in the original text. `required` and
 * `additionalProperties` point at something that isn't a value of their
 * `instancePath` — the missing or extra member — so they get their own case.
 */
const locateError = (
  error: ErrorObject,
  positions: ReturnType<typeof indexJson>,
  contentLength: number,
): { start: number; length: number } => {
  const valueSpan = (): { start: number; length: number } =>
    positions.value(error.instancePath) ?? { start: 0, length: contentLength };
  return match(error.keyword)
    .with('additionalProperties', () => {
      const extra = asRecord(error.params).additionalProperty;
      const keySpan =
        typeof extra === 'string'
          ? positions.key(`${error.instancePath}/${escapePointer(extra)}`)
          : undefined;
      return keySpan ?? valueSpan();
    })
    .otherwise(() => valueSpan());
};

/**
 * One diagnostic per distinct (position, message) pair: Ajv reports the same
 * bad ingredient once per `oneOf` branch it failed, which would otherwise show
 * the author the same complaint twice.
 */
const collectDiagnostics = (
  errors: ErrorObject[],
  positions: ReturnType<typeof indexJson>,
  contentLength: number,
): MapperDiagnostic[] => {
  const seen = new Set<string>();
  const diagnostics: MapperDiagnostic[] = [];
  for (const error of errors) {
    const span = locateError(error, positions, contentLength);
    const location = error.instancePath.length === 0 ? '/' : error.instancePath;
    const messageText = `${location}: ${error.message ?? 'is invalid'}`;
    const key = `${span.start}:${span.length}:${messageText}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    diagnostics.push({
      messageText,
      start: span.start,
      length: span.length,
      code: SCHEMA_DIAGNOSTIC_CODE,
    });
  }
  return diagnostics;
};

const rootTypeName = (schemaSet: SchemaSet): string =>
  typeNameOf(schemaSet.schemaFileName, schemaSet.rootSchema);

/** A file with no usable schema: its module shape is unknown. */
const unknownResult = (diagnostic: MapperDiagnostic): TransformResult => ({
  extension: '.ts',
  text: 'declare const data: unknown;\nexport default data;\n',
  mappings: [],
  diagnostics: [diagnostic],
});

/** A file that is not valid JSON has no schema to type it from. */
const malformedResult = (error: unknown, contentLength: number): TransformResult =>
  unknownResult({
    messageText: `Invalid JSON: ${error instanceof Error ? error.message : 'parse failed'}`,
    // The parser may point past the end (empty input, trailing junk): the span
    // has to stay inside the file for the editor to place it.
    start: Math.min(jsonSyntaxPosition(error), Math.max(0, contentLength - 1)),
    length: 1,
    code: SYNTAX_DIAGNOSTIC_CODE,
  });

/**
 * The schema a file points at, checked against its extension: a `.podcast`
 * file must declare `podcast.schema.json`. Returns the diagnostic to report
 * instead when it does not.
 */
const resolveSchema = (
  fileName: string,
  parsed: unknown,
  positions: ReturnType<typeof indexJson>,
): string | MapperDiagnostic => {
  const extension = path.extname(fileName);
  const expected = schemaFileNameOf(fileName);
  const declared = readString(asRecord(parsed), '$schema');
  if (declared === undefined) {
    return {
      messageText: `No $schema: a ${extension} file is checked against ${expected}`,
      start: 0,
      length: 1,
      code: SCHEMA_REFERENCE_DIAGNOSTIC_CODE,
    };
  }
  const schemaPath = path.resolve(path.dirname(fileName), declared);
  const span = positions.value('/$schema') ?? { start: 0, length: 1 };
  const invalid = (messageText: string): MapperDiagnostic => ({
    messageText,
    start: span.start,
    length: span.length,
    code: SCHEMA_REFERENCE_DIAGNOSTIC_CODE,
  });
  if (path.basename(schemaPath) !== expected) {
    return invalid(
      `$schema points at ${path.basename(schemaPath)}, but a ${extension} file is checked against ${expected}`,
    );
  }
  if (!fs.existsSync(schemaPath)) {
    return invalid(`$schema points at ${declared}, which does not exist`);
  }
  return schemaPath;
};

export function transformDataFile(fileName: string, content: string): TransformResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    return malformedResult(error, content.length);
  }

  // Valid JSON always terminates the walk, so it runs only once the text is
  // known to be JSON.
  const positions = indexJson(content);
  const schemaPath = resolveSchema(fileName, parsed, positions);
  if (typeof schemaPath !== 'string') {
    return unknownResult(schemaPath);
  }

  const schemaSet = loadSchemaSet(schemaPath);
  const diagnostics = schemaSet.validate(parsed)
    ? []
    : collectDiagnostics(schemaSet.validate.errors ?? [], positions, content.length);

  const rootName = rootTypeName(schemaSet);
  const declarations = renderSchemaTypes(
    schemaSet.rootSchema,
    rootName,
    schemaSet.registry,
  );
  const prefix = `${declarations}\nconst data: ${rootName} = `;
  const suffix = ';\nexport default data;\n';

  return {
    extension: '.ts',
    text: `${prefix}${content}${suffix}`,
    // The JSON is copied into the virtual module verbatim, so every range of it
    // maps back one to one: a TypeScript error inside the literal lands on the
    // line and column of the JSON the author has to fix.
    mappings: [[prefix.length, content.length, 0, content.length, 0]],
    diagnostics,
  };
}
