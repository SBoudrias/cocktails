/**
 * Turns a JSON Schema into the TypeScript type the mapper's virtual module
 * declares its value with — the "typed virtual module" half of what a content
 * mapper buys.
 *
 * It covers the keywords the schemas in `packages/data/schemas/` use.
 * Everything describing a value's shape is rendered; the keywords TypeScript
 * has no syntax for (`uniqueItems`, `minItems`, `minimum`, the `allOf`
 * conditionals) are left to Ajv diagnostics. A `$ref` the renderer cannot
 * resolve throws, so a schema it does not understand fails the mapper loudly
 * instead of typing the field as `unknown`.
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

type TypeEmitter = {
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

export const typeNameOf = (fileName: string, schema: SchemaObject): string => {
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

const isSchemaObject = (value: unknown): value is SchemaObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** One step of a JSON pointer (RFC 6901) inside a schema document. */
const childOf = (node: unknown, segment: string): unknown => {
  if (Array.isArray(node)) {
    const index = Number(segment);
    return Number.isInteger(index) ? node[index] : undefined;
  }
  if (typeof node === 'object' && node !== null) {
    return Object.fromEntries(Object.entries(node))[segment];
  }
  return undefined;
};

/** The schema a `#/properties/x` fragment points at, or a thrown error. */
const resolveFragment = (
  root: SchemaObject,
  fragment: string,
  ref: string,
): SchemaObject => {
  let node: unknown = root;
  for (const segment of fragment.split('/')) {
    if (segment.length === 0) {
      continue;
    }
    node = childOf(node, segment.replaceAll('~1', '/').replaceAll('~0', '~'));
  }
  if (!isSchemaObject(node)) {
    throw new Error(`Unresolved $ref: ${ref}`);
  }
  return node;
};

const renderRef = (ref: string, emitter: TypeEmitter): string => {
  const [fileRef = '', fragment] = ref.split('#');
  const fileName = fileRef.replace(/^\.\//, '');
  const target = emitter.registry.get(fileName);
  if (fileName.length === 0 || target === undefined) {
    throw new Error(`Unresolved $ref: ${ref}`);
  }
  const rootName = typeNameOf(fileName, target);
  const schema =
    fragment === undefined || fragment.length === 0
      ? target
      : resolveFragment(target, fragment, ref);
  const lastSegment = fragment?.split('/').findLast((part) => part.length > 0);
  const name = lastSegment === undefined ? rootName : `${rootName}${pascal(lastSegment)}`;
  if (!emitter.declarations.has(name) && !emitter.inProgress.has(name)) {
    emitter.inProgress.add(name);
    const body = renderType(schema, emitter);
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

function renderType(schema: SchemaObject, emitter: TypeEmitter): string {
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
    // The root alias exists already: a `$ref` back to it becomes a recursive
    // reference instead of a second declaration of the same name.
    inProgress: new Set([rootName]),
  };
  const rootBody = renderType(rootSchema, emitter);
  const lines = [...emitter.declarations].map(
    ([name, body]) => `type ${name} = ${body};`,
  );
  lines.push(`export type ${rootName} = ${rootBody};`);
  return lines.join('\n');
}
