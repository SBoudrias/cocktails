'use client';

import { cn } from 'cn';
import { useQueryState } from 'nuqs';
import { useCallback, useMemo } from 'react';
import { LinkRow } from '#/components/list/LinkList';
import RecipeLinkListItem from '#/components/list/RecipeLinkListItem';
import VirtualGroupedList from '#/components/list/VirtualGroupedList';
import RecipeSearchableList from '#/components/search/RecipeSearchableList';
import SearchHeader from '#/components/search/SearchHeader';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
import { ListSubheader } from '#/components/ui/list';
import { useSearchIndex } from '#/hooks/useSearchIndex';
import { byNameListConfig } from '#/modules/lists/by-name';
import { groupByName } from '#/modules/lists/groupByName';
import { getEntitySuggestions } from '#/modules/search/entitySuggestions';
import type { getRecipeUrl } from '#/modules/url';
import { isRecipeUrl } from '#/modules/url';
import EntitySuggestions from '../EntitySuggestions';

type Row = { href: ReturnType<typeof getRecipeUrl>; name: string; source: string };

/**
 * The whole A–Z list of recipes, as one virtualized list. The static HTML
 * carries the first letters; every other row comes from the shared search
 * index, which the all-recipes page loads right away.
 */
export default function AllRecipesList({
  groups: initialGroups,
  initialRecipes,
}: {
  groups: { label: string; count: number }[];
  initialRecipes: Row[];
}) {
  const [searchTerm, setSearchTerm] = useQueryState('search');
  const index = useSearchIndex({ urgent: true });

  const { groups, recipes } = useMemo(() => {
    if (index == null) return { groups: initialGroups, recipes: initialRecipes };

    const indexGroups = groupByName(
      Object.entries(index).flatMap(([href, entry]) =>
        isRecipeUrl(href) && 'source' in entry
          ? [{ href, name: entry.name, source: entry.source }]
          : [],
      ),
    );
    return {
      groups: indexGroups.map((group) => ({
        label: group.label,
        count: group.items.length,
      })),
      recipes: indexGroups.flatMap((group) => group.items),
    };
  }, [index, initialGroups, initialRecipes]);

  // While the index has not loaded, no suggestions: the recipes below still
  // match by name, and the section appears once the index lands.
  const entitySuggestions = useMemo(
    () => getEntitySuggestions(index, searchTerm),
    [index, searchTerm],
  );

  const renderRecipe = useCallback(
    (recipe: Row): React.ReactNode => (
      <RecipeLinkListItem
        key={recipe.href}
        href={recipe.href}
        name={recipe.name}
        source={recipe.source}
      />
    ),
    [],
  );

  // The virtualized list's rows: the same row content without the <li>, which
  // its own listitem block carries (see VirtualGroupedList).
  const renderRecipeRow = useCallback(
    (recipe: Row): React.ReactNode => (
      <LinkRow href={recipe.href} primary={recipe.name} secondary={recipe.source} />
    ),
    [],
  );

  const emptyState = (
    <Card className="m-4">
      <CardHeader>
        <CardTitle>No results found</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">
          No recipes or ingredients matched the search term &quot;{searchTerm}&quot;
        </p>
      </CardContent>
    </Card>
  );

  // A search with entity matches splits at lg: the suggestions ride a sticky
  // 320px companion column beside the recipe results instead of pushing them
  // down a screen. Without matches the results stay a centered 700px column
  // like the list.
  const hasSuggestions = entitySuggestions.length > 0;

  return (
    // One wrapper across the toggle — the header keeps its place in the tree,
    // so switching into a search never remounts the searchbox mid-keystroke.
    // The list column is 700px of rows plus the docked rail beside them, with
    // the page title on the same left edge as the rows.
    <div className={cn(!searchTerm && 'md:mx-auto md:w-full md:max-w-[748px]')}>
      <SearchHeader
        title="All Recipes"
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
      />
      {searchTerm ? (
        // From md up the results clear the app bar by the same 1rem the
        // suggestion column sticks at, so the two columns start on one line.
        <div
          className={cn(
            'mx-auto w-full max-w-[700px] md:pt-3 lg:pt-4',
            hasSuggestions &&
              'lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6',
          )}
        >
          {/* First in the DOM so a reader meets the entities before the
            recipes, and placed in the second column by grid slot. */}
          <div
            className={cn(
              hasSuggestions &&
                'lg:sticky lg:top-[calc(var(--app-bar-height)+1rem)] lg:col-start-2 lg:row-start-1 lg:[&_ul.surface]:mt-0',
            )}
          >
            {/* Visual column labels, only once the split has made the
                columns look like two separate lists: the lists already
                name themselves for assistive tech. */}
            {hasSuggestions && (
              <ListSubheader aria-hidden className="my-0 hidden pt-0 pb-2 lg:block">
                Matching
              </ListSubheader>
            )}
            <EntitySuggestions suggestions={entitySuggestions} />
          </div>
          <div
            className={cn(
              hasSuggestions && 'lg:col-start-1 lg:row-start-1 lg:[&_ul.surface]:mt-0',
            )}
          >
            {hasSuggestions && (
              <ListSubheader aria-hidden className="my-0 hidden pt-0 pb-2 lg:block">
                Recipes
              </ListSubheader>
            )}
            <RecipeSearchableList
              items={recipes}
              config={byNameListConfig}
              renderItem={renderRecipe}
              searchTerm={searchTerm}
              emptyState={emptyState}
            />
          </div>
        </div>
      ) : (
        <VirtualGroupedList
          groups={groups}
          items={recipes}
          renderItem={renderRecipeRow}
        />
      )}
    </div>
  );
}
