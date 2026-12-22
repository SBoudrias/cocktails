import { describe, expect, it } from 'vitest';
import { renderSchemaTypes } from './schema-type.ts';
import type { SchemaObject, SchemaRegistry } from './schema-type.ts';

describe('renderSchemaTypes', () => {
  it('renders required and optional properties, enums and consts', () => {
    const schema: SchemaObject = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        kind: { enum: ['cocktail', 'mocktail'] },
        note: { const: 'stirred' },
      },
      required: ['name'],
    };

    expect(renderSchemaTypes(schema, 'Thing', new Map())).toMatchInlineSnapshot(`
      "export type Thing = {
        name: string;
        kind?: "cocktail" | "mocktail";
        note?: "stirred";
      };"
    `);
  });

  it('names a $ref target after the schema title and renders arrays', () => {
    const registry: SchemaRegistry = new Map([
      [
        'quantity.schema.json',
        {
          title: 'Quantity',
          type: 'object',
          properties: { amount: { type: 'number' } },
          required: ['amount'],
        },
      ],
    ]);
    const schema: SchemaObject = {
      type: 'object',
      properties: {
        quantity: { $ref: './quantity.schema.json' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['quantity'],
    };

    expect(renderSchemaTypes(schema, 'Ingredient', registry)).toMatchInlineSnapshot(`
      "type Quantity = {
        amount: number;
      };
      export type Ingredient = {
        quantity: Quantity;
        tags?: Array<string>;
      };"
    `);
  });
});

describe('renderSchemaTypes on the keywords the data schemas use', () => {
  it('unions oneOf and anyOf members once each', () => {
    const schema: SchemaObject = {
      oneOf: [{ const: 'stirred' }, { const: 'shaken' }, { const: 'stirred' }],
      anyOf: [{ type: 'null' }],
    };

    expect(renderSchemaTypes(schema, 'Preparation', new Map())).toMatchInlineSnapshot(
      `"export type Preparation = "stirred" | "shaken";"`,
    );
  });

  it('renders a type array as a union of each type', () => {
    const schema: SchemaObject = { type: ['string', 'null'] };

    expect(renderSchemaTypes(schema, 'Note', new Map())).toMatchInlineSnapshot(
      `"export type Note = string | null;"`,
    );
  });

  it('leaves an object with no properties open', () => {
    const schema: SchemaObject = { type: 'object', properties: {} };

    expect(renderSchemaTypes(schema, 'Empty', new Map())).toMatchInlineSnapshot(
      `"export type Empty = Record<string, unknown>;"`,
    );
  });

  it('quotes a property name that is not an identifier', () => {
    const schema: SchemaObject = {
      type: 'object',
      properties: { 'served on': { type: 'string' }, '2nd': { type: 'number' } },
    };

    expect(renderSchemaTypes(schema, 'Odd', new Map())).toMatchInlineSnapshot(`
      "export type Odd = {
        "served on"?: string;
        "2nd"?: number;
      };"
    `);
  });

  it('names the type a $ref fragment points at', () => {
    const registry: SchemaRegistry = new Map([
      [
        'recipe.schema.json',
        {
          title: 'Recipe',
          type: 'object',
          properties: {
            ingredients: { type: 'array', items: { type: 'object' } },
          },
        },
      ],
    ]);
    const schema: SchemaObject = {
      type: 'object',
      properties: {
        ingredients: { $ref: './recipe.schema.json#/properties/ingredients' },
      },
    };

    expect(renderSchemaTypes(schema, 'Version', registry)).toMatchInlineSnapshot(`
      "type RecipeIngredients = Array<Record<string, unknown>>;
      export type Version = {
        ingredients?: RecipeIngredients;
      };"
    `);
  });

  it('renders a schema that $refs itself as a recursive type', () => {
    const node: SchemaObject = {
      title: 'Node',
      type: 'object',
      properties: { child: { $ref: './node.schema.json' } },
      required: ['child'],
    };
    const registry: SchemaRegistry = new Map([['node.schema.json', node]]);

    expect(renderSchemaTypes(node, 'Node', registry)).toMatchInlineSnapshot(`
      "export type Node = {
        child: Node;
      };"
    `);
  });

  it('throws on a $ref it cannot resolve instead of typing it unknown', () => {
    const schema: SchemaObject = {
      type: 'object',
      properties: { missing: { $ref: './nope.schema.json' } },
    };

    expect(() => renderSchemaTypes(schema, 'Broken', new Map())).toThrow(
      'Unresolved $ref: ./nope.schema.json',
    );
  });
});
