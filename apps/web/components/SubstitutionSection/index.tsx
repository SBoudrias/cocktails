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
import {
  DROP_IN_SUBSTITUTES,
  NEARBY_STYLES,
} from '#/components/SubstitutionLists/labels';
import { renderTaxonomyOption } from '#/components/TaxonomyOptionsList';
import { List } from '#/components/ui/list';
import { ingredientHasData } from '#/modules/hasData';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';

/**
 * How many substitution rows still fit on the page as-is: every group at or
 * under this count renders inline, no trigger, no drawer. Above it the page
 * keeps a preview of the first group only and moves the rest into the sheet.
 */
const INLINE_LIMIT = 6;

/**
 * How many rows of the first group the preview shows above the see-all row:
 * the most-used of them — the preview doubles as a recommendation, the same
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
 * - Small content (≤6 rows across the lists) keeps every group on the page:
 *   the drop-in substitutes, the taxonomy mapping's equivalents, then the
 *   nearby styles, each with its one-line label, every row a direct link.
 * - Larger content keeps only the first group on the page — the drop-ins
 *   when the bottle has any, the equivalents when it has none, the nearby
 *   styles otherwise — capped at three rows under a `{group} for {name}`
 *   label, with a see-all row that opens the drawer holding the full lists:
 *   the bottles, the equivalents and the nearby styles, uncapped since the
 *   sheet scrolls. The sheet's content stays mounted while closed
 *   (keepMounted), so every substitution link remains in the static export's
 *   HTML for crawlers.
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
  // An equivalent that is already one of the drop-in bottles says nothing the
  // drop-in list does not: another guide's name for a bottle the page lists
  // first earns its group only when it brings bottles the page has not shown.
  // (Appleton Signature's Minimalist Tiki class maps back into Smuggler's
  // Cove's own aged classes — the bottles its drop-in list already holds.)
  const dropInSlugs = new Set(substitutes.map(({ slug }) => slug));
  const equivalents = taxonomyOptions
    .map(({ taxonomy, options }) => ({
      taxonomy,
      options: options.filter(
        (option) => option.type !== 'bottle' || !dropInSlugs.has(option.bottle.slug),
      ),
    }))
    .filter(({ options }) => options.length > 0);
  const taxonomyOptionCount = equivalents.reduce(
    (count, { options }) => count + options.length,
    0,
  );
  const total = substitutes.length + relatedCategories.length + taxonomyOptionCount;

  if (total === 0) return null;

  // The small shape: the whole list fits on the page — render it as-is.
  if (total <= INLINE_LIMIT) {
    return (
      <SubstitutionLists
        substitutes={substitutes}
        recipeCounts={recipeCounts}
        relatedCategories={relatedCategories}
        taxonomyOptions={equivalents}
      />
    );
  }

  // The large shape: the first group fills the preview — the drop-ins lead,
  // the equivalents of the mapping when the bottle has no sibling bottle,
  // the nearby styles when it has neither — and the drawer holds the rest.
  const previewGroup = [
    {
      header: DROP_IN_SUBSTITUTES.header,
      rows: substitutes
        .slice(0, PREVIEW_COUNT)
        .map((substitute) => renderSubstitute(substitute, recipeCounts)),
    },
    ...equivalents.map(({ taxonomy, options }) => ({
      header: `${taxonomy.name} equivalents`,
      rows: options
        .slice(0, PREVIEW_COUNT)
        .map((option) => renderTaxonomyOption(option, recipeCounts)),
    })),
    {
      header: NEARBY_STYLES.header,
      rows: relatedCategories.slice(0, PREVIEW_COUNT).map(renderRelatedCategory),
    },
  ].find(({ rows }) => rows.length > 0);

  if (previewGroup === undefined) return null;

  return (
    <List>
      <li>
        <div role="group" aria-labelledby={headerId}>
          <StickyGroupHeader id={headerId}>
            {previewGroup.header} for {ingredientName}
          </StickyGroupHeader>
          <ul className="surface">
            {previewGroup.rows}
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
                  taxonomyOptions={equivalents}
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
