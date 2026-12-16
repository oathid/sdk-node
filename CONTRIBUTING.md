# Contributing to the OathID SDK for Node.js

Thank you for your contribution. This page gives the rules for code, commits,
documentation and pull requests in the repository `oathid/sdk-node`.

All persons in the project obey the [code of conduct](CODE_OF_CONDUCT.md). To report a
security problem, do not open an issue. Read [SECURITY.md](SECURITY.md).

## Repositories

This repository holds all Node.js code of OathID. This code includes the TypeScript
flow SDK, the web components, the theme package, the first-party UIs, the sample app
and the end-to-end gates. The server and the OpenAPI documents are in the repository `oathid/oathid`.
`openapi/` holds a copy of the OpenAPI documents. A change of the API must have two
commits: the OpenAPI documents in `oathid/oathid`, then the copy and the generated
types here.

## Design documents

The design documents of the project are never tracked in git. These documents include
the architecture, the API design, the roadmap and the decision records. The
maintainers keep them outside the repositories. Do not add a design document to a
commit. The `.gitignore` file excludes the `.docs/` folder, and the `pre-commit` hook
stops a commit that contains it.

## Development environment

1. Install Node.js 26 LTS or a newer version (`.nvmrc` gives the version). No global
   Yarn and no Corepack are necessary: `.yarnrc.yml` points to the Yarn release in
   `.yarn/releases/`.
2. Install the workspace. The install also installs the git hooks:

   ```bash
   node .yarn/releases/yarn-4.19.0.cjs install
   ```

