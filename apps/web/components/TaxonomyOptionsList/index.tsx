import type {
  TaxonomySubstitutionOption,
  TaxonomySubstitutionOptions,
} from '@cocktails/data';
import { match } from 'ts-pattern';
import { type HeaderMode, LinkList, LinkListItem } from '#/components/list/LinkList';
import { EQUIVALENTS_CAPTION } from '#/components/SubstitutionLists/labels';
import { ingredientHasData } from '#/modules/hasData';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';

/**
 * One taxonomy option's row — the rows `TaxonomyOptionsList` renders, and the
 * rows a bottle's substitution preview pads with.
 */
export function renderTaxonomyOption(
  option: TaxonomySubstitutionOption,
  recipeCounts?: Map<string, number>,
  secondary?: string,
) {
  return match(option)
    .with({ type: 'category' }, ({ category, bottleCount }) => (
      <LinkListItem
        key={`category/${category.slug}`}
        href={getCategoryUrl(category)}
        primary={category.name}
        secondary={secondary}
        count={bottleCount}
      />
    ))
    .with({ type: 'bottle' }, ({ bottle }) => (
      <LinkListItem
        key={`bottle/${bottle.slug}`}
        href={ingredientHasData(bottle) ? getIngredientUrl(bottle) : undefined}
        primary={bottle.name}
        secondary={secondary}
        count={recipeCounts?.get(bottle.slug) ?? 0}
      />
    ))
    .exhaustive();
}

/**
 * The substitution options a taxonomy mapping supplies, one list per target
 * taxonomy, headered "{Taxonomy} equivalents": the same spirit under another
 * guide, listed after the drop-in bottles and before the nearby styles.
 */
export default function TaxonomyOptionsList({
  groups,
  recipeCounts,
  headerMode = 'sticky',
}: {
  groups: TaxonomySubstitutionOptions[];
  /** Recipe reference counts by ingredient slug, shown next to bottle rows. */
  recipeCounts?: Map<string, number>;
  /** Passed to the LinkLists: 'flow' inside the substitution drawer's sheet. */
  headerMode?: HeaderMode;
}) {
  return groups.map((group) => (
    <LinkList
      key={group.taxonomy.slug}
      header={`${group.taxonomy.name} equivalents`}
      headerCaption={EQUIVALENTS_CAPTION}
      items={group.options}
      headerMode={headerMode}
      renderItem={(option) => renderTaxonomyOption(option, recipeCounts)}
    />
  ));
}
