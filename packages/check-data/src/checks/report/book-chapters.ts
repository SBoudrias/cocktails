import type { BookSource } from '../../corpus/corpus.ts';
import { defineRule, type Finding } from '../../rules/rule.ts';

function isChapterFolder(folder: string): boolean {
  return /^\d+_.+$/.test(folder);
}

/**
 * Validates book chapter structure: chapter folders must match the `##_Name`
 * pattern, chapters must not be empty, recipe slugs must be unique within a
 * book, and a book is either all chapters or all flat recipes — never both.
 */
export const bookChapters = defineRule({
  id: 'book-chapters',
  title: '📚 Validating book chapter structure...',
  check: (corpus) => corpus.bookSources.flatMap(bookProblems),
});

function bookProblems({ slug: bookSlug, entries }: BookSource): Finding[] {
  const findings: Finding[] = [];
  const flatRecipes: string[] = [];
  const chapterDirs: string[] = [];
  const recipeSlugs = new Map<string, string>(); // slug -> location for duplicate detection

  for (const entry of entries) {
    if (entry.kind === 'recipe') {
      flatRecipes.push(`${entry.slug}.json`);
      if (recipeSlugs.has(entry.slug)) {
        findings.push({
          severity: 'error',
          message:
            `Book "${bookSlug}": Duplicate recipe "${entry.slug}" ` +
            `found in root and "${recipeSlugs.get(entry.slug)}"`,
        });
      } else {
        recipeSlugs.set(entry.slug, 'root');
      }
      continue;
    }

    if (!isChapterFolder(entry.name)) {
      findings.push({
        severity: 'error',
        message: `Book "${bookSlug}": Directory "${entry.name}" does not match chapter pattern (##_Name)`,
      });
      continue;
    }

    chapterDirs.push(entry.name);
    if (entry.recipeSlugs.length === 0) {
      findings.push({
        severity: 'error',
        message: `Book "${bookSlug}": Chapter "${entry.name}" is empty`,
      });
    }

    for (const recipeSlug of entry.recipeSlugs) {
      const existingLocation = recipeSlugs.get(recipeSlug);
      if (existingLocation) {
        findings.push({
          severity: 'error',
          message:
            `Book "${bookSlug}": Duplicate recipe "${recipeSlug}" ` +
            `found in "${entry.name}" and "${existingLocation}"`,
        });
      } else {
        recipeSlugs.set(recipeSlug, entry.name);
      }
    }
  }

  // All-or-nothing: if chapters exist, all recipes must be in chapters
  if (chapterDirs.length > 0 && flatRecipes.length > 0) {
    findings.push({
      severity: 'error',
      message:
        `Book "${bookSlug}": Has chapter directories but also has flat recipe files. ` +
        `Move all recipes into chapter directories: ${flatRecipes.join(', ')}`,
    });
  }

  return findings;
}
