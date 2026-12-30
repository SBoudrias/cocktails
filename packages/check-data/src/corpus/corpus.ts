import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import type { MemFsEditor } from 'mem-fs-editor';
import { match } from 'ts-pattern';
import type { ApprovedOverlaps } from '../checks/report/approved-overlaps.ts';
import type { BarLocationUsage } from '../checks/report/bar-locations.ts';
import {
  parseTaxonomyParityExemptions,
  type TaxonomyParityExemptions,
} from '../checks/report/taxonomy-parity.ts';
import {
  APPROVED_OVERLAPS_PATH,
  PACKAGE_ROOT,
  TAXONOMY_PARITY_EXEMPTIONS_PATH,
} from '../infra/paths.ts';
import { getAjv } from '../infra/schemas.ts';
import { openDataStore, readBookSources, type BookSource } from './read.ts';

/**
 * The corpus: every data file of packages/data, parsed once and tagged by the
 * kind its schema declares, plus the indexes the cross-file rules read. Rules
 * see this model and nothing else — no disk, no store, no shared mutable state.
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
  /** The fat a fat-wash infuses, as a canonical ingredient name. */
  fat?: string;
}

/** A recipe ingredient line. */
interface RecipeIngredient {
  name: string;
  type: string;
  quantity: Quantity;
  technique?: Technique | Technique[];
}

/** A technique a recipe declares (a milk clarification). */
interface RecipeTechnique {
  technique: string;
  /** The milk a clarification curdles with, as a canonical ingredient name. */
  milk_type?: string;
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
  name: string;
  servings?: number;
  ingredients?: readonly RecipeIngredient[];
  attributions?: readonly Attribution[];
  refs?: readonly Ref[];
  techniques?: readonly RecipeTechnique[];
}

/** An ingredient file's data; its `ingredients` hold the sub-recipes it is built from. */
interface IngredientData {
  name: string;
  type: string;
  categories?: readonly string[];
  ingredients?: readonly RecipeIngredient[];
  refs?: readonly Ref[];
}

/** A loose category file's data. */
interface CategoryData {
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
  refs?: readonly Ref[];
}

/** A taxonomy definition file's data. */
interface TaxonomyData {
  name: string;
  covers?: readonly string[];
  mapsTo?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  nodes: readonly TaxonomyNode[];
}

/** An author entity file's data. */
interface AuthorData {
  name: string;
}

/** A bar entity file's data. */
interface BarData {
  name: string;
  location?: string;
}

/** A source file's (`_source.json`) data. */
interface SourceData {
  name: string;
}

/** The data of one file of a kind, with ajv's verdict in `valid`. */
interface Validatable<T> {
  /** The file's path, as every message names it. */
  filepath: string;
  data: T;
  /**
   * Whether the schema accepted the file. A file it rejected keeps its kind —
   * the rules that have always read schema-failing files still see it, and its
   * fields may be anything — while only the schema rule reports on it.
   */
  valid: boolean;
}

/** One data file of the corpus, tagged by what it is. */
type DataFile =
  | (Validatable<Recipe> & { kind: 'recipe' })
  | (Validatable<IngredientData> & { kind: 'ingredient' })
  | (Validatable<CategoryData> & { kind: 'category' })
  | (Validatable<TaxonomyData> & { kind: 'taxonomy' })
  | (Validatable<AuthorData> & { kind: 'author' })
  | (Validatable<BarData> & { kind: 'bar' })
  | (Validatable<SourceData> & { kind: 'source' })
  | { kind: 'invalid'; filepath: string; raw: string };

type FileOfKind<K extends DataFile['kind']> = Extract<DataFile, { kind: K }>;

/** A category a rule can check: a loose category file or a taxonomy node. */
interface CategoryEntry {
  name: string;
  categoryType: string;
  description?: string;
  substitutable?: boolean;
  parents?: readonly string[];
  refs?: readonly unknown[];
  /** The file that defines the category: the loose category file or the taxonomy. */
  filepath: string;
  /** The slug of the taxonomy whose node defines the category, for a taxonomy node. */
  taxonomySlug?: string;
}

