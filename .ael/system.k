import ael
import ael.impl
import ael.ref

# Indexotica: Tiki & Cocktails — AEL spec (brownfield onboarding).
# Components mirror the yarn-workspaces dependency directions declared in
# the workspace manifests (apps/*/package.json, packages/*/package.json).

ael.Component("data") {
    title = "Data layer"
    statement = "Loads, indexes, and serves the recipe, ingredient, category, source, author, and bar JSON data of packages/data through typed server-side loaders exposed via subpath exports."
    uses = [
        ael.Use(ref.component("conversion")) { purpose = "Unit conversion helpers used when parsing recipe quantities." }
    ]
    forbids = [
        ael.Forbid(ref.component("web")) { reason = "Base data layer never imports the app; the manifest declares data's only workspace dependency as conversion." },
        ael.Forbid(ref.component("youtube_sync")) { reason = "Base data layer never imports the sync tool; the manifest declares data's only workspace dependency as conversion." }
    ]
}

impl.Bind(ref.component("data")) {
    owns = [
        impl.glob("packages/data/**", purpose = "Data schemas, JSON files, loaders, and types.")
    ]
    code = [impl.symbol("getAllRecipes", file = "packages/data/src/modules/recipes.ts", purpose = "Primary recipe loader entrypoint.")]
}

ael.Component("conversion") {
    title = "Units conversion library"
    statement = "Pure helpers converting between cocktail recipe units (oz, ml, tsp, dashes, parts)."
}

impl.Bind(ref.component("conversion")) {
    owns = [
        impl.glob("packages/conversion/**", purpose = "Unit conversion helpers.")
    ]
}

ael.Component("ingredient_sorting") {
    title = "Ingredient sorting library"
    statement = "Pure comparison helpers ordering ingredient names for display and search."
}

impl.Bind(ref.component("ingredient_sorting")) {
    owns = [
        impl.glob("packages/ingredient-sorting/**", purpose = "Ingredient comparison helpers.")
    ]
}

ael.Component("jsonschema_formatter") {
    title = "JSON Schema formatter"
    statement = "Formats JSON Schema files consistently, used by check-data to normalize schemas before validation."
}

impl.Bind(ref.component("jsonschema_formatter")) {
    owns = [
        impl.glob("packages/jsonschema-formatter/**", purpose = "Schema formatter.")
    ]
}

ael.Component("check_data") {
    title = "Data validation tool"
    statement = "Validates packages/data JSON files against their schemas and enforces repository data conventions (canonical names, casing, references, overlaps), autofixing what it safely can."
    uses = [
        ael.Use(ref.component("conversion")) { purpose = "Unit conversion helpers." },
        ael.Use(ref.component("ingredient_sorting")) { purpose = "Canonical ingredient ordering." },
        ael.Use(ref.component("jsonschema_formatter")) { purpose = "Schema normalization." }
    ]
}

impl.Bind(ref.component("check_data")) {
    owns = [
        impl.glob("packages/check-data/**", purpose = "Validation checks and tooling.")
    ]
}

ael.Component("youtube_sync") {
    title = "YouTube sync tool"
    statement = "Syncs YouTube channel inventories into recipe data, using yt-dlp metadata."
    uses = [
        ael.Use(ref.component("data")) { purpose = "Reads and writes recipe and source JSON." }
    ]
}

impl.Bind(ref.component("youtube_sync")) {
    owns = [
        impl.glob("packages/youtube-sync/**", purpose = "Sync CLI and API helpers.")
    ]
}

ael.Component("web") {
    title = "Web application"
    statement = "Next.js static-export app (apps/web) serving recipe, ingredient, category, source, and calculator pages, served from GitHub Pages with Netlify PR previews."
    uses = [
        ael.Use(ref.component("data")) { purpose = "Recipe/ingredient/category data loaders and types." },
        ael.Use(ref.component("conversion")) { purpose = "Calculator unit conversions." },
        ael.Use(ref.component("ingredient_sorting")) { purpose = "Ingredient ordering in lists." }
    ]
}

impl.Bind(ref.component("web")) {
    owns = [
        impl.glob("apps/web/**", purpose = "Next.js app, components, modules, tools, and tests.")
    ]
}

