# Changelog

All notable changes to @http-forge/standalone will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Archived - 2026-12-18

### Changed

- Archived: this standalone `.flow.js` runner is retired and no longer maintained. The supported executable format is the persisted suite (`{suite-id}/suite.json`) run by `@http-forge/core` / `@http-forge/cli` (`http-forge run`). The package is marked `private` and remains unpublished.

## Unreleased - 2026-12-17

### Changed

- Pinned transitive dependencies through `overrides` (`lodash`/`lodash-es` 4.18.1, `esbuild` 0.28.2) and added `"ignoreDeprecations": "5.0"` to `tsconfig.json` for TypeScript 5.x compatibility.

## 0.1.1 - 2026-07-10

### Changed

- **Family convention sync** — standalone flow-runner documentation now follows the shared `.http-forge/` configuration and cache directory conventions used across the HTTP Forge family.

## 0.1.0 - 2026-07-06

### Changed

- **Keyword metadata alignment** — package keywords were synced with shared HTTP Forge family terms while preserving standalone flow-runner specific discovery keywords.
