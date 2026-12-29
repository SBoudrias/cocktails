import { describe, expect, it } from 'vitest';
import { getTaxonomy } from '../taxonomies';
import { childrenByParent } from './helpers';

// The gin taxonomy: every style hangs flat under the Gin cover, no style
// splitting into another.
const gin = await getTaxonomy('gin');

describe('the gin taxonomy', () => {
  it('keeps the taxonomy-level refs the file declares', () => {
    expect(gin.refs).toMatchInlineSnapshot(`
      [
        {
          "channel": "anders-erickson",
          "type": "youtube",
          "videoId": "6SlljhQsjDY",
        },
      ]
    `);
  });

  it('holds every gin style flat under the Gin cover', () => {
    expect(childrenByParent(gin)).toMatchInlineSnapshot(`
      {
        "Gin": [
          "Genever",
          "Sloe gin",
          "Old Tom gin",
          "London dry gin",
          "Dry gin",
          "Gin (Plymouth)",
          "Gin (navy strength)",
          "Gin (New American)",
          "Gin (barrel aged)",
        ],
      }
    `);
  });
});
