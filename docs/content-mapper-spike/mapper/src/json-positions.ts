/**
 * Maps JSON pointers (RFC 6901, as Ajv reports them in `instancePath`) to
 * offsets in the raw JSON text, so a schema error can be reported at the line
 * and column the author has to fix.
 *
 * Offsets are UTF-16 code unit indexes into the source string, which is the
 * `utf-16` position encoding the mapper declares in its initialize response.
 */

export type TextSpan = {
  start: number;
  length: number;
};

export type JsonPositions = {
  /** Span of the value at this pointer, or undefined when the pointer is absent. */
  value: (pointer: string) => TextSpan | undefined;
  /** Span of the member key at this pointer (object members only). */
  key: (pointer: string) => TextSpan | undefined;
};

const WHITESPACE = ' \t\n\r';
const LITERAL_STOP = ',}] \t\n\r';

const escapePointer = (segment: string): string =>
  segment.replaceAll('~', '~0').replaceAll('/', '~1');

const parseKey = (literal: string): string => {
  try {
    const parsed: unknown = JSON.parse(literal);
    return typeof parsed === 'string' ? parsed : literal;
  } catch {
    return literal;
  }
};

/**
 * Walks the JSON text once and records a span per pointer. Malformed JSON stops
 * the walk early: callers report the syntax error themselves, and whatever was
 * indexed before it still maps.
 */
export function indexJson(text: string): JsonPositions {
  const values = new Map<string, TextSpan>();
  const keys = new Map<string, TextSpan>();
  const cursor = { index: 0 };

  const skipWhitespace = (): void => {
    while (WHITESPACE.includes(text.charAt(cursor.index))) {
      cursor.index += 1;
    }
  };

  const readString = (): void => {
    // The cursor sits on the opening quote.
    cursor.index += 1;
    while (cursor.index < text.length) {
      const char = text.charAt(cursor.index);
      if (char === '\\') {
        cursor.index += 2;
        continue;
      }
      cursor.index += 1;
      if (char === '"') {
        return;
      }
    }
  };

  const scanValue = (pointer: string): void => {
    skipWhitespace();
    const start = cursor.index;
    const char = text.charAt(cursor.index);

    if (char === '{') {
      cursor.index += 1;
      skipWhitespace();
      if (text.charAt(cursor.index) === '}') {
        cursor.index += 1;
      } else {
        for (;;) {
          skipWhitespace();
          const keyStart = cursor.index;
          readString();
          const keySpan = { start: keyStart, length: cursor.index - keyStart };
          const keyName = parseKey(text.slice(keyStart, cursor.index));
          skipWhitespace();
          cursor.index += 1; // ':'
          const childPointer = `${pointer}/${escapePointer(keyName)}`;
          keys.set(childPointer, keySpan);
          scanValue(childPointer);
          skipWhitespace();
          const next = text.charAt(cursor.index);
          cursor.index += 1;
          if (next === '}') {
            break;
          }
        }
      }
    } else if (char === '[') {
      cursor.index += 1;
      skipWhitespace();
      if (text.charAt(cursor.index) === ']') {
        cursor.index += 1;
      } else {
        let index = 0;
        for (;;) {
          scanValue(`${pointer}/${index}`);
          index += 1;
          skipWhitespace();
          const next = text.charAt(cursor.index);
          cursor.index += 1;
          if (next === ']') {
            break;
          }
        }
      }
    } else if (char === '"') {
      readString();
    } else {
      while (
        cursor.index < text.length &&
        !LITERAL_STOP.includes(text.charAt(cursor.index))
      ) {
        cursor.index += 1;
      }
    }

    values.set(pointer, { start, length: cursor.index - start });
  };

  scanValue('');

  return {
    value: (pointer) => values.get(pointer),
    key: (pointer) => keys.get(pointer),
  };
}
