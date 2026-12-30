import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { normalizeCategoryCasing } from '../checks/per-file/category-casing.ts';
import type { ApprovedOverlaps } from '../checks/report/approved-overlaps.ts';
import type { BarLocationUsage } from '../checks/report/bar-locations.ts';
import type { TaxonomyParityExemptions } from '../checks/report/taxonomy-parity.ts';
import type { DataStore } from '../engine/data-store.ts';
import { PACKAGE_ROOT } from '../infra/paths.ts';
import type {
  DataByKind,
  DataFile,
  DataKind,
  FileOfKind,
  RecipeIngredient,
} from './data-file.ts';

/**
 * The corpus: every data file of packages/data, parsed once per pass and
 * tagged by the kind its schema declares, plus the indexes the rules read.
 * Rules see this model and nothing else — no disk, no store, no shared
 * mutable state.
 */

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

/** The folders of one book source, as the disk holds them, empty ones included. */
export interface BookFolders {
  slug: string;
  folders: readonly string[];
}

/** One entry of a book source's folder: a chapter, or a recipe sitting at the book's root. */
type BookEntry =
  | { kind: 'recipe'; slug: string }
  | { kind: 'directory'; name: string; recipeSlugs: readonly string[] };

/** A book source's folder, entry by entry, in name order. */
export interface BookSource {
  slug: string;
  entries: readonly BookEntry[];
}

/** A registry file the run could not read, as the registry rule reports it. */
interface RegistryProblem {
  filepath: string;
  message: string;
}

/** What the corpus reads besides the data files: the registries and the book layout. */
export interface CorpusInputs {
  /** Reviewed name overlaps; empty lists when the registry could not be read. */
  approvedOverlaps: ApprovedOverlaps;
  /** Reviewed no-fit bottle exemptions; undefined when the registry could not be read. */
  taxonomyParityExemptions: TaxonomyParityExemptions | undefined;
  /** The registries that could not be read or parsed. */
  registryProblems: readonly RegistryProblem[];
  /** The folders of each book source, read from disk once. */
  bookFolders: readonly BookFolders[];
  /** Puts a data object's keys in its schema's order. */
  formatKeys: (data: unknown) => unknown;
}

export interface Corpus extends CorpusInputs {
  /** Each book source's layout: its folders, and the recipes the store holds in them. */
  readonly bookSources: readonly BookSource[];
  /** Every data file, in store order. */
  readonly files: readonly DataFile[];
  readonly recipes: readonly FileOfKind<'recipe'>[];
  /** One file per ingredient slug: the first in corpus order defines the ingredient. */
  readonly ingredients: readonly FileOfKind<'ingredient'>[];
  /** Every ingredient file, a slug's duplicates included. */
  readonly ingredientFiles: readonly FileOfKind<'ingredient'>[];
  readonly categories: readonly FileOfKind<'category'>[];
  readonly taxonomies: readonly FileOfKind<'taxonomy'>[];
  readonly authors: readonly FileOfKind<'author'>[];
  readonly bars: readonly FileOfKind<'bar'>[];
  /** Loose categories and taxonomy nodes that declare a categoryType, in corpus order. */
  readonly allCategories: readonly CategoryEntry[];
  /** Slugs of every category: the loose category files and the taxonomy nodes. */
  readonly categorySlugs: ReadonlySet<string>;
  /**
   * Slug → canonical name, for ingredients and categories alike: a taxonomy
   * node over an ingredient over a loose category, whose name is sentence-cased.
   */
  readonly canonicalNames: ReadonlyMap<string, string>;
  /** Slug → canonical category name: a taxonomy node over a loose category. */
  readonly categoryCanonicalNames: ReadonlyMap<string, string>;
  /** Category slug → its categoryType, for the recipe ingredient display order. */
  readonly categoryTypes: ReadonlyMap<string, string>;
  /** Ingredient slug → the type folder its file lives in. */
  readonly ingredientFolders: ReadonlyMap<string, string>;
  /** The slugs of the author and bar entity files. */
  readonly entitySlugs: { authors: ReadonlySet<string>; bars: ReadonlySet<string> };
  /** Source type → the slugs of its source folders. */
  readonly sourceSlugs: ReadonlyMap<string, ReadonlySet<string>>;
  /** `${type}/${slug}` → the source's display name, from its `_source.json`. */
  readonly sourceNames: ReadonlyMap<string, string>;
  /** Slugs of the tracked youtube channels: the folders a youtube recipe lives in. */
  readonly youtubeChannels: ReadonlySet<string>;
  /** Slugs of every ingredient at least one recipe or sub-recipe pours. */
  readonly referencedIngredientSlugs: ReadonlySet<string>;
  /** Bar credits: bar entity files first, then the recipe attributions, in corpus order. */
  readonly barLocationUsages: readonly BarLocationUsage[];
  /** Lowercase bar name → the exact casings it is credited under → the recipe files. */
  readonly barNameCasings: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>;
}

