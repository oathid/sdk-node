# Changelog

This file gives all notable changes of the OathID SDK for Node.js: the packages
`@oathid/flow`, `@oathid/elements` and `@oathid/theme`, and the first-party UIs.

The format obeys [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). The
versions obey [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html). Each
`feat`, `fix` or `perf` commit, and each breaking change, adds an entry in the section
"Unreleased". The release workflow moves these entries to the new version.

## [Unreleased]

### Added

- Each release publishes `@oathid/flow`, `@oathid/elements` and `@oathid/theme` to
  GitHub Packages (`https://npm.pkg.github.com`). Each package has its own package page.

## [0.1.0] - 2026-12-13

### Added

- `@oathid/flow`: the TypeScript flow SDK, with browser mode, native mode with PKCE,
  passkey ceremonies, typed errors, W3C trace context and the locale of a flow.
- `@oathid/elements`: the Lit web components of the sign-in, registration,
  verification and error screens, with one renderer for each type of UI node.
- `@oathid/theme`: the design tokens, the base CSS, the type and the JSON Schema of the
  theme document, and the function `applyTheme`.
- The account app and the admin app, with the OathID logo, in the image
  `ghcr.io/oathid/ui`.
- Translation keys for all texts, right-to-left layouts, and WCAG 2.2 level AA in the
  light, dark and forced-colors modes.
- Each package is one bundled ES module with one bundled declaration file.

[Unreleased]: https://github.com/oathid/sdk-node/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/oathid/sdk-node/releases/tag/v0.1.0
