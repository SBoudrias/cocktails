import { describe, expect, it } from 'vitest';
import { getTaxonomy } from '../taxonomies';
import { childrenByParent, parentOf } from './helpers';

// The amaro taxonomy: a tasting shelf, not a standard. Six flavour families
// over the amari plus the Italian bitter apéritifs, the two covers kept apart
// because a fernet is no stand-in for an alpine.
const amaro = await getTaxonomy('amaro');

describe('the amaro taxonomy', () => {
  it('covers Amaro and Bitter apéritif, the two shelf covers', () => {
    expect(amaro.covers).toEqual(['Amaro', 'Bitter apéritif']);
  });

  it('hangs the six amaro families under Amaro and the apéritifs under Bitter apéritif', () => {
    expect(childrenByParent(amaro)).toMatchInlineSnapshot(`
      {
        "Amaro": [
          "Amaro (bittersweet)",
          "Amaro (alpine)",
          "Amaro (carciofo and rabarbaro)",
          "Amaro (vino amaro)",
          "Amaro (Fernet)",
          "Amaro (citrus and spice)",
        ],
        "Bitter apéritif": [
          "Italian bitter apéritif",
        ],
      }
    `);
  });

  it('keeps the shelf in flavour order, the sweet families before the bracing ones', () => {
    expect(amaro.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Amaro (bittersweet)",
        "Amaro (alpine)",
        "Amaro (carciofo and rabarbaro)",
        "Amaro (vino amaro)",
        "Amaro (Fernet)",
        "Amaro (citrus and spice)",
        "Italian bitter apéritif",
      ]
    `);
  });

  it('hangs every node off one of its two covers', () => {
    expect(parentOf(amaro, 'Amaro (Fernet)')).toBe('Amaro');
    expect(parentOf(amaro, 'Amaro (vino amaro)')).toBe('Amaro');
    expect(parentOf(amaro, 'Italian bitter apéritif')).toBe('Bitter apéritif');
  });

  it('leaves the families free to substitute within themselves, never across', () => {
    // The flag sits on the Amaro cover category file, not on a node: the
    // families are the flavour islands its children must not swap between.
    for (const node of amaro.nodes) {
      expect(node.substitutable, node.name).toBeUndefined();
    }
  });

  it('leaves the bottles who fit no family outside the tree', () => {
    const names = amaro.nodes.map((node) => node.name);

    expect(names).not.toContain('Amaro');
    expect(names).not.toContain('Pineapple amaro');
    expect(names).not.toContain('Strega');
    expect(names).not.toContain('Jägermeister');
  });
});
