[package]
name = "cocktails_monorepo"
edition = "v0.13.3"
version = "0.1.0"

[dependencies]
ael = { path = ".gen/ael" }
packs = { path = ".gen/packs" }

[ael]
ignore = ["apps/web/types/lite-youtube-embed.d.ts", "packages/data/src/import-meta-glob.d.ts", "vitest.config.mts"]
