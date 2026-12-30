import { areSimilarNames } from './name-similarity.ts';

/**
 * Ingredient names often differ only by an age statement or vintage
 * ("El Dorado 15 Year" vs "El Dorado 5 Year", "Zacapa 23" vs "Zacapa XO").
 * Those are distinct products, not misspellings, so digits are stripped
 * before comparing.
 */
function stripDigits(name: string): string {
  return name.toLowerCase().replaceAll(/\d+/g, '').trim();
}

export interface SimilarIngredientPair {
  a: string;
  b: string;
}

/**
 * The pairs of length buckets worth comparing: those whose digit-stripped
 * lengths are within 2 of each other, which is as far apart as two names
 * within Levenshtein distance 2 can be.
 */
function comparableBucketPairs(buckets: ReadonlyMap<number, number[]>) {
  const lengths = Array.from(buckets.keys()).toSorted((a, b) => a - b);

  return lengths.flatMap((lenA, i) =>
    lengths
      .slice(i)
      .filter((lenB) => lenB - lenA <= 2)
      .map((lenB) => ({
        bucketA: buckets.get(lenA)!,
        bucketB: buckets.get(lenB)!,
        sameBucket: lenA === lenB,
      })),
  );
}

/**
 * Find ingredient name pairs that are close enough to be possible
 * misspellings of the same ingredient.
 *
 * Levenshtein distance <= 2 requires the two names to have lengths within 2
 * of each other, so names are bucketed by their digit-stripped length to
 * avoid an O(n²) scan over every pair.
 */
export function findSimilarIngredientPairs(
  names: readonly string[],
): SimilarIngredientPair[] {
  const stripped = names.map(stripDigits);

  const buckets = new Map<number, number[]>();
  stripped.forEach((name, i) => {
    const length = name.length;
    const bucket = buckets.get(length) ?? [];
    bucket.push(i);
    buckets.set(length, bucket);
  });

  const pairs: SimilarIngredientPair[] = [];

  for (const { bucketA, bucketB, sameBucket } of comparableBucketPairs(buckets)) {
    for (const a of bucketA) {
      for (const b of bucketB) {
        // Within the same bucket each pair is visited twice; skip the
        // reverse ordering. Across different buckets each pair is visited
        // once, so no index guard applies.
        if (sameBucket && a >= b) continue;
        if (areSimilarNames(stripped[a]!, stripped[b]!)) {
          pairs.push({ a: names[a]!, b: names[b]! });
        }
      }
    }
  }

  return pairs;
}
