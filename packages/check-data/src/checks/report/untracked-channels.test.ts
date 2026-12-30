import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { untrackedChannels } from './untracked-channels.ts';

const CHANNEL_RECIPE = path.join(
  PACKAGE_ROOT,
  'data/recipes/youtube-channel/anders-erickson/pour.json',
);

describe('untracked-channels', () => {
  it('warns on a ref channel no tracked source has, counting its refs', () => {
    const diagnostics = untrackedChannels.check(
      corpusOf({
        recipes: [
          {
            filepath: CHANNEL_RECIPE,
            data: {
              name: 'Pour',
              refs: [
                { type: 'youtube', channel: 'anders-erickson' },
                { type: 'youtube', channel: 'parity-untracked' },
              ],
            },
          },
        ],
        ingredients: [
          {
            filepath: '/data/ingredients/syrup/cordial.json',
            data: {
              name: 'Cordial',
              type: 'syrup',
              refs: [{ type: 'youtube', channel: 'parity-untracked' }],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Youtube ref channel "parity-untracked" (2 ref(s)) is not a tracked youtube-channel source. The videos stay linked, but the channel gets no page or recipe listing. If this is a typo of a tracked channel, fix the slug.",
          "rule": "untracked-channels",
          "severity": "warn",
        },
      ]
    `);
  });

  it('keeps a channel that has a folder of its own, and ignores refs that are not youtube', () => {
    const diagnostics = untrackedChannels.check(
      corpusOf({
        recipes: [
          {
            filepath: CHANNEL_RECIPE,
            data: {
              name: 'Pour',
              refs: [
                { type: 'youtube', channel: 'anders-erickson' },
                { type: 'book', title: 'Easy Tiki' },
              ],
            },
          },
        ],
        categories: [
          {
            filepath: '/data/categories/gin.json',
            data: { name: 'Gin', categoryType: 'spirit', refs: [{ type: 'website' }] },
          },
        ],
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});
