import path from 'node:path';
import { rewriteFile } from '../../engine/fix.ts';
import { defineRule, type Finding } from '../../rules/rule.ts';
import { PER_FILE_TITLE } from './file-integrity.ts';

/**
 * Rewrites, without a line of output, every file whose keys drift from its
 * schema's order. Only the key order counts: the writer formats whatever it
 * writes, but a file is not rewritten for its whitespace alone.
 */
export const keyOrder = defineRule({
  id: 'key-order',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    corpus.files.flatMap((file): Finding[] => {
      if (file.kind === 'invalid') return [];
      const current = JSON.stringify(file.data, null, 2);
      if (current === JSON.stringify(corpus.formatKeys(file.data), null, 2)) return [];
      return [
        {
          severity: 'error',
          file: file.filepath,
          message: `Writing the keys of ${path.basename(file.filepath)} in schema order`,
          fix: rewriteFile(file),
        },
      ];
    }),
});
