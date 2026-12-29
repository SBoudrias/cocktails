import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import type { BatchSizedServing } from '../checks/per-file/servings.ts';
import type { ApprovedOverlaps } from '../checks/report/approved-overlaps.ts';
import type { BarLocationUsage } from '../checks/report/bar-locations.ts';
import {
  findMissingEntities,
  type RecipeAttributions,
} from '../checks/report/missing-entities.ts';
import type { TaxonomyLike } from '../checks/report/taxonomies.ts';
import {
  parseTaxonomyParityExemptions,
  type TaxonomyParityExemptions,
} from '../checks/report/taxonomy-parity.ts';
import { logger } from '../cli-util.ts';
import { readDataFile } from '../infra/file-cache.ts';
import {
  APPROVED_OVERLAPS_PATH,
  PACKAGE_ROOT,
  TAXONOMY_PARITY_EXEMPTIONS_PATH,
} from '../infra/paths.ts';
import { report } from '../infra/report.ts';
import { writeJSON } from '../infra/write-json.ts';
import { normalizeCategoryCasing } from './category-casing.ts';

interface Attribution {
  relation: string;
  source: string;
  location?: string;
}

interface CategoryData {
  name: string;
  categoryType?: string;
  description?: string;
  substitutable?: boolean;
  parents?: string[];
  refs?: unknown[];
}

interface IngredientData {
  name: string;
  type: string;
}

interface BarEntity {
  name: string;
  location?: string;
}

interface CollectedCategory {
  name: string;
  categoryType: string;
  description?: string;
  substitutable?: boolean;
  parents?: readonly string[];
  refs?: readonly unknown[];
  filepath: string;
  /** Slug of the taxonomy whose file defines the category, for a taxonomy node. */
  taxonomySlug?: string;
}

interface IngredientRef {
  name: string;
  type: string;
  slug: string;
  filepath: string;
}

/**
 * The mutable data indexes every check reads and writes: canonical names,
 * slugs, usage maps. Filled once by {@link loadContext} before the per-file
 * pass; the creation autofixes mutate these maps mid-run so later files see
 * the new values.
 */
export interface DataContext {
  /** All category slugs, including ones created as stubs during the run. */
  categorySlugs: Set<string>;
  /** slug -> canonical name, for ingredients and categories alike. */
  canonicalNames: Map<string, string>;
  /** slug -> categoryType, for recipe ingredient sorting. */
  categoryTypes: Map<string, string>;
  /** Slugs of tracked youtube channels, to validate ref channel fields. */
  youtubeChannelSlugs: Set<string>;
  /** Source slugs per type, to validate the sources refs on author entities. */
  sourceSlugsByType: Map<string, Set<string>>;
  authorEntitySlugs: Set<string>;
  barEntitySlugs: Set<string>;
  /** Bar name/location usages from entity files and recipe attributions. */
  barLocationUsages: BarLocationUsage[];
  /** slug -> canonical category name, for reference canonicalization. */
  categoryCanonicalNames: Map<string, string>;
  /** Categories with a categoryType, for the redundancy check. */
  allCategories: CollectedCategory[];
  /** ingredient slug -> folder type. */
  ingredientFolders: Map<string, string>;
  /** ingredient slug -> filepath. */
  ingredientFiles: Map<string, string>;
  /** Every ingredient file, for the floating-ingredient check. */
  ingredients: IngredientRef[];
  ingredientNames: string[];
  ingredientFilesByName: Map<string, string>;
  /** lowercase bar name -> casing -> recipe files, for casing checks. */
  barNameCasings: Map<string, Map<string, string[]>>;
  approvedOverlaps: ApprovedOverlaps;
  /** author name -> recipe files, for similarity checks. */
  authorNameUsages: Map<string, string[]>;
  /** ref channel slug -> ref count, for the untracked-channel report. */
  untrackedRefChannels: Map<string, number>;
  /** ingredient slugs referenced by at least one recipe. */
  referencedIngredientSlugs: Set<string>;
  /** batch-sized per-serving recipes collected by the per-file pass, for the
   * servings report. */
  batchSizedServings: BatchSizedServing[];
  /** Taxonomy definitions, for the taxonomy check. */
  taxonomies: TaxonomyLike[];
  /** Reviewed no-fit bottle exemptions, for the taxonomy parity check.
   * `undefined` when the registry file failed to load or parse. */
  taxonomyParityExemptions: TaxonomyParityExemptions | undefined;
}

