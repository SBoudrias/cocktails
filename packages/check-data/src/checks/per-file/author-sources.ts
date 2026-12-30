import path from 'node:path';
import { defineRule, type Finding } from '../../rules/rule.ts';
import { PER_FILE_TITLE } from './file-integrity.ts';

/**
 * Validates the typed source refs on author entities — bars they worked at
 * alongside books/channels/podcasts they are behind. Every ref must resolve
 * to an entity file or a source folder.
 */
export const authorSources = defineRule({
  id: 'author-sources',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    corpus.authors.flatMap(({ filepath, data }) =>
      (data.sources ?? []).flatMap((source): Finding[] => {
        const file = path.basename(filepath);
        if (source.type === 'bar') {
          if (corpus.entitySlugs.bars.has(source.slug)) return [];
          return [
            {
              severity: 'error',
              file: filepath,
              message:
                `Author "${data.name}" references unknown bar "${source.slug}" in ${file}. ` +
                `Use the slug of a bar entity file (name and location).`,
            },
          ];
        }

        if (corpus.sourceSlugs.get(source.type)?.has(source.slug)) return [];
        return [
          {
            severity: 'error',
            file: filepath,
            message: `Author "${data.name}" references unknown ${source.type} source "${source.slug}" in ${file}.`,
          },
        ];
      }),
    ),
});
