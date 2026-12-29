import { getAllRecipes } from '@cocktails/data/recipes';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { calculateScaleFactor, scaleQuantity } from '#/modules/recipe/scaling';
import Quantity from './index';

// Scaling a batch down can leave an amount below its unit's smallest
// measurable step. Whatever the source unit, the display must step down to a
// smaller unit (or keep the decimal) rather than collapsing to a bare
// "0 cup", "0 dash", … — the bug seen on after-eight at 10 → 1 servings.
const BARE_ZERO_UNIT = /(?:^|\s)0\s+(?:cups?|oz|tbsp|tsp|dash|drop|pinch|spray|ml)\b/;

describe('Quantity at scaled servings', () => {
  it('never renders a scaled quantity as a bare 0 unit, whatever the source recipe', async () => {
    const batchRecipes = (await getAllRecipes()).filter(
      (recipe) => (recipe.servings ?? 1) > 1,
    );

    expect(batchRecipes.length).toBeGreaterThan(20);

    for (const recipe of batchRecipes) {
      const quantities = [
        ...recipe.ingredients.map((ingredient) => ingredient.quantity),
        ...(recipe.techniques ?? [])
          .map((technique) => technique.quantity)
          .filter((quantity) => quantity != null),
      ];

      for (const servings of [1, 0.5]) {
        const scaleFactor = calculateScaleFactor(recipe.servings ?? 1, servings);

        for (const quantity of quantities) {
          for (const preferredUnit of ['oz', 'ml'] as const) {
            const scaled = scaleQuantity(quantity, scaleFactor);
            const { container } = render(
              <Quantity preferredUnit={preferredUnit} quantity={scaled} />,
            );

            expect(container.textContent).not.toMatch(BARE_ZERO_UNIT);
          }
        }
      }
    }
  });
});
