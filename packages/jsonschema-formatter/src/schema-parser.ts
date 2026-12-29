/**
 * Schema parsing utilities for extracting key ordering from JSON Schema files.
 */

import type { JSONSchema7, JSONSchema7Definition } from 'json-schema';

export interface SchemaInfo {
  /** Keys in their schema-defined order */
  keys: string[];
  /** Property name to referenced schema $ref (full ref string including JSON pointer) */
  refs: Map<string, string>;
  /** Array property name to its item schema info */
  arrayItems: Map<string, SchemaInfo>;
  /** For discriminated unions: discriminator property name */
  discriminator?: string;
  /** For discriminated unions: variant value -> SchemaInfo */
  variants?: Map<string, SchemaInfo>;
}

/** A schema file's ref resolver: ref string -> the schema it names. */
type ResolveRef = (ref: string) => JSONSchema7 | undefined;

/**
 * The SchemaInfo a parse is filling in, plus the resolver used to follow
 * in-document refs. Threaded through the property walk instead of passing
 * each map as its own positional argument.
 */
interface ParseContext {
  refs: Map<string, string>;
  arrayItems: Map<string, SchemaInfo>;
  resolveRef?: ResolveRef;
}

export function isSchema(def: unknown): def is JSONSchema7 {
  return typeof def === 'object' && def !== null && !Array.isArray(def);
}

export interface RefInfo {
  basename: string;
  pointer?: string;
}

export function parseRefString(ref: string): RefInfo {
  // Handle both "./quantity.schema.json" and "./recipe.schema.json#/properties/ingredients"
  const [path, fragment] = ref.split('#');
  const basename = (path ?? ref).split('/').pop() ?? path ?? ref;
  return { basename, pointer: fragment };
}

/**
 * Extract the discriminator property from a union schema.
 * Looks for a property with a `const` value in ALL variants.
 * Only returns a discriminator if every variant has a const value for the same property.
 */
function findDiscriminator(variants: JSONSchema7[]): string | undefined {
  if (variants.length === 0) return undefined;

  // Find properties that have `const` values in the first variant
  const firstVariant = variants[0];
  if (!firstVariant?.properties) return undefined;

  for (const [key, propDef] of Object.entries(firstVariant.properties)) {
    if (!isSchema(propDef) || propDef.const === undefined) continue;

    // Check if ALL variants have a const value for this property
    const allHaveConst = variants.every((variant) => {
      const prop = variant.properties?.[key];
      return isSchema(prop) && prop.const !== undefined;
    });

    if (allHaveConst) {
      return key;
    }
  }
  return undefined;
}

/**
 * Parse each variant of a discriminated union, keyed by the value its
 * discriminator property is pinned to. Variants that pin no string value are
 * left out.
 */
function parseDiscriminatedVariants(
  variants: JSONSchema7[],
  discriminator: string,
  resolveRef?: ResolveRef,
): Map<string, SchemaInfo> {
  const parsed = new Map<string, SchemaInfo>();
  for (const variant of variants) {
    const discProp = variant.properties?.[discriminator];
    if (isSchema(discProp) && typeof discProp.const === 'string') {
      parsed.set(discProp.const, parseSchema(variant, resolveRef));
    }
  }
  return parsed;
}

/**
 * The SchemaInfo of a discriminated union: the union's own keys, with a
 * variant table the formatter selects from by discriminator value.
 */
function discriminatedUnionInfo(
  schema: JSONSchema7,
  variants: JSONSchema7[],
  discriminator: string,
  resolveRef?: ResolveRef,
): SchemaInfo {
  return {
    keys: extractKeysFromSchema(schema),
    refs: new Map(),
    arrayItems: new Map(),
    discriminator,
    variants: parseDiscriminatedVariants(variants, discriminator, resolveRef),
  };
}

/**
 * Extract keys from a schema, handling oneOf/anyOf by merging keys.
 */
