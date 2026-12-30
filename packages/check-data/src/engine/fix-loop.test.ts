import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import Ajv from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { schemaValidity } from '../checks/per-file/file-integrity.ts';
import { buildCorpus, corpusOf } from '../corpus/corpus.ts';
import { createParser } from '../corpus/data-file.ts';
import { defineRule } from '../rules/rule.ts';
import { applyFixes } from './apply-fixes.ts';
import { DataStore } from './data-store.ts';
import { runFixLoop } from './fix-loop.ts';
import { updateFile } from './fix.ts';
import type { JsonWriter } from './writer.ts';

/** A folder no disk holds: every file of these tests lives in the store only. */
const ROOT = '/check-data-engine-test';

const recipeSchema = {
  type: 'object',
  required: ['name'],
  properties: {
    $schema: { type: 'string' },
    name: { type: 'string' },
    servings: { type: 'number' },
    ingredients: { type: 'array' },
  },
  additionalProperties: false,
};

const ingredientSchema = {
  type: 'object',
  required: ['name', 'type'],
  properties: {
    $schema: { type: 'string' },
    name: { type: 'string' },
    type: { type: 'string' },
  },
  additionalProperties: false,
};

/** Writes plain JSON: the formatting writer's job is not what these tests check. */
const write: JsonWriter = async (store, filepath, data) => {
  store.write(filepath, `${JSON.stringify(data, null, 2)}\n`);
  return undefined;
};

/** A store holding the given files, and the corpus each pass reads from it. */
function storeOf(files: Record<string, object>) {
  const ajv = new Ajv();
  ajv.addSchema(recipeSchema, 'recipe.schema.json');
  ajv.addSchema(ingredientSchema, 'ingredient.schema.json');
  const store = DataStore.empty();
  for (const [file, data] of Object.entries(files)) {
    store.write(path.join(ROOT, file), `${JSON.stringify(data, null, 2)}\n`);
  }
  const parse = createParser(ajv);
  const inputs = corpusOf();
  return {
    store,
    readCorpus: () => buildCorpus(store, parse, inputs),
    dump: () => store.pending(ROOT),
  };
}

const recipe = (data: object) => ({ $schema: 'recipe.schema.json', ...data });

/** Renames a recipe to its slug. */
const renameToSlug = defineRule({
  id: 'rename',
  title: 'Test',
  check: (corpus) =>
    corpus.recipes.flatMap(({ filepath, data }) => {
      const to = path.join(path.dirname(filepath), `${slugify(data.name)}.json`);
      if (to === filepath) return [];
      return [
        {
          severity: 'error',
          file: filepath,
          message: `Renaming ${path.basename(filepath)}`,
          fix: { op: 'move', file: filepath, to },
        },
      ];
    }),
});

/** Capitalizes a recipe's name. */
const capitalize = defineRule({
  id: 'capitalize',
  title: 'Test',
  check: (corpus) =>
    corpus.recipes.flatMap((file) => {
      const name = file.data.name.charAt(0).toUpperCase() + file.data.name.slice(1);
      if (name === file.data.name) return [];
      return [
        {
          severity: 'error',
          file: file.filepath,
          message: `Capitalizing ${file.data.name}`,
          fix: updateFile(file, (data) => ({ ...data, name })),
        },
      ];
    }),
});

