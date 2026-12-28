import type { Attribution, Recipe } from '@cocktails/data';
import { getRecipeStylesFor } from '@cocktails/data/styles';
import { ArrowUpRight } from 'lucide-react';
import { P, match } from 'ts-pattern';
import { LinkListItem } from '#/components/list/LinkList';
import { ListSubheader } from '#/components/ui/list';
import { getAuthorRecipesUrl, getBarRecipesUrl } from '#/modules/url';
import RecipeStyles from '../RecipeStyles';

const attributionRelationLabels = {
  'recipe author': 'created by',
  'adapted by': 'adapted by',
  bar: 'served at',
  book: 'documented by',
} as const;

function getAttributionView(attribution: Attribution) {
  return (
    match(attribution)
      .with(
        { relation: P.union('recipe author', 'adapted by') },
        ({ relation, source }) => ({
          key: `${relation}:${source}`,
          href: getAuthorRecipesUrl(source),
          label: attributionRelationLabels[relation],
          location: undefined,
          externalUrl: undefined,
        }),
      )
      .with({ relation: 'bar' }, ({ relation, source, location }) => ({
        key: `${relation}:${source}`,
        href: getBarRecipesUrl({ name: source, location }),
        label: attributionRelationLabels[relation],
        location,
        externalUrl: undefined,
      }))
      // Only book attributions keep an external url — author and bar urls
      // live on the entity files and their list pages.
      .with({ relation: 'book' }, ({ relation, source, url }) => ({
        key: `${relation}:${source}`,
        href: undefined,
        label: attributionRelationLabels[relation],
        location: undefined,
        externalUrl: url,
      }))
      .exhaustive()
  );
}

/**
 * The recipe's Origins card: where the drink comes from — who made and
 * served it (`served at`, `created by`…) and the styles it belongs to (a
 * `Style` row of chips linking each style's list page) — one surface block
 * under one `Origins` label. A recipe with neither renders nothing.
 */
export default function RecipeAttributionList({ recipe }: { recipe: Recipe }) {
  const styles = getRecipeStylesFor(recipe);

  if (recipe.attributions.length === 0 && styles.length === 0) return null;

  return (
    <>
      <ListSubheader id="origins-subheader">Origins</ListSubheader>
      {/* The card block holds LinkListItem rows (li's), so it is a ul to
          keep the list content model valid; the subheader sits above it, a
          sibling rather than a div inside the list. */}
      <ul aria-labelledby="origins-subheader" className="my-2 surface">
        {recipe.attributions.map((attribution) => {
          const { key, href, label, location, externalUrl } =
            getAttributionView(attribution);

          const content = (
            <span>
              <span className="text-muted-foreground">{`${label} `}</span>
              {attribution.source}
            </span>
          );

          return (
            <LinkListItem
              key={key}
              href={href}
              primary={
                href == null && externalUrl ? (
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                  >
                    {content}
                    <ArrowUpRight className="size-6" />
                  </a>
                ) : (
                  content
                )
              }
              secondary={location}
            />
          );
        })}
        <RecipeStyles styles={styles} />
      </ul>
    </>
  );
}
