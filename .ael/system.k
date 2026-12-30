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
        ael.Forbid(ref.component("web_pkg")) { reason = "Bare-specifier form of the same boundary: '@cocktails/web' imports route to the mirror component, so the forbid fires even where workspace resolution does not." },
        ael.Forbid(ref.component("youtube_sync")) { reason = "Base data layer never imports the sync tool; the manifest declares data's only workspace dependency as conversion." },
        ael.Forbid(ref.component("youtube_sync_pkg")) { reason = "Bare-specifier form of the same boundary: '@cocktails/youtube-sync' imports route to the mirror component, so the forbid fires even where workspace resolution does not." },
        ael.Forbid(ref.component("check_data")) { reason = "check-data consumes the data layer; the reverse direction would be a hidden cycle — the validator reading the code it validates." },
        ael.Forbid(ref.component("check_data_pkg")) { reason = "Bare-specifier form of the same cycle boundary: '@cocktails/check-data' imports route to the mirror component." }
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

ael.Component("check_data_pkg") {
    external = True
    title = "@cocktails/check-data import surface"
    statement = "Mirror of the validation tool's bare package specifier, routing '@cocktails/check-data' imports to a component boundary."
    rationale = "Forbidding this mirror alongside component.check_data makes the data-layer cycle boundary fire on bare '@cocktails/check-data' imports too."
}

impl.Bind(ref.component("check_data_pkg")) {
    packages = ["@cocktails/check-data"]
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
    forbids = [
        ael.Forbid(ref.component("web")) { reason = "The sync tool is a data-side CLI; a web dependency would pull the app into its import graph for nothing it needs." },
        ael.Forbid(ref.component("web_pkg")) { reason = "Bare-specifier form of the same boundary: '@cocktails/web' imports route to the mirror component." }
    ]
}

impl.Bind(ref.component("youtube_sync")) {
    owns = [
        impl.glob("packages/youtube-sync/**", purpose = "Sync CLI and API helpers.")
    ]
}

ael.Component("web_pkg") {
    external = True
    title = "@cocktails/web import surface"
    statement = "Mirror of the web app's bare package specifier: ael 0.1.0 does not resolve workspace specifiers to internal components, so '@cocktails/web' imports route here instead."
    rationale = "Forbidding this mirror alongside component.web makes the data-never-imports-the-app boundary fire on bare '@cocktails/web' imports too — verified firing in symlinked-worktree and no-node_modules setups, where workspace resolution never happens."
}

impl.Bind(ref.component("web_pkg")) {
    packages = ["@cocktails/web"]
}

ael.Component("youtube_sync_pkg") {
    external = True
    title = "@cocktails/youtube-sync import surface"
    statement = "Mirror of the sync tool's bare package specifier, routing '@cocktails/youtube-sync' imports to a component boundary."
    rationale = "Forbidding this mirror alongside component.youtube_sync makes the data-never-imports-the-sync-tool boundary fire on bare '@cocktails/youtube-sync' imports too."
}

