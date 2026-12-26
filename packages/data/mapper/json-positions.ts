/**
 * Maps JSON pointers (RFC 6901, as Ajv reports them in `instancePath`) to
 * offsets in the raw JSON text, so a schema error can be reported at the line
 * and column the author has to fix.
 *
 * Offsets are UTF-16 code unit indexes into the source string, which is the
 * `utf-16` position encoding the mapper declares in its initialize response.
 */

type TextSpan = {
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

export const escapePointer = (segment: string): string =>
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
 *
 * The walk never stalls on malformed input: every loop advances the cursor or
 * ends, whatever the text holds.
 */
export function indexJson(text: string): JsonPositions {
  const values = new Map<string, TextSpan>();
  const keys = new Map<string, TextSpan>();
  const cursor = { index: 0 };

  const atEnd = (): boolean => cursor.index >= text.length;
  const peek = (): string => text.charAt(cursor.index);

  const skipWhitespace = (): void => {
    while (!atEnd() && WHITESPACE.includes(peek())) {
      cursor.index += 1;
    }
  };

  /** Reads a string literal the cursor sits on; false when it is not one. */
  const readString = (): boolean => {
    if (peek() !== '"') {
      return false;
    }
    cursor.index += 1;
    while (!atEnd()) {
      const char = peek();
      if (char === '\\') {
        cursor.index += 2;
        continue;
      }
      cursor.index += 1;
      if (char === '"') {
        return true;
      }
    }
    return false;
  };

  /**
   * Consumes the separator after a member or element. True when another one
   * follows; false when the collection closed or the text is not valid JSON,
   * in which case the cursor stays on the unexpected character.
   */
  const nextEntry = (close: string): boolean => {
    skipWhitespace();
    const next = peek();
    if (next === ',') {
      cursor.index += 1;
      return true;
    }
    if (next === close) {
      cursor.index += 1;
    }
    return false;
  };

  const scanValue = (pointer: string): void => {
    skipWhitespace();
    if (atEnd()) {
      return;
    }
    const start = cursor.index;
    const char = peek();

    if (char === '{') {
      cursor.index += 1;
      skipWhitespace();
      if (peek() === '}') {
        cursor.index += 1;
      } else {
        while (!atEnd()) {
          skipWhitespace();
          const keyStart = cursor.index;
          if (!readString()) {
            break;
          }
          const keySpan = { start: keyStart, length: cursor.index - keyStart };
          const keyName = parseKey(text.slice(keyStart, cursor.index));
          skipWhitespace();
          if (peek() !== ':') {
            break;
          }
          cursor.index += 1;
          const childPointer = `${pointer}/${escapePointer(keyName)}`;
          keys.set(childPointer, keySpan);
          scanValue(childPointer);
          if (!nextEntry('}')) {
            break;
          }
        }
      }
    } else if (char === '[') {
      cursor.index += 1;
      skipWhitespace();
      if (peek() === ']') {
        cursor.index += 1;
      } else {
        let index = 0;
        while (!atEnd()) {
          scanValue(`${pointer}/${index}`);
          index += 1;
          if (!nextEntry(']')) {
            break;
          }
        }
      }
    } else if (char === '"') {
      readString();
    } else {
      while (!atEnd() && !LITERAL_STOP.includes(peek())) {
        cursor.index += 1;
      }
      // An unexpected token (`}`, `]`, `:`) still takes one character, so the
      // walk cannot stand still.
      if (cursor.index === start) {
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
