/**
 * Rule tests for `repo/no-passthrough-wrapper`, run through oxlint's own
 * `RuleTester` (from the `oxlint/plugins-dev` export) so the rule is exercised
 * against the real parser, not a stub context.
 *
 * Every fixture carries `filename: 'sample.ts'` so TypeScript files parse the
 * way the repo's own sources do.
 */
import { RuleTester } from 'oxlint/plugins-dev';
import { noPassthroughWrapper } from './noPassthroughWrapper.ts';

const tester = new RuleTester({ languageOptions: { sourceType: 'module' } });

tester.run('no-passthrough-wrapper', noPassthroughWrapper, {
  valid: [
    {
      name: 'an argument that is transformed is work, not a shadow',
      filename: 'sample.ts',
      code: `const slug = (name: string) => toSlug(name.trim());`,
    },
    {
      name: 'reordered arguments are a different signature',
      filename: 'sample.ts',
      code: `const pair = (a: string, b: string) => join(b, a);`,
    },
    {
      name: 'dropping an argument is a different signature',
      filename: 'sample.ts',
      code: `const first = (a: string, b: string) => pick(a);`,
    },
    {
      name: 'a defaulted parameter adds a value, so the body is not the whole function',
      filename: 'sample.ts',
      code: `const label = (value = 'none') => format(value);`,
    },
    {
      name: 'a destructured parameter reads a property the target never sees',
      filename: 'sample.ts',
      code: `const byId = ({ id }: Item) => lookup(id);`,
    },
    {
      name: 'passing the rest array as one argument is not forwarding it',
      filename: 'sample.ts',
      code: `const log = (...lines: string[]) => write(lines);`,
    },
    {
      name: 'a callback the wrapper passes inline is the wrapper’s own',
      filename: 'sample.ts',
      code: `const watch = (path: string) => track(path, () => {});`,
    },
    {
      name: 'an extra argument means the call is more than the forwarding',
      filename: 'sample.ts',
      code: `const parsed = (raw: string) => parse(raw, { strict: true });`,
    },
    {
      name: 'binding a receiver is a different function from the method',
      filename: 'sample.ts',
      code: `const read = (path: string) => this.readFile(path);`,
    },
    {
      name: 'a super call is bound to the base class the caller cannot name',
      filename: 'sample.ts',
      code: `class Child extends Base {
  load(path: string) {
    return super.load(path);
  }
}`,
    },
    {
      name: 'a bound method keeps its receiver',
      filename: 'sample.ts',
      code: `const read = store.read.bind(store);`,
    },
    {
      name: 'an optional call can be skipped, so it adds a branch',
      filename: 'sample.ts',
      code: `const read = (path: string) => cache?.read(path);`,
    },
    {
      name: 'a cast around the call narrows what the wrapper returns',
      filename: 'sample.ts',
      code: `const raw = (path: string) => readFile(path) as Uint8Array;`,
    },
    {
      name: 'construction is not a forwarding call: the wrapper creates a value',
      filename: 'sample.ts',
      code: `const make = (path: string) => new Reader(path);`,
    },
    {
      name: 'a computed member is a lookup the caller does not write',
      filename: 'sample.ts',
      code: `const read = (path: string) => readers[path](path);`,
    },
    {
      name: 'a type predicate narrows the caller’s type — the annotation is behaviour',
      filename: 'sample.ts',
      code: `function isVolumeUnit(unit: string): unit is VolumeUnit {
  return VOLUME_UNITS.has(unit);
}`,
    },
    {
      name: 'an asserted type predicate narrows the same way',
      filename: 'sample.ts',
      code: `function assertVolume(unit: string): asserts unit is VolumeUnit {
  assert(VOLUME_UNITS.has(unit));
}`,
    },
    {
      name: 'a callee on a literal is a pattern the wrapper owns and names',
      filename: 'sample.ts',
      code: `function isChapterFolder(folder: string): boolean {
  return /^\\d+_.+$/.test(folder);
}`,
    },
    {
      name: 'a callee on a call result is a value the wrapper builds itself',
      filename: 'sample.ts',
      code: `const rows = (key: string) => getTable(key).filter(key);`,
    },
    {
      name: 'a body with a second statement does more than forward',
      filename: 'sample.ts',
      code: `const read = (path: string) => {
  logPath(path);
  return readFile(path);
};`,
    },
    {
      name: 'a block with a return and a statement is not one call',
      filename: 'sample.ts',
      code: `function read(path: string) {
  record(path);
  return readFile(path);
}`,
    },
    {
      name: 'the wrapper’s own name at the callee is recursion, not delegation',
      filename: 'sample.ts',
      code: `function depth(node: Node) {
  return depth(node.parent);
}`,
    },
    {
      name: 'an anonymous callback carries no name to delete',
      filename: 'sample.ts',
      code: `const paths = items.map((item) => toPath(item));`,
    },
    {
      name: 'an anonymous default export has no name to delete',
      filename: 'sample.ts',
      code: `export default (path: string) => readFile(path);`,
    },
    {
      name: 'a class method is the class’s contract, not a name in a scope',
      filename: 'sample.ts',
      code: `class Store {
  read(path: string) {
    return readFile(path);
  }
}`,
    },
    {
      name: 'an object literal property is an entry of a table, not a shadowing name',
      filename: 'sample.ts',
      code: `const handlers = {
  read: (path: string) => readFile(path),
};`,
    },
    {
      name: 'a block returning a local name is not a call to forward to',
      filename: 'sample.ts',
      code: `const read = (path: string) => {
  const target = 'readFile';
  return target;
};`,
    },
    {
      name: 'a constructor parameter property binds a field, so it is behaviour',
      filename: 'sample.ts',
      code: `class Store {
  constructor(private readonly path: string) {
    this.path = path;
  }
}`,
    },
    {
      name: 'an exported wrapper is the module’s API for state it keeps private',
      filename: 'sample.ts',
      code: `const rawFileCache = new Map<string, string>();

export function cacheWrittenDataFile(filepath: string, content: string): void {
  rawFileCache.set(filepath, content);
}`,
    },
    {
      name: 'the private receiver can be a member chain any depth deep',
      filename: 'sample.ts',
      code: `const buckets = { recipes: { load } };

export const loadRecipe = (slug: string) => buckets.recipes.load(slug);`,
    },
    {
      name: 'a private receiver declared through a destructuring pattern is still private',
      filename: 'sample.ts',
      code: `const { cache } = makeStores();

export const clearCache = (key: string) => cache.delete(key);`,
    },
    {
      name: 'an export clause naming the wrapper makes it the module’s API too',
      filename: 'sample.ts',
      code: `const store = new Map<string, string>();

const clear = (key: string) => store.delete(key);

export { clear };`,
    },
    {
      name: 'a re-export from another module does not export this file’s binding',
      filename: 'sample.ts',
      code: `const store = new Map<string, string>();

export const clear = (key: string) => store.delete(key);

export { store } from './other';`,
    },
    {
      name: 'a name the framework looks its export up by is exempt when configured',
      filename: 'sample.ts',
      options: [{ ignore: ['generateStaticParams'] }],
      code: `export async function generateStaticParams(): Promise<Params[]> {
  return getCategoryPageParams();
}`,
    },
  ],
  invalid: [
    {
      name: 'the zero-argument arrow is the pattern',
      filename: 'sample.ts',
      code: `const funcA = () => funcB();`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'parameters forwarded in order are the pattern too',
      filename: 'sample.ts',
      code: `const funcA = (a: string, b: string) => funcB(a, b);`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'a block body whose single statement returns the call',
      filename: 'sample.ts',
      code: `const funcA = (a: string, b: string) => {
  return funcB(a, b);
};`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'a function declaration forwarding its parameters',
      filename: 'sample.ts',
      code: `function funcA(a: string, b: string) {
  return funcB(a, b);
}`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'a function expression bound to a name',
      filename: 'sample.ts',
      code: `const funcA = function (a: string) {
  return funcB(a);
};`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'the rest form forwards every argument unchanged',
      filename: 'sample.ts',
      code: `const funcA = (...args: string[]) => funcB(...args);`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'a leading parameter plus the rest, both spread in place',
      filename: 'sample.ts',
      code: `const funcA = (first: string, ...rest: string[]) => funcB(first, ...rest);`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'the async/await form awaits the same call',
      filename: 'sample.ts',
      code: `const funcA = async (a: string) => await funcB(a);`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'an async block body with return await',
      filename: 'sample.ts',
      code: `const funcA = async (a: string) => {
  return await funcB(a);
};`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'an async function declaration forwards the same way',
      filename: 'sample.ts',
      code: `async function funcA(a: string) {
  return funcB(a);
}`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'the void wrapper discards the result but forwards everything',
      filename: 'sample.ts',
      code: `const funcA = (a: string) => {
  funcB(a);
};`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'a member callee of another object names a function the caller can call',
      filename: 'sample.ts',
      code: `const funcA = (path: string) => store.readFile(path);`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'funcA', target: 'store.readFile' },
        },
      ],
    },
    {
      name: 'a nested member callee is still a reference',
      filename: 'sample.ts',
      code: `const funcA = (path: string) => sources.recipes.readFile(path);`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'funcA', target: 'sources.recipes.readFile' },
        },
      ],
    },
    {
      name: 'parentheses around the call do not hide it',
      filename: 'sample.ts',
      code: `const funcA = (a: string) => (funcB(a));`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'a let binding is a name just as much as a const',
      filename: 'sample.ts',
      code: `let funcA = (a: string) => funcB(a);`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'a wrapper over a type-annotated generic return is still the call',
      filename: 'sample.ts',
      code: `const funcA = (a: string): string => funcB(a);`,
      errors: [
        { messageId: 'passthroughWrapper', data: { name: 'funcA', target: 'funcB' } },
      ],
    },
    {
      name: 'the reported span is the whole wrapper',
      filename: 'sample.ts',
      code: `const funcA = (a: string) => funcB(a);`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'funcA', target: 'funcB' },
          line: 1,
          column: 14,
          endLine: 1,
          endColumn: 37,
        },
      ],
    },
    {
      name: 'a private receiver the wrapper does not export is still a shadow in its own module',
      filename: 'sample.ts',
      code: `const rawFileCache = new Map<string, string>();

const cacheWrittenDataFile = (filepath: string, content: string) =>
  rawFileCache.set(filepath, content);`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'cacheWrittenDataFile', target: 'rawFileCache.set' },
        },
      ],
    },
    {
      name: 'an exported receiver is a name the callers can reach themselves',
      filename: 'sample.ts',
      code: `export const rawFileCache = new Map<string, string>();

export function cacheWrittenDataFile(filepath: string, content: string): void {
  rawFileCache.set(filepath, content);
}`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'cacheWrittenDataFile', target: 'rawFileCache.set' },
        },
      ],
    },
    {
      name: 'an imported receiver is a name the callers can reach themselves',
      filename: 'sample.ts',
      code: `import { rawFileCache } from './cache';

export function cacheWrittenDataFile(filepath: string, content: string): void {
  rawFileCache.set(filepath, content);
}`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'cacheWrittenDataFile', target: 'rawFileCache.set' },
        },
      ],
    },
    {
      name: 'a wrapper over a private function is not the module’s only API — the function can be exported',
      filename: 'sample.ts',
      code: `function parseNumber(value: string) {
  return Number.parseFloat(value.trim());
}

export const parse = (value: string) => parseNumber(value);`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'parse', target: 'parseNumber' },
        },
      ],
    },
    {
      name: 'a default-exported receiver is a name the callers can reach themselves',
      filename: 'sample.ts',
      code: `const store = new Map<string, string>();

export default store;

export const clear = (key: string) => store.delete(key);`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'clear', target: 'store.delete' },
        },
      ],
    },
    {
      name: 'a framework export name is only exempt when the option lists it',
      filename: 'sample.ts',
      code: `export async function generateStaticParams(): Promise<Params[]> {
  return getCategoryPageParams();
}`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'generateStaticParams', target: 'getCategoryPageParams' },
        },
      ],
    },
    {
      name: 'a wrapper named generateStaticParams but not exported is still a shadow',
      filename: 'sample.ts',
      options: [{ ignore: ['generateStaticParams'] }],
      code: `const generateStaticParams = () => getCategoryPageParams();`,
      errors: [
        {
          messageId: 'passthroughWrapper',
          data: { name: 'generateStaticParams', target: 'getCategoryPageParams' },
        },
      ],
    },
  ],
});
