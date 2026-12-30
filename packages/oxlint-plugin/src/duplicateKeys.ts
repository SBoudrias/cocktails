/**
 * Duplicate-key detection for the repository's own JSON/JSONC config files,
 * shared by the whole-tree scanner (`scan-duplicate-keys.ts`) and its tests.
 *
 * `JSON.parse` keeps the last of two identical keys and throws nothing away
 * loudly, so a repeated rule or compiler option silently shadows the first:
 * the file still parses, the dead entry just never applies. Only a walk over
 * the text can see both.
 *
 * The walk is a tokenizer plus a brace stack rather than `JSON.parse`,
 * because the configs are JSONC (`.oxlintrc.json` and `knip.json` carry
 * comments, `tsconfig.json` allows comments and trailing commas) and because
 * the report needs the line of the *second* occurrence, which a parse tree
 * has already thrown away.
 */

export type DuplicateKey = {
  /** 1-based line number of the second occurrence. */
  line: number;
  /** The repeated key, without its quotes. */
  key: string;
};

/**
 * The hand-edited config files the repo configures itself with, by basename:
 * the lint and format configs, the TypeScript configs, the workspace
 * manifests and the build/knip orchestration. `yarn.lock` and the data corpus
 * are generated or data, not config, and are left to their own tools.
 */
const CONFIG_FILENAMES = new Set([
  '.oxfmtrc.json',
  '.oxlintrc.json',
  'knip.json',
  'package.json',
  'tsconfig.json',
  'turbo.json',
]);

/** True for the JSON/JSONC config files the lint pipeline checks for duplicate keys. */
export function isConfigFilePath(path: string): boolean {
  return CONFIG_FILENAMES.has(path.slice(path.lastIndexOf('/') + 1));
}

type TokenKind = 'string' | 'punctuator' | 'literal';

type Token = {
  kind: TokenKind;
  /** Strings carry their decoded-free content, without the quotes. */
  value: string;
  line: number;
};

type Frame = {
  kind: 'object' | 'array';
  /** Keys seen so far, meaningful on object frames only. */
  keys: Set<string>;
  /** True where the next string token is a key, not a value. */
  expectKey: boolean;
};

const PUNCTUATORS = new Set(['{', '}', '[', ']', ':', ',']);
const LITERAL_CHARACTERS = /^[A-Za-z0-9.+-]+$/;

/** Index just past the closing quote, or the end of the text when unterminated. */
function endOfString(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length) {
    const character = text[index];
    if (character === '\\') {
      index += 2;
      continue;
    }
    if (character === '"') return index + 1;
    index++;
  }
  return text.length;
}

/** Index of the next token, skipping the comment or whitespace run it lands on. */
function endOfNonToken(text: string, start: number): number {
  const opening = text[start];
  if (opening === '/' && text[start + 1] === '*') {
    const close = text.indexOf('*/', start + 2);
    return close === -1 ? text.length : close + 2;
  }
  if (opening === '/' && text[start + 1] === '/') {
    const end = text.indexOf('\n', start + 2);
    return end === -1 ? text.length : end;
  }
  return start + 1;
}

/**
 * Index just past the literal, and at least one character past `start`: a
 * character that can start no token at all (a stray quote or semicolon in a
 * hand-edited config) is consumed rather than left to be met again, which
 * would spin the tokenizer forever.
 */
function endOfLiteral(text: string, start: number): number {
  let index = start;
  while (index < text.length && LITERAL_CHARACTERS.test(text[index] ?? '')) index++;
  return Math.max(index, start + 1);
}

function* tokenize(text: string): Generator<Token> {
  let index = 0;
  let line = 1;

  while (index < text.length) {
    const character = text[index] ?? '';
    if (character === '\n') {
      line++;
      index++;
      continue;
    }
    if (
      character !== '/' &&
      character !== '"' &&
      !PUNCTUATORS.has(character) &&
      /\s/.test(character)
    ) {
      index++;
      continue;
    }
    if (character === '/') {
      const end = endOfNonToken(text, index);
      line += text.slice(index, end).split('\n').length - 1;
      index = end;
      continue;
    }
    if (character === '"') {
      const end = endOfString(text, index);
      yield { kind: 'string', value: text.slice(index + 1, end - 1), line };
      index = end;
      continue;
    }
    if (PUNCTUATORS.has(character)) {
      yield { kind: 'punctuator', value: character, line };
      index++;
      continue;
    }
    const end = endOfLiteral(text, index);
    yield { kind: 'literal', value: text.slice(index, end), line };
    index = end;
  }
}

const OPENERS = new Set(['{', '[']);
const CLOSERS = new Set(['}', ']']);

/** What a punctuator token does to the brace stack: open a value, close it, or neither. */
function stackEvent(token: Token): 'open' | 'close' | undefined {
  if (token.kind !== 'punctuator') return undefined;
  if (OPENERS.has(token.value)) return 'open';
  if (CLOSERS.has(token.value)) return 'close';
  return undefined;
}

function openFrame(token: Token): Frame {
  return {
    kind: token.value === '{' ? 'object' : 'array',
    keys: new Set(),
    expectKey: true,
  };
}

/** A string token where an object frame expects a key, never a value. */
function isKey(token: Token, frame: Frame): boolean {
  return token.kind === 'string' && frame.expectKey;
}

/**
 * Keys seen twice in the same JSON object, in file order. Nested objects are
 * tracked separately: the same key inside two sibling objects is fine.
 */
export function findDuplicateKeys(text: string): DuplicateKey[] {
  const duplicates: DuplicateKey[] = [];
  const stack: Frame[] = [];

  for (const token of tokenize(text)) {
    const event = stackEvent(token);
    if (event === 'open') {
      stack.push(openFrame(token));
      continue;
    }
    if (event === 'close') {
      stack.pop();
      continue;
    }

    const frame = stack.at(-1);
    if (frame?.kind !== 'object') continue;
    if (token.kind === 'punctuator' && token.value === ',') {
      frame.expectKey = true;
      continue;
    }
    if (!isKey(token, frame)) continue;

    const isDuplicate = frame.keys.has(token.value);
    frame.keys.add(token.value);
    frame.expectKey = false;
    if (isDuplicate) duplicates.push({ line: token.line, key: token.value });
  }

  return duplicates;
}
