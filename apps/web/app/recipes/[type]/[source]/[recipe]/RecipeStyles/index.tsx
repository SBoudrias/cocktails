import type { RecipeStyle } from '@cocktails/data/styles';
import { useId } from 'react';
import { Chip } from '#/components/ui/chip';
import { getStyleRecipesUrl } from '#/modules/url';

/**
 * The recipe's styles as chip links to their list pages (Tiki, Daiquiri
 * family, Flip…), a row of the attribution card: the drink sits with its
 * family the way it sits with who made it, and each chip leads on to every
 * drink of that style. Membership is the same `matches` predicate the style
 * page filters on (`getRecipeStylesFor`).
 */
export default function RecipeStyles({ styles }: { styles: RecipeStyle[] }) {
  const labelId = useId();

  if (styles.length === 0) return null;

  return (
    <li className="flex w-full flex-wrap items-center gap-x-2 gap-y-1.5 border-b px-4 py-3">
      <span id={labelId} className="text-muted-foreground">
        Style
      </span>
      <ul aria-labelledby={labelId} className="flex flex-wrap items-center gap-1.5">
        {styles.map((style) => (
          <li key={style.slug} className="max-w-full min-w-0">
            <Chip href={getStyleRecipesUrl(style)}>
              {style.name}
              <span className="sr-only"> recipes</span>
            </Chip>
          </li>
        ))}
      </ul>
    </li>
  );
}