describe('runFixLoop', () => {
  it('converges, writing nothing when no rule has a fix', async () => {
    const data = storeOf({ 'pour.json': recipe({ name: 'Pour' }) });

    const outcome = await runFixLoop(data.store, {
      rules: [renameToSlug, capitalize],
      readCorpus: data.readCorpus,
      write,
    });

    expect(outcome.converged).toBe(true);
    expect(outcome.applied).toEqual([]);
    expect(Object.keys(data.dump())).toEqual(['pour.json']);
  });

  it('lands an update and a move of one file in one pass, on the new path', async () => {
    const data = storeOf({ 'wrong-slug.json': recipe({ name: 'pendulum' }) });

    const outcome = await runFixLoop(data.store, {
      rules: [renameToSlug, capitalize],
      readCorpus: data.readCorpus,
      write,
    });

    expect(outcome.converged).toBe(true);
    expect(outcome.applied.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Renaming wrong-slug.json",
        "Capitalizing pendulum",
      ]
    `);
    expect(data.dump()).toMatchInlineSnapshot(`
      {
        "pendulum.json": {
          "contents": "{
        "$schema": "recipe.schema.json",
        "name": "Pendulum"
      }
      ",
          "state": "modified",
        },
        "wrong-slug.json": {
          "contents": null,
          "state": "deleted",
        },
      }
    `);
  });

  it('composes two updates of one file in rule order, writing it once', async () => {
    const withServings = defineRule({
      id: 'servings',
      title: 'Test',
      check: (corpus) =>
        corpus.recipes.flatMap((file) =>
          file.data.name === 'Pour'
            ? []
            : [
                {
                  severity: 'error',
                  file: file.filepath,
                  message: 'Setting the servings',
                  fix: updateFile(file, (data) => ({
                    ...data,
                    servings: data.name.length,
                  })),
                },
              ],
        ),
    });
    const data = storeOf({ 'pour.json': recipe({ name: 'pour' }) });

    await runFixLoop(data.store, {
      rules: [capitalize, withServings],
      readCorpus: data.readCorpus,
      write,
    });

    expect(data.dump()['pour.json']?.contents).toMatchInlineSnapshot(`
      "{
        "$schema": "recipe.schema.json",
        "name": "Pour",
        "servings": 4
      }
      "
    `);
  });

  it('validates a file created in one pass in the next, and keeps its review failure', async () => {
    const stub = defineRule({
      id: 'stub',
      title: 'Test',
      check: (corpus) =>
        corpus.files.length > 1
          ? []
          : [
              {
                severity: 'error',
                message: 'Created ghost.json - review',
                review: true,
                fix: {
                  op: 'create',
                  path: path.join(ROOT, 'ghost.json'),
                  data: { $schema: 'ingredient.schema.json', name: 'Ghost' },
                },
              },
            ],
    });
    const data = storeOf({ 'pour.json': recipe({ name: 'Pour' }) });

    const outcome = await runFixLoop(data.store, {
      rules: [schemaValidity, stub],
      readCorpus: data.readCorpus,
      write,
    });

    expect(outcome.converged).toBe(true);
    expect(outcome.applied).toMatchObject([
      { rule: 'stub', review: true, message: 'Created ghost.json - review' },
    ]);
    expect(outcome.remaining).toMatchObject([
      {
        rule: 'schema',
        message: `Validation failed for ${path.join(ROOT, 'ghost.json')}`,
      },
    ]);
  });

  it('lands a quiet fix like any other', async () => {
    const quiet = defineRule({
      id: 'quiet',
      title: 'Test',
      check: (corpus) =>
        corpus.recipes.flatMap((file) =>
          file.data.servings === undefined
            ? [
                {
                  severity: 'error',
                  file: file.filepath,
                  message: 'Setting the servings',
                  fix: updateFile(file, (data) => ({ ...data, servings: 1 }), {
                    quiet: true,
                  }),
                },
              ]
            : [],
        ),
    });
    const data = storeOf({ 'pour.json': recipe({ name: 'Pour' }) });

    const outcome = await runFixLoop(data.store, {
      rules: [quiet],
      readCorpus: data.readCorpus,
      write,
    });

    expect(outcome.applied).toMatchObject([{ rule: 'quiet', fix: { quiet: true } }]);
    expect(data.dump()['pour.json']?.contents).toContain('"servings": 1');
  });

  it('fails, naming the rules still fixing, when the fixes do not settle', async () => {
    const toggle = defineRule({
      id: 'toggle',
      title: 'Test',
      check: (corpus) =>
        corpus.recipes.map((file) => ({
          severity: 'error',
          file: file.filepath,
          message: 'Toggling the servings',
          fix: updateFile(file, (data) => ({
            ...data,
            servings: data.servings === 1 ? 2 : 1,
          })),
        })),
    });
    const data = storeOf({ 'pour.json': recipe({ name: 'Pour' }) });

    const outcome = await runFixLoop(data.store, {
      rules: [toggle],
      readCorpus: data.readCorpus,
      write,
    });

    expect(outcome.converged).toBe(false);
    expect(outcome.problems.map(({ message }) => message)).toEqual([
      `The fixes did not settle after 5 passes: toggle still fix ${path.join(ROOT, 'pour.json')}. Nothing was written.`,
    ]);
  });
});

describe('applyFixes', () => {
  it('does not land an update on a file that is no longer the kind the rule read', async () => {
    const data = storeOf({
      'orgeat.json': { $schema: 'ingredient.schema.json', name: 'Orgeat', type: 'syrup' },
    });
    const filepath = path.join(ROOT, 'orgeat.json');
    const fix = updateFile(
      { kind: 'recipe', filepath, data: { name: 'Orgeat' } },
      (data) => ({ ...data, name: 'Renamed' }),
    );

    const { landed } = await applyFixes(
      data.store,
      data.readCorpus().files,
      [fix],
      write,
    );

    expect(landed.has(fix)).toBe(false);
    expect(data.dump()['orgeat.json']?.contents).toContain('"name": "Orgeat"');
  });

  it('refuses a move onto a file that exists', async () => {
    const data = storeOf({
      'a.json': recipe({ name: 'A' }),
      'b.json': recipe({ name: 'B' }),
    });
    const fix = {
      op: 'move',
      file: path.join(ROOT, 'a.json'),
      to: path.join(ROOT, 'b.json'),
    } as const;

    const { landed, problems } = await applyFixes(
      data.store,
      data.readCorpus().files,
      [fix],
      write,
    );

    expect(landed.size).toBe(0);
    expect(problems.map(({ message }) => message)).toEqual([
      `Cannot move a.json to ${path.join(ROOT, 'b.json')}: a file already exists there`,
    ]);
    expect(data.dump()['b.json']?.contents).toContain('"name": "B"');
  });
});
