import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { describe, expect, it } from 'vitest';
import { TAXONOMY_ROOT } from './constants';
import { readJSONFile } from './fs';
import { getTaxonomies, getTaxonomy, getTaxonomyNodeOrder } from './taxonomies';

// The shipped definitions: these are the taxonomies the app and the data
// checks read, so the tests assert the shape of the real files rather than a
// fixture. What one taxonomy says is asserted in its own file, beside this one
// in ./taxonomies/<slug>.test.ts; this file holds what every taxonomy obeys —
// listed from the data directory — so adding a taxonomy adds a file and edits
// nothing here.
const taxonomies = await getTaxonomies();
const slugs = (await fs.readdir(TAXONOMY_ROOT))
  .filter((file) => file.endsWith('.json'))
  .map((file) => path.basename(file, '.json'))
  .toSorted();

describe('getTaxonomy', () => {
  it('returns each taxonomy by its page slug', async () => {
    for (const slug of slugs) {
      expect((await getTaxonomy(slug)).slug, slug).toBe(slug);
    }
  });

  it('throws for an unknown slug', async () => {
    await expect(getTaxonomy('no-such-taxonomy')).rejects.toThrow(
      'Taxonomy not found: no-such-taxonomy',
    );
  });
});

describe('getTaxonomyNodeOrder', () => {
  it('places every node where its taxonomy declares it', async () => {
    const order = await getTaxonomyNodeOrder();
    const nodeSlugs = taxonomies.flatMap(({ nodes }) => nodes.map(({ slug }) => slug));

    // Every node has a place, and the places run in the order the taxonomies
    // and their nodes are declared: nothing between the first and the last.
    expect([...order.keys()].toSorted()).toEqual(nodeSlugs.toSorted());
    expect(nodeSlugs.map((slug) => order.get(slug))).toEqual(
      nodeSlugs.map((unused, index) => index),
    );
  });
});

describe('getTaxonomies', () => {
  it('loads one taxonomy per file, slugged, each covering its spirit', async () => {
    const definitions = await Promise.all(
      slugs.map(async (slug) => {
        const definition = await readJSONFile<{
          name: string;
          covers?: string[];
          refs?: unknown[];
        }>(path.join(TAXONOMY_ROOT, `${slug}.json`));

        return {
          slug,
          name: definition?.name,
          covers: definition?.covers,
          refs: definition?.refs ?? [],
        };
      }),
    );

    expect(
      taxonomies.map(({ slug, name, covers, refs }) => ({ slug, name, covers, refs })),
    ).toEqual(definitions);
  });

  it('gives every node a slug of its name', () => {
    for (const { slug, nodes } of taxonomies) {
      for (const node of nodes) {
        expect(node.slug, `${slug}:${node.name}`).toBe(slugify(node.name));
      }
    }
  });

  it('nests every node under its own taxonomy, down to a cover', () => {
    for (const { slug, covers = [], nodes } of taxonomies) {
      const byName = new Map(nodes.map((node) => [node.name, node]));

      // Every parent a node declares must ground it: a node reaches a cover
      // when each of its parents does, so a second parent is walked as well
      // as the first — Scotch (Islay) names both its single malt
      // class and Whisky (peated), and both hang off Whiskey.
      const reachesCover = (name: string, lineage: Set<string>): boolean => {
        if (covers.includes(name)) return true;
        if (lineage.has(name)) return false;
        const node = byName.get(name);
        if (!node) return false;
        // A node with no parents is the taxonomy's own root, which is only
        // grounded when it is a cover — checked above.
        const parents = node.parents ?? [];
        if (parents.length === 0) return false;

        const nextLineage = new Set([...lineage, name]);
        return parents.every((parent) => reachesCover(parent, nextLineage));
      };

      for (const node of nodes) {
        expect(
          reachesCover(node.name, new Set()),
          `${slug}:${node.name} reaches a cover`,
        ).toBe(true);
      }
    }
  });

  it('maps every node into every other taxonomy covering the same spirit', () => {
    for (const { slug, covers = [], mapsTo = {}, nodes } of taxonomies) {
      const others = taxonomies.filter(
        (other) =>
          other.slug !== slug && other.covers?.some((cover) => covers.includes(cover)),
      );

      expect(Object.keys(mapsTo).toSorted(), slug).toEqual(
        others.map((other) => other.name).toSorted(),
      );
      for (const other of others) {
        expect(
          Object.keys(mapsTo[other.name] ?? {}).toSorted(),
          `${slug} → ${other.name}`,
        ).toEqual(nodes.map((node) => node.name).toSorted());
      }
    }
  });

  it('names only nodes the target taxonomy declares', () => {
    for (const { slug, mapsTo = {} } of taxonomies) {
      for (const [targetName, mapping] of Object.entries(mapsTo)) {
        const target = taxonomies.find((candidate) => candidate.name === targetName);
        const targetNodeNames = new Set(target?.nodes.map((node) => node.name));

        for (const [ownNode, targetNodes] of Object.entries(mapping)) {
          for (const targetNode of targetNodes) {
            expect(
              targetNodeNames.has(targetNode),
              `${slug}:${ownNode} → ${targetNode}`,
            ).toBe(true);
          }
        }
      }
    }
  });
});
