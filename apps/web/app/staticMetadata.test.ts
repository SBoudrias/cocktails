import { describe, expect, it } from 'vitest';
import { metadata as acidAdjusting } from './calculators/acid-adjusting/page';
import { metadata as brix } from './calculators/brix/page';
import { metadata as fatWash } from './calculators/fat-wash/page';
import { metadata as juiceClarification } from './calculators/juice-clarification/page';
import { metadata as milkClarification } from './calculators/milk-clarification/page';
import { metadata as saline } from './calculators/saline/page';
import { metadata as superJuice } from './calculators/super-juice/page';
import { metadata as authorList } from './list/authors/page';
import { metadata as barList } from './list/bars/page';
import { metadata as bottles } from './list/bottles/page';
import { metadata as ingredientList } from './list/ingredients/page';
import { metadata as recentlyAdded } from './list/recently-added/page';
import { metadata as styleList } from './list/style/page';
import { metadata as taxonomies } from './list/taxonomies/page';
import { metadata as offline } from './offline/page';
import { metadata as preferences } from './preferences/page';

/**
 * The pages whose metadata is static: each sets a title and a description of
 * its own, never the homepage's, and leaves the brand to the root layout's
 * template.
 */
const pages = {
  'calculators/acid-adjusting': acidAdjusting,
  'calculators/brix': brix,
  'calculators/fat-wash': fatWash,
  'calculators/juice-clarification': juiceClarification,
  'calculators/milk-clarification': milkClarification,
  'calculators/saline': saline,
  'calculators/super-juice': superJuice,
  'list/authors': authorList,
  'list/bars': barList,
  'list/bottles': bottles,
  'list/ingredients': ingredientList,
  'list/recently-added': recentlyAdded,
  'list/style': styleList,
  'list/taxonomies': taxonomies,
  offline,
  preferences,
} as const;

const described = Object.entries(pages).map(([route, metadata]) => ({
  route,
  title: typeof metadata.title === 'string' ? metadata.title : '',
  description: metadata.description ?? '',
}));

describe('static page metadata', () => {
  it('titles each page without the brand the layout appends', () => {
    expect(described.filter(({ title }) => title.length === 0)).toEqual([]);
    expect(described.filter(({ title }) => title.includes('Indexotica'))).toEqual([]);
  });

  it('writes each page a description in the 70–155 character band', () => {
    expect(
      described.filter(
        ({ description }) => description.length < 70 || description.length > 155,
      ),
    ).toEqual([]);
  });

  it('never repeats a description across the pages', () => {
    expect(
      described.filter(
        ({ description }, index) =>
          described.findIndex((other) => other.description === description) !== index,
      ),
    ).toEqual([]);
  });
});
