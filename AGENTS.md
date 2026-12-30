Start by reading @README.md

# Environment

- Module: `esm`. Use ES modules (import/export) syntax, not CommonJS (require)
- Package manager: `yarn`. In a new worktree, do NOT run `yarn install` from scratch: the agent sandbox caps single-file writes (~50 MB) and yarn's fetch step (large zips in `.yarn/cache`) dies with EFBIG. Instead reuse the shared checkout's dependencies: `ln -sfn /Users/simon.boudrias/github/cocktails/node_modules node_modules` and prefix commands with `PATH=/Users/simon.boudrias/github/cocktails/node_modules/.bin:$PATH`. Add `.yarn/install-state.gz` if present. If a genuinely new dependency is needed, ask main to run the install in the shared shell.
- Worktree typecheck: `tsc`/`yarn lint` resolves `@cocktails/*` imports through the symlinked `node_modules` to the shared checkout, so an export added to another package in this worktree fails with "has no exported member" even though vitest passes (`vitest.config.mts` re-aliases `@cocktails/data` subpaths back to this checkout). Work around it with a temporary tsconfig adding explicit `paths` for the affected subpaths; don't commit it.
- Node version: >=24. This means scripts should always be `*.ts` files and simply executed with `node file.ts` with the built-in type-stripping support. This also means you must use modern JavaScript features, like `toSorted` instead of `sort`, etc.
- Framework: Next.js.
- Monorepo: Yarn workspaces with packages in `apps/` and `packages/`

# Commands

- `yarn vitest --run` to run tests
- `yarn lint` to lint and typecheck the codebase
- `yarn check-data` to validate schemas and json data files. Do note this command will also autofix many errors. Pass `--check` to report the drift without writing anything.
- `yarn oxfmt <file>` to fix formatting issues. This project uses oxfmt, not prettier.
- `yarn oxlint <file>` to lint a file. This project uses oxlint, not eslint. Rules live in `.oxlintrc.json`.
- `yarn ael <command>` to run AEL (pinned `@0xff-ai/ael` devDependency). `yarn ael map` orients you, `yarn ael contract <file>` prints the edit contract of a file before you edit it. See the Architecture spec section below.
- `yarn lighthouse-gate <deployed-url>` runs the Lighthouse budget guardrail (mobile and desktop, one page per key type, budgets in the script) with the pinned `lighthouse@13.6.0` root devDependency. The `lighthouse` job in `preview.yml` runs it against every PR preview; it is a guardrail, not a required check.

# Code style