function extractKeysFromSchema(schema: JSONSchema7): string[] {
  if (schema.properties) {
    return Object.keys(schema.properties);
  }
  // For oneOf/anyOf, merge all property keys preserving order
  const unionVariants = schema.oneOf ?? schema.anyOf ?? [];
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const variant of unionVariants) {
    if (isSchema(variant)) {
      for (const key of extractKeysFromSchema(variant)) {
        if (!seen.has(key)) {
          seen.add(key);
          keys.push(key);
        }
      }
    }
  }
  return keys;
}

/** The first `$ref` among a union's variants, if any. */
function firstVariantRef(union: JSONSchema7Definition[] | undefined): string | undefined {
  for (const variant of union ?? []) {
    if (isSchema(variant) && variant.$ref) {
      return variant.$ref;
    }
  }
  return undefined;
}

/**
 * Record where an array property's item ordering comes from: `key` gets an
 * item SchemaInfo, or `key[]` the ref of another schema file to resolve when
 * that property is formatted.
 */
function processArrayItems(
  key: string,
  items: JSONSchema7Definition | JSONSchema7Definition[],
  context: ParseContext,
): void {
  if (!isSchema(items)) return;

  const unionVariants = (items.anyOf ?? items.oneOf)?.filter(isSchema);
  if (unionVariants) {
    const discriminator = findDiscriminator(unionVariants);
    context.arrayItems.set(
      key,
      discriminator
        ? discriminatedUnionInfo(items, unionVariants, discriminator, context.resolveRef)
        : parseSchema(items, context.resolveRef),
    );
    return;
  }

  if (items.$ref) {
    // Items pointing at a definition of the same schema (`#/$defs/ref`)
    // parse like an inline item schema; a ref to another schema file
    // is stored whole and resolved by name when formatting.
    const inDocument = items.$ref.startsWith('#')
      ? context.resolveRef?.(items.$ref)
      : undefined;
    if (inDocument) {
      context.arrayItems.set(key, parseSchema(inDocument, context.resolveRef));
    } else {
      context.refs.set(`${key}[]`, items.$ref);
    }
    return;
  }

  context.arrayItems.set(key, parseSchema(items, context.resolveRef));
}

function processProperties(
  properties: Record<string, JSONSchema7Definition>,
  context: ParseContext,
): void {
  for (const [key, propDef] of Object.entries(properties)) {
    if (!isSchema(propDef)) continue;

    // Handle $ref - store the full ref string
    if (propDef.$ref) {
      context.refs.set(key, propDef.$ref);
    }

    // Handle array items
    if (propDef.type === 'array' && propDef.items) {
      processArrayItems(key, propDef.items, context);
    }

    // Handle oneOf/anyOf in property (like technique can be single or array)
    const propRef = firstVariantRef(propDef.oneOf ?? propDef.anyOf);
    if (propRef) {
      context.refs.set(key, propRef);
    }
  }
}

/**
 * Parse a schema and extract structural information for formatting.
 */
export function parseSchema(schema: JSONSchema7, resolveRef?: ResolveRef): SchemaInfo {
  // A union with no properties of its own is either a discriminated union
  // (variants keyed by their discriminator value) or a plain one whose
  // properties are walked across every variant.
  const unionVariants = (schema.oneOf ?? schema.anyOf)?.filter(isSchema);
  if (unionVariants && !schema.properties) {
    const discriminator = findDiscriminator(unionVariants);
    if (discriminator) {
      return discriminatedUnionInfo(schema, unionVariants, discriminator, resolveRef);
    }
  }

  const context: ParseContext = { refs: new Map(), arrayItems: new Map(), resolveRef };

  if (schema.properties) {
    processProperties(schema.properties, context);
  } else {
    // Non-discriminated union - merge refs and arrayItems from all variants
    for (const variant of unionVariants ?? []) {
      if (variant.properties) {
        processProperties(variant.properties, context);
      }
    }
  }

  return {
    keys: extractKeysFromSchema(schema),
    refs: context.refs,
    arrayItems: context.arrayItems,
  };
}
