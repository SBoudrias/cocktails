/**
 * `repo/no-history-comments` — a code comment must not carry an issue or PR
 * number.
 *
 * A comment speaks to a fresh reader: it says why the code is the way it is,
 * in words the reader can act on. A number pointing at a review thread says
 * nothing to them — the thread is not in the file, and whatever reasoning it
 * held belongs in the comment itself, in plain words.
 *
 * A reference, read off the sites this rule cleared:
 *
 * - a `#` glued to a decimal run of two to five digits, wherever the sentence
 *   puts it — in parentheses, mid-sentence, possessive (`#` plus the run and
 *   a trailing `'s` all count);
 * - the `#` cannot follow a word character, an `&` or a `/`: `C#12`, the
 *   entity `&#8230;` and the URL fragment `/docs#123` are not references;
 * - and it cannot run on into a word (`#123abc`) or open an anchor
 *   (`#123-how-to`), which is what keeps every hex colour carrying a hex
 *   letter (`#0a1420`, `#fff`, `#fff8`) silent: the digits stop at the first
 *   letter and the lookahead rejects the token.
 *
 * Silent, because it is not a reference:
 *
 * - a colour spelled in decimal digits alone: a run of six digits (`#923868`
 *   next to its hex-lettered neighbours) is a colour, not a PR number. Write
 *   a colour in its hex form — or with its letters — and it never matches.
 *   A three-digit shorthand carrying no letter reads as a number, so spell
 *   those in full (`#000000`);
 * - a single digit: `Corpse Reviver #2` is a name, not a number;
 * - markdown-ish headings in a JSDoc block (`# Section`, `## 1. Overview`):
 *   the `#` there is followed by a space or a word, never by digits;
 * - a `#` anchor, and anything quoted in code: a string literal or a shell
 *   fragment is not a comment.
 */
import type { RuleTester } from 'oxlint/plugins-dev';

type LinterRule = Extract<Parameters<RuleTester['run']>[1], { create: unknown }>;

/**
 * `#` glued to digits, not part of a word, an entity, a URL fragment, another
 * `#` (a markdown heading run) or a slug (`#123-how-to`).
 */
const HASH_NUMBER = /(?<![\w&/#])#\d+(?!\w)(?!-\w)/gu;

/** Shorter than this the number names something (`#2`), it is not a number. */
const MIN_REFERENCE_DIGITS = 2;

/** Longer than this it is a colour spelled in decimal digits (`#923868`). */
const MAX_REFERENCE_DIGITS = 5;

/** Length of the `//` or `/*` the parser leaves out of a comment's value. */
const COMMENT_DELIMITER_LENGTH = 2;

/** A reference inside a comment: the matched text and its offset in the value. */
type HistoryReference = {
  readonly text: string;
  readonly index: number;
};

/** Every issue or PR number a comment's value carries. */
function findHistoryReferences(value: string): HistoryReference[] {
  const references: HistoryReference[] = [];
  for (const match of value.matchAll(HASH_NUMBER)) {
    // `match[0]` is the `#` and its digits; the digits alone are the number.
    const digits = match[0].length - 1;
    if (digits < MIN_REFERENCE_DIGITS || digits > MAX_REFERENCE_DIGITS) continue;
    references.push({ text: match[0], index: match.index });
  }
  return references;
}

export const noHistoryComments: LinterRule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Fail on a code comment carrying an issue or PR number — a comment speaks to a fresh reader',
    },
    messages: {
      historyReference:
        'Comment cites {{reference}} — say what changed and why in plain words; a fresh reader has no issue to open.',
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const valueStart = comment.start + COMMENT_DELIMITER_LENGTH;
          for (const reference of findHistoryReferences(comment.value)) {
            const start = context.sourceCode.getLocFromIndex(
              valueStart + reference.index,
            );
            context.report({
              loc: {
                start,
                end: { line: start.line, column: start.column + reference.text.length },
              },
              messageId: 'historyReference',
              data: { reference: reference.text },
            });
          }
        }
      },
    };
  },
};