- Grouped list blocks follow one markup shape: the `<List>` (`ul`) holds `<li>` groups only, and each group holds its `ListSubheader` and a plain `<ul className="surface">` of `ListRow`/`LinkListItem` rows — never a `<li>` inside a `<div>`, never a `<div>` directly in a `<ul>` (Lighthouse's `list` / `listitem` a11y audits), never nest a `<li>` inside a `<li>` or wrap the subheader in a stray `<li>`; testing-library flags it and the padding collapses. An ungrouped list puts the rows straight in the `List`. The lists that cannot keep that shape are the virtualized ones (`components/list/VirtualGroupedList`, used by /list/recipes and the entity lists through `SearchableList`): react-virtuoso puts its own positioning wrappers between the container and every row, so the container is a `<div role="list">` and each row's `surface` block and each letter heading carries `role="listitem"` — its rows render `LinkRow`, not `LinkListItem` (no `<li>` outside a `<ul>`). Prefer default parameter values at the function boundary (e.g. `durationMinutes = DEFAULT_ROOM_TEMP_DURATION_MINUTES`) over conditional branches on `undefined` inside `match()` blocks.
- Don't force types. Don't use patterns like `any` or `as Type` with typescript.
- Imports within the Next.js web-app (`apps/web/`) should use `#/...` subpath imports for local files. For data and types, import from `@cocktails/data`.
- Always use `ts-pattern` when matching on types. (instead of `switch` or `if`)
- Don't re-export from modules or packages. Import directly from the original source. Packages should never re-export each other's exports.
- Don't create barrel files (index.ts that just re-exports from other files). Point package.json exports directly to the source file.
- Only export functions that are actually used. Don't pre-export "for future use" - that's dead code. If a utility is only used within one package or app, keep it there instead of exporting from a shared package.
- Inline types that won't be reused instead of creating separate type definitions.
- Handle null/undefined inside functions rather than requiring callers to handle it.
- Trim string outputs when building search text or similar concatenated strings.
- Keep accessibility attributes (role, aria-\*) inside the component that renders the element, not in wrapper components.
- Keep generic behavior (like back navigation) inside components rather than passing callbacks down.
- Use Next.js Link href objects instead of manually building URL strings:

  ```tsx
  // DON'T: manual URL string building
  const params = new URLSearchParams({ search: term });
  <Link href={`/list/recipes?${params.toString()}`}>

  // DO: Next.js href object
  <Link href={{ pathname: '/list/recipes', query: { search: term } }}>
  ```

- A comment speaks to a fresh reader: it says why the code is this, never why a lint level was chosen (`// console.warn because the lint rule allows only warn/error` is noise — drop it) and never an issue or PR number (`repo/no-history-comments` fails on one). The reasoning an incident left behind stays in the comment, in plain words.
- Complexity is a proxy: extract a helper only when it names a real concept and the call site reads like a sentence. Never split a function just to pass a cap, and never add an oxlint-disable comment to silence a finding.

# Testing

This project uses vitest and React testing library for testing. Test utilities are in `#/testing`.

## Test page components, not internals

Import and test the page component (`page.tsx`) rather than internal client components. This keeps tests agnostic of implementation details.

```ts
// DON'T: test internal components
import RecipesClient from './RecipesClient';
renderWithNuqs(<RecipesClient recipes={mockRecipes} />);

// DO: test the page component
import RecipesPage from './page';
vi.mock('@cocktails/data', () => ({ getAllRecipes: vi.fn() }));
renderWithNuqs(await RecipesPage());
```

## Semantic selectors over data-testid

Never use `data-testid`. Use semantic roles and aria attributes instead:

```ts
// DON'T: data-testid
expect(screen.getByTestId('results')).toHaveTextContent('Mojito');

// DON'T: search everywhere for strings
expect(screen.queryByText('bar')).not.toBeInTheDocument();
expect(screen.getByText('foo')).toBeInTheDocument();

// DO: select by semantic role and check text content
const resultList = screen.getByRole('list');
expect(resultList).toHaveTextContent('Mojito');
expect(resultList).not.toHaveTextContent('Daiquiri');

// DO: use aria-labelledby for grouped content
const mGroup = screen.getByRole('group', { name: 'M' });
expect(mGroup).toHaveTextContent('Mojito');
```

## Be specific with role queries

Always add the `name` option to role queries when possible:

```ts
// DON'T: broad query that could match wrong element
const link = screen.getByRole('link');

// DO: specific query with name
const link = screen.getByRole('link', { name: /search all recipes/i });
```

## Use specific mock assertions

```ts
// DON'T: manually extract last call
expect(onUrlUpdate).toHaveBeenCalled();
const lastCall = onUrlUpdate.mock.calls.at(-1)?.[0];
expect(lastCall?.queryString).toContain('search=dai');

// DO: use toHaveBeenLastCalledWith
expect(onUrlUpdate).toHaveBeenLastCalledWith(
  expect.objectContaining({ queryString: '?search=dai' }),
);
```

## Use meaningful expressions, not magic numbers

```ts
// DON'T: magic number
expect(onChange).toHaveBeenCalledTimes(9);

// DO: express the intent
expect(onChange).toHaveBeenCalledTimes('margarita'.length);
```

## Prefer inline snapshots for complex outputs

```ts
// DON'T: hide the expected value
expect(getSearchText(item)).toBe(expectedText);

// DO: inline snapshot shows full output
expect(getSearchText(item)).toMatchInlineSnapshot(`"rum aged jamaican"`);
```

## Use URL factory functions

```ts
// DON'T: magic strings for URLs
expect(link).toHaveAttribute('href', '/recipes/book/test-source/recipe-1');

// DO: use URL factory functions
expect(link).toHaveAttribute('href', getRecipeUrl(recipe));
```

# Project Structure

## Core Architecture

This is a Yarn workspaces monorepo with:

- `apps/web/` - Next.js web application (@cocktails/web)
- `packages/data/` - Data layer with JSON files, schemas, types, and business logic (@cocktails/data)
- `packages/youtube-sync/` - YouTube channel sync utility (@cocktails/youtube-sync)

## Directory Organization

### `apps/web/` - Next.js Web App

```
apps/web/
├── src/
│   ├── app/           # Next.js App Router pages
│   ├── components/    # Reusable UI components
│   ├── hooks/         # React hooks
│   └── testing/       # Test utilities
├── tools/             # Web app specific tools
└── public/            # Static assets
```

`apps/web/modules/` holds what the pages compute that is not a component and not a route, one folder per capability: `catalog/` is the client-side data layer (the catalog build, the search-index loader, the shared once-per-session fetch, the ingredient-has-data predicate), `search/` everything a typed query touches (index build, haystack text, text normalization, entity suggestions), `recipe/` the recipe as the pages render it (list-item projection, quantities, scaling, rounding, instruction spans, technique labels, badge geometry), `techniques/` the calculators' math and published tables (fat wash, milk clarification, ingredient calculators), `seo/` titles, descriptions, social tags and the share card, and `lists/` one file per grouping or sort with the shared groupers and the `ListConfig` type. `url.ts` stays at the root: it is the site's URL vocabulary, not a capability. A new capability starts a folder instead of a 45th flat file; a folder is only a path prefix — no `index.ts`, no barrel, import the file by its full path.

Page-type structured data lives in its own module under `apps/web/modules/structuredData/` — `shared.ts` for the site origin, name and organization node, one file per page type beside it — so adding JSON-LD to a new page type adds a file, not an edit to a shared one.

### `packages/data/` - Data Layer

```
packages/data/
├── data/
│   ├── categories/    # Ingredient categories (gin, rum, etc.)
│   ├── ingredients/   # Individual ingredients by type
│   └── recipes/       # Recipes organized by source
├── schemas/           # JSON Schema definitions
├── src/
│   ├── modules/       # Business logic
│   ├── types/         # TypeScript types
│   └── index.ts       # Package entry point
└── tools/             # Data validation tools
```

### `packages/youtube-sync/` - YouTube Sync Utility

```
packages/youtube-sync/
└── src/
    ├── youtube-sync.ts
    └── youtube-api.ts
```

## Importing from @cocktails/data

The data package has multiple entry points via subpath exports:

- `@cocktails/data` - Types only (safe for both server and client)
- `@cocktails/data/recipes` - Recipe loading functions (server-side only)
- `@cocktails/data/ingredients` - Ingredient loading functions (server-side only)
- `@cocktails/data/categories` - Category loading functions (server-side only)
- `@cocktails/data/sources` - Source loading functions (server-side only)
- `@cocktails/data/params` - URL parameter utilities (server-side only)

### Types (Client-safe)

```ts
// Import types from the main entry point
import type { Recipe, Category, RootIngredient } from '@cocktails/data';
// Import from original packages, not re-exports
import { compareIngredients } from '@cocktails/ingredient-sorting';
```

### Data Loading Functions (Server Components Only)

```ts
import { getCategory, getAllCategories } from '@cocktails/data/categories';
import { getIngredient, getAllIngredients } from '@cocktails/data/ingredients';
// Server components import data-loading functions from subpaths
import { getAllRecipes, getRecipe } from '@cocktails/data/recipes';
import { getAllSources, getSource } from '@cocktails/data/sources';
```

## Data File Conventions

### Recipe Files

- Path: `packages/data/data/recipes/[type]/[source]/[slug].json`
- Must include `$schema` reference
- Use URL-safe slugs for filenames

### YouTube Video Refs

- Short-form videos (3 minutes or less, or titled `#shorts`) are usually recuts of long-form episodes. When a matching recipe already references a long-form video from the same channel, do not add the short as an additional `refs` entry.

### Ingredient Files

- Path: `packages/data/data/ingredients/[type]/[slug].json`
- Categorized by ingredient type
- Reuse existing ingredient names when possible

### Technique Specs on Ingredients

- An ingredient in a recipe can carry a `technique` object (or array) with the prep spec — e.g. fat-wash: `{ "technique": "fat-wash", "fat": "bacon fat", "percentage": 6, "method": "room-temp", "duration_minutes": 240 }`. Store what the source publishes, not derived ratios: the schema is `percentage` (fat volume as % of spirit volume) with `method` required (`room-temp` | `sous-vide`); freezing is the separation step after infusing, so there is deliberately no `freezer` method.
- A technique's ingredient-name fields are canonical ingredient references, not free text: whatever name you write must resolve to an ingredient file (check-data's floating-ingredient check counts the fat-wash `fat` as referenced, and `getRecipesByIngredientSlug` indexes recipes by fat slug so the fat's page lists what washes with it). Search the existing ingredient data first and match it — a brand name is fine when the brand is what the source specifies and matters to the recipe (the Baileys fat-wash), a plain product name (`bacon fat`, `brown butter`) when it doesn't.

### Category Files

- Path: `packages/data/data/categories/[slug].json`
- Define ingredient categories and hierarchies
- One category per product class — before creating one, search for the same product under other names, especially French/English equivalents (e.g. `Crème de Mûre` IS blackberry liqueur; French `Crème de X` appellations are canonical). See the ingredient-validator skill for the equivalence table
- Category names use sentence case — first word and proper nouns capitalized, generic words lowercase (`Peach liqueur`, `Blended aged rum (Jamaica)`); `yarn check-data` auto-fixes casing and cascades it to all references
- A recipe that calls for a rum by its class, naming no bottle, uses a Minimalist Tiki taxonomy class (`packages/data/data/taxonomies/minimalist-tiki.json`) — e.g. `{ "name": "Jamaican rum (moderately aged)", "type": "category" }`. The exception is a source with its own classification: a Smuggler's Cove book recipe keeps the book's class, e.g. `{ "name": "Blended aged rum (Jamaica)", "type": "category" }`
- Use `parents` for genuine subtypes, never for synonyms; a generic parent grouping substitution-friendly variants (e.g. `Falernum` → `Falernum liqueur`, `Falernum syrup`) is the sanctioned pattern — declare it with `parents` so `yarn check-data` doesn't flag it as a duplicate
- A bottle takes the most specific class only, never a taxonomy node and its parent together (e.g. `Black pot still rum`, not `Black pot still rum` + `Black blended rum`)
- When a category's children are flavor or appellation islands that cannot substitute with one another (e.g. `Vodka`'s flavored children), declare `"substitutable": false` on the parent: the substitution lists then keep the parent itself but drop the siblings. If only some children substitute as a group, split them under an intermediate category (e.g. `Aged brandy (grapes)` / `Unaged brandy (grapes)`) and flag the family root
- `yarn check-data` warns about redundant category names and auto-fixes category references to canonical names, but cannot detect translation duplicates — always search the categories directory first
- Every category or taxonomy node we add ships with at least one typical bottle in the catalog — add the bottle in the same PR: an empty class is a claim the catalog cannot back, and the taxonomy page and the substitution lists read better with a bottle under them

