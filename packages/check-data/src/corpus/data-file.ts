import path from 'node:path';
import type { ErrorObject } from 'ajv';
import type Ajv from 'ajv/dist/2020.js';
import { match } from 'ts-pattern';

/**
 * One data file of packages/data, parsed and tagged by the kind its `$schema`
 * declares. A file the schema accepts carries its typed data; any other file
 * is `invalid`, and only the schema rule looks at it.
 *
 * The data types hold the fields the rules read, no stricter than the
 * schemas: a field the schema requires may still be optional here, so a
 * rule's test can build a file with only what the rule reads.
 */

/** An amount of an ingredient. */
interface Quantity {
  amount: number;
  unit: string;
  maximum?: number;
  modifier?: string;
}

/** The preparation technique an ingredient line carries (a fat-wash, a rinse). */
interface Technique {
  technique: string;
  method?: string;
  /** The fat a fat-wash infuses, as a canonical ingredient name. */
  fat?: string;
}

/** A recipe or sub-recipe ingredient line. */
export interface RecipeIngredient {
  name: string;
  type: string;
  quantity: Quantity;
  technique?: Technique | Technique[];
}

/** The milk clarification a recipe declares. */
interface RecipeTechnique {
  technique: 'clarification';
  method: 'milk';
  /** The milk the clarification curdles with, as a canonical ingredient name. */
  milk_type: string;
  quantity: Quantity;
}

interface Attribution {
  relation: string;
  source: string;
  location?: string;
}

interface Ref {
  type: string;
  channel?: string;
  title?: string;
}

/** A recipe file's data. */
interface Recipe {
  $schema?: string;
  name: string;
  servings?: number;
  ingredients?: readonly RecipeIngredient[];
  instructions?: readonly string[];
  attributions?: readonly Attribution[];
  refs?: readonly Ref[];
  techniques?: readonly RecipeTechnique[];
}

/** An ingredient file's data; its `ingredients` hold the sub-recipe it is built from. */
interface IngredientData {
  $schema?: string;
  name: string;
  type: string;
  categories?: readonly string[];
  ingredients?: readonly RecipeIngredient[];
  refs?: readonly Ref[];
}

/** A loose category file's data. */
interface CategoryData {
  $schema?: string;
  name: string;
  categoryType?: string;
  description?: string;
  substitutable?: boolean;
  parents?: readonly string[];
  refs?: readonly Ref[];
}

/** A taxonomy node, as its taxonomy file declares it. */
interface TaxonomyNode {
  name: string;
  categoryType?: string;
  description?: string;
  substitutable?: boolean;
  parents?: readonly string[];
  refs?: readonly unknown[];
}

/** A taxonomy definition file's data. */
interface TaxonomyData {
  $schema?: string;
  name: string;
  covers?: readonly string[];
  mapsTo?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  nodes: readonly TaxonomyNode[];
}

/** An author entity file's data. */
interface AuthorData {
  $schema?: string;
  name: string;
  /** The bars they worked at and the books, channels and podcasts they are behind. */
  sources?: readonly { type: string; slug: string }[];
}

/** A bar entity file's data. */
interface BarData {
  $schema?: string;
  name: string;
  location?: string;
}

/** A source file's (`_source.json`) data. */
interface SourceData {
  $schema?: string;
  name: string;
}

/** The data each kind of file holds once its schema accepted it. */
export interface DataByKind {
  recipe: Recipe;
  ingredient: IngredientData;
  category: CategoryData;
  taxonomy: TaxonomyData;
  author: AuthorData;
  bar: BarData;
  source: SourceData;
}

export type DataKind = keyof DataByKind;

/** A file of one kind, its data accepted by that kind's schema. */
export interface FileOfKind<K extends DataKind> {
  kind: K;
  /** The file's path, as every message names it. */
  filepath: string;
  data: DataByKind[K];
}

/** Why a file is not data a rule can read. */
type SchemaProblem =
  | { reason: 'json'; error: string }
  | { reason: 'no-schema' }
  | { reason: 'unknown-schema'; schema: string }
  | { reason: 'schema'; errors: readonly ErrorObject[] };

/** A file that is not JSON, names no known schema, or fails its schema. */
interface InvalidFile {
  kind: 'invalid';
  filepath: string;
  problem: SchemaProblem;
}

type ValidFile = { [K in DataKind]: FileOfKind<K> }[DataKind];

/** One data file of the corpus, tagged by what it is. */
export type DataFile = ValidFile | InvalidFile;

