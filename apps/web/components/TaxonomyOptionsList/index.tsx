import type {
  TaxonomySubstitutionOption,
  TaxonomySubstitutionOptions,
} from '@cocktails/data';
import { match } from 'ts-pattern';
import { type HeaderMode, LinkList, LinkListItem } from '#/components/list/LinkList';
import PreferredTaxonomyOrder from '#/components/PreferredTaxonomyOrder';
import { EQUIVALENTS_CAPTION } from '#/components/SubstitutionLists/labels';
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

/**
 * The substitution options a taxonomy mapping supplies, one list per target
 * taxonomy, headered "{Taxonomy} equivalents": the same spirit under another
 * guide, listed after the drop-in bottles and before the nearby styles. The
 * reader's preferred taxonomy's list leads the rest.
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
  return (
    <PreferredTaxonomyOrder
      items={groups.map((group) => ({
        key: group.taxonomy.slug,
        taxonomySlugs: [group.taxonomy.slug],
        content: (
          <LinkList
            header={`${group.taxonomy.name} equivalents`}
            headerCaption={EQUIVALENTS_CAPTION}
            items={group.options}
            headerMode={headerMode}
            renderItem={(option) => renderTaxonomyOption(option, recipeCounts)}
          />
        ),
      }))}
    />
  );
}
