/**
 * The content mapper executable: a JSON-RPC server over stdio that turns a
 * recipe JSON file into a typed TypeScript module.
 *
 * Protocol (TypeScript 7.1 content mappers): LSP-style `Content-Length` framed
 * JSON-RPC. tsc sends `initialize`, then `openProject` per project, then
 * `transform` per imported file, and `closeProject` when the project is done.
 *
 * Run it through tsconfig `contentMappers`; never import it.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import type { ErrorObject, ValidateFunction } from 'ajv';
import Ajv from 'ajv/dist/2020.js';
import { indexJson } from './json-positions.ts';
import { renderSchemaTypes } from './schema-type.ts';
import type { SchemaObject, SchemaRegistry } from './schema-type.ts';

type JsonRpcRequest = {
  id?: number | string;
  method: string;
  params?: unknown;
};

type MapperDiagnostic = {
  messageText: string;
  start: number;
  length: number;
  code: number;
};

/** [virtualStart, virtualLength, originalStart, originalLength, kind] */
type SpanMapping = [number, number, number, number, 0];

type TransformResult = {
  extension: '.ts';
  text: string;
  mappings: SpanMapping[];
  diagnostics: MapperDiagnostic[];
};

type ProjectState = {
  configFileName: string;
  options: Record<string, unknown>;
};

const DIAGNOSTIC_SOURCE = 'recipe-schema';
/** Schema violation reported by Ajv. */
const SCHEMA_DIAGNOSTIC_CODE = 9001;
/** The file is not valid JSON, so no schema check was possible. */
const SYNTAX_DIAGNOSTIC_CODE = 9002;

const projects = new Map<string, ProjectState>();
const schemaSets = new Map<string, SchemaSet>();

type SchemaSet = {
  registry: SchemaRegistry;
  validate: ValidateFunction;
  rootSchema: SchemaObject;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value))
    : {};

const readString = (record: Record<string, unknown>, key: string): string | undefined => {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
};

const escapePointer = (segment: string): string =>
  segment.replaceAll('~', '~0').replaceAll('/', '~1');

/**
 * One Ajv instance and schema registry per schema directory, cached; the
 * validator is then picked by the file's schema name, so a `_source.json`
 * (book.schema.json) and a recipe beside it each get their own schema.
 */
type SchemaDirectory = {
  registry: SchemaRegistry;
  ajv: Ajv;
};

const schemaDirectories = new Map<string, SchemaDirectory>();

function loadSchemaSet(schemaPath: string): SchemaSet {
  const directory = path.dirname(schemaPath);
  const cached = schemaDirectories.get(directory);
  if (cached !== undefined) {
    return resolveSchemaSet(directory, cached, schemaPath);
  }

  const ajv = new Ajv({ allErrors: true, strict: false });
  const registry: SchemaRegistry = new Map();
  for (const fileName of fs.readdirSync(directory)) {
    if (!fileName.endsWith('.schema.json')) {
      continue;
    }
    const schema: SchemaObject = JSON.parse(
      fs.readFileSync(path.join(directory, fileName), 'utf8'),
    );
    ajv.addSchema(schema, fileName);
    registry.set(fileName, schema);
  }

  const schemaDirectory: SchemaDirectory = { registry, ajv };
  schemaDirectories.set(directory, schemaDirectory);
  return resolveSchemaSet(directory, schemaDirectory, schemaPath);
}

function resolveSchemaSet(
  directory: string,
  schemaDirectory: SchemaDirectory,
  schemaPath: string,
): SchemaSet {
  const rootName = path.basename(schemaPath);
  const cached = schemaSets.get(`${directory}#${rootName}`);
  if (cached !== undefined) {
    return cached;
  }

  const validate = schemaDirectory.ajv.getSchema(rootName);
  const rootSchema = schemaDirectory.registry.get(rootName);
  if (validate === undefined || rootSchema === undefined) {
    throw new Error(`No schema named ${rootName} in ${directory}`);
  }

  const schemaSet: SchemaSet = {
    registry: schemaDirectory.registry,
    validate,
    rootSchema,
  };
  schemaSets.set(`${directory}#${rootName}`, schemaSet);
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
  if (error.keyword === 'required') {
    const parent = positions.value(error.instancePath);
    return parent ?? { start: 0, length: contentLength };
  }
  if (error.keyword === 'additionalProperties') {
    const extra = asRecord(error.params).additionalProperty;
    if (typeof extra === 'string') {
      const keySpan = positions.key(`${error.instancePath}/${escapePointer(extra)}`);
      if (keySpan !== undefined) {
        return keySpan;
      }
    }
  }
  return positions.value(error.instancePath) ?? { start: 0, length: contentLength };
};

