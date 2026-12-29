import type {
  Category,
  RootIngredient,
  TaxonomySubstitutionOptions,
} from '@cocktails/data';
import { type HeaderMode, LinkList, LinkListItem } from '#/components/list/LinkList';
import {
  DROP_IN_SUBSTITUTES,
  NEARBY_STYLES,
} from '#/components/SubstitutionLists/labels';
import TaxonomyOptionsList from '#/components/TaxonomyOptionsList';
import { ingredientHasData } from '#/modules/hasData';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';

/** A bottle with no taxonomy mapping has no mapping options. */
const NO_TAXONOMY_OPTIONS: TaxonomySubstitutionOptions[] = [];

/**
 * The nearby styles: the substitution-friendly related categories, each
 * linking to its category page — the loosest swap, a related style that
 * changes the drink slightly.
 */
function RelatedCategoriesList({
  categories,
  headerMode = 'sticky',
}: {
  categories: Category[];
  /** Passed to the LinkList: 'flow' inside the substitution drawer's sheet. */
  headerMode?: HeaderMode;
}) {
  if (categories.length === 0) return null;

  return (
    <LinkList
      header={NEARBY_STYLES.header}
      headerCaption={NEARBY_STYLES.caption}
      items={categories}
      headerMode={headerMode}
      renderItem={(relatedCategory) => (
        <LinkListItem
          key={relatedCategory.slug}
          href={getCategoryUrl(relatedCategory)}
          primary={relatedCategory.name}
        />
      )}
    />
  );
}

/**
 * The substitution lists held by the ingredient pages' substitution lists,
 * ordered from the closest swap to the loosest:
 *
 * - The drop-in substitutes lead: every specific bottle sharing one of the
 *   bottle's declared categories, uncapped since the drawer scrolls, ordered
 *   by the bottles as specifically classified as this one first and then by
 *   how many recipes reference each bottle (the common bottles lead as
 *   recommendations), with the recipe count shown next to each name.
 * - The taxonomy mapping's equivalents follow, one list per target taxonomy
 *   — the same spirit under another guide: the mapped categories holding no
 *   bottle (links to their category pages), or the bottles of the mapped
 *   categories that hold some.
 * - The nearby styles close the lists: the substitution-friendly related
 *   categories, each linking to its category page.
 *
 * Renders nothing when every list is empty.
 */
export default function SubstitutionLists({
  substitutes,
  recipeCounts,
  relatedCategories,
  taxonomyOptions = NO_TAXONOMY_OPTIONS,
  headerMode = 'sticky',
}: {
  /** Drop-in bottles to list, expected to come from a single category. */
  substitutes: RootIngredient[];
  /** Recipe reference counts by ingredient slug, shown next to each bottle. */
  recipeCounts: Map<string, number>;
  /** Nearby styles, listed after the drop-in bottles and the equivalents. */
  relatedCategories: Category[];
  /** Substitution options the taxonomy mapping supplies, in between. */
  taxonomyOptions?: TaxonomySubstitutionOptions[];
  /** Passed to the LinkLists: 'flow' inside the substitution drawer's sheet. */
  headerMode?: HeaderMode;
}) {
  if (
    substitutes.length === 0 &&
    relatedCategories.length === 0 &&
    taxonomyOptions.length === 0
  ) {
    return null;
  }

  return (
    <>
      {substitutes.length > 0 && (
        <LinkList
          header={DROP_IN_SUBSTITUTES.header}
          headerCaption={DROP_IN_SUBSTITUTES.caption}
          items={substitutes}
          headerMode={headerMode}
          renderItem={(substitute) => (
            <LinkListItem
              key={substitute.slug}
              href={
                ingredientHasData(substitute) ? getIngredientUrl(substitute) : undefined
              }
              primary={substitute.name}
              count={recipeCounts.get(substitute.slug) ?? 0}
            />
          )}
        />
      )}
      <TaxonomyOptionsList
        groups={taxonomyOptions}
        recipeCounts={recipeCounts}
        headerMode={headerMode}
      />
      <RelatedCategoriesList categories={relatedCategories} headerMode={headerMode} />
    </>
  );
}