/** The schema each kind of file names in its `$schema`. */
const KIND_OF_SCHEMA: ReadonlyMap<string, DataKind> = new Map([
  ['recipe.schema.json', 'recipe'],
  ['ingredient.schema.json', 'ingredient'],
  ['category.schema.json', 'category'],
  ['taxonomy.schema.json', 'taxonomy'],
  ['author.schema.json', 'author'],
  ['bar.schema.json', 'bar'],
  ['book.schema.json', 'source'],
  ['podcast.schema.json', 'source'],
  ['youtube-channel.schema.json', 'source'],
]);

/** A file of the store, as mem-fs holds it. */
interface StoredFile {
  path: string;
  contents: Buffer | null;
}

/**
 * Tags one file by the schema its `$schema` names, and validates it against
 * that schema: a file whose JSON, schema reference or content fails is
 * `invalid`.
 */
function parseDataFile(ajv: Ajv, file: StoredFile): DataFile {
  const filepath = file.path;

  let parsed: unknown;
  try {
    parsed = JSON.parse(file.contents?.toString() ?? '');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { kind: 'invalid', filepath, problem: { reason: 'json', error: message } };
  }

  const schema = declaredSchema(parsed);
  if (schema === undefined) {
    return { kind: 'invalid', filepath, problem: { reason: 'no-schema' } };
  }

  const schemaId = path.basename(schema);
  const kind = KIND_OF_SCHEMA.get(schemaId);
  if (kind === undefined || !ajv.getSchema(schemaId)) {
    return { kind: 'invalid', filepath, problem: { reason: 'unknown-schema', schema } };
  }

  return validated(ajv, { kind, schemaId, filepath }, parsed);
}

/** The `$schema` a parsed file declares, when it declares one. */
function declaredSchema(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  if (!('$schema' in data) || typeof data.$schema !== 'string') return undefined;
  return data.$schema === '' ? undefined : data.$schema;
}

/** Whether the schema accepts the data: ajv's verdict narrows it to the schema's type. */
function accepts<T>(ajv: Ajv, schemaId: string, data: unknown): data is T {
  const validate = ajv.getSchema<T>(schemaId);
  return validate !== undefined && !('$async' in validate) && validate(data);
}

/** Narrows the parsed data to its kind through the kind's schema. */
function validated(
  ajv: Ajv,
  target: { kind: DataKind; schemaId: string; filepath: string },
  parsed: unknown,
): DataFile {
  const { kind, schemaId, filepath } = target;
  const invalid = (): DataFile => ({
    kind: 'invalid',
    filepath,
    problem: { reason: 'schema', errors: ajv.getSchema(schemaId)?.errors ?? [] },
  });

  return match(kind)
    .with('recipe', (recipe): DataFile =>
      accepts<Recipe>(ajv, schemaId, parsed)
        ? { kind: recipe, filepath, data: parsed }
        : invalid(),
    )
    .with('ingredient', (ingredient): DataFile =>
      accepts<IngredientData>(ajv, schemaId, parsed)
        ? { kind: ingredient, filepath, data: parsed }
        : invalid(),
    )
    .with('category', (category): DataFile =>
      accepts<CategoryData>(ajv, schemaId, parsed)
        ? { kind: category, filepath, data: parsed }
        : invalid(),
    )
    .with('taxonomy', (taxonomy): DataFile =>
      accepts<TaxonomyData>(ajv, schemaId, parsed)
        ? { kind: taxonomy, filepath, data: parsed }
        : invalid(),
    )
    .with('author', (author): DataFile =>
      accepts<AuthorData>(ajv, schemaId, parsed)
        ? { kind: author, filepath, data: parsed }
        : invalid(),
    )
    .with('bar', (bar): DataFile =>
      accepts<BarData>(ajv, schemaId, parsed)
        ? { kind: bar, filepath, data: parsed }
        : invalid(),
    )
    .with('source', (source): DataFile =>
      accepts<SourceData>(ajv, schemaId, parsed)
        ? { kind: source, filepath, data: parsed }
        : invalid(),
    )
    .exhaustive();
}

/**
 * A parser for one run: a file whose bytes did not change since the last
 * pass keeps its parse and its schema verdict, so each pass only validates
 * what the fixes wrote.
 */
export function createParser(ajv: Ajv): (file: StoredFile) => DataFile {
  const parsed = new WeakMap<Buffer, DataFile>();
  return (file) => {
    const cached = file.contents && parsed.get(file.contents);
    if (cached && cached.filepath === file.path) return cached;
    const dataFile = parseDataFile(ajv, file);
    if (file.contents) parsed.set(file.contents, dataFile);
    return dataFile;
  };
}
