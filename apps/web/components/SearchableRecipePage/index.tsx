'use client';

import { ChevronRight } from 'lucide-react';
import { useQueryState } from 'nuqs';
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import AppHeader from '#/components/AppHeader';
import PageColumn from '#/components/layout/PageColumn';
import SplitColumns from '#/components/layout/SplitColumns';
import { LinkList } from '#/components/list/LinkList';
import RecipeLinkListItem from '#/components/list/RecipeLinkListItem';
import Quantity from '#/components/Quantity';
import RecipeSearchableList from '#/components/search/RecipeSearchableList';
import SearchAllLink from '#/components/search/SearchAllLink';
import SearchHeader from '#/components/search/SearchHeader';
import { Button } from '#/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
import { Skeleton } from '#/components/ui/skeleton';
import { useSharedJson } from '#/hooks/useSharedJson';
import type {
  QuantityRecipeListItem,
  RecipeListItem,
} from '#/modules/recipe/recipeListItem';
import { getCatalogList, getLoadedCatalog, loadCatalog } from './catalog';

function renderRecipe(recipe: RecipeListItem | QuantityRecipeListItem) {
  const quantity = 'quantity' in recipe ? recipe.quantity : undefined;

  return (
    <RecipeLinkListItem
      key={recipe.href}
      href={recipe.href}
      name={recipe.name}
      source={recipe.source}
      tertiary={quantity && <Quantity quantity={quantity} preferredUnit="oz" />}
    />
  );
}

/**
 * How many skeleton rows to render: enough to fill any likely viewport,
 * clipped to the actual one by CSS. A fixed count renders identically on the
 * server and the client (hydration-safe — no viewport reads at render time),
 * and the wrapper's max-height keeps what shows to one screenful.
 */
const SKELETON_ROWS = 20;

/** One row of the loading skeleton, shaped like the recipe card it stands in
 * for: a text-skeleton look over the same two-line metrics. */
function SkeletonListItem() {
  return (
    <li className="relative flex w-full items-center border-b px-4 py-3 pr-12">
      <span className="flex flex-1 flex-col gap-1">
        <Skeleton className="h-4 w-[55%]" />
        <Skeleton className="h-3 w-[35%]" />
      </span>
      <Skeleton className="h-3.5 w-11" />
      <ChevronRight className="absolute top-1/2 right-4 size-6 -translate-y-1/2 text-foreground" />
    </li>
  );
}

/**
 * The list area while the catalog loads, or after it failed.
 *
 * A page that bakes its first rows (the catalog-driven routes all do) shows
 * them here: the page reads as the list it is before any JavaScript runs,
 * where the catalog then fills the rest in — the baked rows are the list's
 * first rows, so nothing moves when it lands. A page with nothing to bake
 * falls back to the skeleton: the same list structure as the loaded state —
 * title subheader, paper, dividers, chevrons — so the catalog filling in is a
 * paint, not a relayout, and the list title ("Recipes using X") is there from
 * the start. A failed fetch surfaces its reload affordance right away.
 */
