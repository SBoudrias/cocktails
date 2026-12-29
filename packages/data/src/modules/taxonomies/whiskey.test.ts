import { describe, expect, it } from 'vitest';
import { getTaxonomy } from '../taxonomies';
import { childrenByParent } from './helpers';

// The whiskey taxonomy: the Scotch types under Scotch, its localities under
// single malt, and Scotch (Islay) grounded on both its single malt class and
// Whisky (peated).
const whiskey = await getTaxonomy('whiskey');

describe('the whiskey taxonomy', () => {
  it('keeps the taxonomy-level refs the file declares', () => {
    expect(whiskey.refs).toMatchInlineSnapshot(`
      [
        {
          "channel": "anders-erickson",
          "type": "youtube",
          "videoId": "yqniYWLN6PE",
        },
        {
          "channel": "anders-erickson",
          "type": "youtube",
          "videoId": "uGGDZgPHSas",
        },
      ]
    `);
  });

  it('hangs the Scotch types under Scotch and the localities under single malt', () => {
    expect(childrenByParent(whiskey)).toMatchInlineSnapshot(`
      {
        "Scotch": [
          "Scotch (single malt)",
          "Scotch (single grain)",
          "Scotch (blended malt)",
          "Scotch (blended grain)",
          "Scotch (blended)",
        ],
        "Scotch (single malt)": [
          "Scotch (Islay)",
          "Scotch (Speyside)",
          "Scotch (Highland)",
          "Scotch (Lowland)",
          "Scotch (Campbeltown)",
        ],
        "Whiskey": [
          "Whiskey (Bourbon)",
          "Whiskey (rye)",
          "Whiskey (straight corn)",
          "Whiskey (Irish)",
          "Whiskey (Japanese)",
          "Whisky (peated)",
          "Scotch",
        ],
        "Whiskey (Bourbon)": [
          "Whiskey (double oaked)",
        ],
        "Whisky (peated)": [
          "Scotch (Islay)",
        ],
      }
    `);
  });

  it('grounds Scotch (Islay) on its single malt and its peated parents', () => {
    const islay = whiskey.nodes.find((node) => node.name === 'Scotch (Islay)');

    expect(islay?.parents).toEqual(['Scotch (single malt)', 'Whisky (peated)']);
  });
});