export interface Corpus {
  /** Every data file, in glob order. */
  readonly files: readonly DataFile[];
  readonly recipes: readonly FileOfKind<'recipe'>[];
  /** One file per ingredient slug: the first in corpus order defines the ingredient. */
  readonly ingredients: readonly FileOfKind<'ingredient'>[];
  readonly categories: readonly FileOfKind<'category'>[];
  readonly taxonomies: readonly FileOfKind<'taxonomy'>[];
  readonly bars: readonly FileOfKind<'bar'>[];
  /** Loose categories and taxonomy nodes that declare a categoryType, in corpus order. */
  readonly allCategories: readonly CategoryEntry[];
  /** Reviewed name overlaps; empty lists when the registry could not be read. */
  readonly approvedOverlaps: ApprovedOverlaps;
  /** Reviewed no-fit bottle exemptions; undefined when the registry could not be read. */
  readonly taxonomyParityExemptions: TaxonomyParityExemptions | undefined;
  /** Each book source's folder layout, empty chapters included. */
  readonly bookSources: readonly BookSource[];
  /** Slugs of the tracked youtube channels: the folders a youtube recipe lives in. */
  readonly youtubeChannels: ReadonlySet<string>;
  /** Slugs of every ingredient at least one recipe or sub-recipe pours. */
  readonly referencedIngredientSlugs: ReadonlySet<string>;
  /** Bar credits: bar entity files first, then the recipe attributions, in corpus order. */
  readonly barLocationUsages: readonly BarLocationUsage[];
  /** Lowercase bar name → the exact casings it is credited under → the recipe files. */
  readonly barNameCasings: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>;
}

/** Reads one snapshot of packages/data into the corpus. */
export async function readCorpus(): Promise<Corpus> {
  return buildCorpus(await openDataStore());
}

/** Parses the store's files into the corpus model. */
async function buildCorpus(editor: MemFsEditor): Promise<Corpus> {
  return corpusOf({
    files: editor.store.all().map(parseDataFile),
    approvedOverlaps: await readApprovedOverlaps(),
    taxonomyParityExemptions: await readTaxonomyParityExemptions(),
    bookSources: await readBookSources(),
  });
}

/**
 * Tags one file by the schema its `$schema` names, and validates it against
 * that schema. A file whose JSON, schema reference or content fails is
 * `invalid`.
 */
function parseDataFile(file: { path: string; contents: Buffer | null }): DataFile {
  const { path: filepath, contents } = file;
  const raw = contents?.toString() ?? '';

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: 'invalid', filepath, raw };
  }

  return match(schemaBasename(parsed))
    .with('recipe.schema.json', (schemaId): DataFile => ({
      kind: 'recipe',
      ...validatable<Recipe>(schemaId, filepath, parsed, raw),
    }))
    .with('ingredient.schema.json', (schemaId): DataFile => ({
      kind: 'ingredient',
      ...validatable<IngredientData>(schemaId, filepath, parsed, raw),
    }))
    .with('category.schema.json', (schemaId): DataFile => ({
      kind: 'category',
      ...validatable<CategoryData>(schemaId, filepath, parsed, raw),
    }))
    .with('taxonomy.schema.json', (schemaId): DataFile => ({
      kind: 'taxonomy',
      ...validatable<TaxonomyData>(schemaId, filepath, parsed, raw),
    }))
    .with('author.schema.json', (schemaId): DataFile => ({
      kind: 'author',
      ...validatable<AuthorData>(schemaId, filepath, parsed, raw),
    }))
    .with('bar.schema.json', (schemaId): DataFile => ({
      kind: 'bar',
      ...validatable<BarData>(schemaId, filepath, parsed, raw),
    }))
    .with(
      'book.schema.json',
      'podcast.schema.json',
      'youtube-channel.schema.json',
      (schemaId): DataFile => ({
        kind: 'source',
        ...validatable<SourceData>(schemaId, filepath, parsed, raw),
      }),
    )
    .otherwise((): DataFile => ({ kind: 'invalid', filepath, raw }));
}

/** The schema file a data object names, e.g. "recipe.schema.json". */
function schemaBasename(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  if (!('$schema' in data) || typeof data.$schema !== 'string') return undefined;
  return path.basename(data.$schema);
}

/**
 * The data of one file of a kind, with ajv's verdict in `valid`. A file the
 * schema rejects keeps its shape through a second read of its own text, so the
 * rules that have always read schema-failing files still do.
 */
function validatable<T>(
  schemaId: string,
  filepath: string,
  parsed: unknown,
  raw: string,
): Validatable<T> {
  const validate = getAjv().getSchema<T>(schemaId);
  if (validate && !('$async' in validate) && validate(parsed)) {
    return { filepath, data: parsed, valid: true };
  }
  const data: T = JSON.parse(raw);
  return { filepath, data, valid: false };
}

/**
 * The corpus a test builds in memory: the data files it names, and the
 * registries and book layout it gives, with the same indexes a real read
 * derives from them. The files of every kind land in `files` in the order
 * recipes, ingredients, categories, taxonomies, authors, bars, sources.
 */
