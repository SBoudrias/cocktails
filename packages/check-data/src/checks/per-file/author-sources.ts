import path from 'node:path';
import { ctx } from '../../context/data-context.ts';
import { reporterFor } from '../../infra/report.ts';
import type { FileCheckInput } from '../../infra/types.ts';

const report = reporterFor('author-sources');

/**
 * Validates the typed source refs on author entities — bars they worked at
 * alongside books/channels/podcasts they are behind. Every ref must resolve
 * to an entity file or a source folder.
 */
export function checkAuthorSources({ data, file, schemaPath }: FileCheckInput): void {
  if (schemaPath !== 'schemas/author.schema.json') return;

  for (const source of data.sources ?? []) {
    if (source.type === 'bar') {
      if (!ctx.barEntitySlugs.has(source.slug)) {
        report.fail(
          `Author "${data.name}" references unknown bar "${source.slug}" in ${path.basename(file)}. ` +
            `Use the slug of a bar entity file (name and location).`,
          file,
        );
      }
      continue;
    }

    const slugs = ctx.sourceSlugsByType.get(source.type);
    if (!slugs || !slugs.has(source.slug)) {
      report.fail(
        `Author "${data.name}" references unknown ${source.type} source "${source.slug}" in ${path.basename(file)}.`,
        file,
      );
    }
  }
}
