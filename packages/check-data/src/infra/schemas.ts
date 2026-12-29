import fs from 'node:fs/promises';
import path from 'node:path';
import {
  createSchemaFormatter,
  type SchemaFormatter,
} from '@cocktails/jsonschema-formatter';
import Ajv from 'ajv/dist/2020.js';
import { logger } from '../cli-util.ts';
import { PACKAGE_ROOT } from './paths.ts';

/**
 * The schema registry of a run: ajv validates data files against the schemas,
 * the formatter puts their keys back in schema order. Both are fed the same
 * schema files, once, before any check runs.
 */
interface SchemaRegistry {
  ajv: Ajv;
  formatter: SchemaFormatter;
}

let registry: SchemaRegistry | undefined;

function loadedRegistry(): SchemaRegistry {
  if (!registry) {
    throw new Error('schemas not initialised: call initSchemas() first');
  }
  return registry;
}

/** Loads every schema of packages/data into ajv and the key-order formatter. */
export async function initSchemas(): Promise<void> {
  logger.header('📝 Registering schemas');
  const ajv = new Ajv();
  const formatter = createSchemaFormatter();
  const schemaFiles = await Array.fromAsync(
    fs.glob(path.join(PACKAGE_ROOT, 'schemas/*.schema.json')),
  );
  const loadedSchemas = await Promise.all(
    schemaFiles.map(async (schemaFile) => ({
      schemaId: path.basename(schemaFile),
      schema: JSON.parse(await fs.readFile(schemaFile, 'utf8')),
    })),
  );
  for (const { schemaId, schema } of loadedSchemas) {
    logger.item(schemaId);
    ajv.addSchema(schema, schemaId);
    formatter.addSchema(schema);
  }
  registry = { ajv, formatter };
  logger.footer('Done!');
}

export function getAjv(): Ajv {
  return loadedRegistry().ajv;
}

export function getFormatter(): SchemaFormatter {
  return loadedRegistry().formatter;
}