/** The single shared context; every check imports this object. */
export const ctx: DataContext = {
  categorySlugs: new Set<string>(),
  canonicalNames: new Map<string, string>(),
  categoryTypes: new Map<string, string>(),
  youtubeChannelSlugs: new Set<string>(),
  sourceSlugsByType: new Map<string, Set<string>>(),
  authorEntitySlugs: new Set<string>(),
  barEntitySlugs: new Set<string>(),
  barLocationUsages: [],
  categoryCanonicalNames: new Map<string, string>(),
  allCategories: [],
  ingredientFolders: new Map<string, string>(),
  ingredientFiles: new Map<string, string>(),
  ingredients: [],
  ingredientNames: [],
  ingredientFilesByName: new Map<string, string>(),
  barNameCasings: new Map<string, Map<string, string[]>>(),
  approvedOverlaps: { author: [], bar: [], ingredient: [] },
  authorNameUsages: new Map<string, string[]>(),
  untrackedRefChannels: new Map<string, number>(),
  referencedIngredientSlugs: new Set<string>(),
  batchSizedServings: [],
  taxonomies: [],
  taxonomyParityExemptions: undefined,
};

/**
 * Collects every data index the checks need: youtube channels and sources,
 * author/bar entities (failing on credits with no entity file), categories
 * (with sentence-casing autofix), ingredients, the two review registries and
 * the taxonomies. One function per phase; each writes its own slice of
 * {@link ctx}.
 */
export async function loadContext(): Promise<void> {
  logger.header('📦 Collecting category and ingredient data');
  await collectSourceSlugs();
  await collectAuthorAndBarEntities();
  await collectCategories();
  await collectIngredients();
  await loadRegistries();
  await collectTaxonomies();
}

/** Slugs of the source folders of one recipe type. */
async function readSourceSlugs(sourceType: string): Promise<Set<string>> {
  const entries = await fs.readdir(
    path.join(PACKAGE_ROOT, `data/recipes/${sourceType}`),
    {
      withFileTypes: true,
    },
  );
  return new Set(
    entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name),
  );
}

/** The youtube channels, books and podcasts a recipe ref can name. */
async function collectSourceSlugs(): Promise<void> {
  const youtubeChannels = await readSourceSlugs('youtube-channel');
  for (const slug of youtubeChannels) ctx.youtubeChannelSlugs.add(slug);
  logger.item(`Found ${ctx.youtubeChannelSlugs.size} youtube channels`);
  ctx.sourceSlugsByType.set('youtube-channel', new Set(youtubeChannels));

  for (const sourceType of ['book', 'podcast'] as const) {
    ctx.sourceSlugsByType.set(sourceType, await readSourceSlugs(sourceType));
  }
}

/**
 * Entity files backing the author/bar list pages. Every attribution source
 * must resolve to one — entities are credited in recipes before anything is
 * known about them, so a credit with no file fails the run with the exact
 * file to add (name-only is fine; links and descriptions are added only once
 * verified, never generated here).
 */
async function collectAuthorAndBarEntities(): Promise<void> {
  logger.header('👥 Collecting author and bar entities');
  const [authorFiles, barFiles, recipeFiles] = await Promise.all([
    Array.fromAsync(fs.glob(path.join(PACKAGE_ROOT, 'data/authors/*.json'))),
    Array.fromAsync(fs.glob(path.join(PACKAGE_ROOT, 'data/bars/*.json'))),
    Array.fromAsync(fs.glob(path.join(PACKAGE_ROOT, 'data/recipes/**/*.json'))),
  ]);
  for (const entityFile of authorFiles) {
    ctx.authorEntitySlugs.add(path.basename(entityFile, '.json'));
  }
  for (const entityFile of barFiles) {
    ctx.barEntitySlugs.add(path.basename(entityFile, '.json'));
  }

  await collectBarLocations(barFiles);
  await reportMissingEntities(recipeFiles);
  logger.footer();
}

/** Bar entity name/location pairs, for the bar location and casing checks. */
async function collectBarLocations(barFiles: readonly string[]): Promise<void> {
  const barRawContents = await Promise.all(barFiles.map(readDataFile));
  for (const [i, barFile] of barFiles.entries()) {
    const bar: BarEntity = JSON.parse(barRawContents[i]!);
    ctx.barLocationUsages.push({
      name: bar.name,
      location: bar.location,
      filepath: barFile,
    });
  }
}

/**
 * Missing entities fail the run instead of being created silently: writing
 * name-only stubs on every run left generated files lying around on clean
 * trees, and the pre-commit hook swept them into unrelated commits (#549,
 * #551). The fail message names the exact file to add — name-only is fine,
 * richer fields (links, description, sources) only once verified.
 */
