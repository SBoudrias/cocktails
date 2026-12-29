import fs from 'node:fs/promises';
import path from 'node:path';
import type { RunCapture, Seed } from './parity-scratch.ts';

/** What a contract asserts over: the working-tree run and the tree it left. */
interface ContractContext {
  capture: RunCapture;
  /** Reads a data file after the run, relative to packages/data. */
  readData: (relativePath: string) => Promise<string | undefined>;
}

export interface Fixture {
  name: string;
  /** The rules and fix sites the seeds below exercise. */
  summary: string;
  seed: Seed;
  /**
   * Lines the working-tree run must print for the seeds to still reach the
   * check they seed: a seed the corpus no longer trips turns the fixture
   * silent, which the harness reports instead of comparing two identical runs.
   */
  expects: readonly string[];
  /**
   * A bug the migration owes a fix for: instead of comparing the two sides,
   * these fixtures assert the behaviour that is right and list what does not
   * hold yet. The harness reports them as known failing; one that starts
   * passing is the signal to turn it into a compared fixture.
   */
  contract?: (context: ContractContext) => Promise<string[]>;
}

/** A path in the scratch repo, the data package being the root seeds are written from. */
const data = (relativePath: string): string => `packages/data/${relativePath}`;

const recipeSchema = '../../../../schemas/recipe.schema.json';
const ingredientSchema = '../../../schemas/ingredient.schema.json';
const categorySchema = '../../schemas/category.schema.json';
const authorSchema = '../../schemas/author.schema.json';
const barSchema = '../../schemas/bar.schema.json';

/** A recipe every fixture's seeds can share, with soup-can proportions. */
function recipe(name: string, ingredients: unknown[]): Record<string, unknown> {
  return {
    $schema: recipeSchema,
    name,
    preparation: 'shaken',
    served_on: 'up',
    glassware: 'coupe',
    ingredients,
  };
}

const ounce = (amount: number) => ({ amount, unit: 'oz' });

const ANDERS = 'data/recipes/youtube-channel/anders-erickson';

/** The bottle the ingredient-folder bug moves: a syrup a recipe pours. */
const MOVED_BOTTLE = 'passionfruit-gardenia-mix.json';

/** The recipe the rename-plus-fix bug moves to `wrong-slug.json` and back. */
const RENAMED_RECIPE = 'data/recipes/youtube-channel/truffles-on-the-rocks/pendulum.json';

