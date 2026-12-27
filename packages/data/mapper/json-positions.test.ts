import { describe, expect, it } from 'vitest';
import { escapePointer, indexJson } from './json-positions.ts';

const textAt = (
  text: string,
  span: { start: number; length: number } | undefined,
): string | undefined =>
  span === undefined ? undefined : text.slice(span.start, span.start + span.length);

const sample = `{
  "name": "Cocktail College",
  "episodes": [
    { "title": "Martini", "tags": ["gin", "dry"] }
  ],
  "a/b": 1,
  "c~d": 2
}`;

describe('escapePointer', () => {
  it('escapes the two characters a JSON pointer reserves', () => {
    expect(escapePointer('a/b')).toBe('a~1b');
    expect(escapePointer('c~d')).toBe('c~0d');
    expect(escapePointer('~/')).toBe('~0~1');
    expect(escapePointer('name')).toBe('name');
  });
});

describe('indexJson', () => {
  it('locates values and member keys by JSON pointer', () => {
    const positions = indexJson(sample);

    expect(textAt(sample, positions.value('/name'))).toBe('"Cocktail College"');
    expect(textAt(sample, positions.key('/name'))).toBe('"name"');
    expect(textAt(sample, positions.value('/episodes/0/title'))).toBe('"Martini"');
    expect(textAt(sample, positions.value('/episodes/0/tags/1'))).toBe('"dry"');
    expect(textAt(sample, positions.value('/episodes/0'))).toBe(
      '{ "title": "Martini", "tags": ["gin", "dry"] }',
    );
    expect(textAt(sample, positions.value('/episodes'))).toBe(`[
    { "title": "Martini", "tags": ["gin", "dry"] }
  ]`);
    expect(textAt(sample, positions.value(''))).toBe(sample);
  });

  it('reports nothing for a pointer the text does not have', () => {
    const positions = indexJson(sample);

    expect(positions.value('/missing')).toBeUndefined();
    expect(positions.key('/missing')).toBeUndefined();
    expect(positions.value('/episodes/9')).toBeUndefined();
    expect(positions.key('/episodes/0')).toBeUndefined();
  });

  it('unescapes ~ and / in member names', () => {
    const positions = indexJson(sample);

    expect(textAt(sample, positions.value('/a~1b'))).toBe('1');
    expect(textAt(sample, positions.value('/c~0d'))).toBe('2');
    expect(textAt(sample, positions.key('/a~1b'))).toBe('"a/b"');
  });

  it('keys an empty object and an empty array as values', () => {
    const text = '{ "object": {}, "array": [] }';
    const positions = indexJson(text);

    expect(textAt(text, positions.value('/object'))).toBe('{}');
    expect(textAt(text, positions.value('/array'))).toBe('[]');
  });

  it.each([
    ['empty text', ''],
    ['whitespace only', '   \n\t'],
    ['an unclosed object', '{'],
    ['an unclosed array', '['],
    ['an object with a key and no value', '{"a": }'],
    ['a member with no colon', '{"a" 1}'],
    ['a trailing comma in an object', '{"a": 1,}'],
    ['a trailing comma in an array', '[1,]'],
    ['an unterminated string', '{"a": "unfinished'],
    ['two members and no comma', '{"a": 1 "b": 2}'],
    ['a bare brace', '}'],
    ['nested garbage', '{"a": [{"b": [}]}'],
  ])('ends on %s', (_name, text) => {
    const positions = indexJson(text);

    expect(() => positions.value('')).not.toThrow();
  });

  it('keeps what it indexed before the malformed part', () => {
    const text = '{"name": "Cocktail College", "bad": }';
    const positions = indexJson(text);

    expect(textAt(text, positions.value('/name'))).toBe('"Cocktail College"');
    expect(textAt(text, positions.key('/name'))).toBe('"name"');
  });
});
