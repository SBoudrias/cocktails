import { describe, expect, it } from 'vitest';
import { getTaxonomyNodeCounts } from '../ingredients';
import { getTaxonomy } from '../taxonomies';
import { childrenByParent, parentOf, substitutable } from './helpers';

// The fortified shelf: the three appellations a bar keeps beside the
// aromatized wines and mistelles — one cover over classes from four different
// authorities, so each branch hangs off its own parent.
const shelf = await getTaxonomy('fortified-and-aromatized-wines');

describe('the fortified & aromatized wines taxonomy', () => {
  it('covers Fortified & aromatized wines, a root category of its own', () => {
    expect(shelf.covers).toEqual(['Fortified & aromatized wines']);
  });

  it('keeps the authored order: sherry, port, madeira, vermouth, quinquina, mistelle', () => {
    expect(shelf.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Sherry",
        "Dry sherry",
        "Sherry (Fino)",
        "Sherry (Manzanilla)",
        "Sherry (Amontillado)",
        "Sherry (Oloroso)",
        "Palo cortado",
        "Sweet sherry",
        "Pale cream",
        "Medium",
        "Sherry (cream)",
        "Naturally sweet sherry",
        "Pedro Ximénez",
        "Moscatel",
        "Port",
        "Ruby port",
        "Tawny port",
        "White port",
        "Madeira wine",
        "Vermouth",
        "Sweet vermouth",
        "Blanc vermouth",
        "Dry vermouth",
        "Amber vermouth",
        "Rosé vermouth",
        "Quinquina",
        "Mistelle",
        "Pineau des Charentes",
        "Pommeau",
      ]
    `);
  });

  it('hangs the three appellations, the aromatized wines and the mistelles off the cover', () => {
    expect(childrenByParent(shelf)).toMatchInlineSnapshot(`
      {
        "Dry sherry": [
          "Sherry (Fino)",
          "Sherry (Manzanilla)",
          "Sherry (Amontillado)",
          "Sherry (Oloroso)",
          "Palo cortado",
        ],
        "Fortified & aromatized wines": [
          "Sherry",
          "Port",
          "Madeira wine",
          "Vermouth",
          "Quinquina",
          "Mistelle",
        ],
        "Mistelle": [
          "Pineau des Charentes",
          "Pommeau",
        ],
        "Naturally sweet sherry": [
          "Pedro Ximénez",
          "Moscatel",
        ],
        "Port": [
          "Ruby port",
          "Tawny port",
          "White port",
        ],
        "Sherry": [
          "Dry sherry",
          "Sweet sherry",
          "Naturally sweet sherry",
        ],
        "Sweet sherry": [
          "Pale cream",
          "Medium",
          "Sherry (cream)",
        ],
        "Vermouth": [
          "Sweet vermouth",
          "Blanc vermouth",
          "Dry vermouth",
          "Amber vermouth",
          "Rosé vermouth",
        ],
      }
    `);
  });

  it('splits dry, sweet and naturally sweet sherry under Sherry', () => {
    expect(parentOf(shelf, 'Dry sherry')).toBe('Sherry');
    expect(parentOf(shelf, 'Sweet sherry')).toBe('Sherry');
    expect(parentOf(shelf, 'Naturally sweet sherry')).toBe('Sherry');
  });

  it('files the styles under their family, not under Sherry', () => {
    expect(parentOf(shelf, 'Sherry (Fino)')).toBe('Dry sherry');
    expect(parentOf(shelf, 'Sherry (Oloroso)')).toBe('Dry sherry');
    expect(parentOf(shelf, 'Palo cortado')).toBe('Dry sherry');
    expect(parentOf(shelf, 'Pale cream')).toBe('Sweet sherry');
    expect(parentOf(shelf, 'Medium')).toBe('Sweet sherry');
    expect(parentOf(shelf, 'Pedro Ximénez')).toBe('Naturally sweet sherry');
    expect(parentOf(shelf, 'Moscatel')).toBe('Naturally sweet sherry');
  });

  it('keeps the vermouth styles under Vermouth and the mistelles under Mistelle', () => {
    expect(parentOf(shelf, 'Sweet vermouth')).toBe('Vermouth');
    expect(parentOf(shelf, 'Rosé vermouth')).toBe('Vermouth');
    expect(parentOf(shelf, 'Pineau des Charentes')).toBe('Mistelle');
    expect(parentOf(shelf, 'Pommeau')).toBe('Mistelle');
  });

  it('leaves madeira one flat node, its styles in the bottle names', () => {
    expect(parentOf(shelf, 'Madeira wine')).toBe('Fortified & aromatized wines');
  });

  it('keeps the swaps that change the drink apart: Vermouth and Mistelle, not Sherry and Port', () => {
    expect(substitutable(shelf, 'Vermouth')).toBe(false);
    expect(substitutable(shelf, 'Mistelle')).toBe(false);
    expect(substitutable(shelf, 'Sherry')).toBeUndefined();
    expect(substitutable(shelf, 'Port')).toBeUndefined();
  });

  it('counts the bottles the fortified shelf re-files, each branch up to the cover', async () => {
    const counts = await getTaxonomyNodeCounts(shelf);

    // The bottle moves give the classes that were empty or mixed their own
    // bottles: the last of the bare Sherry bottles land in Pedro Ximénez,
    // Moscatel and Medium, and Alvear's pale cream leaves cream.
    expect(counts.get('pedro-ximenez')).toBe(5);
    expect(counts.get('moscatel')).toBe(1);
    expect(counts.get('medium')).toBe(1);
    expect(counts.get('pale-cream')).toBe(1);
    expect(counts.get('sherry-cream')).toBe(4);
    // The two classes the shelf left empty get a typical bottle each: a
    // Lustau palo cortado and a Lustau rosé vermouth.
    expect(counts.get('palo-cortado')).toBe(1);
    expect(counts.get('rose-vermouth')).toBe(1);
    // The meta-categories sum their subtree, each branch once.
    expect(counts.get('dry-sherry')).toBe(18);
    expect(counts.get('sherry')).toBe(30);
    expect(counts.get('port')).toBe(8);
    expect(counts.get('vermouth')).toBe(22);
    expect(counts.get('mistelle')).toBe(6);
  });
});
