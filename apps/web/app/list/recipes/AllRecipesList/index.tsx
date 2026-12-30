'use client';

import { useQueryState } from 'nuqs';
import { useCallback, useMemo } from 'react';
import { LinkRow } from '#/components/list/LinkList';
import RecipeLinkListItem from '#/components/list/RecipeLinkListItem';
import VirtualGroupedList from '#/components/list/VirtualGroupedList';
import RecipeSearchableList from '#/components/search/RecipeSearchableList';
import SearchHeader from '#/components/search/SearchHeader';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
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

  return (
    <>
      {/* The page heading rides the reading column; the grouped list below
          takes the shell's full width so its own grid can center the rows at
          the same width with the rail docked beside them. */}
      <div className="md:mx-auto md:w-full md:max-w-(--reading-max-w)">
        <SearchHeader
          title="All Recipes"
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
        />
      </div>
      {searchTerm ? (
        // The search results keep the reading column the rows have: the
        // entity suggestions stack above them, so a match appearing while the
        // reader types never moves the results sideways.
        <div className="mx-auto w-full max-w-(--reading-max-w) pt-2">
          <EntitySuggestions suggestions={entitySuggestions} />
          <RecipeSearchableList
            items={recipes}
            config={byNameListConfig}
            renderItem={renderRecipe}
            searchTerm={searchTerm}
            emptyState={emptyState}
          />
        </div>
      ) : (
        <VirtualGroupedList
          groups={groups}
          items={recipes}
          renderItem={renderRecipeRow}
        />
      )}
    </>
  );
}