### Taxonomy Files

- Path: `packages/data/data/taxonomies/[slug].json`
- Adding a taxonomy edits no test: `packages/data/src/modules/taxonomies.test.ts` reads the taxonomy list from the data directory and only asserts what holds for any taxonomy (loader, node slugs, cover nesting, mapping), and the taxonomy's own structure is `yarn check-data`'s job

# Architecture spec (AEL)

The `.ael/` directory is the machine-checked architecture spec: component boundaries (`uses`/`forbids`), file ownership, anchored symbols, and locked verifiers, enforced by the [ael-gate workflow](.github/workflows/ael-gate.yml) on every PR and by the pre-commit hook (`.gitconfig` `[hook "ael-check"]` → `tools/ael-pre-commit.sh`). The `ael` skill (`.agents/skills/ael/SKILL.md`) is the full reference.

When editing code in this repo:

- Orient with `yarn ael map` if you don't know which component owns a file.
- Run `yarn ael contract <file>` before editing a file, and obey its boundaries, locked symbols, and verifiers. An edit that changes an anchored signature or a bound verifier test fails `ael check` until an architect re-locks.
- Run `yarn ael check --strict` after editing — never pass `--yes` yourself; that accepts a spec change against the base, which is the architect's move.
- To change `.ael/` deliberately, a human architect commits with `git -c ael.architect=true commit` (the pre-commit hook then runs `check --yes --strict`), followed by `yarn ael lock` and reviewing its delta — each line is a protection being replaced.