export const fixtures: readonly Fixture[] = [
  {
    name: 'clean',
    summary: 'no seeds: the corpus as it stands prints and writes the same on both sides',
    seed: {},
    expects: ['✅ All good!'],
  },
  {
    name: 'recipe-files',
    summary:
      'the per-file pass: rename, $schema fix, key order, ingredient canonicalization and sort, ' +
      'leaf-type/category flip, ingredient-folder mismatch, servings floor, batch-sized warn, ' +
      'milk clarification, combined authors, invalid JSON, schema failure, category name casing',
    seed: {
      write: {
        // Keys out of schema order, ingredients out of display order, an
        // ingredient name in the wrong case, a category named with a
        // non-category type, a bottle whose type disagrees with its folder,
        // and a combined author attribution.
        [data(`${ANDERS}/parity-sour.json`)]: {
          $schema: recipeSchema,
          preparation: 'shaken',
          name: 'Parity Sour',
          served_on: 'up',
          glassware: 'coupe',
          ingredients: [
            { name: 'Mezcal', type: 'spirit', quantity: ounce(1.5) },
            { name: 'lime juice', type: 'juice', quantity: ounce(0.75) },
            { name: 'El Dorado 12 Year', type: 'liqueur', quantity: ounce(0.5) },
          ],
          attributions: [
            { relation: 'recipe author', source: 'Parity Person and Parity Other' },
          ],
        },
        // A file named for something other than its recipe: the rename autofix,
        // with nothing else for the pass to write.
        [data(`${ANDERS}/not-the-slug.json`)]: recipe('Parity Fizz', [
          { name: 'Lime juice', type: 'juice', quantity: ounce(1) },
        ]),
        // The $schema path points one folder too high: rewritten in place.
        [data(`${ANDERS}/parity-highball.json`)]: {
          ...recipe('Parity Highball', [
            { name: 'Lime juice', type: 'juice', quantity: ounce(1) },
          ]),
          $schema: '../../schemas/recipe.schema.json',
        },
        // Valid JSON that fails its schema.
        [data(`${ANDERS}/parity-invalid.json`)]: {
          ...recipe('Parity Invalid', [
            { name: 'Lime juice', type: 'juice', quantity: ounce(1) },
          ]),
          served_on: 'sideways',
        },
        // Not JSON at all. Author files are the only ones the load does not
        // parse, so the per-file pass is where a broken file is reported.
        [data('data/authors/parity-broken.json')]: '{ "name": "Parity Broken", }',
        // A milk clarification naming a bottle in the wrong case.
        [data(`${ANDERS}/parity-clarified.json`)]: {
          ...recipe('Parity Clarified', [
            { name: 'London dry gin', type: 'category', quantity: ounce(2) },
            { name: 'Lemon juice', type: 'juice', quantity: ounce(0.75) },
          ]),
          techniques: [
            {
              technique: 'clarification',
              method: 'milk',
              milk_type: 'whole Milk',
              quantity: ounce(1),
            },
          ],
        },
        // No servings and more than a glass per serving: the batch-sized warn.
        [data(`${ANDERS}/parity-punch.json`)]: recipe('Parity Punch', [
          {
            name: 'Jamaican rum (moderately aged)',
            type: 'category',
            quantity: ounce(25),
          },
          { name: 'Lime juice', type: 'juice', quantity: ounce(8) },
        ]),
        // A dash spread over 50 servings: under the one-drop floor.
        [data(`${ANDERS}/parity-floored.json`)]: {
          ...recipe('Parity Floored', [
            {
              name: "Peychaud's bitters",
              type: 'bitter',
              quantity: { amount: 1, unit: 'dash' },
            },
            { name: 'Lime juice', type: 'juice', quantity: ounce(50) },
          ]),
          servings: 50,
        },
        // A category name in the wrong case: rewritten during the load.
        [data('data/categories/parity-bitters.json')]: {
          $schema: categorySchema,
          name: 'Parity Bitters',
          categoryType: 'bitter',
        },
      },
    },
    expects: [
      'Renaming not-the-slug.json to parity-fizz.json',
      'Fixing $schema in parity-highball.json',
      'Fixing "lime juice" → "Lime juice" in parity-sour.json',
      'type "spirit" → "category"',
      'has type "liqueur" but the ingredient file is in folder "spirit"',
      'Validation failed for',
      'Invalid JSON in',
      'must use canonical ingredient name "Whole milk"',
      'Combined authors in parity-sour.json',
      'communal batch, not a single glass',
      'under the one-drop floor',
      'Fixing category name casing "Parity Bitters" → "Parity bitters"',
    ],
  },
  {
    name: 'stubs',
    summary:
      'created metadata: ingredient stub, category stub, missing parent stub, and a pantry bottle ' +
      'no recipe pours (floating ingredient)',
    seed: {
      write: {
        [data(`${ANDERS}/parity-stubbed.json`)]: recipe('Parity Stubbed', [
          { name: 'Parity Ghost Syrup', type: 'syrup', quantity: ounce(0.5) },
          { name: 'Parity Ghost Category', type: 'category', quantity: ounce(1) },
        ]),
        [data('data/categories/parity-child.json')]: {
          $schema: categorySchema,
          name: 'Parity child',
          categoryType: 'liqueur',
          parents: ['Parity Ghost Parent'],
        },
        [data('data/ingredients/syrup/parity-unused.json')]: {
          $schema: ingredientSchema,
          name: 'Parity unused',
          type: 'syrup',
        },
      },
    },
    expects: [
      'parity-ghost-syrup.json - review and add details if needed',
      'parity-ghost-category.json - review and set categoryType',
      'parity-ghost-parent.json - review and set categoryType',
      'Floating ingredient "Parity unused"',
    ],
  },
  {
    name: 'corpus-registries',
    summary:
      'corpus-wide checks: duplicate ingredient slug, similar ingredient names, redundant and ' +
      'inertly substitutable categories, bar casing and location format, stale approved-overlaps ' +
      'and taxonomy-parity exemption entries',
    seed: {
      write: {
        // Two files claiming one name: the duplicate slug, reported once.
        [data('data/ingredients/syrup/parity-dup.json')]: {
          $schema: ingredientSchema,
          name: 'Parity dup',
          type: 'syrup',
        },
        [data('data/ingredients/other/parity-dup.json')]: {
          $schema: ingredientSchema,
          name: 'Parity dup',
          type: 'other',
        },
        // One edit apart: a similar-name pair.
        [data('data/ingredients/syrup/parity-grenadine.json')]: {
          $schema: ingredientSchema,
          name: 'Parity grenadine',
          type: 'syrup',
        },
        [data('data/ingredients/syrup/parity-grenadina.json')]: {
          $schema: ingredientSchema,
          name: 'Parity grenadina',
          type: 'syrup',
        },
        // One name is the other plus a generic class word: a redundant pair.
        [data('data/categories/parity-cordial.json')]: {
          $schema: categorySchema,
          name: 'Parity cordial',
          categoryType: 'liqueur',
        },
        [data('data/categories/parity-cordial-liqueur.json')]: {
          $schema: categorySchema,
          name: 'Parity cordial liqueur',
          categoryType: 'liqueur',
        },
        // A substitutable flag with no children to keep apart.
        [data('data/categories/parity-amaro.json')]: {
          $schema: categorySchema,
          name: 'Parity amaro',
          categoryType: 'bitter',
          substitutable: false,
        },
        // A bar entity with a spelled-out state and two recipes crediting the
        // bar in different casings.
        [data('data/bars/parity-bar-brooklyn-new-york.json')]: {
          $schema: barSchema,
          name: 'Parity Bar',
          location: 'Brooklyn, New York',
        },
        [data(`${ANDERS}/parity-credited-one.json`)]: {
          ...recipe('Parity Credited One', [
            { name: 'Lime juice', type: 'juice', quantity: ounce(1) },
          ]),
          attributions: [
            { relation: 'bar', source: 'Parity Bar', location: 'Brooklyn, NY' },
          ],
        },
        [data(`${ANDERS}/parity-credited-two.json`)]: {
          ...recipe('Parity Credited Two', [
            { name: 'Lemon juice', type: 'juice', quantity: ounce(1) },
          ]),
          attributions: [
            { relation: 'bar', source: 'parity bar', location: 'Brooklyn, NY' },
          ],
        },
      },
      replace: [
        // A reviewed-overlap name nothing in the corpus carries.
        {
          file: data('approved-overlaps.json'),
          search: '"author": ["carey jenkins", "trey jenkins"],',
          replace: '"author": ["parity ghost author", "carey jenkins", "trey jenkins"],',
        },
        // An exemption for a bottle that does not exist.
        {
          file: data('taxonomy-parity-exemptions.json'),
          search: '"minimalist-tiki": {\n',
          replace:
            '"minimalist-tiki": {\n    "parity-ghost-bottle": "seeded stale exemption",\n',
        },
      ],
    },
    expects: [
      'Duplicate ingredient slug "parity-dup"',
      'Similar ingredient names — possible misspelling: "Parity grenadina"',
      'Similar category names — possible duplicate:',
      '"substitutable": false on "Parity amaro"',
      'Bar name has inconsistent casing',
      'has a non-standard location "Brooklyn, New York"',
      'does not match any known author name',
      'parity-ghost-bottle',
    ],
  },
  {
    name: 'entities',
    summary:
      'author entity sources that do not resolve, recipe attributions with no entity file, ' +
      'and a youtube ref to an untracked channel',
    seed: {
      write: {
        [data('data/authors/parity-author.json')]: {
          $schema: authorSchema,
          name: 'Parity Author',
          sources: [
            { type: 'bar', slug: 'parity-ghost-bar' },
            { type: 'book', slug: 'parity-ghost-book' },
          ],
        },
        [data(`${ANDERS}/parity-credited.json`)]: {
          ...recipe('Parity Credited', [
            { name: 'Lime juice', type: 'juice', quantity: ounce(0.75) },
          ]),
          attributions: [
            { relation: 'adapted by', source: 'Parity Ghost Author' },
            { relation: 'bar', source: 'Parity Ghost Bar', location: 'Chicago, IL' },
          ],
          refs: [
            { type: 'youtube', videoId: 'parityvid01', channel: 'parity-untracked' },
          ],
        },
      },
    },
    expects: [
      'Missing author entity',
      'Missing bar entity',
      'Author "Parity Author" references unknown bar "parity-ghost-bar"',
      'Author "Parity Author" references unknown book source "parity-ghost-book"',
      'Youtube ref channel "parity-untracked"',
    ],
  },
  {
    name: 'taxonomy',
    summary:
      'a loose category file a taxonomy node defines (dropped), and a bottle carrying one ' +
      "taxonomy's class with none from its sibling",
    seed: {
      write: {
        // "Genever" is a node of the gin taxonomy: the loose file duplicates it.
        [data('data/categories/genever.json')]: {
          $schema: categorySchema,
          name: 'Genever',
          categoryType: 'gin',
        },
        // A Minimalist Tiki class with no Smuggler's Cove class alongside it.
        [data('data/ingredients/spirit/parity-rum.json')]: {
          $schema: ingredientSchema,
          name: 'Parity rum',
          type: 'spirit',
          categories: ['Jamaican rum (moderately aged)'],
        },
      },
    },
    expects: [
      'data/categories/genever.json',
      'Bottle "Parity rum"',
      'categories but no Smuggler',
    ],
  },
  {
    name: 'book',
    summary:
      'duplicate book attributions: own-book credit removed, one book credited as ref and ' +
      'attribution, a non-chapter folder in a book source, and a duplicate recipe pair',
    seed: {
      write: {
        [data('data/recipes/book/easy-tiki/01_Classic Recipes/parity-book-drink.json')]: {
          ...recipe('Parity Book Drink', [
            { name: 'Lime juice', type: 'juice', quantity: ounce(1) },
          ]),
          $schema: '../../../../../schemas/recipe.schema.json',
          attributions: [
            { relation: 'book', source: 'Easy Tiki' },
            { relation: 'book', source: 'Death & Co: Modern Classic Cocktails' },
          ],
          refs: [
            { type: 'book', title: 'Death & Co: Modern Classic Cocktails', page: 42 },
          ],
        },
        // A folder inside the book that is not a chapter.
        [data('data/recipes/book/easy-tiki/loose-drinks/parity-loose.json')]: {
          ...recipe('Parity Loose', [
            { name: 'Lime juice', type: 'juice', quantity: ounce(1) },
          ]),
          $schema: '../../../../../schemas/recipe.schema.json',
        },
        // The same drink under two sources.
        [data('data/recipes/book/easy-tiki/01_Classic Recipes/parity-twin.json')]: {
          ...recipe('Parity Twin', [
            { name: 'Lime juice', type: 'juice', quantity: ounce(1) },
            { name: 'Simple syrup', type: 'syrup', quantity: ounce(0.5) },
          ]),
          $schema: '../../../../../schemas/recipe.schema.json',
          attributions: [{ relation: 'recipe author', source: 'Parity Twin Author' }],
        },
        [data(`${ANDERS}/parity-twin.json`)]: {
          ...recipe('Parity Twin', [
            { name: 'Lime juice', type: 'juice', quantity: ounce(1) },
            { name: 'Simple syrup', type: 'syrup', quantity: ounce(0.5) },
          ]),
          attributions: [{ relation: 'recipe author', source: 'Parity Twin Author' }],
        },
      },
    },
    expects: [
      'Removed the "Easy Tiki" book attribution',
      'is credited both as a ref and as an attribution',
      'Directory "loose-drinks" does not match chapter pattern',
      'Possible duplicate recipe "Parity Twin"',
    ],
  },
  {
    name: 'bug-ingredient-wrong-folder',
    summary:
      'moving a bottle into the wrong folder crashes the run: the integrity check moves it ' +
      'back, but the load-time path list keeps the old path and the parity report reads it',
    seed: {
      move: [
        {
          from: data(`data/ingredients/syrup/${MOVED_BOTTLE}`),
          to: data(`data/ingredients/other/${MOVED_BOTTLE}`),
        },
      ],
    },
    expects: ['Moving "passionfruit-gardenia-mix.json" from "other/" to "syrup/"'],
    contract: async ({ capture, readData }) => {
      const unmet: string[] = [];
      const moved = await readData(`data/ingredients/syrup/${MOVED_BOTTLE}`);
      const left = await readData(`data/ingredients/other/${MOVED_BOTTLE}`);

      if (moved === undefined) {
        unmet.push(`the bottle is not back in data/ingredients/syrup/${MOVED_BOTTLE}`);
      }
      if (left !== undefined) {
        unmet.push(`the bottle is still in data/ingredients/other/${MOVED_BOTTLE}`);
      }
      if (capture.exitCode !== 0) {
        unmet.push(
          `the run exited ${capture.exitCode}, expected 0: moving the file is an autofix`,
        );
      }
      if (capture.stderr.includes('ENOENT')) {
        unmet.push('the run crashed reading the old path (ENOENT)');
      }
      const wrongFolder = capture.stderr
        .split('\n')
        .filter((line) => line.includes('is in folder "other"'));
      if (wrongFolder.length > 0) {
        unmet.push(
          `a recipe is failed against the folder the file was moved out of: ${wrongFolder[0]}`,
        );
      }
      return unmet;
    },
  },
  {
    name: 'bug-rename-plus-fix',
    summary:
      'a renamed file plus any later fix writes the fix to the old path: the run leaves a ' +
      'duplicate recipe file behind and still exits clean',
    seed: {
      move: [
        {
          from: data(RENAMED_RECIPE),
          to: data(`${path.posix.dirname(RENAMED_RECIPE)}/wrong-slug.json`),
        },
      ],
      replace: [
        {
          file: data(`${path.posix.dirname(RENAMED_RECIPE)}/wrong-slug.json`),
          search: '"name": "Lime juice"',
          replace: '"name": "lime juice"',
        },
      ],
    },
    expects: ['Renaming wrong-slug.json to pendulum.json'],
    contract: async ({ capture, readData }) => {
      const unmet: string[] = [];
      const folder = path.posix.dirname(RENAMED_RECIPE);
      const renamed = await readData(`${folder}/pendulum.json`);
      const stale = await readData(`${folder}/wrong-slug.json`);

      if (stale !== undefined) {
        unmet.push(
          'the fix landed on wrong-slug.json: the renamed file and the old path both exist',
        );
      }
      if (renamed === undefined) {
        unmet.push('pendulum.json is missing: the rename did not land');
      } else if (!renamed.includes('"Lime juice"')) {
        unmet.push('pendulum.json does not carry the canonical "Lime juice"');
      }
      if (capture.exitCode !== 0) {
        unmet.push(
          `the run exited ${capture.exitCode}, expected 0: both steps are autofixes`,
        );
      }
      return unmet;
    },
  },
];

/** Reads a data file of the scratch tree, or undefined when the run removed it. */
export async function readDataFile(
  scratchRoot: string,
  relativePath: string,
): Promise<string | undefined> {
  try {
    return await fs.readFile(
      path.join(scratchRoot, 'packages/data', relativePath),
      'utf8',
    );
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}
