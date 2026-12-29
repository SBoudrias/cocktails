import { describe, expect, it } from 'vitest';
import { getTaxonomy } from '../taxonomies';
import { childrenByParent, parentOf, substitutable } from './helpers';

// The brandy taxonomy: the grape spine, its own family for the grape marc,
// and the fruit and botanical eau-de-vie hung off the Brandy cover.
const brandy = await getTaxonomy('brandy');

describe('the brandy taxonomy', () => {
  it('covers Brandy, a root category of its own', () => {
    expect(brandy.covers).toEqual(['Brandy']);
  });

  it('keeps the authored order: the grape spine first, then the fruit branch', () => {
    expect(brandy.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Grape brandy",
        "Aged grape brandy",
        "Cognac",
        "Armagnac",
        "Spanish brandy",
        "Brandy (grapes)",
        "Unaged grape brandy",
        "Pisco",
        "Peruvian pisco",
        "Chilean pisco",
        "Aged pisco",
        "Blanche Armagnac",
        "Grape marc brandy",
        "Grappa",
        "Fruit brandy",
        "Apple brandy",
        "Calvados",
        "Applejack",
        "Pear brandy",
        "Plum brandy",
        "Cherry brandy",
        "Raspberry brandy",
        "Apricot brandy",
        "Peach brandy",
        "Mango brandy",
        "Guava brandy",
        "Botanical brandy",
        "Basil eau-de-vie",
        "Douglas fir eau-de-vie",
        "Carrot eau-de-vie",
        "Hazelnut eau-de-vie",
        "Shiso eau-de-vie",
        "Tomato brandy",
      ]
    `);
  });

  it('hangs the grape, marc, fruit and botanical classes off the Brandy cover', () => {
    expect(childrenByParent(brandy)).toMatchInlineSnapshot(`
      {
        "Aged grape brandy": [
          "Cognac",
          "Armagnac",
          "Spanish brandy",
          "Brandy (grapes)",
        ],
        "Apple brandy": [
          "Calvados",
          "Applejack",
        ],
        "Botanical brandy": [
          "Basil eau-de-vie",
          "Douglas fir eau-de-vie",
          "Carrot eau-de-vie",
          "Hazelnut eau-de-vie",
          "Shiso eau-de-vie",
          "Tomato brandy",
        ],
        "Brandy": [
          "Grape brandy",
          "Grape marc brandy",
          "Fruit brandy",
          "Botanical brandy",
        ],
        "Fruit brandy": [
          "Apple brandy",
          "Pear brandy",
          "Plum brandy",
          "Cherry brandy",
          "Raspberry brandy",
          "Apricot brandy",
          "Peach brandy",
          "Mango brandy",
          "Guava brandy",
        ],
        "Grape brandy": [
          "Aged grape brandy",
          "Unaged grape brandy",
        ],
        "Grape marc brandy": [
          "Grappa",
        ],
        "Pisco": [
          "Peruvian pisco",
          "Chilean pisco",
          "Aged pisco",
        ],
        "Unaged grape brandy": [
          "Pisco",
          "Blanche Armagnac",
        ],
      }
    `);
  });

  it('keeps the aged and unaged grape brandies apart and the marc in its own family', () => {
    expect(parentOf(brandy, 'Unaged grape brandy')).toBe('Grape brandy');
    expect(parentOf(brandy, 'Grappa')).toBe('Grape marc brandy');
    expect(parentOf(brandy, 'Applejack')).toBe('Apple brandy');
    expect(parentOf(brandy, 'Tomato brandy')).toBe('Botanical brandy');
  });

  it('carries the pisco country splits as nodes under Pisco', () => {
    expect(parentOf(brandy, 'Peruvian pisco')).toBe('Pisco');
    expect(parentOf(brandy, 'Chilean pisco')).toBe('Pisco');
    expect(parentOf(brandy, 'Aged pisco')).toBe('Pisco');
  });

  it('marks the branches that do not substitute for each other', () => {
    expect(substitutable(brandy, 'Grape brandy')).toBe(false);
    expect(substitutable(brandy, 'Fruit brandy')).toBe(false);
    expect(substitutable(brandy, 'Botanical brandy')).toBe(false);
    expect(substitutable(brandy, 'Apple brandy')).toBeUndefined();
  });
});