/**
 * One diagnostic per distinct (position, message) pair. Ajv reports the same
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

/**
 * The recipe's own `$schema` ref wins, resolved against the recipe file — the
 * same relative ref `packages/data/data` files carry. The `schema` option on
 * the contentMappers entry is the fallback, for a file that is too broken to
 * parse.
 */
const schemaPathOf = (parsed: unknown, fileName: string, state: ProjectState): string => {
  const declared = readString(asRecord(parsed), '$schema');
  if (declared !== undefined) {
    return path.resolve(path.dirname(fileName), declared);
  }
  const fallback = readString(state.options, 'schema');
  if (fallback !== undefined) {
    return path.resolve(path.dirname(state.configFileName), fallback);
  }
  throw new Error(
    'Recipe has no $schema and the content mapper entry sets no "schema" option',
  );
};

const malformedResult = (schemaSet: SchemaSet, error: unknown): TransformResult => ({
  extension: '.ts',
  text: `${renderSchemaTypes(schemaSet.rootSchema, 'Recipe', schemaSet.registry)}\ndeclare const recipe: Recipe;\nexport default recipe;\n`,
  mappings: [],
  diagnostics: [
    {
      messageText: `Invalid JSON: ${error instanceof Error ? error.message : 'parse failed'}`,
      start: jsonSyntaxPosition(error),
      length: 1,
      code: SYNTAX_DIAGNOSTIC_CODE,
    },
  ],
});

function transform(
  fileName: string,
  content: string,
  state: ProjectState,
): TransformResult {
  const positions = indexJson(content);
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    return malformedResult(
      loadSchemaSet(schemaPathOf(undefined, fileName, state)),
      error,
    );
  }

  const schemaSet = loadSchemaSet(schemaPathOf(parsed, fileName, state));
  const diagnostics: MapperDiagnostic[] = schemaSet.validate(parsed)
    ? []
    : collectDiagnostics(schemaSet.validate.errors ?? [], positions, content.length);

  const declarations = renderSchemaTypes(
    schemaSet.rootSchema,
    'Recipe',
    schemaSet.registry,
  );
  const prefix = `${declarations}\nconst recipe: Recipe = `;
  const suffix = ';\nexport default recipe;\n';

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

function handleRequest(request: JsonRpcRequest): unknown {
  const params = asRecord(request.params);
  if (request.method === 'initialize') {
    return { positionEncoding: 'utf-16', diagnosticSource: DIAGNOSTIC_SOURCE };
  }
  if (request.method === 'openProject') {
    const projectHandle = readString(params, 'projectHandle') ?? '';
    projects.set(projectHandle, {
      configFileName: readString(params, 'configFileName') ?? '',
      options: asRecord(params.options),
    });
    return {};
  }
  if (request.method === 'transform') {
    const projectHandle = readString(params, 'projectHandle') ?? '';
    const state = projects.get(projectHandle);
    if (state === undefined) {
      throw new Error(`Unknown project handle ${projectHandle}`);
    }
    const fileName = readString(params, 'fileName') ?? '';
    const content = readString(params, 'content') ?? '';
    return transform(fileName, content, state);
  }
  if (request.method === 'closeProject') {
    projects.delete(readString(params, 'projectHandle') ?? '');
    return null;
  }
  return null;
}

const write = (message: unknown): void => {
  const body = JSON.stringify(message);
  process.stdout.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
};

let pending = Buffer.alloc(0);

const drain = (): void => {
  for (;;) {
    const headerEnd = pending.indexOf('\r\n\r\n');
    if (headerEnd === -1) {
      return;
    }
    const header = pending.subarray(0, headerEnd).toString('utf8');
    const lengthMatch = /Content-Length: (\d+)/i.exec(header);
    if (lengthMatch?.[1] === undefined) {
      return;
    }
    const bodyStart = headerEnd + 4;
    const bodyEnd = bodyStart + Number(lengthMatch[1]);
    if (pending.length < bodyEnd) {
      return;
    }
    const body = pending.subarray(bodyStart, bodyEnd).toString('utf8');
    pending = pending.subarray(bodyEnd);

    const request: JsonRpcRequest = JSON.parse(body);
    if (request.id === undefined) {
      continue; // a notification: nothing to answer
    }
    try {
      write({ jsonrpc: '2.0', id: request.id, result: handleRequest(request) });
    } catch (error) {
      write({
        jsonrpc: '2.0',
        id: request.id,
        error: {
          code: -32603,
          message: error instanceof Error ? error.message : String(error),
        },
      });
    }
  }
};

process.stdin.on('data', (chunk: Buffer) => {
  pending = Buffer.concat([pending, chunk]);
  drain();
});
process.stdin.resume();
