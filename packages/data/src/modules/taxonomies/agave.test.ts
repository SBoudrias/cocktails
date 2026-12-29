import { describe, expect, it } from 'vitest';
import { getTaxonomy } from '../taxonomies';
import { parentOf } from './helpers';

// The agave taxonomy: one file covering two spirits, tequila from
// NOM-006-SCFI-2012 and mezcal from NOM-070-SCFI-2016, each hanging off its
// own cover.
const agave = await getTaxonomy('agave');

describe('the agave taxonomy', () => {
  const nodesOf = (cover: string) => {
    const nodes = agave.nodes.filter((node) => node.parents?.[0] === cover);
    return nodes.map((node) => node.name).toSorted();
  };

  it('covers Tequila and Mezcal, both of which stay root categories', () => {
    expect(agave.covers).toEqual(['Tequila', 'Mezcal']);
  });

  it('hangs the tequila classes off the Tequila cover', () => {
    expect(nodesOf('Tequila')).toMatchInlineSnapshot(`
      [
        "Tequila (blanco)",
        "Tequila añejo",
        "Tequila extra añejo",
        "Tequila joven (oro)",
        "Tequila reposado",
      ]
    `);
  });

  it('hangs the mezcal classes off the Mezcal cover', () => {
    expect(nodesOf('Mezcal')).toMatchInlineSnapshot(`
      [
        "Mezcal abocado",
        "Mezcal ancestral",
        "Mezcal artesanal",
        "Mezcal añejo",
        "Mezcal destilado con",
        "Mezcal joven (blanco)",
        "Mezcal madurado en vidrio",
        "Mezcal reposado",
      ]
    `);
  });

  it('holds the 16 NOM nodes, every one under a cover or another node of its cover', () => {
    expect(agave.nodes.map((node) => `${node.parents?.[0]} › ${node.name}`).toSorted())
      .toMatchInlineSnapshot(`
      [
        "Mezcal › Mezcal abocado",
        "Mezcal › Mezcal ancestral",
        "Mezcal › Mezcal artesanal",
        "Mezcal › Mezcal añejo",
        "Mezcal › Mezcal destilado con",
        "Mezcal › Mezcal joven (blanco)",
        "Mezcal › Mezcal madurado en vidrio",
        "Mezcal › Mezcal reposado",
        "Tequila (blanco) › High-proof tequila (blanco)",
        "Tequila (blanco) › Tequila ancestral",
        "Tequila añejo › Tequila cristalino",
        "Tequila › Tequila (blanco)",
        "Tequila › Tequila añejo",
        "Tequila › Tequila extra añejo",
        "Tequila › Tequila joven (oro)",
        "Tequila › Tequila reposado",
      ]
    `);
  });

  it('grounds both covers through the nodes hanging off them', () => {
    for (const cover of agave.covers ?? []) {
      expect(nodesOf(cover).length, cover).toBeGreaterThan(0);
    }
  });

  it('nests the bar-side tequila classes under the class they come from', () => {
    expect(parentOf(agave, 'Tequila cristalino')).toBe('Tequila añejo');
    expect(parentOf(agave, 'Tequila ancestral')).toBe('Tequila (blanco)');
    expect(parentOf(agave, 'High-proof tequila (blanco)')).toBe('Tequila (blanco)');
  });
});
