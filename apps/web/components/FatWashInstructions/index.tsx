import type { RecipeIngredient, RootIngredient } from '@cocktails/data';
import { Calculator } from 'lucide-react';
import Link from 'next/link';
import InstructionList from '#/components/InstructionList';
import { chipClass } from '#/components/ui/chip';
import { buildFatWashSteps, getFatWashIngredients } from '#/modules/fatWash';
import { getFatWashCalculatorUrl, getIngredientUrl } from '#/modules/url';

/**
 * Prep instructions for any fat-washed ingredient in a recipe, placed before
 * the cocktail's own instructions. Reuses `InstructionList` with a trailing
 * Calculator link on the subheader, and the fat the wash names as a chip
 * linking to that fat's ingredient page: the ingredient row already links the
 * washed spirit, so the fat is the one bottle the section names and no row
 * reaches.
 */
export default function FatWashInstructions({
  ingredients,
  fatIngredients,
}: {
  ingredients: readonly RecipeIngredient[];
  /** The ingredient file each fat names, keyed by the name the technique writes. */
  fatIngredients: ReadonlyMap<string, RootIngredient>;
}) {
  const fatWashes = getFatWashIngredients(ingredients);

  if (fatWashes.length === 0) {
    return null;
  }

  return (
    <>
      {fatWashes.map(({ ingredient, fatWash }) => {
        const title =
          fatWashes.length === 1 ? 'Fat wash' : `Fat wash (${ingredient.name})`;
        const steps = buildFatWashSteps({
          fatType: fatWash.fat,
          fatPercentage: fatWash.percentage,
          spiritName: ingredient.name,
          method: fatWash.method,
          durationMinutes: fatWash.duration_minutes,
          temperatureC:
            fatWash.method === 'sous-vide' ? fatWash.temperature_c : undefined,
        });
        const fatIngredient = fatIngredients.get(fatWash.fat);

        return (
          <InstructionList
            key={`${ingredient.slug}:${fatWash.fat}`}
            title={title}
            instructions={steps}
            action={
              <span className="flex shrink-0 items-center gap-3">
                {fatIngredient && (
                  <Link href={getIngredientUrl(fatIngredient)} className={chipClass}>
                    {fatIngredient.name}
                    <span className="sr-only"> ingredient</span>
                  </Link>
                )}
                <Link
                  href={getFatWashCalculatorUrl(fatWash)}
                  className="inline-flex shrink-0 items-center gap-1.5 text-foreground no-underline"
                >
                  <Calculator className="size-3.5 shrink-0" aria-hidden="true" />
                  Calculator
                </Link>
              </span>
            }
          />
        );
      })}
    </>
  );
}