export interface CorpusInput {
  recipes?: readonly FixtureFile<Recipe>[];
  ingredients?: readonly FixtureFile<IngredientData>[];
  categories?: readonly FixtureFile<CategoryData>[];
  taxonomies?: readonly FixtureFile<TaxonomyData>[];
  authors?: readonly FixtureFile<AuthorData>[];
  bars?: readonly FixtureFile<BarData>[];
  sources?: readonly FixtureFile<SourceData>[];
  files?: readonly DataFile[];
  approvedOverlaps?: ApprovedOverlaps;
  taxonomyParityExemptions?: TaxonomyParityExemptions;
  bookSources?: readonly BookSource[];
}

/** A file a test hands the corpus: its path, its data, and whether the schema accepts it. */
interface FixtureFile<T> {
  filepath: string;
  data: T;
  valid?: boolean;
}

/** Builds the corpus from typed files, deriving the indexes the rules read. */
export function corpusOf(input: CorpusInput = {}): Corpus {
  const files: readonly DataFile[] = [
    ...(input.recipes ?? []).map(({ filepath, data, valid = true }): DataFile => ({
      kind: 'recipe',
      filepath,
      data,
      valid,
    })),
    ...(input.ingredients ?? []).map(({ filepath, data, valid = true }): DataFile => ({
      kind: 'ingredient',
      filepath,
      data,
      valid,
    })),
    ...(input.categories ?? []).map(({ filepath, data, valid = true }): DataFile => ({
      kind: 'category',
      filepath,
      data,
      valid,
    })),
    ...(input.taxonomies ?? []).map(({ filepath, data, valid = true }): DataFile => ({
      kind: 'taxonomy',
      filepath,
      data,
      valid,
    })),
    ...(input.authors ?? []).map(({ filepath, data, valid = true }): DataFile => ({
      kind: 'author',
      filepath,
      data,
      valid,
    })),
    ...(input.bars ?? []).map(({ filepath, data, valid = true }): DataFile => ({
      kind: 'bar',
      filepath,
      data,
      valid,
    })),
    ...(input.sources ?? []).map(({ filepath, data, valid = true }): DataFile => ({
      kind: 'source',
      filepath,
      data,
      valid,
    })),
    ...(input.files ?? []),
  ];

  const recipes = filesOfKind(files, 'recipe');
  const ingredients = uniqueIngredientSlugs(filesOfKind(files, 'ingredient'));

  return {
    files,
    recipes,
    ingredients,
    categories: filesOfKind(files, 'category'),
    taxonomies: filesOfKind(files, 'taxonomy'),
    bars: filesOfKind(files, 'bar'),
    allCategories: collectCategoryEntries(
      filesOfKind(files, 'category'),
      filesOfKind(files, 'taxonomy'),
    ),
    approvedOverlaps: input.approvedOverlaps ?? { author: [], bar: [], ingredient: [] },
    taxonomyParityExemptions: input.taxonomyParityExemptions,
    bookSources: input.bookSources ?? [],
    youtubeChannels: collectYoutubeChannels(files),
    referencedIngredientSlugs: collectReferencedIngredientSlugs(recipes, ingredients),
    barLocationUsages: collectBarLocationUsages(filesOfKind(files, 'bar'), recipes),
    barNameCasings: collectBarNameCasings(recipes),
  };
}

function filesOfKind<K extends DataFile['kind']>(
  files: readonly DataFile[],
  kind: K,
): readonly FileOfKind<K>[] {
  return files.filter((file): file is FileOfKind<K> => file.kind === kind);
}

/** Keeps the first file of each ingredient slug, the way the ingredient index does. */
function uniqueIngredientSlugs(
  ingredients: readonly FileOfKind<'ingredient'>[],
): readonly FileOfKind<'ingredient'>[] {
  const seen = new Set<string>();
  return ingredients.filter(({ data }) => {
    const slug = slugify(data.name);
    if (seen.has(slug)) return false;
    seen.add(slug);
    return true;
  });
}

function collectCategoryEntries(
  categories: readonly FileOfKind<'category'>[],
  taxonomies: readonly FileOfKind<'taxonomy'>[],
): CategoryEntry[] {
  const entries: CategoryEntry[] = [];

  for (const { filepath, data } of categories) {
    if (!data.categoryType) continue;
    entries.push({
      name: data.name,
      categoryType: data.categoryType,
      description: data.description,
      substitutable: data.substitutable,
      parents: data.parents,
      refs: data.refs,
      filepath,
    });
  }

  for (const { filepath, data } of taxonomies) {
    const taxonomySlug = path.basename(filepath, '.json');
    for (const node of data.nodes) {
      if (!node.categoryType) continue;
      entries.push({
        name: node.name,
        categoryType: node.categoryType,
        description: node.description,
        substitutable: node.substitutable,
        parents: node.parents,
        refs: node.refs,
        filepath,
        taxonomySlug,
      });
    }
  }

  return entries;
}