async function reportMissingEntities(recipeFiles: readonly string[]): Promise<void> {
  const recipeRawContents = await Promise.all(recipeFiles.map(readDataFile));
  const recipeAttributions: RecipeAttributions[] = recipeFiles.map((recipeFile, i) => {
    const recipe: { attributions?: Attribution[] } = JSON.parse(recipeRawContents[i]!);
    return {
      filepath: recipeFile,
      attributions: recipe.attributions ?? [],
    };
  });

  const missingEntities = findMissingEntities(recipeAttributions, {
    authors: ctx.authorEntitySlugs,
    bars: ctx.barEntitySlugs,
  });
  for (const entity of missingEntities.values()) {
    (entity.kind === 'author' ? ctx.authorEntitySlugs : ctx.barEntitySlugs).add(
      entity.slug,
    );
  }
  logger.item(
    `Found ${ctx.authorEntitySlugs.size} authors, ${ctx.barEntitySlugs.size} bars`,
  );
  for (const entity of missingEntities.values()) {
    report.fail(
      `Missing ${entity.kind} entity for the attribution(s) in ${entity.recipeFiles.join(', ')}: ` +
        `create data/${entity.kind}s/${entity.slug}.json, e.g. ` +
        `{"$schema": "../../schemas/${entity.kind}.schema.json", "name": "..."}`,
    );
  }
}

/** Loose category files, indexed by slug. */
async function collectCategories(): Promise<void> {
  const categoryFiles = await Array.fromAsync(
    fs.glob(path.join(PACKAGE_ROOT, 'data/categories/*.json')),
  );
  const categoryRawContents = await Promise.all(categoryFiles.map(readDataFile));
  for (const [i, categoryFile] of categoryFiles.entries()) {
    ctx.categorySlugs.add(path.basename(categoryFile, '.json'));
    const data: CategoryData = JSON.parse(categoryRawContents[i]!);
    await addCategory(categoryFile, data);
  }
  logger.item(`Found ${ctx.categorySlugs.size} categories`);
}

/**
 * One loose category file: its canonical name, and its class — a category
 * with no categoryType is a bare ingredient class, no sorting or redundancy
 * check to feed.
 */
async function addCategory(categoryFile: string, data: CategoryData): Promise<void> {
  await fixCategoryCasing(categoryFile, data);
  const slug = slugify(data.name);
  ctx.canonicalNames.set(slug, data.name);
  ctx.categoryCanonicalNames.set(slug, data.name);
  if (!data.categoryType) return;
  ctx.categoryTypes.set(slug, data.categoryType);
  ctx.allCategories.push({
    name: data.name,
    categoryType: data.categoryType,
    description: data.description,
    substitutable: data.substitutable,
    parents: data.parents,
    refs: data.refs,
    filepath: categoryFile,
  });
}

/**
 * Auto-fix category names to the sentence-case convention. Casing changes
 * don't affect the slug, so references resolve and get canonicalized by the
 * per-file pass below.
 */
async function fixCategoryCasing(
  categoryFile: string,
  data: CategoryData,
): Promise<void> {
  const normalizedCasing = normalizeCategoryCasing(data.name);
  if (normalizedCasing === data.name) return;
  logger.change(
    `Fixing category name casing "${data.name}" → "${normalizedCasing}" in ${path.basename(categoryFile)}`,
  );
  data.name = normalizedCasing;
  await writeJSON(categoryFile, data);
}

/** Ingredient files, indexed by slug. */
async function collectIngredients(): Promise<void> {
  const ingredientFilesList = await Array.fromAsync(
    fs.glob(path.join(PACKAGE_ROOT, 'data/ingredients/**/*.json')),
  );
  const ingredientRawContents = await Promise.all(ingredientFilesList.map(readDataFile));
  for (const [i, ingredientFile] of ingredientFilesList.entries()) {
    const data: IngredientData = JSON.parse(ingredientRawContents[i]!);
    addIngredient(ingredientFile, data);
  }
  ctx.ingredientNames = ctx.ingredients.map((ingredient) => ingredient.name);
  ctx.ingredientFilesByName = new Map(
    ctx.ingredients.map((ingredient) => [ingredient.name, ingredient.filepath] as const),
  );
  logger.item(`Collected ${ctx.canonicalNames.size} canonical names`);
  logger.footer();
}

