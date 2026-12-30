import slugify from '@sindresorhus/slugify';
import { defineRule, type Finding } from '../../rules/rule.ts';

const TITLE = '📦 Collecting category and ingredient data';

/** Fails on a second ingredient file claiming a slug another file already defines. */
export const duplicateIngredientSlugs = defineRule({
  id: 'duplicate-ingredient-slugs',
  title: TITLE,
  check: (corpus) => {
    const firstFiles = new Map<string, string>();
    return corpus.ingredientFiles.flatMap(({ filepath, data }): Finding[] => {
      const slug = slugify(data.name);
      const first = firstFiles.get(slug);
      if (first === undefined) {
        firstFiles.set(slug, filepath);
        return [];
      }
      return [
        {
          severity: 'error',
          file: filepath,
          message: `Duplicate ingredient slug "${slug}" in ${filepath} and ${first}`,
        },
      ];
    });
  },
});

/** Fails on a registry file the run could not read or parse: the rules then read it as empty. */
export const registries = defineRule({
  id: 'registries',
  title: TITLE,
  check: (corpus) =>
    corpus.registryProblems.map(({ filepath, message }) => ({
      severity: 'error',
      file: filepath,
      message,
    })),
});