/** The youtube-channel folders that hold a file: a channel is a folder, not a file. */
function collectYoutubeChannels(files: readonly DataFile[]): ReadonlySet<string> {
  const prefix = `${path.join(PACKAGE_ROOT, 'data/recipes/youtube-channel')}${path.sep}`;
  const channels = new Set<string>();

  for (const { filepath } of files) {
    if (!filepath.startsWith(prefix)) continue;
    const [channel, ...rest] = filepath.slice(prefix.length).split(path.sep);
    if (channel && rest.length > 0) channels.add(channel);
  }

  return channels;
}

/**
 * The ingredient slugs the corpus pours: every recipe's and sub-recipe's
 * ingredients (categories aside), the fat of a fat-wash, and the milk of a
 * milk clarification a recipe declares.
 */
function collectReferencedIngredientSlugs(
  recipes: readonly FileOfKind<'recipe'>[],
  ingredients: readonly FileOfKind<'ingredient'>[],
): ReadonlySet<string> {
  const slugs = new Set<string>();

  for (const { valid, data } of recipes) {
    if (!valid) continue;
    for (const technique of data.techniques ?? []) {
      if (technique.milk_type != null) slugs.add(slugify(technique.milk_type));
    }
  }

  for (const { data } of [...recipes, ...ingredients]) {
    for (const ingredient of data.ingredients ?? []) {
      for (const technique of techniquesOf(ingredient)) {
        if (technique.technique === 'fat-wash' && technique.fat != null) {
          slugs.add(slugify(technique.fat));
        }
      }
      if (ingredient.type !== 'category') slugs.add(slugify(ingredient.name));
    }
  }

  return slugs;
}

/** An ingredient line's techniques: the data allows one or a list. */
function techniquesOf(ingredient: RecipeIngredient): readonly Technique[] {
  if (ingredient.technique == null) return [];
  return Array.isArray(ingredient.technique)
    ? ingredient.technique
    : [ingredient.technique];
}

/** Bar entity files first, then the recipe attributions: the order the location messages cite. */
function collectBarLocationUsages(
  bars: readonly FileOfKind<'bar'>[],
  recipes: readonly FileOfKind<'recipe'>[],
): readonly BarLocationUsage[] {
  const usages: BarLocationUsage[] = bars.map(({ filepath, data }) => ({
    name: data.name,
    location: data.location,
    filepath,
  }));

  for (const { filepath, data } of recipes) {
    for (const attribution of data.attributions ?? []) {
      if (attribution.relation !== 'bar') continue;
      usages.push({ name: attribution.source, location: attribution.location, filepath });
    }
  }

  return usages;
}

function collectBarNameCasings(
  recipes: readonly FileOfKind<'recipe'>[],
): ReadonlyMap<string, ReadonlyMap<string, readonly string[]>> {
  const casings = new Map<string, Map<string, string[]>>();

  for (const { filepath, data } of recipes) {
    for (const attribution of data.attributions ?? []) {
      if (attribution.relation !== 'bar') continue;
      const key = attribution.source.toLowerCase();
      const byCasing = casings.get(key) ?? new Map<string, string[]>();
      casings.set(key, byCasing);
      const files = byCasing.get(attribution.source) ?? [];
      byCasing.set(attribution.source, files);
      files.push(filepath);
    }
  }

  return casings;
}

async function readApprovedOverlaps(): Promise<ApprovedOverlaps> {
  try {
    const registry: Partial<ApprovedOverlaps> = JSON.parse(
      await fs.readFile(APPROVED_OVERLAPS_PATH, 'utf8'),
    );
    return {
      author: registry.author ?? [],
      bar: registry.bar ?? [],
      ingredient: registry.ingredient ?? [],
    };
  } catch {
    return { author: [], bar: [], ingredient: [] };
  }
}

async function readTaxonomyParityExemptions(): Promise<
  TaxonomyParityExemptions | undefined
> {
  try {
    const parsed: unknown = JSON.parse(
      await fs.readFile(TAXONOMY_PARITY_EXEMPTIONS_PATH, 'utf8'),
    );
    const result = parseTaxonomyParityExemptions(parsed);
    return result.ok ? result.exemptions : undefined;
  } catch {
    return undefined;
  }
}
