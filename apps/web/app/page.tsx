import type { Source } from '@cocktails/data';
import { getRecentlyAddedRecipes } from '@cocktails/data/recipes';
import { getAllSources } from '@cocktails/data/sources';
import { Book, Calculator, History, Podcast, Search } from 'lucide-react';
import { siYoutube } from 'simple-icons';
import AppHeader from '#/components/AppHeader';
import BrandIcon from '#/components/icons/BrandIcon';
import JsonLd from '#/components/JsonLd';
import PageColumn from '#/components/layout/PageColumn';
import SplitColumns from '#/components/layout/SplitColumns';
import CalculatorTiles from '#/components/list/CalculatorTiles';
import { LinkListItem } from '#/components/list/LinkList';
import { List, ListSubheader } from '#/components/ui/list';
import { getOrganizationJsonLd, getWebsiteJsonLd } from '#/modules/structuredData/home';
import {
  getAuthorListUrl,
  getBarListUrl,
  getBottleListUrl,
  getIngredientListUrl,
  getRecentlyAddedUrl,
  getRecipeListUrl,
  getSourceUrl,
  getStyleListUrl,
  getTaxonomyListUrl,
} from '#/modules/url';

// The root layout's `title.default` is the home page's title; a string here
// would get the layout's brand template appended to it.

// A home section: an icon- and title-bearing subheader over a surface block
// of rows. LinkList can't draw this — its header is a plain string and its
// rows sit in a surface block — so the scaffold gets a page-local helper.
// The group is one <li> of the outer list: the subheader div and the <ul>
// of rows both sit inside it, so every <ul> directly contains only <li>
// (Lighthouse's list / listitem audits).
function HomeSection({
  icon,
  title,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li>
      <ListSubheader>
        <span className="flex items-center gap-2">
          {icon}
          {title}
        </span>
      </ListSubheader>
      <ul className="surface">{children}</ul>
    </li>
  );
}

function SourceListItem({ source }: { source: Source }) {
  return (
    <LinkListItem
      href={getSourceUrl(source)}
      primary={source.name}
      count={source.recipeAmount}
    />
  );
}

export default async function HomePage() {
  const [sources, recentlyAddedRecipes] = await Promise.all([
    getAllSources(),
    getRecentlyAddedRecipes(),
  ]);

  const {
    book: books = [],
    'youtube-channel': ytChannels = [],
    podcast: podcasts = [],
  } = Object.groupBy(sources, (source) => source.type);

  return (
    <>
      <JsonLd data={getWebsiteJsonLd()} />
      <JsonLd data={getOrganizationJsonLd()} />
      <PageColumn width="wide">
        <AppHeader title="Indexotica" />
        {/* From lg the two entry links pair up, and the four browsing hubs
            split into two balanced lists (books and podcasts beside the video
            channels and the other lists). Below lg each SplitColumns is a
            plain stack: the page reads as the one column it always has. */}
        <SplitColumns
          ratio="even"
          first={
            <List className="mt-4">
              <li>
                <ul className="surface">
                  <LinkListItem
                    href={getRecipeListUrl()}
                    leading={<Search className="size-6 text-foreground" />}
                    primary="All Recipes"
                  />
                </ul>
              </li>
            </List>
          }
          second={
            recentlyAddedRecipes.length > 0 && (
              <List className="mt-4">
                <li>
                  <ul className="surface">
                    <LinkListItem
                      href={getRecentlyAddedUrl()}
                      leading={<History className="size-6 text-foreground" />}
                      primary="Recently Added"
                    />
                  </ul>
                </li>
              </List>
            )
          }
        />
        <List>
          {/* The calculators break the row-of-lists rhythm: their subheader
            sits above a grid of square icon tiles (CalculatorTiles) instead
            of a surface block of rows. */}
          <li>
            <ListSubheader>
              <span className="flex items-center gap-2">
                <Calculator className="size-6" />
                Calculators
              </span>
            </ListSubheader>
            <CalculatorTiles />
          </li>
        </List>
        <SplitColumns
          ratio="even"
          first={
            <List>
              <HomeSection icon={<Book className="size-6" />} title="By Books">
                {books.map((source) => (
                  <SourceListItem source={source} key={source.name} />
                ))}
              </HomeSection>
              <HomeSection icon={<Podcast className="size-6" />} title="By Podcasts">
                {podcasts.map((source) => (
                  <SourceListItem source={source} key={source.name} />
                ))}
              </HomeSection>
            </List>
          }
          second={
            <List>
              <HomeSection
                icon={<BrandIcon icon={siYoutube} size="lg" />}
                title="By Youtube Channels"
              >
                {ytChannels.map((source) => (
                  <SourceListItem source={source} key={source.name} />
                ))}
              </HomeSection>
              <HomeSection title="Other lists">
                <LinkListItem href={getStyleListUrl()} primary="By Style" />
                <LinkListItem href={getTaxonomyListUrl()} primary="By Taxonomy" />
                <LinkListItem href={getAuthorListUrl()} primary="By Author" />
                <LinkListItem href={getBarListUrl()} primary="By Bar" />
                <LinkListItem href={getBottleListUrl()} primary="All Bottles" />
                <LinkListItem href={getIngredientListUrl()} primary="All Ingredients" />
              </HomeSection>
            </List>
          }
        />
      </PageColumn>
    </>
  );
}