/** Parses the store's live files into the corpus model. */
export function buildCorpus(
  store: DataStore,
  parse: (file: { path: string; contents: Buffer | null }) => DataFile,
  inputs: CorpusInputs,
): Corpus {
  return corpusFrom(store.files().map(parse), inputs);
}

/**
 * The corpus a test builds in memory: the data files it names, and the
 * registries and book layout it gives, with the same indexes a real read
 * derives from them. The files of every kind land in `files` in the order
 * recipes, ingredients, categories, taxonomies, authors, bars, sources, then
 * the raw `files`.
 */
interface CorpusInput extends Partial<CorpusInputs> {
  recipes?: readonly FixtureFile<'recipe'>[];
  ingredients?: readonly FixtureFile<'ingredient'>[];
  categories?: readonly FixtureFile<'category'>[];
  taxonomies?: readonly FixtureFile<'taxonomy'>[];
  authors?: readonly FixtureFile<'author'>[];
  bars?: readonly FixtureFile<'bar'>[];
  sources?: readonly FixtureFile<'source'>[];
  files?: readonly DataFile[];
}

/** A file a test hands the corpus: its path and its data. */
interface FixtureFile<K extends DataKind> {
  filepath: string;
  data: DataByKind[K];
}

/** Builds the corpus from typed files, deriving the indexes the rules read. */
export function corpusOf(input: CorpusInput = {}): Corpus {
  const fixture = <K extends DataKind>(
    kind: K,
    files: readonly FixtureFile<K>[] = [],
  ): FileOfKind<K>[] => files.map(({ filepath, data }) => ({ kind, filepath, data }));

  return corpusFrom(
    [
      ...fixture('recipe', input.recipes),
      ...fixture('ingredient', input.ingredients),
      ...fixture('category', input.categories),
      ...fixture('taxonomy', input.taxonomies),
      ...fixture('author', input.authors),
      ...fixture('bar', input.bars),
      ...fixture('source', input.sources),
      ...(input.files ?? []),
    ],
    {
      approvedOverlaps: input.approvedOverlaps ?? { author: [], bar: [], ingredient: [] },
      taxonomyParityExemptions: input.taxonomyParityExemptions,
      registryProblems: input.registryProblems ?? [],
      bookFolders: input.bookFolders ?? [],
      formatKeys: input.formatKeys ?? ((data) => data),
    },
  );
}

function corpusFrom(files: readonly DataFile[], inputs: CorpusInputs): Corpus {
  const recipes = files.flatMap((file) => (file.kind === 'recipe' ? [file] : []));
  const ingredientFiles = files.flatMap((file) =>
    file.kind === 'ingredient' ? [file] : [],
  );
  const ingredients = uniqueIngredientSlugs(ingredientFiles);
  const categories = files.flatMap((file) => (file.kind === 'category' ? [file] : []));
  const taxonomies = files.flatMap((file) => (file.kind === 'taxonomy' ? [file] : []));
  const bars = files.flatMap((file) => (file.kind === 'bar' ? [file] : []));
  const categoryNames = collectCategoryNames(categories, taxonomies);

  return {
    ...inputs,
    files,
    recipes,
    ingredients,
    ingredientFiles,
    categories,
    taxonomies,
    authors: files.flatMap((file) => (file.kind === 'author' ? [file] : [])),
    bars,
    allCategories: collectCategoryEntries(categories, taxonomies),
    categorySlugs: collectCategorySlugs(files, taxonomies),
    canonicalNames: new Map([
      ...categoryNames.loose,
      ...ingredients.map(({ data }) => [slugify(data.name), data.name] as const),
      ...categoryNames.nodes,
    ]),
    categoryCanonicalNames: new Map([...categoryNames.loose, ...categoryNames.nodes]),
    categoryTypes: collectCategoryTypes(categories, taxonomies),
    ingredientFolders: new Map(
      ingredients.map(({ filepath, data }) => [
        slugify(data.name),
        path.basename(path.dirname(filepath)),
      ]),
    ),
    entitySlugs: {
      authors: entitySlugsIn(files, 'authors'),
      bars: entitySlugsIn(files, 'bars'),
    },
    sourceSlugs: collectSourceSlugs(files),
    sourceNames: collectSourceNames(
      files.flatMap((file) => (file.kind === 'source' ? [file] : [])),
    ),
    youtubeChannels: collectSourceSlugs(files).get('youtube-channel') ?? new Set(),
    bookSources: collectBookSources(files, inputs.bookFolders),
    referencedIngredientSlugs: collectReferencedIngredientSlugs(recipes, ingredients),
    barLocationUsages: collectBarLocationUsages(bars, recipes),
    barNameCasings: collectBarNameCasings(recipes),
  };
}