ael.Component("oxlint_plugin") {
    title = "Custom oxlint plugin"
    statement = "Repository-local oxlint plugin detecting config conflicts."
}

impl.Bind(ref.component("oxlint_plugin")) {
    owns = [
        impl.glob("packages/oxlint-plugin/**", purpose = "Plugin rules and tests.")
    ]
}

ael.Component("smoke") {
    title = "Smoke test harness"
    statement = "Verifies the built static export serves and resolves pages end to end."
}

impl.Bind(ref.component("smoke")) {
    owns = [
        impl.glob("packages/smoke/**", purpose = "Post-build smoke test.")
    ]
}

ael.Component("repo") {
    title = "Repository root tooling"
    statement = "Monorepo-level lint config, staged-file hooks, and build orchestration."
}

impl.Bind(ref.component("repo")) {
    owns = [
        impl.glob("nano-staged.js", purpose = "Pre-commit staged-file lint dispatch.")
    ]
}

# --- Deepened operations on the highest-risk edit paths ---

ael.Operation(ref.component("data"), "recently_added") {
    title = "Recently added recipes"
    statement = "Resolves the most recently added recipes from git file-add dates (local git history first, GitHub commit data as fallback when history is shallow), skipping entries whose files have since been deleted."
    effects = ["io"]
    rationale = "Hotspot: recipes.ts is the most-changed file in packages/data and the fallback chain is easy to break silently."
}

impl.Bind(ref.component("data").operation("recently_added")) {
    code = [
        impl.symbol("getRecentlyAddedRecipes", file = "packages/data/src/modules/recipes.ts", purpose = "Entry point of the recently-added listing.")
    ]
    verified_by = [
        impl.symbol("getrecentlyaddedrecipes::skips_recently_added_recipes_that_have_since_been_deleted", file = "packages/data/src/modules/recipes.test.ts", purpose = "Guards the deleted-file skip."),
        impl.symbol("getrecentlyaddedrecipes::uses_github_commit_data_when_local_git_history_is_shallow", file = "packages/data/src/modules/recipes.test.ts", purpose = "Guards the shallow-clone GitHub fallback.")
    ]
}

ael.Operation(ref.component("check_data"), "validate_techniques") {
    title = "Technique spec validation"
    statement = "Validates recipe technique specs (e.g. milk clarification, fat washes) against canonical ingredient references: the technique's ingredient-name fields must resolve to ingredient files and must not duplicate ingredients already listed in the recipe."
    rationale = "Technique fields are canonical ingredient references, not free text; the floating-ingredient and duplicate checks are what keep the recipe data trustworthy."
}

ael.Operation(ref.component("data"), "ingredient_substitution") {
    title = "Ingredient substitution lists"
    statement = "Resolves substitution options for an ingredient: every bottle sharing any of its categories, unioned with substitution-friendly sibling categories for the secondary list, ordered by recipe count (most used first); returns undefined when the ingredient has no categories or is a solitary bottle of a parentless category."
    rationale = "The convention-heavy core of the index: the substitution rules (shared categories, sanctioned generic-parent grouping, non-substitutable flavor islands) live here, and AGENTS.md devotes its longest sections to them."
}

impl.Bind(ref.component("data").operation("ingredient_substitution")) {
    code = [
        impl.symbol("getSubstitutesForIngredient", file = "packages/data/src/modules/ingredients.ts", purpose = "Entry point computing substitution lists.")
    ]
    verified_by = [
        impl.symbol("getsubstitutesforingredient::lists_every_bottle_sharing_any_of_the_ingredient_s_categories", file = "packages/data/src/modules/ingredients.test.ts", purpose = "Guards the shared-category rule."),
        impl.symbol("getsubstitutesforingredient::lists_substitution_friendly_sibling_categories_for_the_secondary_list", file = "packages/data/src/modules/ingredients.test.ts", purpose = "Guards the sibling-category secondary list."),
        impl.symbol("getsubstitutesforingredient::orders_substitutes_by_recipe_count_most_used_first", file = "packages/data/src/modules/ingredients.test.ts", purpose = "Guards the ordering rule."),
        impl.symbol("getsubstitutesforingredient::returns_undefined_for_a_solitary_bottle_of_a_parentless_category", file = "packages/data/src/modules/ingredients.test.ts", purpose = "Guards the solitary-bottle edge case."),
        impl.symbol("getsubstitutesforingredient::returns_undefined_for_an_ingredient_without_categories", file = "packages/data/src/modules/ingredients.test.ts", purpose = "Guards the no-category edge case."),
        impl.symbol("getsubstitutesforingredient::unions_across_a_sparse_category_and_a_populated_one", file = "packages/data/src/modules/ingredients.test.ts", purpose = "Guards the category-union behavior."),
        impl.symbol("getsubstitutesforingredient::lists_the_other_umeshu_bottles_for_every_umeshu_bottle", file = "packages/data/src/modules/ingredients.test.ts", purpose = "Guards sibling grouping on a real category family.")
    ]
}

