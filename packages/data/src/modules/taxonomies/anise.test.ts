import { describe, expect, it } from 'vitest';
import { getTaxonomyNodeCounts } from '../ingredients';
import { getTaxonomy } from '../taxonomies';
import { childrenByParent, parentOf } from './helpers';

// The anise taxonomy: the EU aniseed spirit classes plus absinthe, hung off a
// new Anise root the four anise families previously lacked.
const anise = await getTaxonomy('anise');

describe('the anise taxonomy', () => {
  it('covers Anise, a root category of its own', () => {
    expect(anise.covers).toEqual(['Anise']);
  });

  it('hangs the anise styles flat under the Anise cover, absinthe blanche under absinthe', () => {
    expect(childrenByParent(anise)).toMatchInlineSnapshot(`
      {
        "Absinthe": [
          "Absinthe blanche",
        ],
        "Anise": [
          "Absinthe",
          "Pastis",
          "Ouzo",
          "Sambuca",
        ],
        "Pastis": [
          "Pastis de Marseille",
        ],
      }
    `);
  });

  it('keeps the authored order: absinthe, then pastis, ouzo and the sambuca liqueur', () => {
    expect(anise.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Absinthe",
        "Absinthe blanche",
        "Pastis",
        "Pastis de Marseille",
        "Ouzo",
        "Sambuca",
      ]
    `);
  });

  it('types Sambuca, the sweet one, as the only liqueur of the family', () => {
    expect(anise.nodes.find((node) => node.categoryType === 'liqueur')?.name).toBe(
      'Sambuca',
    );
  });

  it('leaves the caraway, dill and fennel drinks outside the taxonomy', () => {
    const names = anise.nodes.map((node) => node.name);

    expect(names).not.toContain('Aquavit');
    expect(names).not.toContain('Kümmel');
    expect(names).not.toContain('Fennel liqueur');
  });

  it('hangs the Marseille pastis standard under pastis', () => {
    expect(parentOf(anise, 'Pastis de Marseille')).toBe('Pastis');
    expect(parentOf(anise, 'Absinthe blanche')).toBe('Absinthe');
  });

  it('counts the ouzo bottles the Anise taxonomy now files under Ouzo', async () => {
    const counts = await getTaxonomyNodeCounts(anise);

    // Ouzo was empty until the shelf cleanup; the three bottles the catalog
    // bought carry it, and Absinthe and Pastis each count the bottles of
    // their child class as well.
    expect(counts.get('ouzo')).toBe(3);
    expect(counts.get('absinthe')).toBe(5);
    expect(counts.get('pastis')).toBe(4);
    expect(counts.get('sambuca')).toBe(1);
  });
});
