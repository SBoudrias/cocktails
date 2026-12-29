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
import { NEARBY_STYLE_ROW_CAPTION } from '#/components/SubstitutionLists/labels';
import { renderTaxonomyOption } from '#/components/TaxonomyOptionsList';
import { List } from '#/components/ui/list';
import { ingredientHasData } from '#/modules/hasData';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';

/**
 * How many substitution rows fit on the page as-is: bottles plus nearby
 * styles and taxonomy equivalents at or under this count render as the plain
 * lists, no trigger, no drawer. (241 of 1465 ingredient pages; a drawer
 * behind three rows is ceremony.)
 */
const INLINE_LIMIT = 5;

/**
 * How many substitute bottles the page previews above the see-all row: the
 * most-used bottles — the preview doubles as a recommendation, the same
 * ordering the drawer's full list shows.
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

/** A padded preview row carries its own quiet line: it is not a drop-in. */
function renderRelatedCategory(relatedCategory: Category, secondary: string) {
  return (
    <LinkListItem
      key={relatedCategory.slug}
      href={getCategoryUrl(relatedCategory)}
      primary={relatedCategory.name}
      secondary={secondary}
    />
  );
}

/**
 * A bottle page's substitution section — the same shape the category
 * pages give their member bottles — two forms by size:
 *
 * - Small content (≤5 rows across the lists) keeps the plain lists on the
 *   page: the drop-in substitutes, the taxonomy mapping's equivalents, then
 *   the nearby styles, every row a direct link.
 * - Larger content shows three preview rows — real content, each a direct
 *   link: the most-used substitute bottles first, padded with the taxonomy
 *   mapping's options and then the nearby styles when there are fewer
 *   bottles — with a see-all row that opens the drawer holding the full
 *   lists: the bottles, the equivalents and the nearby styles, uncapped
 *   since the sheet scrolls. A preview of nothing but drop-in bottles names
 *   them so ("Drop-in substitutes for {name}"); a mixed one keeps the plain
 *   title and gives its padded rows a quiet line saying what they are. The
 *   sheet's content stays mounted while closed (keepMounted), so every
 *   substitution link remains in the static export's HTML for crawlers.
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
  /** Every bottle sharing one of the bottle's declared categories, the
   * bottles as specifically classified as this one first, then the
   * most-used (getSubstitutesForIngredient). */
  substitutes: RootIngredient[];
  /** Substitution-friendly related categories, listed last. */
  relatedCategories: Category[];
  /** Substitution options the taxonomy mapping supplies, listed after the
   * drop-in bottles and before the nearby styles. */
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
  // and a page with fewer than three of them pads the preview in the
  // drawer's own order: the taxonomy mapping's options, then the leading
  // nearby styles (a bottle sitting in a non-substituting family can hold
  // categories and no sibling bottles at all, and a bottle whose only
  // options come from the mapping has nothing else to show).
  const bottleRows = Math.min(substitutes.length, PREVIEW_COUNT);
  const previewOptions = taxonomyOptions
    .flatMap((group) =>
      group.options.map((option) => ({ option, taxonomy: group.taxonomy })),
    )
    .slice(0, PREVIEW_COUNT - bottleRows);
  const preview = [
    ...substitutes
      .slice(0, PREVIEW_COUNT)
      .map((substitute) => renderSubstitute(substitute, recipeCounts)),
    ...previewOptions.map(({ option, taxonomy }) =>
      renderTaxonomyOption(option, recipeCounts, `${taxonomy.name} equivalent`),
    ),
    ...relatedCategories
      .slice(0, PREVIEW_COUNT - bottleRows - previewOptions.length)
      .map((category) => renderRelatedCategory(category, NEARBY_STYLE_ROW_CAPTION)),
  ];
  // Every preview row a drop-in bottle: the title can say so. A mixed one
  // keeps the plain title, its padded rows marked one by one.
  const previewIsAllDropIns = bottleRows === PREVIEW_COUNT;

  return (
    <List>
      <li>
        <div role="group" aria-labelledby={headerId}>
          <StickyGroupHeader id={headerId}>
            {previewIsAllDropIns
              ? `Drop-in substitutes for ${ingredientName}`
              : `Substitutes for ${ingredientName}`}
          </StickyGroupHeader>
          <ul className="surface">
            {preview}
            <li>
              <ListDrawer
                title="Substitutions"
                description={`Closest drop-ins first, then nearby styles for ${ingredientName}.`}
                closeLabel="Close substitutions"
                trigger={`See all ${total} substitutions`}
                triggerClassName="flex w-full items-center justify-center gap-1 px-4 py-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                keepContentMounted
              >
                <SubstitutionLists
                  substitutes={substitutes}
                  recipeCounts={recipeCounts}
                  relatedCategories={relatedCategories}
                  taxonomyOptions={taxonomyOptions}
                  headerMode="flow"
                />
              </ListDrawer>
            </li>
          </ul>
        </div>
      </li>
    </List>
  );
}
