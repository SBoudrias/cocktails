'use client';

import type { Recipe } from '@cocktails/data';
import { compareIngredients } from '@cocktails/ingredient-sorting';
import { cn } from 'cn';
import { useMemo, useState } from 'react';
import { LinkListItem } from '#/components/list/LinkList';
import Quantity from '#/components/Quantity';
import UnitSelector, { type Unit } from '#/components/Quantity/Selector';
import { List, ListSubheader } from '#/components/ui/list';
import useLocalStorage from '#/hooks/useLocalStorage';
import { calculateScaleFactor, scaleQuantity } from '#/modules/recipe/scaling';
import { formatIngredientName } from '#/modules/recipe/technique';
import { getRecipeIngredientUrl } from '#/modules/url';
import ServingSelector from './ServingSelector';
import styles from './style.module.css';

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

type IngredientListProps = {
  ingredients?: Recipe['ingredients'];
  defaultServings?: number;
  preferredUnit?: Unit;
  onUnitChange?: (unit: Unit) => void;
  servings?: number;
  onServingsChange?: (servings: number) => void;
  controls?: 'all' | 'unit' | 'serving' | false;
  getIngredientHref?: (
    ingredient: Recipe['ingredients'][number],
  ) => ReturnType<typeof getRecipeIngredientUrl> | undefined;
};

export default function IngredientList({ ingredients, ...props }: IngredientListProps) {
  if (ingredients === undefined || ingredients.length === 0) return null;
  return <IngredientListBody ingredients={ingredients} {...props} />;
}

/**
 * The toolbar row under the list: unit on the left, servings on the right,
 * even when only one is shown. Its responsive metrics: 8px padding and 56px
 * min-height, doubling to 24px/64px from 600px up.
 */
function IngredientControls({
  controls,
  preferredUnit,
  onUnitChange,
  servings,
  onServingsChange,
}: {
  controls: 'all' | 'unit' | 'serving' | false;
  preferredUnit: Unit;
  onUnitChange: (unit: Unit) => void;
  servings: number;
  onServingsChange: (servings: number) => void;
}) {
  if (controls === false) return null;
  const showUnitControl = controls === 'all' || controls === 'unit';
  const showServingControl = controls === 'all' || controls === 'serving';

  return (
    <div className="flex min-h-14 items-center gap-2 px-(--page-inset-tight) min-[600px]:min-h-16">
      {showUnitControl && (
        // The row rides the page art: the picker takes the same glass as the
        // ingredients block above it, so it stays legible when the column
        // passes over the lighter footer section. The glass goes on a
        // wrapper because the group paints a transparent fill of its own,
        // which would sit over the surface utility's.
        <div className="rounded-lg surface">
          <UnitSelector value={preferredUnit} onChange={onUnitChange} />
        </div>
      )}
      {showServingControl && (
        <div className="ml-auto">
          <ServingSelector servings={servings} onChange={onServingsChange} />
        </div>
      )}
    </div>
  );
}

function IngredientListBody({
  ingredients,
  defaultServings = 1,
  preferredUnit: controlledUnit,
  onUnitChange,
  servings: controlledServings,
  onServingsChange,
  controls = 'all',
  getIngredientHref = getRecipeIngredientUrl,
}: IngredientListProps & { ingredients: Recipe['ingredients'] }) {
  const [storedUnit, setStoredUnit] = useLocalStorage<Unit>('preferred_unit', 'oz');
  const preferredUnit = controlledUnit ?? storedUnit;
  const handleUnitChange = onUnitChange ?? setStoredUnit;
  const [uncontrolledServings, setUncontrolledServings] = useState(defaultServings);
  const servings = controlledServings ?? uncontrolledServings;
  const handleServingsChange = onServingsChange ?? setUncontrolledServings;
  const scaleFactor = calculateScaleFactor(defaultServings, servings);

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

  return (
    <>
      <ListSubheader>Ingredients</ListSubheader>
      {/* The rows block is the list itself: a <ul> of <li>s (no div holding
          the rows, which Lighthouse's list / listitem audits reject). */}
      <List aria-label="Ingredients" className="surface">
        {scaledIngredients.toSorted(compareIngredients).map((ingredient) => (
          <LinkListItem
            key={ingredient.slug}
            href={getIngredientHref(ingredient)}
            primary={
              <IngredientLine ingredient={ingredient} preferredUnit={preferredUnit} />
            }
          />
        ))}
      </List>
      <IngredientControls
        controls={controls}
        preferredUnit={preferredUnit}
        onUnitChange={handleUnitChange}
        servings={servings}
        onServingsChange={handleServingsChange}
      />
    </>
  );
}
