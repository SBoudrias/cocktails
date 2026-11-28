'use client';

import type { Recipe, RecipeTechnique } from '@cocktails/data';
import { compareIngredients } from '@cocktails/ingredient-sorting';
import { cn } from 'cn';
import { Calculator } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { match } from 'ts-pattern';
import { LinkListItem } from '#/components/list/LinkList';
import Quantity from '#/components/Quantity';
import UnitSelector, { type Unit } from '#/components/Quantity/Selector';
import { List, ListRow, ListSubheader } from '#/components/ui/list';
import useLocalStorage from '#/hooks/useLocalStorage';
import { getMilkClarificationContext } from '#/modules/milkClarification';
import { calculateScaleFactor, scaleQuantity } from '#/modules/scaling';
import { formatIngredientName, formatRecipeTechniqueName } from '#/modules/technique';
import { getMilkClarificationCalculatorUrl, getRecipeIngredientUrl } from '#/modules/url';
import ServingSelector from './ServingSelector';
import styles from './style.module.css';

const EMPTY_TECHNIQUES: RecipeTechnique[] = [];

// The technique row: the plain ListRow without the link, chevron or
// trailing zone.
function TechniqueRow({ children }: { children: React.ReactNode }) {
  return (
    <ListRow className="pr-0 capitalize">
      <span className="my-1 flex-1 text-left">{children}</span>
    </ListRow>
  );
}

function IngredientLine({
  ingredient,
  preferredUnit,
}: {
  ingredient: Recipe['ingredients'][number];
  preferredUnit: Unit;
}) {
  let category;
  if (
    ingredient.type !== 'syrup' &&
    'categories' in ingredient &&
    ingredient.categories[0] != null
  ) {
    const label = ingredient.categories[0].name;
    category = <span className={cn('block', styles.category)}>{label}</span>;
  }

  let brix;
  if ('brix' in ingredient) {
    brix = <span className={cn('block', styles.category)}>{ingredient.brix} Brix</span>;
  }

  return (
    <span className="flex flex-row items-baseline gap-1">
      <Quantity preferredUnit={preferredUnit} quantity={ingredient.quantity} />{' '}
      <span className="block">
        <span className={cn('block', styles.name)}>
          {formatIngredientName(ingredient)}
          {ingredient.optional && <span className={styles.optional}> (optional)</span>}
        </span>
        {category}
        {brix}
      </span>
    </span>
  );
}

function TechniqueDetails({
  technique,
  preferredUnit,
}: {
  technique: RecipeTechnique;
  preferredUnit: Unit;
}) {
  return match(technique)
    .with({ technique: 'clarification', method: 'milk' }, (milkClarification) => (
      <div className="flex flex-row items-baseline gap-1">
        <Quantity preferredUnit={preferredUnit} quantity={milkClarification.quantity} />{' '}
        <div className={styles.name}>{milkClarification.milk_type}</div>
      </div>
    ))
    .exhaustive();
}

export default function IngredientList({
  ingredients,
  techniques = EMPTY_TECHNIQUES,
  defaultServings = 1,
  preferredUnit: controlledUnit,
  onUnitChange,
  controls = 'all',
  getIngredientHref = getRecipeIngredientUrl,
}: {
  ingredients: Recipe['ingredients'];
  techniques?: RecipeTechnique[];
  defaultServings?: number;
  preferredUnit?: Unit;
  onUnitChange?: (unit: Unit) => void;
  controls?: 'all' | 'unit' | 'serving' | false;
  getIngredientHref?: (
    ingredient: Recipe['ingredients'][number],
  ) => ReturnType<typeof getRecipeIngredientUrl> | undefined;
}) {
  const [storedUnit, setStoredUnit] = useLocalStorage<Unit>('preferred_unit', 'oz');
  const preferredUnit = controlledUnit ?? storedUnit;
  const handleUnitChange = onUnitChange ?? setStoredUnit;
  const [servings, setServings] = useState(defaultServings);
  const scaleFactor = calculateScaleFactor(defaultServings, servings);
  const showUnitControl = controls === 'all' || controls === 'unit';
  const showServingControl = controls === 'all' || controls === 'serving';

  const scaledIngredients = useMemo(
    () =>
      scaleFactor === 1
        ? ingredients
        : ingredients.map((ingredient) => ({
            ...ingredient,
            quantity: scaleQuantity(ingredient.quantity, scaleFactor),
          })),
    [ingredients, scaleFactor],
  );
  const scaledTechniques = useMemo(
    () =>
      scaleFactor === 1
        ? techniques
        : techniques.map((recipeTechnique) => ({
            ...recipeTechnique,
            quantity: scaleQuantity(recipeTechnique.quantity, scaleFactor),
          })),
    [scaleFactor, techniques],
  );

  return (
    <>
      <List aria-label="Ingredients">
        <ListSubheader>Ingredients</ListSubheader>
        <div className="surface">
          {scaledIngredients.toSorted(compareIngredients).map((ingredient) => {
            return (
              <LinkListItem
                key={ingredient.slug}
                href={getIngredientHref(ingredient)}
                primary={
                  <IngredientLine ingredient={ingredient} preferredUnit={preferredUnit} />
                }
              />
            );
          })}
        </div>
      </List>
      {scaledTechniques.map((recipeTechnique) => {
        const headingId = `recipe-technique-${recipeTechnique.technique}-heading`;
        const calculatorUrl = match(recipeTechnique)
          .with({ technique: 'clarification', method: 'milk' }, (milkClarification) =>
            getMilkClarificationCalculatorUrl({
              milkType: milkClarification.milk_type,
              ...getMilkClarificationContext({
                milkClarification,
                ingredients: scaledIngredients,
                preferredUnit,
              }),
            }),
          )
          .exhaustive();

        return (
          <Fragment key={recipeTechnique.technique}>
            <ListSubheader>
              <div className="flex items-center justify-between">
                <span id={headingId}>{formatRecipeTechniqueName(recipeTechnique)}</span>
                <Link
                  href={calculatorUrl}
                  className="inline-flex items-center gap-1 text-foreground no-underline"
                >
                  {/* The Calculate glyph sits low in its viewBox; lift it into
                      the text cap band */}
                  <Calculator
                    className="size-[13px] translate-y-[-1.5px]"
                    aria-hidden="true"
                  />
                  Calculate milk for a batch
                </Link>
              </div>
            </ListSubheader>
            <List aria-labelledby={headingId} className="bg-transparent px-0">
              <div className="surface">
                <TechniqueRow>
                  <TechniqueDetails
                    technique={recipeTechnique}
                    preferredUnit={preferredUnit}
                  />
                </TechniqueRow>
              </div>
            </List>
          </Fragment>
        );
      })}
      {/* The toolbar row's responsive metrics: 8px padding and 56px
          min-height, doubling to 24px/64px from 600px up. Unit always sits on
          the left and servings on the right, even when only one is shown. */}
      {(showUnitControl || showServingControl) && (
        <div className="flex min-h-14 items-center gap-2 px-2 min-[600px]:min-h-16 min-[600px]:px-6">
          {showUnitControl && (
            <UnitSelector value={preferredUnit} onChange={handleUnitChange} />
          )}
          {showServingControl && (
            <div className="ml-auto">
              <ServingSelector servings={servings} onChange={setServings} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
