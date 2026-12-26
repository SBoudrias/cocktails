import type {
  Category,
  RootIngredient,
  TaxonomySubstitutionOptions,
} from '@cocktails/data';
import { useId } from 'react';
import { LinkListItem } from '#/components/list/LinkList';
import StickyGroupHeader from '#/components/list/StickyGroupHeader';
import ListDrawer from '#/components/ListDrawer';
import SubstitutionLists from '#/components/SubstitutionLists';
import { renderTaxonomyOption } from '#/components/TaxonomyOptionsList';
import { List } from '#/components/ui/list';
import { ingredientHasData } from '#/modules/hasData';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';

/**
 * How many substitution rows fit on the page as-is: bottles plus
 * substitution-friendly categories at or under this count render as the
 * plain lists, no trigger, no drawer. (241 of 1465 ingredient pages; a
 * drawer behind three rows is ceremony.)
 */
const INLINE_LIMIT = 5;

/**
 * How many substitute bottles the page previews above the see-all row:
 * the most-used bottles — the preview doubles as a recommendation, the
 * same ordering the drawer's full list shows.
 */
const PREVIEW_COUNT = 3;

function renderSubstitute(substitute: RootIngredient, recipeCounts: Map<string, number>) {
  return (
    <LinkListItem
      key={substitute.slug}
      href={ingredientHasData(substitute) ? getIngredientUrl(substitute) : undefined}
      primary={substitute.name}
      count={recipeCounts.get(substitute.slug) ?? 0}
    />
  );
}

function renderRelatedCategory(relatedCategory: Category) {
  return (
    <LinkListItem
      key={relatedCategory.slug}
      href={getCategoryUrl(relatedCategory)}
      primary={relatedCategory.name}
    />
  );
}

/**
 * A bottle page's substitution section — the same shape the category
 * pages give their member bottles — two forms by size:
 *
 * - Small content (≤5 rows across the lists) keeps the plain lists on
 *   the page: the substitution-friendly categories first, the taxonomy
 *   mapping's options next, then the bottles, every row a direct link.
 * - Larger content shows three preview rows — real content, each a direct
 *   link: the most-used substitute bottles first, padded with the leading
 *   related categories and then the taxonomy mapping's options when there
 *   are fewer bottles — with a see-all row that opens the drawer holding
 *   the full lists: the categories and the mapping's options first, then
 *   every bottle, uncapped since the sheet scrolls. The sheet's content
 *   stays mounted while closed (keepMounted), so every substitution link
 *   remains in the static export's HTML for crawlers.
 *
 * Renders nothing when the caller passes no substitution content (a
 * solitary bottle whose categories hold no other members and sit nowhere
 * in the tree).
 */
export default function SubstitutionSection({
  ingredientName,
  substitutes,
  relatedCategories,
  taxonomyOptions,
  recipeCounts,
}: {
  /** The bottle whose substitutes the section lists. */
  ingredientName: string;
  /** Every bottle sharing one of the bottle's declared categories,
   * most-used first (getSubstitutesForIngredient). */
  substitutes: RootIngredient[];
  /** Substitution-friendly related categories, listed first. */
  relatedCategories: Category[];
  /** Substitution options the taxonomy mapping supplies, listed after them. */
  taxonomyOptions: TaxonomySubstitutionOptions[];
  /** Recipe reference counts by ingredient slug, shown next to each name. */
  recipeCounts: Map<string, number>;
}) {
  const headerId = useId();
  const taxonomyOptionCount = taxonomyOptions.reduce(
    (count, { options }) => count + options.length,
    0,
  );
  const total = substitutes.length + relatedCategories.length + taxonomyOptionCount;

  if (total === 0) return null;

  // The small shape: every list fits on the page — render them as-is.
  if (total <= INLINE_LIMIT) {
    return (
      <SubstitutionLists
        primaryHeader="Some substitution option"
        substitutes={substitutes}
        recipeCounts={recipeCounts}
        relatedCategories={relatedCategories}
        taxonomyOptions={taxonomyOptions}
      />
    );
  }

  // The large shape: three preview rows inside the same surface block,
  // the see-all row as its last row and the drawer's trigger. The
  // bottles lead — the most-used substitutes double as recommendations —
  // and a page with fewer than three of them pads the preview with the
  // leading related categories, then the taxonomy mapping's options (a
  // bottle sitting in a non-substituting family can hold categories and no
  // sibling bottles at all, and a bottle whose only options come from the
  // mapping has nothing else to show).
  const bottleRows = Math.min(substitutes.length, PREVIEW_COUNT);
  const categoryRows = Math.min(relatedCategories.length, PREVIEW_COUNT - bottleRows);
  const preview = [
    ...substitutes
      .slice(0, PREVIEW_COUNT)
      .map((substitute) => renderSubstitute(substitute, recipeCounts)),
    ...relatedCategories.slice(0, PREVIEW_COUNT - bottleRows).map(renderRelatedCategory),
    ...taxonomyOptions
      .flatMap(({ options }) => options)
      .slice(0, PREVIEW_COUNT - bottleRows - categoryRows)
      .map((option) => renderTaxonomyOption(option, recipeCounts)),
  ];

  return (
    <List>
      <li>
        <List role="group" aria-labelledby={headerId}>
          <StickyGroupHeader id={headerId}>
            Substitutes for {ingredientName}
          </StickyGroupHeader>
          <div className="surface">
            {preview}
            <li>
              <ListDrawer
                title="Substitutions"
                description={`Bottles and substitution-friendly categories to use in place of ${ingredientName}.`}
                closeLabel="Close substitutions"
                trigger={`See all ${total} substitutions`}
                triggerClassName="flex w-full items-center justify-center gap-1 px-4 py-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                keepContentMounted
              >
                <SubstitutionLists
                  primaryHeader="Some substitution option"
                  substitutes={substitutes}
                  recipeCounts={recipeCounts}
                  relatedCategories={relatedCategories}
                  taxonomyOptions={taxonomyOptions}
                  headerMode="flow"
                />
              </ListDrawer>
            </li>
          </div>
        </List>
      </li>
    </List>
  );
}
