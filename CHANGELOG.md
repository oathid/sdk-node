# Changelog

This file gives all notable changes of the OathID SDK for Node.js: the packages
`@oathid/flow`, `@oathid/elements` and `@oathid/theme`, and the first-party UIs.

The format obeys [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). The
versions obey [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html). Each
`feat`, `fix` or `perf` commit, and each breaking change, adds an entry in the section
"Unreleased". The release workflow moves these entries to the new version.

## [Unreleased]

### Added

- `@oathid/flow` has `listSessions()` (`GET /v1/sessions`), `revokeSession()`
  (`DELETE /v1/sessions/{session_id}`) and `exportData()` (`GET /v1/session/export`).
  The errors `CsrfInvalidError` and `ReauthenticationRequiredError` are new. The copy of
  the contract in `openapi/` has the session endpoints (oathid/oathid `3ccce9b`).
  `signOut()` and `revokeSession()` send the `csrf_token` of `GET /v1/session` in the
  `X-OathID-CSRF` header. A custom UI must also send this header after the server makes
  it necessary.
- The account page `/account` and the component `<oathid-account>`. The page has the
  profile, the email address, the passkeys, the second factors and the consents. It also
  has the sessions, the data export and the deletion of the account. If the nodes of a
  step have a `group`, the generic renderer shows one form for each group.

## [0.5.0] - 2026-12-14

### Added

- `@oathid/flow` follows the Flow API contract of Preview 2 (oathid/oathid
  `ea48462`): the flow types `recovery`, `settings`, `step_up` and `logout`, the result
  `signed_out`, the `values` of a `text` node (for example the recovery codes), and the
  start fields `acr_values` and `max_age`. The contract test of the SDK does a check of
  each new type against the generated types.
- The account app has the route `/recovery` and the component `<oathid-recovery>`. A
  person recovers the account with an email code or a recovery code, then adds a passkey.
  The sign-in screen links to the recovery (attribute `recovery-href`). Each error state
  of the sign-in flow gives a next action: try again, start again, go back, or start the
  recovery.

## [0.4.0] - 2026-12-14

### Added

- The account app and `@oathid/elements` show the consent step of a third-party client.
  The screen shows the name of the client, the requested scopes as one list and the
  buttons "Allow" and "Deny". It also shows the legal links of the theme. In a language
  other than English, the texts of the standard scopes come from the translation files.
  A scope of a tenant without a key in the files shows the text of the server. "Deny" sends only its value and the hidden inputs.

## [0.3.0] - 2026-12-14

### Added

- `@oathid/flow` and `@oathid/elements` show the node types `image` and `redirect` of
  the Flow API 1.0. The `image` node shows the image with the text alternative of its
  label, and its `value` (for example the secret of a TOTP key) as text with a copy
  button. The `redirect` node shows a link to an upstream provider, with the name of the
  provider. The renderers accept only safe image sources and `https` links.

## [0.2.0] - 2026-12-14

### Added

- Each release publishes `@oathid/flow`, `@oathid/elements` and `@oathid/theme` to
  GitHub Packages (`https://npm.pkg.github.com`). Each package has its own package page.
- The image `ghcr.io/oathid/account-ui`: the account app for the public edge, on port
  8000. It sends `/v1`, `/oauth2`, `/.well-known` and `/health` to
  `OATHID_PUBLIC_UPSTREAM` (default `oathid:8080`).
- The image `ghcr.io/oathid/admin-ui`: the admin app for the private network, on port
  8001. It sends `/admin/v1` to `OATHID_ADMIN_UPSTREAM` (default `oathid:8081`).

### Removed

- The image `ghcr.io/oathid/ui`. It had the two apps in one image. Use
  `ghcr.io/oathid/account-ui` and `ghcr.io/oathid/admin-ui`. Version 0.1.0 of the
  removed image stays available.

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

[Unreleased]: https://github.com/oathid/sdk-node/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/oathid/sdk-node/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/oathid/sdk-node/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/oathid/sdk-node/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/oathid/sdk-node/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/oathid/sdk-node/releases/tag/v0.1.0
