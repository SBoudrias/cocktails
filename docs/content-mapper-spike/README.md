# Content mapper spike

A feasibility spike for the TypeScript 7.1 Content Mapper API on the recipe data:
can a 7.1-capable `tsc` type-check an import of a recipe file against
`packages/data/schemas/recipe.schema.json`, returning a typed virtual module plus
schema diagnostics mapped to positions in the file?

**Verdict: reject for the data set.** A content mapper cannot claim `.json` — the
extension is built in and refused (`TS18066`), on both `tsrs` 7.1.0-beta and
upstream `typescript` 7.1.2. Everything else the essay promises works: the typed
virtual module type-checks, and a broken recipe gets diagnostics whose line and
column point into the file. It only works on a non-builtin extension, so using it
on the 4873 data files would mean renaming every one of them.

Nothing here is wired into a workspace tsconfig, `yarn lint` or CI.

## What is in this folder

- `mapper/` — the content mapper package `recipe-content-mapper`. It validates the
  file with Ajv against the schema named by its `$schema`, renders a TypeScript
  type from that schema, and answers the mapper protocol over stdio
  (`initialize`, `openProject`, `transform`, `closeProject`).
  - `src/main.ts` — the JSON-RPC server, diagnostics and the virtual module.
  - `src/schema-type.ts` — JSON Schema → TypeScript type text.
  - `src/json-positions.ts` — JSON pointer → UTF-16 span.
- `samples/` — real recipe JSON files copied to `.recipe`, with `$schema`
  pointing at `packages/data/schemas/recipe.schema.json`, plus `broken.recipe`
  that violates the schema on purpose.
- `main.ts` — imports the clean samples and uses the types.
- `broken.ts` — imports `broken.recipe`.
- `tsconfig.mapper-spike.json`, `tsconfig.mapper-spike-broken.json` — the spike
  tsconfigs holding `contentMappers`.

## Running it

`contentMappers` resolves its package through `node_modules`, so link the mapper
in first (the linked `node_modules` of the shared checkout also has to be present,
as `AGENTS.md` describes):

```sh
ln -sfn /Users/simon.boudrias/github/cocktails/node_modules node_modules
mkdir -p docs/content-mapper-spike/node_modules
ln -sfn ../mapper docs/content-mapper-spike/node_modules/recipe-content-mapper
```

Then, with `tsrs` (the only installed binary that can run a mapper — `tsc` 7.0.2
cannot):

```sh
# clean samples: exits 0
node_modules/.bin/tsrs --noEmit --runExternalCode -p docs/content-mapper-spike/tsconfig.mapper-spike.json

# broken sample: 6 mapped diagnostics
node_modules/.bin/tsrs --noEmit --runExternalCode -p docs/content-mapper-spike/tsconfig.mapper-spike-broken.json
```

## Evidence

| What                                | Command                                                                                                                      | Result                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Installed `tsc` cannot run a mapper | `node_modules/.bin/tsc --version`                                                                                            | `7.0.2`; `--help --all` has no `--runExternalCode`, and it ignores `contentMappers` (falls back to `resolveJsonModule`)                                                                                                                                                                                                               |
| A 7.1 binary can                    | `node_modules/.bin/tsrs --version`                                                                                           | `7.1.0-beta` (`tsrs` 0.25.0-ts7.1.0-beta); runs the mapper with `--runExternalCode`. Upstream `typescript@7.1.2` from npm behaves the same                                                                                                                                                                                            |
| `.json` cannot be registered        | mapper declaring `.json`, tsconfig registering `.json`, import `./data.json`                                                 | `data.json(…): error TS18066: Content mapper file extension '.json' is a built-in extension and cannot be registered by a content mapper` — same on `tsrs` and `typescript@7.1.2`. `.module.json` is refused too; `.recipe`, `.json.recipe`, `.jsonx` are accepted                                                                    |
| Package resolution                  | `contentMappers: [{ package: "recipe-content-mapper" }]`                                                                     | Resolves by walking `node_modules` from the tsconfig (hence the symlink above). Relative paths, bare names and absolute paths fail                                                                                                                                                                                                    |
| Typed virtual module type-checks    | `tsrs --noEmit --runExternalCode -p docs/content-mapper-spike/tsconfig.mapper-spike.json`                                    | exit 0. `Recipe['glassware']` is a literal union from the schema `enum`; `'hurricane'` is assignable; `techniques?.[0]?.technique` reads as `'clarification' \| undefined` from the `const` keyword; required and optional fields, `$ref` siblings (`Quantity`, `Technique`, `RecipeTechnique`) all come through                      |
| Diagnostics map to the JSON         | `tsrs … tsconfig.mapper-spike-broken.json`                                                                                   | 6 errors, each with the line/column of the offending token: `broken.recipe(6,16)` `/glassware`, `(7,15)` `/servings`, `(14,5)` `/ingredients/1` (`oneOf`), `(16,15)` `/ingredients/1/type`, `(17,45)` `/ingredients/1/quantity/unit`, `(20,3)` unexpected `garnish`. Source is `recipe-schema9001`; syntax errors come back as `9002` |
| Type-check time on the samples      | `/usr/bin/time -p node_modules/.bin/tsrs --noEmit --runExternalCode -p docs/content-mapper-spike/tsconfig.mapper-spike.json` | 0.17–0.18 s warm, 0.44 s cold (2 samples); the broken-sample run is 0.16 s                                                                                                                                                                                                                                                            |
| Cost per recipe                     | scratch harness driving `transform` over every recipe in `packages/data/data/recipes`                                        | 2698 files in 478 ms = 0.18 ms/file, 0 diagnostics (all files valid, matching `yarn check-data`)                                                                                                                                                                                                                                      |
| Editor path                         | —                                                                                                                            | Not verified. VS Code gates external code on workspace trust, and `tsrs` ships `dist/vscode/extensionApi.d.ts` with a `registerContentMappers` API, but no editor run happened here                                                                                                                                                   |

The mapper also has a real bug fixed during the spike, worth remembering if this
is ever revived: schema state must be keyed per schema file, not per schema
directory, or the first file in a run picks the validator for every later one
(recipes were validated against `book.schema.json` until it was fixed).

## What adopting it would cost

Only type checking is affected — no emit, so the runtime load path in
`packages/data` (`fs`, never `import`) would be untouched. But the extension wall
is fatal as things stand:

1. Rename all 4873 data files to a non-builtin extension (`.recipe` or
   `.json.recipe`), and rewrite every `$schema` relative ref to stay relative to
   its new name (they do not move, so these survive a plain rename).
2. Update every glob in `packages/data/src` (loaders, `globs`), `packages/check-data`,
   knip and lint configs that expects `*.json`, plus editors and tooling that
   assume JSON for these files.
3. Every consumer would need a 7.1 compiler with `--runExternalCode`, and editors
   would need workspace trust; the repo's current `tsc` 7.0.2 could not check
   those imports at all.
4. Keep the mapper (about 650 lines here) and the schema → type renderer alive:
   it only covers the schema keywords used by `recipe.schema.json` (`const`,
   `enum`, `oneOf`, `$ref`, objects, arrays, primitives) and silently ignores
   `allOf`, `uniqueItems`, `minItems`, `minimum`.

The same typing could be had today without renaming anything, by generating a
`Recipe` type from the schema (or keeping the handwritten `packages/data/src/types`
checked against it), which is what the repo already does.