3. Optional: install [gitleaks](https://github.com/gitleaks/gitleaks). The pre-commit
   hook then scans the staged changes for secrets.

| Command | Function |
|---|---|
| `yarn build` | Builds all workspace members |
| `yarn test` | Type check, API types, unit tests, UI tests in Chromium, Firefox and WebKit, and license check |
| `yarn test:checks` | The steps of `yarn test` without the UI tests |
| `yarn test:a11y` | The UI tests (set `OATHID_BROWSERS` to select the browsers) |
| `yarn pack:check` | Shows the files of each npm package |
| `yarn workspace @oathid/e2e e2e` | The end-to-end gates, see `test/e2e/README.md` |

## Tests in three browsers

The UI tests (`test/ui/`) and the end-to-end gates (`test/e2e/`) run in Chromium, Firefox
and WebKit (record 0023). A failure in one browser stops the release. Obey these rules:

- **Passkey tests run in Chromium only.** Only Chromium has a virtual WebAuthn
  authenticator. Each test with a WebAuthn ceremony calls a helper of
  `test/ui/webauthn.ts` or `test/e2e/support/webauthn.ts` first. The helper skips the
  test in Firefox and WebKit, and the skip text gives the cause. Do not open a CDP
  session in a spec file.
- **A test of a passkey button uses `hasWebAuthnApi(page)`** from `test/ui/webauthn.ts`.
  The WebKit of Playwright on Linux has no WebAuthn API, and the UI then shows no passkey
  button. Expect the button only if the browser has the API.
- **Keyboard tests use `pressTab(page)`** from `test/ui/browsers.ts`, not
  `page.keyboard.press('Tab')`. WebKit on macOS moves the focus with Tab to the text
  fields only. The helper uses Option+Tab there, as a Safari user does.
- **Forced-colors tests use `emulateForcedColors(page)`** from `test/ui/browsers.ts`. The
  helper makes sure that the browser matches the media query.
- If a test does not pass in one browser, repair the test or the product. Skip a test in one
  browser only for a cause in the browser, and write the cause in the skip text.

To run the tests in one browser, give the Playwright projects, for example
`yarn playwright test --project=account-webkit`, or set `OATHID_BROWSERS`, for example
`OATHID_BROWSERS=webkit`. `README.md` and `test/e2e/README.md` give the project names.

## Server version of the end-to-end gates

The end-to-end gates run against one exact release of the server image
`ghcr.io/oathid/oathid`. One line of `deploy/compose.yaml` (`x-oathid-image`) has the
version tag and the digest. CI never uses the tag `latest`:
`.github/scripts/server-image.sh` stops the e2e job and the load job if the stack uses it.

Dependabot opens a pull request for each new server release, and CI runs the gates
against the release in that pull request. If a gate does not pass with the new
release, only that pull request stops, not `main`. Repair the gate before you merge the
pull request.
To run the gates against a different server image, set `OATHID_SERVER_IMAGE`. Read
"Server version of the test stack" in `test/e2e/README.md`.

## TypeScript only

All code is TypeScript. The repository contains no `.js`, `.mjs` or `.cjs` file. The
one exception is the Yarn release in `.yarn/releases/`. Node.js 26 runs TypeScript
files directly (`node file.ts`). Thus use only erasable syntax, relative imports with
the `.ts` extension, and `import type` for types.

## Git hooks

lefthook runs these hooks (`lefthook.yml`):

| Hook | Checks |
|---|---|
| `pre-commit` | No design documents, no JavaScript files, the type check, secret scan |
| `commit-msg` | Conventional Commits and the DCO sign-off |
| `pre-push` | `yarn check:push` and the license scan |

CI runs the same checks again, because a person can skip a hook.

A docs-only change has only Markdown files (`*.md`) and files in `docs/`. A Markdown file
in `packages/` is not docs, because the npm packages contain the README of each package.
For a docs-only pull request, CI skips the build job, the e2e job and the load test.
Their checks show "skipped". The commit, changelog, workflow and license checks always
run.

For a docs-only push to `main`, CI also calculates the next version, as the release job
does. If CI gets a version, it runs all the jobs and the release job. Thus a docs-only
push can release a previous push. A commit makes a release if its type is `feat`, `fix`
or `perf`, or if it is a breaking change (see [Releases](#releases)). A `refactor`,
`test`, `ci` or `chore` commit makes no release, and its pull request ran all the jobs.
Without a release tag, CI runs all the jobs.

## Developer Certificate of Origin (DCO)

Each commit must have a DCO sign-off. With the sign-off, you certify that you have the
right to submit the change with the license of the project. The full text is at
[developercertificate.org](https://developercertificate.org/). The project does not use
a contributor license agreement (CLA).

Dependabot signs off its commits as `dependabot[bot] <support@github.com>`, but its
commits have a different author address. The CI check accepts this one pair of
addresses, and only for commits that Dependabot is the author of.

```bash
git commit -s -m "feat(flow): add the verification flow"
```

## Commit messages

Commit messages obey [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/).
The types are `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`,
`ci`, `chore` and `revert`. A breaking change has `!` after the type, or a
`BREAKING CHANGE:` footer.

## Releases

Each push to `main` starts a release after CI passes. The next version comes from the
Conventional Commits since the last tag:

| Commits | Before 1.0 | From 1.0 |
|---|---|---|
| A breaking change | Next minor version | Next major version |
| `feat` | Next minor version | Next minor version |
| `fix` or `perf` | Next patch version | Next patch version |
| Other types | No release | No release |

## Changelog

`CHANGELOG.md` obeys [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). Do
not edit `CHANGELOG.md` for a change. Add a fragment in `changelog.d/`. Write the entries
for the people who use OathID, not as a copy of the commit messages.

- Each `feat`, `fix` or `perf` commit, and each breaking change, must have a fragment in
  `changelog.d/`, in the same push or pull request.
- The name of a fragment is `<section>-<slug>.md`, for example
  `changelog.d/added-totp-second-factor.md`. The section is `added`, `changed`,
  `deprecated`, `removed`, `fixed` or `security`.
- The text of a fragment is one or more Markdown list items. Read
  [`changelog.d/README.md`](changelog.d/README.md).
- The `pre-push` hook and CI run `scripts/release/changelog.sh check`. The check stops
  the push or the build if a fragment is missing or incorrect, or if a change edits a
  released section of `CHANGELOG.md`. The check examines the result of the merge of the
  change into `main`.
- Transition: until 2026-12-31, the check also accepts an entry in the section
  `## [Unreleased]` of `CHANGELOG.md` in place of a fragment. After that date, only
  fragments are permitted (issue #51).

The release workflow moves the fragments and the unreleased entries to the new version,
deletes the fragments, commits
`docs(changelog): release x.y.z`, and tags that commit. It pushes the commit and the tag
together. Then the workflow does these steps:

1. It packs the npm packages, and writes `checksums.txt` with their SHA-256 checksums.
2. It pushes the images `ghcr.io/oathid/account-ui` and `ghcr.io/oathid/admin-ui`.
3. It signs the images and `checksums.txt` with cosign, if the secrets
   `COSIGN_PRIVATE_KEY` and `COSIGN_PASSWORD` exist.
4. It makes the GitHub release with the section of the version, the package files and
   `checksums.txt`. A signed release also has `checksums.txt.sig` and `cosign.pub`.
5. It publishes the packages to GitHub Packages.
6. It publishes the packages to npmjs.com with npm trusted publishing, if the repository
   variable `NPM_PUBLISH` is `true`. To publish an existing GitHub release to npmjs.com
   again, use the manual npm path:
   `gh workflow run ci.yml --ref main -f npm_release=vX.Y.Z`. Read "Publish to
   npmjs.com" in [`README.md`](README.md#publish-to-npmjscom).
7. It copies the images to `docker.io/oathid` and signs them, if the secrets
   `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` exist in the environment `release`.

If `deploy/cosign.pub` exists, the workflow must sign each release with its key. Without
the two secrets, or with a different key, the release stops before the tag.

A 0.x release is a prerelease on GitHub. On npmjs.com and on GitHub Packages, a
release gets the tag `latest` (a version with a hyphen gets `next`). On npmjs.com,
`latest` does not move back: a version lower than `latest` gets the tag `backport`. Do not commit version changes yourself: the tag is the
version.

## Documentation and prose

Write all prose in ASD-STE100 Simplified Technical English (STE). This includes the
documentation, the comments in code, the commit messages and the pull request
descriptions. Use short
sentences, the active voice and one word for one meaning.

## Dependencies

The project uses only dependencies with a license on the
[CNCF allowlist](https://github.com/cncf/foundation/blob/main/policies-guidance/allowed-third-party-license-policy.md).
The project rule is stricter: Apache-2.0, MIT, BSD or ISC. CI scans the licenses
against [`.github/license-policy.json`](.github/license-policy.json). If a dependency
has a different license, a maintainer must approve an exception with a cause.

## License

The OathID SDK for Node.js uses the [Apache License 2.0](LICENSE). Each contribution
uses the same license.
