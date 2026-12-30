import { match } from 'ts-pattern';
import type { Shape } from '#/modules/recipe/recipeBadgeShapes';
import styles from './style.module.css';

/**
 * The drink a shape holds: its surface level and the region it fills (the
 * shape's own liquid outline, else its body). A shape with either missing is
 * drawn empty.
 */
function drinkOf(shape: Shape) {
  const level = shape.level;
  const liquid = shape.liquid ?? shape.body;
  return level !== undefined && liquid !== undefined ? { level, liquid } : undefined;
}

/** One of the icon's shape layers, drawn only when the shape carries it. */
function ShapePath({ d, className }: { d?: string; className?: string }) {
  return d === undefined ? null : <path d={d} className={className} />;
}

/**
 * One badge icon in the "moonlit glass" look: a fine glass outline, the drink
 * glowing in the theme's moonlight gold, ice in pale turquoise and opaque
 * vessels in their material. `id` must be unique per shape on the page: it
 * names the drink's clip path and gradient.
 */
export default function RecipeIcon({ shape, id }: { shape: Shape; id: string }) {
  const drink = drinkOf(shape);
  const bodyClass = match(shape.material)
    .with('silver', () => styles.silver)
    .with('copper', () => styles.copper)
    .with('ceramic', () => styles.ceramic)
    .with(undefined, () => styles.glass)
    .exhaustive();
  const facetClass = match(shape)
    .when(
      (s) => s.ice !== undefined,
      () => styles.iceFacet,
    )
    .when(
      (s) => s.material === 'ceramic',
      () => styles.carvedFacet,
    )
    .otherwise(() => styles.facet);

  return (
    <svg
      viewBox="0 0 24 24"
      width={56}
      height={56}
      aria-hidden="true"
      focusable="false"
      className={styles.icon}
    >
      {drink && (
        <defs>
          <linearGradient id={`${id}-drink`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className={styles.drinkTop} />
            <stop offset="1" className={styles.drinkBottom} />
          </linearGradient>
          <clipPath id={`${id}-liquid`}>
            <path d={drink.liquid} />
          </clipPath>
        </defs>
      )}
      <ShapePath d={shape.body} className={bodyClass} />
      {drink && (
        <g clipPath={`url(#${id}-liquid)`}>
          <rect
            y={drink.level}
            width="24"
            height="24"
            fill={`url(#${id}-drink)`}
            className={styles.drink}
          />
          <path d={`M0 ${drink.level} H24`} className={styles.surface} />
        </g>
      )}
      <ShapePath d={shape.ice} className={styles.ice} />
      <ShapePath d={shape.body} className={styles.outline} />
      <ShapePath d={shape.parts} className={styles.outline} />
      <ShapePath d={shape.facets} className={facetClass} />
      <ShapePath d={shape.motion} className={styles.motion} />
      <ShapePath d={shape.solid} className={styles.solid} />
    </svg>
  );
}