ael.Operation(ref.component("check_data"), "floating_ingredients") {
    title = "Floating ingredient check"
    statement = "Finds ingredient files no recipe, category member list, or technique spec references (technique fats and clarification materials count as references), so orphaned data files surface instead of rotting silently."
    rationale = "Recipe data is hand-curated; a renamed or abandoned ingredient file would otherwise never be visited again."
}

impl.Bind(ref.component("check_data").operation("floating_ingredients")) {
    code = [
        impl.symbol("findFloatingIngredients", file = "packages/check-data/src/checks/report/floating-ingredients.ts", purpose = "The check computing unreferenced ingredients.")
    ]
    verified_by = [
        impl.symbol("findfloatingingredients::finds_unreferenced_ingredients_while_ignoring_spirits_and_liqueurs", file = "packages/check-data/src/checks/report/floating-ingredients.test.ts", purpose = "Guards the reference scan and its spirit/liqueur exemption.")
    ]
}

ael.Operation(ref.component("check_data"), "approved_overlaps") {
    title = "Approved overlaps registry"
    statement = "Flags similar author, bar, and ingredient names as possible misspellings, suppressing a warning only when both names of the pair are registered in approved-overlaps.json (per kind, order- and case-insensitive, with digits stripped for ingredients); unapproved ingredient overlaps fail the run."
    rationale = "The registry is the repo's deliberate-exception mechanism; the both-names rule keeps it from becoming a blanket silence switch."
}

impl.Bind(ref.component("check_data").operation("approved_overlaps")) {
    code = [
        impl.symbol("isApprovedOverlap", file = "packages/check-data/src/checks/report/approved-overlaps.ts", purpose = "Decides whether an overlap pair is approved."),
        impl.symbol("validateApprovedOverlaps", file = "packages/check-data/src/checks/report/approved-overlaps.ts", purpose = "Validates the registry file itself.")
    ]
    verified_by = [
        impl.symbol("isapprovedoverlap::suppresses_an_overlap_when_both_names_are_approved", file = "packages/check-data/src/checks/report/approved-overlaps.test.ts", purpose = "Guards the suppression rule."),
        impl.symbol("isapprovedoverlap::does_not_suppress_when_only_one_name_is_approved", file = "packages/check-data/src/checks/report/approved-overlaps.test.ts", purpose = "Guards the both-names requirement."),
        impl.symbol("isapprovedoverlap::scopes_approvals_to_the_ingredient_kind", file = "packages/check-data/src/checks/report/approved-overlaps.test.ts", purpose = "Guards kind scoping."),
        impl.symbol("normalizename::is_stable_under_casing_whitespace_and_trailing_punctuation_noise", file = "packages/check-data/src/checks/report/approved-overlaps.test.ts", purpose = "Guards registry-entry normalization.")
    ]
}

impl.Bind(ref.component("check_data").operation("validate_techniques")) {
    code = [
        impl.symbol("validateMilkClarification", file = "packages/check-data/src/checks/per-file/milk-clarification.ts", purpose = "Per-file check validating milk-clarification technique specs.")
    ]
    verified_by = [
        impl.symbol("validatemilkclarification::rejects_milk_duplicated_in_the_recipe_ingredients", file = "packages/check-data/src/checks/per-file/milk-clarification.test.ts", purpose = "Guards the recipe-ingredient duplication rule."),
        impl.symbol("validatemilkclarification::requires_the_milk_type_to_name_a_canonical_ingredient", file = "packages/check-data/src/checks/per-file/milk-clarification.test.ts", purpose = "Guards the canonical-reference rule.")
    ]
}
