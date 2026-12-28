import type { Route } from 'next';
import Link from 'next/link';
import { buttonVariants } from '#/components/ui/button-variants';

/**
 * The source card's way back to the source's own page, which lists every
 * recipe the book, channel or podcast has — the card sits on one recipe's
 * page, that page shows them all.
 *
 * The visible label is short; the source's name rides along for screen
 * readers, so the links of two cards never read alike.
 */
export default function SourceRecipesLink({
  sourceUrl,
  recipeAmount,
  sourceName,
}: {
  sourceUrl: Route<`/source/${string}/${string}`>;
  recipeAmount: number;
  sourceName: string;
}) {
  return (
    <Link href={sourceUrl} className={buttonVariants({ variant: 'text' })}>
      All {recipeAmount} {recipeAmount === 1 ? 'recipe' : 'recipes'}
      <span className="sr-only"> from {sourceName}</span>
    </Link>
  );
}
