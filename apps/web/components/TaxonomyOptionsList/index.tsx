import type {
  TaxonomySubstitutionOption,
  TaxonomySubstitutionOptions,
} from '@cocktails/data';
import { match } from 'ts-pattern';
import { type HeaderMode, LinkList, LinkListItem } from '#/components/list/LinkList';
import { ingredientHasData } from '#/modules/hasData';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';

function renderOption(
  option: TaxonomySubstitutionOption,
  recipeCounts: Map<string, number> | undefined,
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

/**
 * The substitution options a taxonomy mapping supplies, one list per target
 * taxonomy, headered with its name. A category page lists what the other
 * taxonomy calls the category; a bottle page's substitution drawer adds the
 * same options to its lists.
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
  return groups
    .filter(({ options }) => options.length > 0)
    .map((group) => (
      <LinkList
        key={group.taxonomy.slug}
        header={`${group.taxonomy.name} substitution options`}
        items={group.options}
        headerMode={headerMode}
        renderItem={(option) => renderOption(option, recipeCounts)}
      />
    ));
}
