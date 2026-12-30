'use client';

import type { Book } from '@cocktails/data';
import { useQueryState } from 'nuqs';
import { useCallback, useMemo } from 'react';
import SourceAboutCard from '#/components/card/SourceAboutCard';
import IndexedList from '#/components/IndexedList';
import PageColumn from '#/components/layout/PageColumn';
import ListControls from '#/components/list/ListControls';
import RecipeLinkListItem from '#/components/list/RecipeLinkListItem';
import RecipeSearchableList from '#/components/search/RecipeSearchableList';
import SearchAllLink from '#/components/search/SearchAllLink';
import SearchHeader from '#/components/search/SearchHeader';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group';
import useLocalStorage from '#/hooks/useLocalStorage';
import { createByChapterListConfig } from '#/modules/lists/by-chapter';
import { byNameListConfig } from '#/modules/lists/by-name';
import type { RecipeListItem } from '#/modules/recipe/recipeListItem';

type GroupMode = 'chapter' | 'alphabetical';

export default function BookSourceList({
  source,
  recipes,
}: {
  source: Book;
  recipes: RecipeListItem[];
}) {
  const [searchTerm, setSearchTerm] = useQueryState('search');
  const [groupMode, setGroupMode] = useLocalStorage<GroupMode>(
    'book-grouping',
    'chapter',
  );

  const hasChapters = recipes.some((r) => r.chapter);
  const isSearching = searchTerm != null && searchTerm.trim() !== '';

  const chapterConfig = useMemo(() => createByChapterListConfig(recipes), [recipes]);

  const renderRecipe = useCallback(
    (recipe: RecipeListItem): React.ReactNode => (
      <RecipeLinkListItem
        key={recipe.href}
        href={recipe.href}
        name={recipe.name}
        source={recipe.source}
      />
    ),
    [],
  );

  // Chapter-grouped rows sit under a header that already names the chapter;
  // repeating it in each row's secondary line is noise, so rows only carry
  // the book name there.
  const renderRecipeWithoutChapter = useCallback(
    (recipe: RecipeListItem): React.ReactNode => (
      <RecipeLinkListItem
        key={recipe.href}
        href={recipe.href}
        name={recipe.name}
        source={source.name}
      />
    ),
    [source.name],
  );

  const emptyState = (
    <>
      <Card className="mx-(--page-inset) my-4">
        <CardHeader>
          <CardTitle>No results found</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            No recipes matched the search term &quot;{searchTerm}&quot;
          </p>
        </CardContent>
      </Card>
      <SearchAllLink searchTerm={searchTerm} />
    </>
  );

  // When searching, use SearchableList
  if (isSearching) {
    return (
      <PageColumn>
        <SearchHeader searchTerm={searchTerm} onSearchChange={setSearchTerm} />
        <RecipeSearchableList
          items={recipes}
          renderItem={renderRecipe}
          searchTerm={searchTerm}
          emptyState={emptyState}
        />
      </PageColumn>
    );
  }

  const isChapterGrouped = hasChapters && groupMode === 'chapter';

  const listConfig = isChapterGrouped ? chapterConfig : byNameListConfig;
  const listRenderRecipe = isChapterGrouped ? renderRecipeWithoutChapter : renderRecipe;

  return (
    <PageColumn>
      <SearchHeader
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        underTitle={
          <>
            <SourceAboutCard
              source={source}
              pageHeading
              className="mx-(--page-inset) my-4"
            />
            {hasChapters && (
              <ListControls>
                <GroupModeToggle value={groupMode} onChange={setGroupMode} />
              </ListControls>
            )}
          </>
        }
      />
      {/* The index bar follows the grouping: one dot per chapter in chapter
        mode, one dot per letter in A-Z mode */}
      <IndexedList items={recipes} config={listConfig} renderItem={listRenderRecipe} />
    </PageColumn>
  );
}

function GroupModeToggle({
  value,
  onChange,
}: {
  value: GroupMode;
  onChange: (value: GroupMode) => void;
}) {
  return (
    <ToggleGroup value={value} onChange={onChange} aria-label="Recipe grouping">
      <ToggleGroupItem value="chapter">By Chapter</ToggleGroupItem>
      <ToggleGroupItem value="alphabetical">A-Z</ToggleGroupItem>
    </ToggleGroup>
  );
}
