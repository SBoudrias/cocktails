import { describe, expect, it } from 'vitest';
import { getIngredient, getSubstitutesForIngredient } from './ingredients';

/**
 * What the real catalogue currently answers for substitution lists. These are
 * data expectations, not the substitution rules: `ingredients.test.ts` guards
 * the rules on a fixture catalogue, and these follow whatever the data says —
 * a rework of the rum tree or the umeshu family changes them, and nothing in
 * `.ael/` locks them.
 */
describe('getSubstitutesForIngredient on the real catalogue', () => {
  it("lists every bottle sharing Appleton 12's categories", async () => {
    // Appleton 12 declares Blended aged rum (Jamaica) alone: substitution is
    // bottle-level, so the primary list holds the other members of that
    // class — the aged Jamaican blends.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'appleton-12'),
    );

    const substituteSlugs = substitution?.substitutes.map(({ slug }) => slug);

    expect(substituteSlugs).toEqual(
      expect.arrayContaining([
        'appleton-21',
        'appleton-8',
        'hampden-estate-46',
        'planteray-2000-jamaican-rum',
        'worthy-park-single-estate',
      ]),
    );
    // Each bottle appears once, and the bottle itself never does.
    expect(new Set(substituteSlugs).size).toBe(substituteSlugs?.length);
    expect(substituteSlugs).not.toContain('appleton-12');
  });

  it("lists Appleton 12's related categories", async () => {
    // Blended aged rum (Jamaica) sits under Blended aged rum in Smuggler's
    // Cove: its neighbors are its parent and the other island splits under it,
    // minus the bottle's own categories.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'appleton-12'),
    );

    const relatedSlugs = substitution?.relatedCategories.map(({ slug }) => slug);

    expect(relatedSlugs).toEqual(
      expect.arrayContaining([
        'blended-aged-rum',
        'blended-aged-rum-barbados',
        'blended-aged-rum-demerara',
      ]),
    );
    // The bottle's own categories never appear as related ones.
    expect(relatedSlugs).not.toContain('blended-aged-rum-jamaica');
    // Distant branches of the Rum tree stay out.
    expect(relatedSlugs).not.toContain('rhum-agricole-vieux');
    expect(relatedSlugs).not.toContain('black-blended-rum');
  });

  it('shows the pot still lightly aged overproof and aged Jamaican shelves for Smith & Cross', async () => {
    // Smith & Cross declares Pot still lightly aged overproof rum (7 other
    // members) and Jamaican rum (moderately aged) (14 additional members):
    // every member of both supplies the primary list (21 bottles total).
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'smith-and-cross'),
    );

    const potStillOverproofMembers = [
      'hampden-estate-rum-fire',
      'hampden-hlcf-classic',
      'maggies-farm-queens-share-rum',
      'monymusk-overproof-white-rum',
      'rum-bar-overproof',
      'worthy-park-overproof',
      'wray-and-nephew-white-overproof',
    ];
    const substituteSlugs = substitution?.substitutes.map(({ slug }) => slug);
    expect(substituteSlugs).toEqual(expect.arrayContaining(potStillOverproofMembers));
    expect(substituteSlugs).toContain('appleton-signature');
    expect(substituteSlugs).toContain('two-james-doctor-bird-rum');
    expect(substitution?.substitutes).toHaveLength(21);
  });

  it('keeps the overproof bottles off the plain pot still lightly aged shelf', async () => {
    // The Funk shares Pot still lightly aged rum with the other pot still
    // rums that are only lightly aged (Maggie's Farm White, Hamilton Jamaican
    // Pot Still Gold); Doctor Bird sits in Pot still aged rum and the
    // high-strength ones sit in Pot still lightly aged overproof rum.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'the-funk-jamaican-rum'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug)).toEqual([
      'hamilton-jamaican-pot-still-gold',
      'maggies-farm-white-rum',
    ]);
  });

  it('lists the other umeshu bottles for every umeshu bottle', async () => {
    // All umeshu bottles share the single Umeshu category — the unified
    // canonical home for Japanese plum liqueur — so each one's primary
    // list holds the other three, whatever its own bottle name says.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('liqueur', 'umenoyado-umeshu'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug)).toEqual(
      expect.arrayContaining([
        'kamiozumi-umeshu',
        'choya-kokuto-umeshu',
        'tozai-blossom-of-peace',
      ]),
    );
    expect(substitution?.substitutes).toHaveLength(3);
  });
});
