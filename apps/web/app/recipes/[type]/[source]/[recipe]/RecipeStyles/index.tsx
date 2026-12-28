import type { Recipe } from '@cocktails/data';
import { getRecipeStylesFor } from '@cocktails/data/styles';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { ListSubheader } from '#/components/ui/list';
import { getStyleRecipesUrl } from '#/modules/url';

/** A style pill: the bordered chip a category's hierarchy card wears, taller
 * for a thumb, with a trailing chevron so it reads as a tap target and not a
 * static tag. */
const stylePillClass =
  'inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-border bg-primary/14 px-3 py-1 text-xs text-foreground transition-colors outline-none hover:border-primary/45 hover:bg-primary/26 focus-visible:ring-3 focus-visible:ring-ring/50';

/**
 * The recipe's styles as links to their list pages (Tiki, Daiquiri family,
 * Flip…), read after the recipe itself: a drink leads on to its family once
 * the reader is done making it, and the top of the page stays about making
 * the drink. Membership is the same `matches` predicate the style page
 * filters on (`getRecipeStylesFor`).
 */
export default function RecipeStyles({ recipe }: { recipe: Recipe }) {
  const headingId = useId();
  const styles = getRecipeStylesFor(recipe);

  if (styles.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="my-2">
      <ListSubheader id={headingId}>Styles</ListSubheader>
      <ul aria-labelledby={headingId} className="mx-4 flex flex-wrap items-center gap-2">
        {styles.map((style) => (
          <li key={style.slug} className="max-w-full min-w-0">
            <Link href={getStyleRecipesUrl(style)} className={stylePillClass}>
              {style.name}
              <span className="sr-only"> recipes</span>
              <ChevronRight
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
