import type { Source } from '@cocktails/data';
import { cn } from 'cn';
import type { Route } from 'next';
import Link from 'next/link';
import { buttonVariants } from '#/components/ui/button-variants';

/**
 * The source card's way back to the source's own page, which lists every
 * recipe the book, channel or podcast has — the card sits on one recipe's
 * page, that page shows them all. No url means the card is on the source's
 * page already: nothing to link to.
 *
 * The visible label is short; the source's name rides along for screen
 * readers, so the links of two cards never read alike.
 */
export default function SourceRecipesLink({
  source,
  sourceUrl,
}: {
  source: Pick<Source, 'name' | 'recipeAmount'>;
  sourceUrl?: Route<`/source/${string}/${string}`>;
}) {
  if (sourceUrl == null) return null;

  return (
    <Link
      href={sourceUrl}
      // Same text button as the book card's Browse book link: the plain
      // `--primary` jade drops under 4.5:1 on the glass plate, the light
      // jade holds ~9:1.
      className={cn(buttonVariants({ variant: 'text' }), 'text-(--primary-light)')}
    >
      All {source.recipeAmount} {source.recipeAmount === 1 ? 'recipe' : 'recipes'}
      <span className="sr-only"> from {source.name}</span>
    </Link>
  );
}