/** One ingredient file: its canonical name, folder type and filepath. */
function addIngredient(ingredientFile: string, data: IngredientData): void {
  const ingredientSlug = slugify(data.name);
  const existingIngredientFile = ctx.ingredientFiles.get(ingredientSlug);
  if (existingIngredientFile) {
    report.fail(
      `Duplicate ingredient slug "${ingredientSlug}" in ${ingredientFile} and ${existingIngredientFile}`,
    );
    return;
  }

  ctx.canonicalNames.set(ingredientSlug, data.name);
  ctx.ingredientFolders.set(ingredientSlug, path.basename(path.dirname(ingredientFile)));
  ctx.ingredientFiles.set(ingredientSlug, ingredientFile);
  ctx.ingredients.push({
    name: data.name,
    type: data.type,
    slug: ingredientSlug,
    filepath: ingredientFile,
  });
}

/**
 * The two reviewed registries the checks read. A missing or invalid file fails
 * the run and leaves the context on its empty default, so the other checks
 * still report what they found.
 */
async function loadRegistries(): Promise<void> {
  await loadApprovedOverlaps();
  await loadTaxonomyParityExemptions();
}

/**
 * Names of authors and bars known to be valid, so their similar-name overlaps
 * are suppressed. Loaded from packages/data/approved-overlaps.json.
 */
async function loadApprovedOverlaps(): Promise<void> {
  try {
    ctx.approvedOverlaps = JSON.parse(await fs.readFile(APPROVED_OVERLAPS_PATH, 'utf8'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    report.fail(`Could not read approved overlaps registry: ${message}`);
  }
}

/**
 * Reviewed no-fit bottle exemptions for sibling taxonomy parity. Loaded from
 * packages/data/taxonomy-parity-exemptions.json.
 */
async function loadTaxonomyParityExemptions(): Promise<void> {
  try {
    const parsed = parseTaxonomyParityExemptions(
      JSON.parse(await fs.readFile(TAXONOMY_PARITY_EXEMPTIONS_PATH, 'utf8')),
    );
    if (!parsed.ok) {
      report.fail(`Invalid taxonomy parity exemptions registry: ${parsed.error}`);
      return;
    }
    ctx.taxonomyParityExemptions = parsed.exemptions;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    report.fail(`Could not read taxonomy parity exemptions registry: ${message}`);
  }
}

/**
 * Taxonomy definitions: one taxonomy per file, read raw like the rest of the
 * corpus — the check reports what it reads.
 */
async function collectTaxonomies(): Promise<void> {
  logger.header('🗂️ Collecting taxonomies');
  const taxonomyFiles = await Array.fromAsync(
    fs.glob(path.join(PACKAGE_ROOT, 'data/taxonomies/*.json')),
  );
  const taxonomyRawContents = await Promise.all(taxonomyFiles.map(readDataFile));
  for (const [i, taxonomyFile] of taxonomyFiles.entries()) {
    addTaxonomy(taxonomyFile, taxonomyRawContents[i]!);
  }
  logger.item(`Found ${ctx.taxonomies.length} taxonomies`);
  logger.footer();
}

/** One taxonomy file: its definition and its nodes, registered as categories. */
function addTaxonomy(taxonomyFile: string, rawContent: string): void {
  const definition: Omit<TaxonomyLike, 'slug'> = JSON.parse(rawContent);
  const taxonomy: TaxonomyLike = {
    ...definition,
    slug: path.basename(taxonomyFile, '.json'),
  };
  ctx.taxonomies.push(taxonomy);
  registerTaxonomyNodes(taxonomy, taxonomyFile);
}

/**
 * A taxonomy's nodes are categories: registered in the same indexes as the
 * loose category files so every category rule sees them (the taxonomy check
 * reports a node that a loose file duplicates).
 */
function registerTaxonomyNodes(taxonomy: TaxonomyLike, taxonomyFile: string): void {
  for (const node of taxonomy.nodes) {
    const nodeSlug = slugify(node.name);
    ctx.categorySlugs.add(nodeSlug);
    ctx.canonicalNames.set(nodeSlug, node.name);
    ctx.categoryCanonicalNames.set(nodeSlug, node.name);
    if (!node.categoryType) continue;
    ctx.categoryTypes.set(nodeSlug, node.categoryType);
    ctx.allCategories.push({
      name: node.name,
      categoryType: node.categoryType,
      description: node.description,
      substitutable: node.substitutable,
      parents: node.parents,
      refs: node.refs,
      filepath: taxonomyFile,
      taxonomySlug: taxonomy.slug,
    });
  }
}
