'use client';

import { useQueryState } from 'nuqs';
import PageColumn from '#/components/layout/PageColumn';
import { LinkListItem } from '#/components/list/LinkList';
import ListControls from '#/components/list/ListControls';
import SearchableList from '#/components/search/SearchableList';
import SearchHeader from '#/components/search/SearchHeader';
import { Card, CardHeader, CardTitle } from '#/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group';
import useLocalStorage from '#/hooks/useLocalStorage';
import { byLocationListConfig } from '#/modules/lists/by-location';
import { byNameListConfig } from '#/modules/lists/by-name';
import { getBarSearchText } from '#/modules/search/searchText';
import { getBarRecipesUrl } from '#/modules/url';

type Bar = { name: string; location?: string; recipeCount: number };

type GroupMode = 'alpha' | 'city';

/**
 * The bars list: the one entity list that is a client island, because its
 * grouping toggle (localStorage) and the rows' location sub-label react to
 * client state the server page cannot render.
 */
export default function BarList({ bars }: { bars: Bar[] }) {
  const [searchTerm, setSearchTerm] = useQueryState('search');
  const [groupMode, setGroupMode] = useLocalStorage<GroupMode>('bars-grouping', 'alpha');

  const hasLocations = bars.some((bar) => bar.location);
  const isSearching = searchTerm != null && searchTerm.trim() !== '';
  const isCityMode = hasLocations && groupMode === 'city';

  const listConfig = isCityMode ? byLocationListConfig : byNameListConfig;

  // City-mode groups carry the full location in their header, so the item
  // sub-label would only repeat it. Keep it anywhere the list is flat.
  const showLocation = !isCityMode || isSearching;

  return (
    <PageColumn>
      <SearchHeader
        title="All Bars"
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        underTitle={
          hasLocations && !isSearching ? (
            <ListControls>
              <ToggleGroup
                value={groupMode}
                onChange={(newValue) => {
                  if (newValue === 'alpha' || newValue === 'city') {
                    setGroupMode(newValue);
                  }
                }}
                aria-label="Bar grouping"
              >
                <ToggleGroupItem value="alpha">A-Z</ToggleGroupItem>
                <ToggleGroupItem value="city">By City</ToggleGroupItem>
              </ToggleGroup>
            </ListControls>
          ) : undefined
        }
      />
      <SearchableList
        items={bars}
        getSearchText={getBarSearchText}
        config={listConfig}
        renderItem={(bar) => (
          <LinkListItem
            key={bar.name + (bar.location ?? '')}
            href={getBarRecipesUrl(bar)}
            primary={bar.name}
            secondary={showLocation ? bar.location : undefined}
            count={bar.recipeCount}
          />
        )}
        searchTerm={searchTerm}
        emptyState={
          <Card className="mx-(--page-inset) my-4">
            <CardHeader>
              <CardTitle>No results found</CardTitle>
            </CardHeader>
          </Card>
        }
      />
    </PageColumn>
  );
}
