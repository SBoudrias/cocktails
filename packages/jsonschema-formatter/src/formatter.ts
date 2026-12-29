/**
 * JSON Schema-based formatter that sorts object keys according to schema-defined order.
 */

import type { JSONSchema7 } from 'json-schema';
import {
  isSchema,
  parseRefString,
  parseSchema,
  type SchemaInfo,
} from './schema-parser.ts';

export interface SchemaFormatter {
  /**
   * Register a schema. Uses $id for identification.
   */
  addSchema(schema: JSONSchema7): void;

  /**
   * Format data by sorting keys according to registered schemas.
   * Context is inferred from the $schema property at root level.
   */
  format(data: unknown): unknown;
}

/** One formatter's registered schemas, keyed by $id basename. */
interface FormatterContext {
  /** Map schema basename (e.g., "recipe.schema.json") to parsed info */
  schemas: Map<string, SchemaInfo>;
  /** Raw schemas for $ref resolution */
  rawSchemas: Map<string, JSONSchema7>;
}

function getBasename(path: string): string {
  return path.split('/').pop() ?? path;
}

function resolvePointer(schema: JSONSchema7, pointer: string): JSONSchema7 | undefined {
  // Parse JSON pointer like "/properties/ingredients"
  const parts = pointer.split('/').filter(Boolean);
  let current: unknown = schema;

  for (const part of parts) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }

  if (current !== null && typeof current === 'object' && !Array.isArray(current)) {
    return current;
  }

  return undefined;
}

function resolveRef(context: FormatterContext, ref: string): JSONSchema7 | undefined {
  const { basename, pointer } = parseRefString(ref);
  const schema = context.rawSchemas.get(basename);
  if (!schema) return undefined;

  // If there's a JSON pointer, navigate to that part of the schema
  if (pointer) {
    return resolvePointer(schema, pointer);
  }

  return schema;
}

/**
 * Resolve a ref against the schema that declares it: a `#/...` pointer
 * names a definition inside that schema (`#/$defs/ref`), anything else a
 * registered schema file.
 */
function resolveRefFrom(
  context: FormatterContext,
  owner: JSONSchema7,
  ref: string,
): JSONSchema7 | undefined {
  return ref.startsWith('#')
    ? resolvePointer(owner, ref.slice(1))
    : resolveRef(context, ref);
}

/** The parsed info of a ref, resolved through the registered schemas. */
function resolveRefToSchemaInfo(
  context: FormatterContext,
  ref: string | undefined,
): SchemaInfo | undefined {
  if (!ref) return undefined;

  const { basename, pointer } = parseRefString(ref);
  // If no pointer, use the cached parsed schema
  if (!pointer) {
    return context.schemas.get(basename);
  }
  // If there's a pointer, resolve the sub-schema and parse it
  const resolvedSchema = resolveRef(context, ref);
  if (!resolvedSchema) return undefined;

  const resolve = (nestedRef: string) => resolveRef(context, nestedRef);
  // If the resolved schema is an array type, parse its items schema instead
  if (resolvedSchema.type === 'array' && isSchema(resolvedSchema.items)) {
    return parseSchema(resolvedSchema.items, resolve);
  }
  return parseSchema(resolvedSchema, resolve);
}

/**
 * The schema info that orders an object's keys: the one it inherits from its
 * parent, or else the schema named by its `$schema` property, narrowed to the
 * variant a discriminated union picks for this object.
 */
function schemaInfoFor(
  context: FormatterContext,
  record: Record<string, unknown>,
  inherited: SchemaInfo | undefined,
): SchemaInfo | undefined {
  const schemaInfo =
    inherited ??
    (typeof record.$schema === 'string'
      ? context.schemas.get(getBasename(record.$schema))
      : undefined);

  const discriminator = schemaInfo?.discriminator;
  const variants = schemaInfo?.variants;
  if (!schemaInfo || !discriminator || !variants) return schemaInfo;

  const discriminatorValue = record[discriminator];
  if (typeof discriminatorValue !== 'string') return schemaInfo;

  return variants.get(discriminatorValue) ?? schemaInfo;
}

function formatProperty(
  context: FormatterContext,
  value: unknown,
  key: string,
  parentSchemaInfo: SchemaInfo | undefined,
): unknown {
  if (!parentSchemaInfo) {
    return formatValue(context, value, undefined);
  }

  // A property that references another schema takes that schema's ordering
  const refSchemaInfo = resolveRefToSchemaInfo(context, parentSchemaInfo.refs.get(key));
  if (refSchemaInfo) {
    return formatValue(context, value, refSchemaInfo);
  }

  // A property holding an array is formatted with its item schema, either
  // inline (`arrayItems`) or through another schema file (`key[]`)
  if (Array.isArray(value)) {
    const itemSchemaInfo =
      parentSchemaInfo.arrayItems.get(key) ??
      resolveRefToSchemaInfo(context, parentSchemaInfo.refs.get(`${key}[]`));
    if (itemSchemaInfo) {
      return value.map((item) => formatValue(context, item, itemSchemaInfo));
    }
  }

  return formatValue(context, value, undefined);
}

function formatValue(
  context: FormatterContext,
  value: unknown,
  schemaInfo: SchemaInfo | undefined,
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => formatValue(context, item, schemaInfo));
  }

  if (value === null || typeof value !== 'object') {
    return value;
  }

  const record = value as Record<string, unknown>;
  const effectiveSchemaInfo = schemaInfoFor(context, record, schemaInfo);
  const keyOrder = effectiveSchemaInfo?.keys ?? [];
  const sorted: Record<string, unknown> = {};

  // Add keys in schema-defined order
  for (const key of keyOrder) {
    if (key in record) {
      sorted[key] = formatProperty(context, record[key], key, effectiveSchemaInfo);
    }
  }

  // Add remaining keys alphabetically
  for (const key of Object.keys(record).toSorted()) {
    if (!(key in sorted)) {
      sorted[key] = formatProperty(context, record[key], key, effectiveSchemaInfo);
    }
  }

  return sorted;
}

/**
 * Creates a schema formatter that auto-infers key ordering from registered schemas.
 */
export function createSchemaFormatter(): SchemaFormatter {
  const context: FormatterContext = { schemas: new Map(), rawSchemas: new Map() };

  // The formatter owns the maps it registers into: `addSchema` fills them in
  // the factory's scope instead of writing through a context parameter.
  function addSchema(schema: JSONSchema7): void {
    const id = schema.$id;
    if (!id) {
      throw new Error('Schema must have an $id property');
    }
    const basename = getBasename(id);
    context.rawSchemas.set(basename, schema);
    context.schemas.set(
      basename,
      parseSchema(schema, (ref) => resolveRefFrom(context, schema, ref)),
    );
  }

  return {
    addSchema,
    format: (data) => formatValue(context, data, undefined),
  };
}