function CatalogListState({
  failed,
  listHeader,
  recipeCount,
  bakedRecipes,
}: {
  failed: boolean;
  listHeader: string;
  recipeCount: number | undefined;
  bakedRecipes: (RecipeListItem | QuantityRecipeListItem)[];
}) {
  if (failed) {
    // Every row the page lists is already baked in: the catalog held nothing
    // more, so the fetch failing leaves the reader with the whole list and
    // no reload to ask for.
    if (recipeCount != null && bakedRecipes.length >= recipeCount) {
      return (
        <LinkList header={listHeader} items={bakedRecipes} renderItem={renderRecipe} />
      );
    }

    return (
      <>
        {bakedRecipes.length > 0 && (
          <LinkList header={listHeader} items={bakedRecipes} renderItem={renderRecipe} />
        )}
        <Card className="mx-(--page-inset-tight) my-2">
          <CardHeader>
            <CardTitle>
              {bakedRecipes.length > 0
                ? 'Could not load the rest of the recipes'
                : 'Recipes could not be loaded'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button variant="ghost" onClick={() => window.location.reload()}>
              Reload the page
            </Button>
          </CardContent>
        </Card>
      </>
    );
  }

  // data-loading marks any element whose content is still loading, for tests
  // (the flush in vitest.setup waits on it) and future test tooling.
  // aria-busy is the global state for the same thing: the region is still
  // filling in (a plain div cannot take an aria-label).
  if (bakedRecipes.length > 0) {
    return (
      <div data-loading aria-busy="true">
        <LinkList header={listHeader} items={bakedRecipes} renderItem={renderRecipe} />
      </div>
    );
  }

  // Enough placeholders to fill the viewport (or the shorter list, whichever
  // is smaller) — the real list replaces them wholesale, and the CSS cap keeps
  // the placeholder to one screenful on any viewport.
  const skeletonRows = Math.max(1, Math.min(recipeCount ?? 1, SKELETON_ROWS));

  return (
    <div data-loading aria-busy="true">
      <LinkList
        header={listHeader}
        items={Array.from({ length: skeletonRows }, (_, row) => row)}
        renderItem={(row) => <SkeletonListItem key={row} />}
      />
    </div>
  );
}

/**
 * The page's list area: the loading state while the catalog lands, the search
 * results while a search is running, or the page's own recipe list.
 */
function RecipeListArea({
  catalogLoading,
  failed,
  listHeader,
  recipeCount,
  bakedRecipes,
  allRecipes,
  searchTerm,
  isSearching,
}: {
  catalogLoading: boolean;
  failed: boolean;
  listHeader: string;
  recipeCount: number | undefined;
  bakedRecipes: (RecipeListItem | QuantityRecipeListItem)[];
  allRecipes: (RecipeListItem | QuantityRecipeListItem)[];
  searchTerm: string | null;
  isSearching: boolean;
}) {
  if (catalogLoading) {
    return (
      <CatalogListState
        failed={failed}
        listHeader={listHeader}
        recipeCount={recipeCount}
        bakedRecipes={bakedRecipes}
      />
    );
  }

  if (allRecipes.length === 0) {
    return null;
  }

  if (isSearching) {
    return (
      <RecipeSearchableList
        items={allRecipes}
        renderItem={renderRecipe}
        searchTerm={searchTerm}
        emptyState={
          <>
            <Card className="mx-(--page-inset) my-4">
              <CardHeader>
                <CardTitle>No results found</CardTitle>
              </CardHeader>
            </Card>
            <SearchAllLink searchTerm={searchTerm} />
          </>
        }
      />
    );
  }

  return <LinkList header={listHeader} items={allRecipes} renderItem={renderRecipe} />;
}

/**
 * Whether the page reads in two columns from lg: it needs a recipe list to
 * show (the catalog's rows once they land, or the count the page knows while
 * they load — so the split never pops in after the fetch) and reference
 * content to set beside it. A search replaces the page with its results, and
 * a page with no recipes leaves the reference content on its own, so both
 * keep the one reading column.
 *
 * `underTitle` (the header band's chips) rides above the split, not in the
 * left column, so it never earns one: only content the column will actually
 * show does.
 */
function splitsIntoColumns({
  isSearching,
  allRecipes,
  catalogLoading,
  recipeCount,
  hasReferenceContent,
}: {
  isSearching: boolean;
  allRecipes: (RecipeListItem | QuantityRecipeListItem)[];
  catalogLoading: boolean;
  recipeCount: number | undefined;
  hasReferenceContent: boolean;
}) {
  const hasList = allRecipes.length > 0 || (catalogLoading && (recipeCount ?? 0) > 0);

  return !isSearching && hasList && hasReferenceContent;
}

/**
 * The search island of a page listing recipes: the search header, and the
 * page's recipes, searchable through the shared search index.
 *
 * The page's other content comes from the server as `children` (the reference
 * column: the video, the description, the substitutes, the taxonomy tree) and
 * `footer` (the fix-this-page card under the list); both hide while a search
 * is active, when the search results replace the page.
 *
 * From lg the page reads in two columns whenever it has that reference
 * content beside a recipe list: the header band (the title and its chips)
 * spans the wide column, the reference content takes the narrower left track
 * and the list sits in the right one — so the recipes are on screen next to
 * the reference instead of a scroll below it. A search or an empty list
 * collapses the page back to the one reading column.
 *
 * Where the page passes `recipes`, those rows ship baked in the static HTML.
 * Where it passes `catalogKey` instead, the whole list resolves at runtime
 * from the shared catalog (fetched once per session, shared across pages) —
 * including inside a search, which matches the full list rather than a partial
 * one. Until the fetch lands a loading state stands in (a failed fetch
 * surfaces a reload affordance); a page whose catalog key the catalog does
 * not carry renders no list.
 */
export default function SearchableRecipePage({
  title,
  recipes,
  catalogKey,
  recipeCount,
  listHeader,
  underTitle,
  children,
  hasReferenceContent,
  footer,
}: {
  title?: string;
  /** Rendered under the header's title (the category page's pill row). */
  underTitle?: ReactNode;
  /** Rows baked into the static HTML: a page's whole list when it resolves
   * from `recipes`, or the first rows of a catalog-driven list, shown until
   * the catalog lands (and replaced by the full list when it does). */
  recipes?: (RecipeListItem | QuantityRecipeListItem)[];
  /** The page's key in the shared catalog, to render its list from there. */
  catalogKey?: string;
  /** How many recipes the page has, known from the data without any rows. */
  recipeCount?: number;
  listHeader: string;
  children?: ReactNode;
  /** Whether `children` will show anything in the reference column. A page
   * whose blocks all own their empty state passes whether any of them has
   * data: an empty column earns no split, and the page keeps the one reading
   * column. Defaults to `children` being there at all. */
  hasReferenceContent?: boolean;
  footer?: ReactNode;
}) {
  const [searchTerm, setSearchTerm] = useQueryState('search');
  const isSearching = searchTerm != null && searchTerm.trim() !== '';
  const fromCatalog = catalogKey != null;

  const { value: catalog, failed } = useSharedJson({
    load: loadCatalog,
    getLoaded: getLoadedCatalog,
    enabled: fromCatalog,
    // The list is the page's main content, so it loads right away rather
    // than waiting for idle time (search on it covers only the catalog).
    urgent: true,
  });

  const allRecipes = useMemo(() => {
    if (catalogKey == null) return recipes ?? [];

    return getCatalogList(catalog, catalogKey);
  }, [recipes, catalogKey, catalog]);

  const catalogLoading = fromCatalog && catalog == null;
  const twoColumns = splitsIntoColumns({
    isSearching,
    allRecipes,
    catalogLoading,
    recipeCount,
    hasReferenceContent: hasReferenceContent ?? children != null,
  });

  const list = (
    <RecipeListArea
      catalogLoading={catalogLoading}
      failed={failed}
      listHeader={listHeader}
      recipeCount={recipeCount}
      bakedRecipes={recipes ?? []}
      allRecipes={allRecipes}
      searchTerm={searchTerm}
      isSearching={isSearching}
    />
  );

  return (
    <PageColumn width={twoColumns ? 'wide' : 'reading'}>
      {!fromCatalog && allRecipes.length === 0 && title != null ? (
        <AppHeader title={title} underTitle={underTitle} />
      ) : (
        <SearchHeader
          title={title}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          underTitle={underTitle}
        />
      )}
      {twoColumns ? (
        // The reference content keeps the narrower track and the list the
        // wider one: the rows are what the page is for, the cards beside them
        // are what the reader checks against. Neither column pins: a
        // category's taxonomy tree runs well past one screen. The footer
        // card rides the list's column — a card spanning the wide column
        // would be past the frame's shear width.
        <SplitColumns
          ratio="aside"
          first={children}
          second={
            <>
              {list}
              {footer}
            </>
          }
        />
      ) : (
        <>
          {!isSearching && children}
          {list}
          {!isSearching && footer}
        </>
      )}
    </PageColumn>
  );
}