Worktree note: bare `@cocktails/*` workspace imports do not resolve to internal components in ael 0.1.0 — the external mirror components (`web_pkg`, `youtube_sync_pkg`) with `impl.Bind.packages` carry those specifiers, so the `data` forbids fire on them regardless of node_modules layout (verified with symlinked and absent node_modules).

# Pull requests

- The `react-doctor` bot posts review summaries and inline warnings on PR threads. Address its findings (fix, or justify per the repo rules) before reporting done, same as a human reviewer.
- A PR description carries clickable links to what the user should open and test — short labelled markdown links (`[the style list](https://…)`), not raw URLs in code spans.
- The preview workflow only deploys when the PR diff touches files that can reach the built export (see `paths` in `.github/workflows/preview.yml`); a docs-only or test-only PR correctly skips the preview — don't chase a preview link for it. Verify client-side pages (calculators are `'use client'` and render nothing in the static HTML) with a browser screenshot, not curl; recipe pages are server-rendered, so curl does carry their markup.

# ui-sdk

Before using ui-sdk, follow the ui-sdk skill if it's installed, and read `node_modules/@ui-sdk/react/docs/llms.txt`. To build a new component, also search `node_modules/@ui-sdk/react/docs/core.md` by heading, and read `rendering.md` next to it.

