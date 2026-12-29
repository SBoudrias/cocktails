import type {
  Category,
  RootIngredient,
  TaxonomySubstitutionOptions,
} from '@cocktails/data';
import { useId } from 'react';
import { match } from 'ts-pattern';
import { LinkListItem } from '#/components/list/LinkList';
import StickyGroupHeader from '#/components/list/StickyGroupHeader';
import ListDrawer from '#/components/ListDrawer';
import SubstitutionLists, { RelatedCategoriesList } from '#/components/SubstitutionLists';
import { DROP_IN_SUBSTITUTES } from '#/components/SubstitutionLists/labels';
import { renderTaxonomyOption } from '#/components/TaxonomyOptionsList';
import { List } from '#/components/ui/list';
import { ingredientHasData } from '#/modules/catalog/hasData';
import { getIngredientUrl } from '#/modules/url';

/**
 * How many bottle rows still fit on the page as-is: that many drop-in
 * bottles and mapping equivalents render inline, no trigger, no drawer.
 * Above it the page keeps a preview of the first group only and moves the
 * rest into the sheet. The nearby styles are not part of that count: they
 * are a different kind of link — category pages, not bottles — and stay on
 * the page whatever the size of the bottle lists.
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

/**
 * A bottle page's substitution section — the same shape the category
 * pages give their member bottles — and its nearby styles, always on the
 * page next to it:
 *
 * - The bottle lists follow the available room. Small content (≤6 bottle
 *   rows) keeps every group inline: the drop-in substitutes, then the
 *   taxonomy mapping's equivalents, each with its one-line label, every row
 *   a direct link. Larger content keeps only the first group on the page —
 *   the drop-ins when the bottle has any, the equivalents when it has none —
 *   capped at three rows under a `{group} for {name}` label, with a see-all
 *   row that opens the drawer holding the full bottle lists, uncapped since
 *   the sheet scrolls. The sheet's content stays mounted while closed
 *   (keepMounted), so every bottle link remains in the static export's HTML
 *   for crawlers.
 * - The nearby styles — the substitution-friendly related categories —
 *   always render on the page itself, below the bottle lists and outside the
 *   drawer: they are category links rather than bottles, the loosest swap,
 *   and the drawer keeps only the bottle lists.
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
  /** Substitution-friendly related categories, listed on the page below the
   * bottle lists. */
  relatedCategories: Category[];
  /** Substitution options the taxonomy mapping supplies, listed after the
   * drop-in bottles. */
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
  const bottleCount = substitutes.length + taxonomyOptionCount;

  if (bottleCount === 0 && relatedCategories.length === 0) return null;

  // The small shape: the bottle rows fit on the page — render them as-is,
  // the nearby styles below them.
  if (bottleCount <= INLINE_LIMIT) {
    return (
      <>
        <SubstitutionLists
          substitutes={substitutes}
          recipeCounts={recipeCounts}
          taxonomyOptions={equivalents}
        />
        <RelatedCategoriesList categories={relatedCategories} />
      </>
    );
  }

  // The large shape: the first group fills the preview — the drop-ins lead,
  // the equivalents of the mapping when the bottle has no sibling bottle —
  // and the drawer holds the rest.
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
  ].find(({ rows }) => rows.length > 0);

  if (previewGroup === undefined) return null;

  const drawerDescription = match({
    hasDropIns: substitutes.length > 0,
    hasEquivalents: equivalents.length > 0,
  })
    .with(
      { hasDropIns: true, hasEquivalents: true },
      () =>
        `Closest drop-ins first, then the other guides' equivalents for ${ingredientName}.`,
    )
    .with({ hasDropIns: true }, () => `Closest drop-ins first for ${ingredientName}.`)
    .otherwise(() => `Equivalents from other guides for ${ingredientName}.`);

  return (
    <>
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
                  description={drawerDescription}
                  closeLabel="Close substitutions"
                  trigger={`See all ${bottleCount} substitutions`}
                  triggerClassName="flex w-full items-center justify-center gap-1 px-4 py-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                  keepContentMounted
                >
                  <SubstitutionLists
                    substitutes={substitutes}
                    recipeCounts={recipeCounts}
                    taxonomyOptions={equivalents}
                    headerMode="flow"
                  />
                </ListDrawer>
              </li>
            </ul>
          </div>
        </li>
      </List>
      <RelatedCategoriesList categories={relatedCategories} />
    </>
  );
}