/** The path segments of a file below packages/data/data, empty for a file outside it. */
export function dataSegments(filepath: string): readonly string[] {
  const relative = path.relative(path.join(PACKAGE_ROOT, 'data'), filepath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return [];
  return relative.split(path.sep);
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

/**
 * The canonical category names: a loose category's name sentence-cased — the
 * spelling its casing fix gives it — and a taxonomy node's name as declared.
 */
function collectCategoryNames(
  categories: readonly FileOfKind<'category'>[],
  taxonomies: readonly FileOfKind<'taxonomy'>[],
) {
  return {
    loose: categories.map(({ data }) => {
      const name = normalizeCategoryCasing(data.name);
      return [slugify(name), name] as const;
    }),
    nodes: taxonomies.flatMap(({ data }) =>
      data.nodes.map((node) => [slugify(node.name), node.name] as const),
    ),
  };
}

/** The loose category files' slugs, read off their paths, and the taxonomy nodes' slugs. */
function collectCategorySlugs(
  files: readonly DataFile[],
  taxonomies: readonly FileOfKind<'taxonomy'>[],
): ReadonlySet<string> {
  return new Set([
    ...files.flatMap(({ filepath }) => {
      const [folder, name, ...rest] = dataSegments(filepath);
      return folder === 'categories' && name && rest.length === 0
        ? [path.basename(name, '.json')]
        : [];
    }),
    ...taxonomies.flatMap(({ data }) => data.nodes.map((node) => slugify(node.name))),
  ]);
}

function collectCategoryTypes(
  categories: readonly FileOfKind<'category'>[],
  taxonomies: readonly FileOfKind<'taxonomy'>[],
): ReadonlyMap<string, string> {
  return new Map([
    ...categories.flatMap(({ data }) =>
      data.categoryType
        ? [[slugify(normalizeCategoryCasing(data.name)), data.categoryType] as const]
        : [],
    ),
    ...taxonomies.flatMap(({ data }) =>
      data.nodes.flatMap((node) =>
        node.categoryType ? [[slugify(node.name), node.categoryType] as const] : [],
      ),
    ),
  ]);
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

/** The entity files' slugs, read off their paths: an entity is credited by its file name. */
function entitySlugsIn(
  files: readonly DataFile[],
  folder: 'authors' | 'bars',
): ReadonlySet<string> {
  return new Set(
    files.flatMap(({ filepath }) => {
      const [entityFolder, name, ...rest] = dataSegments(filepath);
      return entityFolder === folder && name && rest.length === 0
        ? [path.basename(name, '.json')]
        : [];
    }),
  );
}

/** The source folders of each source type that hold a file: a source is a folder. */
function collectSourceSlugs(
  files: readonly DataFile[],
): ReadonlyMap<string, ReadonlySet<string>> {
  const slugs = new Map<string, Set<string>>();

  for (const { filepath } of files) {
    const [recipes, type, source, ...rest] = dataSegments(filepath);
    if (recipes !== 'recipes' || !type || !source || rest.length === 0) continue;
    const ofType = slugs.get(type) ?? new Set<string>();
    slugs.set(type, ofType);
    ofType.add(source);
  }

  return slugs;
}

/** Orders names the way the disk lists a folder: by code unit, not by locale. */
function byName(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Each book's layout as the store holds it now: the folders the disk shows,
 * each with the recipes the store holds in it, and the recipes at the book's
 * root — so a rename a fix made is seen by the next pass.
 */
function collectBookSources(
  files: readonly DataFile[],
  books: readonly BookFolders[],
): readonly BookSource[] {
  const recipesIn = Map.groupBy(
    files.flatMap(({ filepath }) => {
      const [recipes, type, book, ...rest] = dataSegments(filepath);
      if (recipes !== 'recipes' || type !== 'book' || !book) return [];
      const name = rest.at(-1);
      if (rest.length > 2 || !name?.endsWith('.json') || name === '_source.json') {
        return [];
      }
      return [{ folder: `${book}/${rest.length === 2 ? rest[0] : ''}`, name }];
    }),
    ({ folder }) => folder,
  );
  const slugsIn = (folder: string) =>
    (recipesIn.get(folder) ?? []).map(({ name }) => path.basename(name, '.json'));

  return books.map(({ slug, folders }) => ({
    slug,
    entries: [
      ...folders.map((name) => ({
        sortKey: name,
        entry: {
          kind: 'directory',
          name,
          recipeSlugs: slugsIn(`${slug}/${name}`),
        } satisfies BookEntry,
      })),
      ...slugsIn(`${slug}/`).map((recipe) => ({
        sortKey: `${recipe}.json`,
        entry: { kind: 'recipe', slug: recipe } satisfies BookEntry,
      })),
    ]
      .toSorted((a, b) => byName(a.sortKey, b.sortKey))
      .map(({ entry }) => entry),
  }));
}

function collectSourceNames(
  sources: readonly FileOfKind<'source'>[],
): ReadonlyMap<string, string> {
  return new Map(
    sources.flatMap(({ filepath, data }) => {
      const [recipes, type, source, file] = dataSegments(filepath);
      return recipes === 'recipes' && file === '_source.json'
        ? [[`${type}/${source}`, data.name] as const]
        : [];
    }),
  );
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

  for (const { data } of recipes) {
    for (const technique of data.techniques ?? []) {
      slugs.add(slugify(technique.milk_type));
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
function techniquesOf(ingredient: RecipeIngredient) {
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
