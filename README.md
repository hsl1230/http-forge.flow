# @http-forge/standalone (ARCHIVED)

> **Status: archived (2026-12-18).** This standalone `.flow.js` runner is retired
> and no longer maintained. It was never published to npm, and no maintained
> package depends on it.

## Why

The supported, executable test format is the persisted suite
(`{suite-id}/suite.json`) executed by `@http-forge/core` through `http-forge run`,
the MCP tools, and the VS Code extension (including flow-control nodes). The
`.flow.js` output emitted by `http-forge generate-suite` / `http-forge architect`
remains available as a **legacy artifact**, but it has no maintained runner.

## Use instead

- Run generated suites: `http-forge run` (or the VS Code Test Suite panel / MCP)
- Generate suites: `http-forge generate-suite` / `generate_test_suite`
- Design APIs: `http-forge architect` / `design_api_from_intent`

The source is kept for historical reference; `http-forge.flow` depended on the
retired `ForgeContainer` API from `@http-forge/core` and is not expected to
build or run against current core releases.
