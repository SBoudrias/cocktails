/**
 * Turns the recipe JSON Schema into the TypeScript type the mapper's virtual
 * module declares its value with — the "typed virtual module" half of what a
 * content mapper buys.
 *
 * It covers the keywords `packages/data/schemas/recipe.schema.json` (and the
 * schemas it $refs) actually use. Everything describing a value's shape is
 * rendered; the keywords TypeScript has no syntax for (`uniqueItems`,
 * `minItems`, `minimum`, the `allOf` conditionals) are left to Ajv diagnostics.
 */

import { match, P } from 'ts-pattern';

export type SchemaObject = {
  $ref?: string;
  title?: string;
  type?: string | string[];
  properties?: Record<string, SchemaObject>;
  required?: string[];
  items?: SchemaObject;
  enum?: unknown[];
  const?: unknown;
  oneOf?: SchemaObject[];
  anyOf?: SchemaObject[];
};

export type SchemaRegistry = Map<string, SchemaObject>;

export type TypeEmitter = {
  registry: SchemaRegistry;
  declarations: Map<string, string>;
  inProgress: Set<string>;
};

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

const pascal = (text: string): string =>
  text
    .split(/[^A-Za-z0-9]+/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');

const renderLiteral = (value: unknown): string => JSON.stringify(value) ?? 'never';

const renderKey = (key: string): string =>
  IDENTIFIER.test(key) ? key : JSON.stringify(key);

const typeNameOf = (fileName: string, schema: SchemaObject): string => {
  const title = schema.title;
  if (typeof title === 'string' && title.length > 0) {
    return pascal(title);
  }
  return pascal(fileName.replace(/\.schema\.json$/, '').replace(/\.json$/, ''));
};

const renderProperties = (schema: SchemaObject, emitter: TypeEmitter): string => {
  const entries = Object.entries(schema.properties ?? {});
  if (entries.length === 0) {
    return 'Record<string, unknown>';
  }
  const required = new Set(schema.required ?? []);
  const members = entries.map(([name, property]) => {
    const optional = required.has(name) ? '' : '?';
    return `  ${renderKey(name)}${optional}: ${renderType(property, emitter)};`;
  });
  return `{\n${members.join('\n')}\n}`;
};

const renderRef = (ref: string, emitter: TypeEmitter): string => {
  const fileName = ref.replace(/^\.\//, '');
  const target = emitter.registry.get(fileName);
  if (target === undefined) {
    return 'unknown';
  }
  const name = typeNameOf(fileName, target);
  if (!emitter.declarations.has(name) && !emitter.inProgress.has(name)) {
    emitter.inProgress.add(name);
    const body = renderType(target, emitter);
    emitter.inProgress.delete(name);
    emitter.declarations.set(name, body);
  }
  return name;
};

const renderUnion = (members: SchemaObject[], emitter: TypeEmitter): string => {
  const rendered = [...new Set(members.map((member) => renderType(member, emitter)))];
  return rendered.length === 0 ? 'never' : rendered.join(' | ');
};

const renderPrimitive = (type: string): string =>
  match(type)
    .with('string', () => 'string')
    .with('number', () => 'number')
    .with('integer', () => 'number')
    .with('boolean', () => 'boolean')
    .with('null', () => 'null')
    .otherwise(() => 'unknown');

const renderByType = (type: string, schema: SchemaObject, emitter: TypeEmitter): string =>
  match(type)
    .with('object', () => renderProperties(schema, emitter))
    .with('array', () => {
      const items = schema.items;
      return items === undefined ? 'unknown[]' : `Array<${renderType(items, emitter)}>`;
    })
    .otherwise(() => renderPrimitive(type));

export function renderType(schema: SchemaObject, emitter: TypeEmitter): string {
  if (schema.$ref !== undefined) {
    return renderRef(schema.$ref, emitter);
  }
  if (schema.const !== undefined) {
    return renderLiteral(schema.const);
  }
  if (Array.isArray(schema.enum)) {
    return schema.enum.length === 0
      ? 'never'
      : schema.enum.map(renderLiteral).join(' | ');
  }
  if (schema.oneOf !== undefined || schema.anyOf !== undefined) {
    return renderUnion(schema.oneOf ?? schema.anyOf ?? [], emitter);
  }
  const types = match(schema.type)
    .with(P.string, (type) => [type])
    .with(P.array(P.string), (list) => list)
    .otherwise(() => []);
  if (types.length === 0) {
    return schema.properties === undefined
      ? 'unknown'
      : renderProperties(schema, emitter);
  }
  return [...new Set(types.map((type) => renderByType(type, schema, emitter)))].join(
    ' | ',
  );
}

/**
 * Renders the root type and every named schema it references, as a block of
 * type aliases ready to prepend to a virtual module.
 */
export function renderSchemaTypes(
  rootSchema: SchemaObject,
  rootName: string,
  registry: SchemaRegistry,
): string {
  const emitter: TypeEmitter = {
    registry,
    declarations: new Map(),
    inProgress: new Set(),
  };
  const rootBody = renderType(rootSchema, emitter);
  const lines = [...emitter.declarations].map(
    ([name, body]) => `type ${name} = ${body};`,
  );
  lines.push(`export type ${rootName} = ${rootBody};`);
  return lines.join('\n');
}
