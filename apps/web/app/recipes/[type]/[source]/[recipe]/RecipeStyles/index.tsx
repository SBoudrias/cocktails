import type { Recipe } from '@cocktails/data';
import { getRecipeStylesFor } from '@cocktails/data/styles';
import Link from 'next/link';
import { chipClass } from '#/components/ui/chip';
import { getStyleRecipesUrl } from '#/modules/url';

/**
 * The recipe's styles as links to their list pages (Tiki, Sour family, Flip…):
 * a style page lists the recipes it matches, so this is the way back from a
 * drink to the family it belongs to. Membership is the same `matches`
 * predicate the style page filters on (`getRecipeStylesFor`).
 */
export default function RecipeStyles({ recipe }: { recipe: Recipe }) {
  const styles = getRecipeStylesFor(recipe);

  if (styles.length === 0) return null;

  return (
    <ul
      aria-label="Styles"
      className="mx-4 mt-1 mb-3 flex flex-wrap items-center justify-center gap-1.5"
    >
      {styles.map((style) => (
        <li key={style.slug} className="max-w-full min-w-0">
          <Link href={getStyleRecipesUrl(style)} className={chipClass}>
            {style.name}
            <span className="sr-only"> recipes</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
