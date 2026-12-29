/**
 * Rule tests for `repo/no-state-mutation`, run through oxlint's own
 * `RuleTester` (from the `oxlint/plugins-dev` export) so the rule is exercised
 * against the real parser, not a stub context.
 *
 * Every fixture carries `filename: 'sample.ts'` so TypeScript files parse the
 * way the repo's own sources do.
 */
import { RuleTester } from 'oxlint/plugins-dev';
import { noStateMutation } from './noStateMutation.ts';

const tester = new RuleTester({ languageOptions: { sourceType: 'module' } });

tester.run('no-state-mutation', noStateMutation, {
  valid: [
    {
      name: 'a local accumulator is the way to build a value',
      filename: 'sample.ts',
      code: `function labels(names: string[]) {
  const out: string[] = [];
  for (const name of names) out.push(name.trim());
  return out;
}`,
    },
    {
      name: 'sorting a copy of the parameter is local',
      filename: 'sample.ts',
      code: `function sorted(names: string[]) {
  const copy = [...names];
  copy.sort();
  return copy;
}`,
    },
    {
      name: 'mutating a fresh call result mutates nothing shared',
      filename: 'sample.ts',
      code: `function extension(file: string) {
  return file.split('/').pop();
}`,
    },
    {
      name: 'a module-scope binding is the file’s own state, not a parameter',
      filename: 'sample.ts',
      code: `const failures: string[] = [];
function record(message: string) {
  failures.push(message);
}`,
    },
    {
      name: 'assigning into a module-scope object is the file’s own state too',
      filename: 'sample.ts',
      code: `const state = { count: 0 };
function bump() {
  state.count = 1;
}`,
    },
    {
      name: 'a local binding shadows the parameter name',
      filename: 'sample.ts',
      code: `function build(names: string[]) {
  return names.map(() => {
    const names: string[] = [];
    names.push('x');
    return names;
  });
}`,
    },
    {
      name: 'a reduce accumulator shadows an outer parameter of the same name',
      filename: 'sample.ts',
      code: `function count(groups: string[][], acc: string[]) {
  return groups.reduce((acc, group) => {
    acc.push(group);
    return acc;
  }, []);
}`,
    },
    {
      name: 'assigning to `this` is the component’s own state',
      filename: 'sample.ts',
      code: `class List {
  anchors: string[] = [];
  remember(href: string) {
    this.anchors.push(href);
  }
}`,
    },
    {
      name: 'a reduce callback fills the accumulator it is handed',
      filename: 'sample.ts',
      code: `function itemsOf(items: string[]) {
  return items.reduce((acc: string[], item) => {
    acc.push(item);
    return acc;
  }, []);
}`,
    },
    {
      name: 'reduceRight fills its accumulator the same way, whatever it is named',
      filename: 'sample.ts',
      code: `function reversed(items: string[]) {
  return items.reduceRight((collected, item) => {
    collected.unshift(item);
    return collected;
  }, [] as string[]);
}`,
    },
    {
      name: 'an optional-chained reduce callback keeps its accumulator',
      filename: 'sample.ts',
      code: `function bySlug(items?: Item[]) {
  return items?.reduce((bySlug, item) => {
    bySlug.set(item.slug, item);
    return bySlug;
  }, new Map<string, Item>());
}`,
    },
    {
      name: 'a function-expression reducer fills the accumulator too',
      filename: 'sample.ts',
      code: `function total(values: number[]) {
  return values.reduce(function (sum, value) {
    sum.splice(0, 1, sum[0] + value);
    return sum;
  }, [0]);
}`,
    },
    {
      name: 'a callback nested inside the reducer may still fill the accumulator',
      filename: 'sample.ts',
      code: `function collect(groups: string[][]) {
  return groups.reduce((acc, group) => {
    group.forEach((item) => acc.push(item));
    return acc;
  }, [] as string[]);
}`,
    },
  ],
  invalid: [
    {
      name: 'pushing into an array parameter mutates the caller’s array',
      filename: 'sample.ts',
      code: `function add(items: string[], item: string) {
  items.push(item);
}`,
      errors: [
        { messageId: 'paramMethod', data: { root: 'items', method: 'push' }, line: 2 },
      ],
    },
    {
      name: 'a destructured parameter property is still a parameter',
      filename: 'sample.ts',
      code: `function add({ bottles }: Group) {
  bottles.push('Rum');
}`,
      errors: [{ messageId: 'paramMethod', data: { root: 'bottles', method: 'push' } }],
    },
    {
      name: 'a defaulted parameter is still a parameter',
      filename: 'sample.ts',
      code: `function add(items = []) {
  items.push(1);
}`,
      errors: [{ messageId: 'paramMethod', data: { root: 'items', method: 'push' } }],
    },
    {
      name: 'a rest parameter is still a parameter',
      filename: 'sample.ts',
      code: `function dropLast(...items: string[]) {
  items.pop();
}`,
      errors: [{ messageId: 'paramMethod', data: { root: 'items', method: 'pop' } }],
    },
    {
      name: 'an optional-chained call mutates the parameter too',
      filename: 'sample.ts',
      code: `function reset(cache?: Map<string, string>) {
  cache?.clear();
}`,
      errors: [{ messageId: 'paramMethod', data: { root: 'cache', method: 'clear' } }],
    },
    {
      name: 'a nested callback still mutates the outer parameter',
      filename: 'sample.ts',
      code: `function collect(items: string[]) {
  return [1, 2].map(() => {
    items.push('x');
    return items.length;
  });
}`,
      errors: [
        { messageId: 'paramMethod', data: { root: 'items', method: 'push' }, line: 3 },
      ],
    },
    {
      name: 'a callback parameter shadowing an outer one is a parameter itself',
      filename: 'sample.ts',
      code: `function collect(names: string[]) {
  return names.map((names) => {
    names.push('x');
    return names;
  });
}`,
      errors: [
        { messageId: 'paramMethod', data: { root: 'names', method: 'push' }, line: 3 },
      ],
    },
    {
      name: 'assigning into a parameter object mutates the caller’s object',
      filename: 'sample.ts',
      code: `function canonicalize(data: Data) {
  data.name = 'Fixed';
}`,
      errors: [{ messageId: 'paramAssignment', data: { root: 'data' } }],
    },
    {
      name: 'a computed assignment into a parameter counts as well',
      filename: 'sample.ts',
      code: `function stamp(cache: Cache, id: string) {
  cache[id] = 'slug';
}`,
      errors: [{ messageId: 'paramAssignment', data: { root: 'cache' } }],
    },
    {
      name: 'the item a reduce callback is handed is not the accumulator',
      filename: 'sample.ts',
      code: `function tag(items: Item[]) {
  return items.reduce((acc: Item[], item) => {
    item.tags.push('tagged');
    return acc;
  }, []);
}`,
      errors: [{ messageId: 'paramMethod', data: { root: 'item', method: 'push' } }],
    },
    {
      name: 'a parameter named like an accumulator outside reduce is still a parameter',
      filename: 'sample.ts',
      code: `function addAll(items: string[], acc: string[]) {
  for (const item of items) acc.push(item);
}`,
      errors: [{ messageId: 'paramMethod', data: { root: 'acc', method: 'push' } }],
    },
    {
      name: 'a callback reduce is not handed directly is not an accumulator',
      filename: 'sample.ts',
      code: `function addAll(items: string[]) {
  return items.reduce(wrap((acc: string[], item: string) => {
    acc.push(item);
    return acc;
  }), []);
}`,
      errors: [{ messageId: 'paramMethod', data: { root: 'acc', method: 'push' } }],
    },
    {
      name: 'a reducer defined elsewhere is just another function',
      filename: 'sample.ts',
      code: `const reducer = (acc: string[], item: string) => {
  acc.push(item);
  return acc;
};`,
      errors: [{ messageId: 'paramMethod', data: { root: 'acc', method: 'push' } }],
    },
    {
      name: 'a callback to another method is not a reduce accumulator',
      filename: 'sample.ts',
      code: `function each(items: string[]) {
  return items.forEach((acc: string[], index) => {
    acc.push(String(index));
  });
}`,
      errors: [{ messageId: 'paramMethod', data: { root: 'acc', method: 'push' } }],
    },
  ],
} satisfies RuleTester.TestCases);