impl.Bind(ref.component("youtube_sync_pkg")) {
    packages = ["@cocktails/youtube-sync"]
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
    code = [
        impl.label("static-export", purpose = "The Next.js static-export mode the GitHub Pages deploy depends on; guarded by the static_export decision.")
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
    statement = "Monorepo-level lint config, staged-file hooks, whole-tree lint scans, and build orchestration."
}

impl.Bind(ref.component("repo")) {
    owns = [
        impl.glob("nano-staged.js", purpose = "Pre-commit staged-file lint dispatch."),
        impl.glob("tools/**", purpose = "Root tooling run outside any workspace: the ael pre-commit hook and the whole-tree lint scans the root yarn lint script calls.")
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
    statement = "Resolves substitution options for an ingredient: every bottle sharing any of its categories, closest match first — the bottles sharing a category as specific as the ingredient's own most specific one, then the bottles as narrowly classified that share only a broader class, then the rest — each tier ordered by recipe count (most used first), unioned with substitution-friendly sibling categories for the secondary list; returns undefined when the ingredient has no categories or is a solitary bottle of a parentless category."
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
        impl.symbol("getsubstitutesforingredient::lists_the_other_bottles_of_a_shared_canonical_category", file = "packages/data/src/modules/ingredients.test.ts", purpose = "Guards grouping several bottles under one shared canonical category.")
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

# --- Deepened round 2: search index, page params, deploy tooling, static export ---

ael.Decision("static_export") {
    title = "Static export to GitHub Pages"
    statement = "The web app builds as a static Next.js export (output: 'export', basePath '/cocktails') served from GitHub Pages, with Netlify PR previews; no server renders at runtime."
    rationale = "Hosting is static file serving: the deploy tool uploads a prebuilt export tree and the smoke package verifies the served pages. A silent switch to a serverful output mode would pass local tests and break the deploy, so the output line carries a locked label anchor."
    rejected_alternatives = {
        standalone_server = "A Node server cannot run on GitHub Pages; the deploy pipeline would fail at upload."
        ssr_hybrid = "Recipe pages are statically generated from data files at build time; there is no dynamic request to serve."
    }
    governs = [ref.component("web"), ref.component("smoke")]
}

ael.Operation(ref.component("web"), "search_index") {
    title = "Client search index generation"
    statement = "Builds the global search index: serializes every recipe and entity (authors, bars, ingredients, categories) into entries keyed by page href with the fields global search renders and matches on, ordered by code-unit key so the emitted JSON is byte-identical for any input order."
    rationale = "Hotspot: the index is regenerated on every data change and shipped as a static asset; an entry kind dropped or a locale-sensitive sort silently breaks search or busts every cache."
}

impl.Bind(ref.component("web").operation("search_index")) {
    code = [
        impl.symbol("buildSearchIndex", file = "apps/web/modules/search/buildSearchIndex.ts", purpose = "Entry point assembling the index from data loaders."),
        impl.symbol("getSerializedSearchIndex", file = "apps/web/modules/search/buildSearchIndex.ts", purpose = "Serializes the index deterministically for the static asset.")
    ]
    verified_by = [
        impl.symbol("getserializedsearchindex::covers_every_recipe_and_entity_and_is_byte_identical_when_the_input_order_changes", file = "apps/web/modules/search/buildSearchIndex.test.ts", purpose = "Guards coverage of every recipe and entity and the byte-identical ordering."),
        impl.symbol("buildsearchindex::keys_entries_by_href_with_the_fields_global_search_renders_and_matches_on", file = "apps/web/modules/search/buildSearchIndex.test.ts", purpose = "Guards the href keying and the exact field set."),
        impl.symbol("tosearchindexentityitems::carries_every_entity_kind_keyed_by_its_page_href", file = "apps/web/modules/search/buildSearchIndex.test.ts", purpose = "Guards that no entity kind is dropped."),
        impl.symbol("buildsearchindex::orders_keys_by_code_unit_not_by_locale", file = "apps/web/modules/search/buildSearchIndex.test.ts", purpose = "Guards the locale-independent key ordering.")
    ]
}

ael.Operation(ref.component("data"), "page_params") {
    title = "Static page params generation"
    statement = "Derives the Next.js generateStaticParams inputs from the data directory tree: recipe params from type/source folders including chapter subfolders, ingredient params from type folders, source and category params from their roots; every served page must trace back to a data file or the build fails."
    rationale = "Params are the wiring between the data tree and 4400+ static pages; a mismatch silently drops pages from the export or crashes the build."
}

impl.Bind(ref.component("data").operation("page_params")) {
    code = [
        impl.symbol("getRecipePageParams", file = "packages/data/src/modules/params.ts", purpose = "Recipe page params, the only traversal that handles chapter folders."),
        impl.symbol("isChapterFolder", file = "packages/data/src/modules/chapters.ts", purpose = "The chapter-folder rule the recipe traversal depends on.")
    ]
    verified_by = [
        impl.symbol("ischapterfolder::returns_true_for_chapter_folders", file = "packages/data/src/modules/chapters.test.ts", purpose = "Guards the chapter-folder rule the recipe traversal uses."),
        impl.symbol("ischapterfolder::returns_false_for_non_chapter_entries", file = "packages/data/src/modules/chapters.test.ts", purpose = "Guards the negative side of the same rule.")
    ]
}

ael.Operation(ref.component("web"), "netlify_deploy") {
    title = "Netlify diffed deploy"
    statement = "Uploads the static export to Netlify: hashes every file, uploads only hashes the deploy does not already contain, waits for the deploy to be ready, and cancels the deploy when Netlify ignores the requested branch alias; retries transient 502s, backs off on HTTP 429 honoring the reset headers, and steps concurrency down adaptively under rate limiting."
    rationale = "The deploy tool is the highest-risk blast radius in the repo: a broken retry or alias check either fails every PR preview or, worse, publishes the wrong tree."
}

impl.Bind(ref.component("web").operation("netlify_deploy")) {
    code = [
        impl.symbol("deployNetlify", file = "apps/web/tools/deploy-netlify.ts", purpose = "Deploy entry point orchestrating hash, upload, and ready-poll.")
    ]
    verified_by = [
        impl.symbol("deploynetlify::hashes_files_deduplicates_identical_shas_uploads_only_required_files_and_waits_for_ready", file = "apps/web/tools/deploy-netlify.test.ts", purpose = "Guards the diffed-upload contract."),
        impl.symbol("deploynetlify::retries_http_429_rate_limits_honoring_x_ratelimit_reset_and_stepping_down_concurrency_and_transient_502_errors", file = "apps/web/tools/deploy-netlify.test.ts", purpose = "Guards the rate-limit and transient-error handling."),
        impl.symbol("deploynetlify::cancels_the_deploy_when_an_upload_fails_with_a_non_retryable_422", file = "apps/web/tools/deploy-netlify.test.ts", purpose = "Guards the non-retryable failure path."),
        impl.symbol("deploynetlify::cancels_and_fails_if_netlify_ignores_the_requested_branch_alias", file = "apps/web/tools/deploy-netlify.test.ts", purpose = "Guards the alias check that keeps PR previews honest."),
        impl.symbol("adaptivelimiter::never_exceeds_the_reduced_limit_when_many_waiters_wake_up", file = "apps/web/tools/deploy-netlify.test.ts", purpose = "Guards the concurrency backoff.")
    ]
}

ael.Operation(ref.component("web"), "verify_offline") {
    title = "Offline PWA verification harness"
    statement = "Drives headless Chrome over the DevTools protocol against a local server mirroring GitHub Pages' URL layout, with the server refusing connections so service-worker fallbacks run on genuine network failures; asserts the full offline story (install, fresh-install offline, catalog-rendered pages, redeploy survival, pull-to-update) on the exact bytes a deploy ships."
    rationale = "Highest-churn file in the repo and the only guard on the PWA offline experience; it has no test suite of its own, so a signature lock is what makes changes to its core assertions need architect review."
}

impl.Bind(ref.component("web").operation("verify_offline")) {
    code = [
        impl.symbol("versionMatch", file = "apps/web/tools/verify-offline.ts", purpose = "The redeploy-version assertion: the new sw.js must be recognized and the old pages must keep working."),
        impl.symbol("visitedRecipeHref", file = "apps/web/tools/verify-offline.ts", purpose = "The visited/unvisited recipe pair every offline fallback assertion keys on.")
    ]
}

ael.Operation(ref.component("web"), "verify_export") {
    title = "Internal-link verification"
    statement = "Verifies the built export's internal links: collects every href from the emitted pages, requires the basePath prefix, resolves each against the export's page list, and fails on any dead link or empty export rather than passing vacuously."
    rationale = "A dead link ships silently otherwise: the static export has no runtime check, so this tool is the only thing between a bad href and the user's 404 page."
}

impl.Bind(ref.component("web").operation("verify_export")) {
    code = [
        impl.symbol("verifyInternalLinks", file = "apps/web/tools/verify-internal-links.ts", purpose = "Entry point of the link verifier.")
    ]
    verified_by = [
        impl.symbol("verifyinternallinks::fails_a_link_missing_the_basepath_the_shipped_bug", file = "apps/web/tools/verify-internal-links.test.ts", purpose = "Guards the basePath rule against a real past bug."),
        impl.symbol("verifyinternallinks::fails_a_basepath_link_to_a_page_the_export_does_not_contain", file = "apps/web/tools/verify-internal-links.test.ts", purpose = "Guards the dead-link failure."),
        impl.symbol("verifyinternallinks::reports_an_empty_export_rather_than_passing_vacuously", file = "apps/web/tools/verify-internal-links.test.ts", purpose = "Guards the vacuous-pass trap."),
        impl.symbol("verifyinternallinks::passes_an_export_whose_links_carry_the_basepath_and_resolve", file = "apps/web/tools/verify-internal-links.test.ts", purpose = "Guards the passing path.")
    ]
}
