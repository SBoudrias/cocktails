import slugify from '@sindresorhus/slugify';
import { P, match } from 'ts-pattern';
import type { AuthorCredit, BarCredit } from '../types/Credit.ts';
import type { Recipe } from '../types/Recipe.ts';
import memo from './memo';
import { getAllRecipes } from './recipes';

/** One author one recipe credits, keyed by the slug of their page. */
type CreditedAuthor = { slug: string; name: string };

/** One bar one recipe credits, keyed by the slug of its page. */
type CreditedBar = { slug: string; name: string; location?: string };

/**
 * The authors and bars one recipe credits, keyed by the slug of the page that
 * lists them — the slug is the routing key, so it is what the counts below
 * group on. A recipe credits a name at most once: the same author listed as
 * writer and adapter is one reference, not two. Where two spellings share a
 * slug, the first credited name and the latest stated location are the ones
 * kept.
 */
export function toRecipeCredits(attributions: Recipe['attributions']): {
  authors: Map<string, CreditedAuthor>;
  bars: Map<string, CreditedBar>;
} {
  const authors = new Map<string, CreditedAuthor>();
  const bars = new Map<string, CreditedBar>();

  for (const attribution of attributions) {
    match(attribution)
      .with({ relation: P.union('recipe author', 'adapted by') }, ({ source }) => {
        const slug = slugify(source);
        // The first spelling a recipe credits is the one it keeps.
        if (!authors.has(slug)) authors.set(slug, { slug, name: source });
      })
      .with({ relation: 'bar' }, ({ source, location }) => {
        const slug = slugify(`${source} ${location ?? ''}`);
        const credited = bars.get(slug);
        const mergedLocation = location ?? credited?.location;
        bars.set(slug, {
          slug,
          name: credited?.name ?? source,
          ...(mergedLocation ? { location: mergedLocation } : {}),
        });
      })
      .otherwise(() => undefined);
  }

  return { authors, bars };
}

const byCreditName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name);

const byBarName = (a: BarCredit, b: BarCredit) =>
  byCreditName(a, b) || (a.location ?? '').localeCompare(b.location ?? '');

/** One recipe more credited to an author: the first credited name is the one kept. */
function countAuthorCredit(
  counted: AuthorCredit | undefined,
  { slug, name }: CreditedAuthor,
): AuthorCredit {
  return {
    slug,
    name: counted?.name ?? name,
    recipeCount: (counted?.recipeCount ?? 0) + 1,
  };
}

/**
 * One recipe more credited to a bar: the first credited name is the one kept,
 * and the latest stated location is.
 */
function countBarCredit(
  counted: BarCredit | undefined,
  { slug, name, location }: CreditedBar,
): BarCredit {
  const mergedLocation = location ?? counted?.location;
  return {
    slug,
    name: counted?.name ?? name,
    ...(mergedLocation ? { location: mergedLocation } : {}),
    recipeCount: (counted?.recipeCount ?? 0) + 1,
  };
}

/**
 * How many recipes credit each author and each bar, counted once per recipe.
 * One walk serves both lists, since they read the same attributions; each is
 * sorted by name so the pages lay out the same on every build. Where two
 * spellings share a slug, the first credited name and the latest stated
 * location are the ones kept.
 */
export function countCredits(recipes: Recipe[]): {
  authors: AuthorCredit[];
  bars: BarCredit[];
} {
  const authors = new Map<string, AuthorCredit>();
  const bars = new Map<string, BarCredit>();

  for (const recipe of recipes) {
    const credited = toRecipeCredits(recipe.attributions);

    for (const author of credited.authors.values()) {
      authors.set(author.slug, countAuthorCredit(authors.get(author.slug), author));
    }
    for (const bar of credited.bars.values()) {
      bars.set(bar.slug, countBarCredit(bars.get(bar.slug), bar));
    }
  }

  return {
    authors: [...authors.values()].toSorted(byCreditName),
    bars: [...bars.values()].toSorted(byBarName),
  };
}

const getCredits = memo(async () => countCredits(await getAllRecipes()));

/** Every author the catalogue credits, with the number of recipes crediting them. */
export async function getAuthorCredits(): Promise<AuthorCredit[]> {
  return (await getCredits()).authors;
}

/** Every bar the catalogue credits, with the number of recipes crediting it. */
export async function getBarCredits(): Promise<BarCredit[]> {
  return (await getCredits()).bars;
}
