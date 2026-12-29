import { describe, expect, it } from 'vitest';
import { getCategory } from '../categories';
import { getTaxonomy } from '../taxonomies';
import { childrenByParent, parentOf, substitutable } from './helpers';

// The orange liqueur taxonomy: the orange peel liqueurs, hung off the Orange
// liqueur cover the family already had, with the dry curaçao split out of the
// curaçao class and no style or form flagged as non-substituting.
const orange = await getTaxonomy('orange-liqueur');

describe('the orange liqueur taxonomy', () => {
  it('covers Orange liqueur, the root the family already hangs from', () => {
    expect(orange.covers).toEqual(['Orange liqueur']);
  });

  it('keeps the authored order: triple sec, the curaçao and its two forms, the shrubb', () => {
    expect(orange.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Triple Sec",
        "Orange curaçao",
        "Dry curaçao",
        "Blue curaçao",
        "Orange shrubb",
      ]
    `);
  });

  it('hangs the dry and blue curaçao under Orange curaçao and the styles off the cover', () => {
    expect(childrenByParent(orange)).toMatchInlineSnapshot(`
      {
        "Orange curaçao": [
          "Dry curaçao",
          "Blue curaçao",
        ],
        "Orange liqueur": [
          "Triple Sec",
          "Orange curaçao",
          "Orange shrubb",
        ],
      }
    `);
  });

  it('splits the dry curaçao out of the curaçao class the way the trade names it', () => {
    expect(parentOf(orange, 'Dry curaçao')).toBe('Orange curaçao');
    expect(parentOf(orange, 'Blue curaçao')).toBe('Orange curaçao');
    expect(parentOf(orange, 'Triple Sec')).toBe('Orange liqueur');
    expect(parentOf(orange, 'Orange shrubb')).toBe('Orange liqueur');
  });

  it('leaves the family substitution-friendly: no style or form keeps the others out', async () => {
    expect(substitutable(orange, 'Triple Sec')).toBeUndefined();
    expect(substitutable(orange, 'Orange curaçao')).toBeUndefined();

    const cover = await getCategory('orange-liqueur');
    expect(cover.substitutable).toBeUndefined();
  });
});
