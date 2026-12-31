import type { TaxonomySubstitutionOption } from '@cocktails/data';
import { match } from 'ts-pattern';
import { LinkListItem } from '#/components/list/LinkList';
import { ingredientHasData } from '#/modules/catalog/hasData';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';

/**
 * One taxonomy option's row — the rows `TaxonomyOptionsList` renders, and the
 * rows a bottle's substitution preview pads with.
 */
export function renderTaxonomyOption(
  option: TaxonomySubstitutionOption,
  recipeCounts?: Map<string, number>,
) {
  return match(option)
    .with({ type: 'category' }, ({ category }) => (
      <LinkListItem
        key={`category/${category.slug}`}
        href={getCategoryUrl(category)}
        primary={category.name}
      />
    ))
    .with({ type: 'bottle' }, ({ bottle }) => (
      <LinkListItem
        key={`bottle/${bottle.slug}`}
        href={ingredientHasData(bottle) ? getIngredientUrl(bottle) : undefined}
        primary={bottle.name}
        count={recipeCounts?.get(bottle.slug) ?? 0}
      />
    ))
    .exhaustive();
}
