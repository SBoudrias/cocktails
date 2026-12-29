'use client';

import type { RecipeIngredient } from '@cocktails/data';
import { formatQuantityParts } from '#/modules/recipe/quantity';
import styles from './style.module.css';

export default function Quantity({
  preferredUnit,
  quantity,
}: {
  preferredUnit: 'ml' | 'oz';
  quantity: RecipeIngredient['quantity'];
}) {
  const { amount, maximum, modifier, unit } = formatQuantityParts(
    quantity,
    preferredUnit,
  );

  return (
    <span className="inline-flex shrink-0 flex-row items-baseline gap-1">
      {modifier != null && (
        <>
          <span className={styles.modifier}>{modifier}</span>{' '}
        </>
      )}
      <span className={styles.quantity}>{amount}</span>
      {maximum != null && (
        <>
          {' '}
          <span className={styles.modifier}>to</span>{' '}
          <span className={styles.quantity}>{maximum}</span>
        </>
      )}
      {unit != null && (
        <>
          {' '}
          <span className={styles.unit}>{unit}</span>
        </>
      )}
    </span>
  );
}
