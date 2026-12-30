import path from 'node:path';
import { PACKAGE_ROOT } from '../../../infra/paths.ts';

/** Where a fixture's taxonomy file sits in the data tree. */
const taxonomyFile = (slug: string) =>
  path.join(PACKAGE_ROOT, `data/taxonomies/${slug}.json`);

// A tiny rum catalog: the Smuggler's Cove tree (hierarchical, hanging from
// its cover) and the Minimalist Tiki styles (flat, one level under the same
// cover), each mapping into the other. Gin is a loose category file: no
// taxonomy defines it.
const rumTree = [
  { name: 'Rum' },
  { name: 'Jamaican rum', parents: ['Rum'] },
  { name: 'Blended aged rum', parents: ['Rum'] },
  {
    name: 'Blended aged rum (Jamaica)',
    parents: ['Blended aged rum', 'Jamaican rum'],
  },
  { name: 'Flavored rum', parents: ['Rum'], substitutable: false },
];

/** The loose Gin category file of the test catalog. */
export const ginCategory = {
  filepath: path.join(PACKAGE_ROOT, 'data/categories/gin.json'),
  data: { name: 'Gin', categoryType: 'spirit' },
};

/** The Smuggler's Cove taxonomy file: a hierarchical rum tree under its cover. */
export const smugglersCove = {
  filepath: taxonomyFile('smugglers-cove'),
  data: {
    name: "Smuggler's Cove",
    covers: ['Rum'],
    mapsTo: {
      'Minimalist Tiki': {
        Rum: ['Aged Jamaican rum'],
        'Jamaican rum': ['Aged Jamaican rum'],
        'Blended aged rum': ['Aged Jamaican rum'],
        'Blended aged rum (Jamaica)': ['Aged Jamaican rum'],
        'Flavored rum': [],
      },
    },
    nodes: rumTree.map((node) => ({ categoryType: 'spirit', ...node })),
  },
};

/** The Minimalist Tiki taxonomy file: flat styles one level under the same cover. */
export const minimalistTiki = {
  filepath: taxonomyFile('minimalist-tiki'),
  data: {
    name: 'Minimalist Tiki',
    covers: ['Rum'],
    mapsTo: {
      "Smuggler's Cove": {
        'Aged Jamaican rum': [
          'Blended aged rum (Jamaica)',
          'Blended aged rum',
          'Jamaican rum',
        ],
        'Unaged cane juice rum': [],
      },
    },
    nodes: [
      { name: 'Aged Jamaican rum', categoryType: 'spirit', parents: ['Rum'] },
      { name: 'Unaged cane juice rum', categoryType: 'spirit', parents: ['Rum'] },
    ],
  },
};
