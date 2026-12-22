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