## Agent skills

Skills under `.agents/skills/` come in two kinds:

- **Tool-managed** (ui-sdk, web-design-guidelines, writing-guidelines, vercel-*): installed via `yarn skills add` (the `skills` CLI is a repo devDependency) and tracked in `skills-lock.json` at the repo root. Do not hand-edit them — a weekly workflow (`skills-update.yml`) refreshes them from upstream and would overwrite local edits. Refresh them deliberately with `yarn skills update -p -y`.
- **Hand-maintained** (create-recipes, ingredient-validator, youtube): written for this repo, not in the lock. Edit them like any other source file.

Markdown in `.agents/skills/` is formatted by the repo's oxfmt config, same as the rest of the codebase.

## Approved Overlaps Registry

`yarn check-data` warns about similar author, bar, and ingredient names that might be misspellings. When two names are genuinely different (e.g. two different people with similar names, or two distinct products like `Zacapa 23` and `Zacapa XO`), register them as reviewed so the check passes.

- File: `packages/data/approved-overlaps.json`
- Stores a list of validated names per kind (`author`, `bar`, `ingredient`), in normalized form (lowercase, no trailing punctuation)
- An overlap warning is suppressed only when **both** names in the pair are in the approved list
- Add a name only after confirming it is a real, distinct name (not a misspelling)
- Ingredient names are compared with digits stripped, so age statements (`El Dorado 15 Year` vs `El Dorado 5 Year`) are not flagged — only names that genuinely differ by a letter or two are
- The registry is validated on every run: malformed JSON is fatal; stale or non-normalized entries produce a warning
- Unlike author/bar overlaps (which only warn), an unapproved ingredient overlap **fails** the check — fix the misspelling or register the distinct products

Example — two genuinely different people whose names look similar:

```json
{
  "author": ["carey jenkins", "trey jenkins"],
  "bar": [],
  "ingredient": ["zacapa 23", "zacapa xo"]
}
```
