'use client';

import { ChevronRight } from 'lucide-react';
import { useQueryState } from 'nuqs';
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import AppHeader from '#/components/AppHeader';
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
        <Card className="m-2">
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
 * The search island of a page listing recipes: the search header, and the
 * page's recipes, searchable through the shared search index.
 *
 * The page's other content comes from the server as `children` (above the
 * recipe list) and `footer` (below it); both hide while a search is active,
 * when the search results replace the page.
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

  return (
    // The single-column reading cap: until the recipe pages grow their own
    // two-column layout, their content column stays narrow enough that no
    // card shears past its 668px limit on the wide shell.
    <div className="mx-auto w-full max-w-[640px]">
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
      {!isSearching && children}
      {catalogLoading ? (
        <CatalogListState
          failed={failed}
          listHeader={listHeader}
          recipeCount={recipeCount}
          bakedRecipes={recipes ?? []}
        />
      ) : (
        allRecipes.length > 0 &&
        (isSearching ? (
          <RecipeSearchableList
            items={allRecipes}
            renderItem={renderRecipe}
            searchTerm={searchTerm}
            emptyState={
              <>
                <Card className="m-4">
                  <CardHeader>
                    <CardTitle>No results found</CardTitle>
                  </CardHeader>
                </Card>
                <SearchAllLink searchTerm={searchTerm} />
              </>
            }
          />
        ) : (
          <LinkList header={listHeader} items={allRecipes} renderItem={renderRecipe} />
        ))
      )}
      {!isSearching && footer}
    </div>
  );
}
