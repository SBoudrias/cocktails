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
    // Appleton 12 declares Blended aged rum (Jamaica) and Jamaican rum:
    // substitution is bottle-level, so the primary list holds the other
    // members of both — the aged blends and the lighter cuts alike.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'appleton-12'),
    );

    const substituteSlugs = substitution?.substitutes.map(({ slug }) => slug);

    expect(substituteSlugs).toEqual(
      expect.arrayContaining([
        'appleton-21',
        'appleton-8',
        'hamilton-jamaican-pot-still-gold',
        'hampden-estate-46',
        'planteray-2000-jamaican-rum',
        'worthy-park-single-estate',
        // Lighter-aged Jamaican rums share only the broader category.
        'rum-bar-silver',
        'smith-and-cross',
      ]),
    );
    // Each bottle appears once, and the bottle itself never does.
    expect(new Set(substituteSlugs).size).toBe(substituteSlugs?.length);
    expect(substituteSlugs).not.toContain('appleton-12');
  });

  it("lists Appleton 12's related categories", async () => {
    // Blended aged rum (Jamaica) sits under Blended aged rum and Jamaican
    // rum: its neighbors are the parents themselves and their other
    // children, minus the bottle's own categories.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'appleton-12'),
    );

    const relatedSlugs = substitution?.relatedCategories.map(({ slug }) => slug);

    expect(relatedSlugs).toEqual(
      expect.arrayContaining([
        'blended-aged-rum',
        'blended-aged-rum-barbados',
        'blended-aged-rum-demerara',
        'blended-lightly-aged-rum-jamaica',
        'jamaican-overproof-rum',
        'navy-strength-jamaican-rum',
      ]),
    );
    // The bottle's own categories never appear as related ones — not even
    // its broader declared category, already linked in the page header.
    expect(relatedSlugs).not.toContain('blended-aged-rum-jamaica');
    expect(relatedSlugs).not.toContain('jamaican-rum');
    // Distant branches of the Rum tree stay out.
    expect(relatedSlugs).not.toContain('rhum-agricole-vieux');
    expect(relatedSlugs).not.toContain('black-blended-rum');
  });

  it('shows the whole Jamaican rum shelf for Wray & Nephew white overproof', async () => {
    // Wray & Nephew white overproof declares Pot still unaged overproof rum
    // (no other member) and Jamaican rum (13 other members): every member
    // of both supplies the primary list, so the populated shelf shows up.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'wray-and-nephew-white-overproof'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug)).toContain('rum-bar-silver');
    // The whole populated Jamaican rum shelf shows up, 13 bottles.
    expect(substitution?.substitutes).toHaveLength(13);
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
