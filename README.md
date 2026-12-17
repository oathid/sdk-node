# OathID SDK for Node.js

This repository holds the Node.js packages of OathID: the TypeScript flow SDK, the web
components and the first-party UIs. The server is in the repository `oathid/oathid`.

OathID uses the Apache License 2.0.

Status: developer preview (0.x). Do not use a 0.x release in production. The repository,
the packages and the UI images are public. The
[releases](https://github.com/oathid/sdk-node/releases) give the current version.

## Workspace

The repository root is one Yarn 4 workspace with one `yarn.lock` (records 0016 and 0017). It contains the web parts of
OathID release 1.

| Folder | Package | Contents |
|---|---|---|
| `packages/flow` | `@oathid/flow` | The TypeScript flow SDK. It starts, reads, submits and cancels flows. It does the passkey ceremonies and PKCE. It contains no UI. |
| `packages/elements` | `@oathid/elements` | Lit web components for the sign-in, registration, verification, recovery, step-up, logout and error screens. |
| `packages/theme` | `@oathid/theme` | The design tokens for light and dark modes, the base CSS, the theme document type and its JSON Schema, and `applyTheme()` (record 0019). |
| `apps/account` | `@oathid/account-app` | The standalone account app. It is static files around the web components. |
| `apps/admin` | `@oathid/admin-app` | The admin app. It is a static React app on the Admin API. |

Other folders:

| Folder | Contents |
|---|---|
| `openapi/` | A copy of the OpenAPI documents of `oathid/oathid`. `openapi/SOURCE` gives the server commit of the copy. |
| `scripts/` | TypeScript scripts: the type generator, the copy of the contract, the license check |
| `test/ui/` | The Playwright tests of the UIs, with axe-core |
| `test/e2e/`, `examples/sample-web/` | The end-to-end tests and the sample app of the delivery stream. They are members of the workspace (record 0017), but the root scripts `build`, `typecheck` and `test:unit` do not run in them. |

The UIs use only the public APIs: the account app uses the Flow API, and the admin app
uses the Admin API. The contract is the copy of the OpenAPI documents in `openapi/`.

## Images

Each release pushes two images of the UIs. Caddy serves the static files of one app in
each image, and sends the API paths of that app to `oathid`.

| Image | App | Port | Paths to `oathid` | Upstream (default) | Network |
|---|---|---|---|---|---|
| `ghcr.io/oathid/account-ui` | Account app | 8000 | `/v1`, `/oauth2`, `/.well-known`, `/health` | `OATHID_PUBLIC_UPSTREAM` (`oathid:8080`), the public listener | Public edge |
| `ghcr.io/oathid/admin-ui` | Admin app | 8001 | `/admin/v1` | `OATHID_ADMIN_UPSTREAM` (`oathid:8081`), the admin listener | Private network only |

Do not publish `admin-ui` or the admin listener on the public edge. Each image has the
tags of the version and `latest`, for `linux/amd64` and `linux/arm64`. Each release also
copies the two images to Docker Hub, as `docker.io/oathid/account-ui` and
`docker.io/oathid/admin-ui`, with the same digests and tags. The two images
come from the targets `account-ui` and `admin-ui` of `deploy/ui.Dockerfile`. Each image
has its own Caddyfile in `deploy/`. To build an image, run this command at the root of
the repository:

```bash
docker build -f deploy/ui.Dockerfile --target account-ui -t oathid-account-ui:dev .
```

Each release also pushes the image of the [sample app](examples/sample-web/README.md),
`ghcr.io/oathid/sample-web`, with the same tags and platforms, and copies it to Docker
Hub as `docker.io/oathid/sample-web`. The image is for development only. The quickstart
of `oathid/oathid` uses it: the release asset `compose.yaml` of each server release pins
the three images of one release of this repository. Caddy serves the sample app on port
3001. `OATHID_ISSUER` and `OATHID_CLIENT_ID` give its `/config.json`. The image comes
from `examples/sample-web/Dockerfile`.

### Behind a load balancer

By default, each image is the edge. Caddy sets `X-Forwarded-For` to the address of its
TCP peer, and ignores the value in the request. When a load balancer or an ingress is in
front of the image, that peer is the load balancer. Then the server gets one address for
all clients. The risk engine counts and blocks the requests of each address. Thus one
attacker can block the flow submits of all clients.

When a load balancer or an ingress is in front of an image, set
`OATHID_UI_TRUSTED_PROXIES` in that image:

| Variable | Default | Value |
|---|---|---|
| `OATHID_UI_TRUSTED_PROXIES` | Empty | The CIDR ranges of the load balancers in front of the image, with spaces or commas between them. Example: `10.0.4.0/24,10.0.5.7/32`. An address without a prefix length is one host. |

- **Empty (the default):** Caddy trusts no peer. Keep this value when the image is the
  edge.
- **With a value:** for a request from a peer in these ranges, Caddy keeps
  `X-Forwarded-For` and appends the address of the peer. Caddy also keeps
  `X-Forwarded-Proto` and `X-Forwarded-Host` from that peer. For a request from a
  different peer, Caddy sets `X-Forwarded-For` to the address of the peer.
- The image does not start if a range has the prefix length 0 (all addresses). It also
  does not start if the value has a character that is not in a CIDR range.

The server must also trust the load balancer. Put the ranges of the load balancers and
the addresses of the UI containers in `OATHID_TRUSTED_PROXIES` of the server. The server
uses the rightmost address in `X-Forwarded-For` that it does not trust. Read
[Set the trusted proxies](https://github.com/oathid/oathid/blob/main/docs/how-to/trusted-proxies.md)
in `oathid/oathid`.

> [!WARNING]
> Use the smallest ranges that are possible. A client in a trusted range can write a
> false address in `X-Forwarded-For`. That client can then change its address for each
> request, and the risk engine cannot block it. Do not trust a network where clients
> can connect to the image directly.

The admin listener writes the client address in the audit events of the Admin API.
Thus also set the variable in `admin-ui` when a load balancer is in front of it.

### Signatures

The release workflow signs the two images with cosign and a key, by digest, for all
platforms, on `ghcr.io` and on Docker Hub. The GitHub release also has `checksums.txt` with the SHA-256 checksums of the
package files, its signature `checksums.txt.sig`, and the public key `cosign.pub`. The
reference copy of the public key is `deploy/cosign.pub`. Cosign also writes each
signature to Rekor, the public transparency log of Sigstore. `checksums.txt.bundle` has
the proof of the log entry of `checksums.txt`. With access to the internet, examine the
signatures with the key and with their log entries. At a site without access to the
internet, examine them with the key only. Read
[Examine the signatures of a release](docs/how-to/verify-signatures.md).

## Requirements

- Node.js 26 or a more recent version. Node.js 26 runs the TypeScript files in `scripts/`
  directly (type stripping), for example `node scripts/check-licenses.ts`. The workspace
  has no JavaScript source files (record 0015).
- No global Yarn and no Corepack: `.yarnrc.yml` points to the Yarn release in
  `.yarn/releases/`. Each `yarn` command in this repository uses that release.
- The Chromium (or Google Chrome), Firefox and WebKit of Playwright, for the UI tests

## Commands

Run these commands at the root of the repository:

```bash
yarn install --immutable
```

```bash
yarn build
```

```bash
yarn test
```

The build writes the apps to `apps/account/dist` and `apps/admin/dist`.

`yarn test` runs `yarn test:checks` (steps 1, 2, 3 and 5), then `yarn test:a11y` (step 4).
CI runs `yarn test:checks` in the job "Build, test and pack", and `yarn test:a11y` in the
jobs "UI tests (chromium)", "UI tests (firefox)" and "UI tests (webkit)" at the same time.
The job "UI tests" gives the result of these three jobs as one check.
The steps:

1. The type check of all workspaces, and the check of the generated API types.
2. The unit tests of the flow SDK, the theme and the components (Vitest).
3. The production build, and `yarn check:bundle` on it.
4. A test build with the pseudo-locales (`dist-test/`), and then the accessibility tests of
   each screen and each admin page
   (Playwright and axe-core), in Chromium, Firefox and WebKit. The tests use the WCAG 2.2 level A and AA rules and the
   best practices of axe-core. They also move through each screen with the Tab key,
   and they make sure that you can see the focus indicator of each control.
5. The license check of all installed packages.

Two shorter scripts are for the git hooks. They do not run Playwright, because CI runs it:

| Script | Contents | Time |
|---|---|---|
| `yarn check:fast` | The check of the import specifiers, and the type check | Approximately 5 seconds |
| `yarn check:push` | The two checks of `check:fast`, the unit tests (Vitest), the check of the API types and the license check | Approximately 10 seconds |

`yarn check:imports` fails if a relative import specifier ends in a file extension, for
example `./types.js` (record 0021). Package specifiers stay as their packages require.

lefthook runs the hooks. `yarn install` installs them: the root `postinstall` script runs
`scripts/install-hooks.ts`. That script runs `lefthook install` only if the repository
has a lefthook configuration, because `lefthook install` writes a default configuration
when none exists. The postinstall script of the lefthook package is disabled. Set
`OATHID_SKIP_HOOKS=1` to skip the install of the hooks.

## i18n, a11y and o11y (record 0020)

- **Texts.** Each text on the screen comes from a label key. The English texts are in
  `packages/elements/src/i18n.ts`. For English, the text of the server comes first.
- **Locale.** The server is the authority for the locale of a flow. Thus the UI and the
  emails use the same language. A new flow sends the query parameter `locale` in the
  `locale` field of its start request. When a flow loads, the page takes `lang` and `dir`
  from `flow.locale`. For an existing flow, the page ignores `?locale=`. Before a flow
  loads, the page uses `?locale=`, else the language of the browser. Only the test-only
  pseudo-locales stay, because the server does not support them.
- **Pseudo-locales for tests.** `en-XA` gives accented and longer texts inside `［` and
  `］`. `ar-XB` gives right-to-left texts and `dir="rtl"`. Example:
  `/sign-in?flow=flw_1&locale=en-XA`. Only test and development builds have them: the
  Vite development server, and a build with `VITE_OATHID_PSEUDO_LOCALES=1`, which goes to
  `dist-test/`. The code is in `test/ui/pseudo-locales.ts`. A production build in `dist/`
  and the published packages do not contain it, and they ignore these locales.
  `yarn check:bundle` fails if the production build contains a pseudo-locale.
- **CSS.** The CSS uses logical properties. It supports forced-colors mode and
  `prefers-reduced-motion`.
- **Plurals and numbers.** The screens use `Intl.PluralRules` and `Intl.NumberFormat`.
- **Focus.** At each change of step, the focus moves to the heading of the step. Errors
  use `role="alert"`, and status texts use `role="status"`.
- **Traces.** The flow SDK sends a W3C `traceparent` header on each request. All requests
  of one flow use one trace ID. An error without a `trace_id` from the server gets the
  trace ID of the request. The screens show "Reference: <trace ID>" for support. The UIs
  send no data to a third party.
- **Gates** (`test/ui/account.readiness.spec.ts`): each account screen in `en-XA` has no
  text that is not transformed. Each account screen in `ar-XB` has `dir="rtl"`, no
  horizontal overflow and no axe violations. axe finds no violations in forced-colors
  mode. A keyboard-only test completes each flow.

## Packages for npm

Each release publishes `@oathid/theme`, `@oathid/flow` and `@oathid/elements` to
npmjs.com and to GitHub Packages, at `https://npm.pkg.github.com`. On npmjs.com, each
version from the release workflow has a provenance attestation.

On GitHub, each package has its own package page in the organization `oathid`, and the
page links to this repository. The packages have the visibility of this repository. The three packages have the version of the release (record
0018). Each package ships only `dist/`, `README.md` and `LICENSE`. The apps and the
workspace root are private.

- **Bundled output (record 0021).** Vite in library mode makes one ES module for each
  entry of the exports map, with no relative imports. The dependencies and the other
  `@oathid` packages stay external. dts-bundle-generator (MIT) makes one declaration file
  for each entry. Thus plain Node.js ESM and TypeScript with the module resolution
  `nodenext` or `bundler` can use the packages.
- **`yarn pack:check`** builds the three packages, shows the file list of each package
  (`yarn pack --dry-run`), and runs `yarn check:packages`.
- **`yarn check:packages`** packs the three packages, installs the tarballs in a new
  consumer project, imports each package with `node`, and type-checks a consumer with
  `tsc` (`nodenext` and `bundler`). First it makes sure that the checks find a package
  with an extensionless relative import. `yarn test` also runs it.

### Install from npmjs.com

The packages are public on npmjs.com. A token is not necessary:

```bash
npm install @oathid/flow @oathid/theme
```

To examine the provenance attestations of the installed packages, run this command:

```bash
npm audit signatures
```

### Install from GitHub Packages

The package manager must have the registry of the scope `@oathid` and a token with the
scope `read:packages`. For npm, add these lines to `.npmrc`:

```ini
@oathid:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

For Yarn 4, add these lines to `.yarnrc.yml`:

```yaml
npmScopes:
  oathid:
    npmRegistryServer: "https://npm.pkg.github.com"
    npmAuthToken: "${GITHUB_TOKEN}"
```

### Publish to npmjs.com

The job `npm` of the release workflow publishes the `.tgz` files of the GitHub release
to npmjs.com with npm trusted publishing (OIDC). The workflow has no npm token. The job
runs only if the repository variable `NPM_PUBLISH` is `true`. The trusted publisher of
each package is the workflow `ci.yml` of `oathid/sdk-node`, with the environment
`release`. A release that starts with `workflow_dispatch` of `release.yml` cannot publish
to npmjs.com.

If the job `npm` of a release fails, use "Re-run failed jobs" of the CI run. A re-run
uses the workflow files of the commit of the first run. If the cause is an error in a
workflow file, merge the correction to `main`. Then publish the existing GitHub release
with the manual npm path of `ci.yml`:

```bash
gh workflow run ci.yml --repo oathid/sdk-node --ref main -f npm_release=vX.Y.Z
```

The manual npm path runs only the job `npm`. It makes no tag, no build, no images and no
GitHub release. The job stops with an error in these conditions:

- The ref is not `main`.
- The input does not have the format `vX.Y.Z`.
- The repository variable `NPM_PUBLISH` is not `true`.
- The GitHub release does not exist, or it is a draft.

The job does not publish a version that npmjs.com has. If npmjs.com has a higher `latest`
version of a package, the job publishes that package with the dist-tag `backport`. Thus
`latest` does not move back. The provenance of a manual run names the commit of the
manual run on `main`, not the commit of the release tag.

## Versions

The version comes only from the git tag (record 0018). Each member of the workspace has
`"version": "0.0.0"` in git. The release workflow sets the version of the tag in all
members at build time, for example:

```bash
yarn release:version 0.1.0
```

At pack time, Yarn replaces each `workspace:*` reference with that version. The build of
each app reads `OATHID_VERSION`, else the version of its `package.json`. The admin app
shows the version in its header. The account app puts it in the attribute
`data-oathid-version` of the `html` element.

## API types

`oathid/oathid` is the source of the OpenAPI documents. This repository keeps a copy in
`openapi/` (record 0016). For a change of the API, do these steps:

1. Commit the change of the OpenAPI documents in `oathid/oathid`.
2. Copy the documents. The default path of the checkout is `../oathid`:

   ```bash
   yarn sync:api ../oathid
   ```

3. Make the types again:

   ```bash
   yarn generate:api
   ```

4. Commit `openapi/` and the generated types together.

`yarn check:api` fails if the generated types do not agree with the copy in `openapi/`.
Do not change the generated files or the copy by hand.

## The browsers of the UI tests

The UI tests run in Chromium, Firefox and WebKit (record 0023). A failure in one browser
stops the release. Each app has one Playwright project for each browser:

| App | Chromium | Firefox | WebKit |
|---|---|---|---|
| Account app | `account` | `account-firefox` | `account-webkit` |
| Admin app | `admin` | `admin-firefox` | `admin-webkit` |

To install the three browsers, run this command:

```bash
yarn playwright install --with-deps chromium firefox webkit
```

To run the tests in one browser, give the projects. For example, these commands run the
tests in WebKit after `yarn test` or `yarn test:a11y` made the test build:

```bash
yarn playwright test --project=account-webkit --project=admin-webkit
```

```bash
yarn playwright test --project='*-firefox'
```

`OATHID_BROWSERS` selects the browsers, for example `chromium` or `chromium webkit`. The
default is the three browsers. CI sets the same variable in `.github/workflows/ci.yml`.

The passkey tests run in Chromium only, because only Chromium has a virtual WebAuthn
authenticator. `CONTRIBUTING.md` gives the rules for tests in three browsers.

If the Chromium of Playwright is installed, the Chromium projects use it. If not, they use
Google Chrome. To select a browser channel for the Chromium projects, set
`OATHID_BROWSER_CHANNEL`, for example to `chrome`. To do the tests of one app only, set
`OATHID_A11Y_APPS` to `account` or `admin`.

The preview servers of the tests use the ports 4173 (account app) and 4174 (admin app).
To use different ports, set `OATHID_ACCOUNT_PORT` and `OATHID_ADMIN_PORT`. Two worktrees
on one computer can then run the tests at the same time. The tests get the addresses from
`test/ui/servers.ts`. Do not write a port in a test.

## Development servers

```bash
yarn workspace @oathid/account-app dev
```

```bash
yarn workspace @oathid/admin-app dev
```

The account app sends `/v1`, `/oauth2`, `/.well-known` and `/health` to
`OATHID_API_URL`. The default is `http://localhost:8000`, the service `account-ui` of the
Compose stack. The admin app sends `/admin/v1` to `OATHID_ADMIN_API`. The default is
`http://localhost:8001`, the service `admin-ui`.

## Account app

The Flow API sends the browser to these routes:

| Route | Screen |
|---|---|
| `/sign-in?flow={flow_id}` | Sign-in. The `sign_in` flow also does registration. |
| `/registration?flow={flow_id}` | Registration |
| `/verification?flow={flow_id}` | Verification of an email address or a phone number |
| `/recovery?flow={flow_id}` | Account recovery: an email code or a recovery code, then a new passkey |
| `/step-up?flow={flow_id}` | Step-up: a person with a session confirms that it is them with a second factor |
| `/account?client_id={client_id}` | The account page: profile, email address, passkeys, second factors, consents, sessions, data export and account deletion (`<oathid-account>`, the `settings` flow) |
| `/logout?flow={flow_id}` | The confirmation of a sign-out. The end session endpoint sends the browser to it if the request has no `id_token_hint`. |
| `/error?code={code}&trace_id={trace_id}` | The error screen, with a next action |

- If the URL has no flow ID, the app starts a browser flow with the `client_id` and the
  `return_to` of the URL. Then it puts the new flow ID in the URL. If the URL has no
  `client_id`, the app starts no flow and shows a message, because a client ID is
  necessary for the Flow API.
- When a flow loads, the app also puts the client ID of the flow in the URL. Thus
  "Start again" can start a new flow after the flow expired.
- Each error state gives a next action: try again, start again, go back, or start the
  recovery. The sign-in screen and the error screen link to `/recovery` with the
  `client_id` and the `return_to` of the flow.
- Each flow path accepts each flow type. The heading and the page title follow the type
  of the flow. For example, a `step_up` flow on `/sign-in` has the title "Confirm that it is you".
- Only the end session endpoint starts a `logout` flow. Without a flow ID, the logout
  screen starts no flow. It shows a message with a next action. After "Cancel", the
  screen shows "You are still signed in." Each state of the logout screen without a
  redirect gives at least one next action:
  - "Back", if the tab has a history.
  - A link to `/account` with the client of the flow, if the flow has a client (not after
    the sign-out).
  - Else a link to the start page `/`.
- The build writes `index.html` also into each route folder. Thus a static server
  without a fallback to `index.html` also serves each route.
- The app must be on the same origin as the Flow API. The image `account-ui` sends the API
  paths to the server and all other paths to the app.

## Admin app

- The admin app uses hash routes, for example `#/tenants`. Thus a fallback on the static
  server is not necessary.
- In release 1, the sign-in uses an API key (`oak_...`). The app keeps the key in
  `sessionStorage` only, and sends it in the `Authorization` header.
- The app must be on the same origin as the Admin API (`/admin/v1`).

## Flow SDK

```ts
import { FlowClient, hasErrors } from '@oathid/flow';

const client = new FlowClient({ baseUrl: 'http://localhost:8000' });
let flow = await client.start({ type: 'sign_in', client_id: 'cli_sample' });
flow = await client.submit(flow, { identifier: 'ada@example.com', method: 'email_code' });
if (hasErrors(flow)) {
  // The nodes of the step contain the messages.
}
```

- Browser mode sends the flow cookie and the `X-OathID-CSRF` header.
- Native mode sends the `X-OathID-Flow-Token` header. Use `startNative()`: it makes the
  PKCE pair, and it returns the verifier for the token request.
- `listSessions()` reads the sessions of the signed-in person (`GET /v1/sessions`), and
  `revokeSession(id)` ends one session. `signOut()` and `revokeSession()` send the
  `csrf_token` of `GET /v1/session` in the `X-OathID-CSRF` header. A custom UI must also
  send this header. `exportData()` downloads the data of the person.
- `runPasskeyNode()`, `createPasskey()` and `getPasskey()` use the JSON forms of
  WebAuthn Level 3. If the browser does not have them, the SDK converts the values.
  `getPasskey(options, { mediation: 'conditional' })` shows passkeys in the autofill.
- An error response becomes a typed error: `StepMismatchError`, `FlowExpiredError`,
  `RateLimitedError` or `ProblemError`. Each error has `code` and `traceId`.

## Web components

```html
<script type="module">
  import '@oathid/elements';
</script>
<oathid-sign-in flow="flw_01JF6R"></oathid-sign-in>
```

- One generic renderer shows the nodes `input`, `button`, `passkey`, `text`, `image` and `redirect` of each
  step. New code is not necessary for a new flow. The renderer ignores node types that it does not
  know.
- If the nodes of a step have a `group`, the renderer shows one form for each group. The
  sequence of the groups is the sequence of their first nodes. A submit sends only the inputs of its group and
  the selected button.
- `<oathid-account>` is the account page. It puts each group of the `settings` step into a
  section with a heading. It adds the sessions (`GET /v1/sessions`) with a "Revoke" button
  for each other session, and a download of the data. Without a session, it goes to the
  sign-in page with the URL of the account page in `return_to`.
- The `image` node shows the image with the text alternative of its label. If the node
  has a `value`, for example the secret of a TOTP key, the renderer also shows it as text
  with a copy button. The image source must be a base64 `data:` URL of an image or an
  `https` URL. For development, an `http` URL is permitted only on `localhost` and
  `127.0.0.1`.
- The `redirect` node shows a link to an upstream provider, with the name of the
  provider. The URL must be an `https` URL, or an `http` URL on `localhost` or
  `127.0.0.1`. The renderer does not show a node with a different URL.
- `<oathid-logout>` shows the step `logout` of the `logout` flow: "Sign out" ends the
  session, and "Cancel" keeps it. The component does not start a `logout` flow. The
  attributes `account-href` and `home-href` set the links to the account page and to the
  start page.
- The text of a result comes from the first key that exists of
  `status.complete.<flow type>.<result type>`, `status.complete.<result type>` and
  `status.complete.default`.
- The components render into the light DOM. Thus browser autofill and passkey autofill
  operate as on a normal page.
- The theme of the client (`GET /v1/theme`) sets CSS custom properties with the prefix
  `--oathid-`, for example `--oathid-color-primary`. The tokens and `applyTheme()` are in
  `@oathid/theme`. The account app loads `@oathid/theme/base.css`, thus it follows the
  light or dark mode of the system. The admin app also follows the light or dark mode of
  the system.
- In the light mode, the components apply the colors of `tokens` of the theme. In the dark
  mode, they apply the colors of `tokens_dark`. If the theme has no `tokens_dark`, the dark
  colors of OathID apply. When the color scheme of the system or the attribute
  `data-oathid-theme` changes, the components apply the theme again. The Admin API
  refuses a theme with too little contrast (WCAG 2.2 level AA). The form error of the
  admin app shows each color pair with too little contrast, with its contrast ratio and
  the minimum ratio.
- Each text comes from a label key. The English default text is in `src/i18n.ts`. The
  theme can replace the text of each key.
- The `oathid-complete` event occurs when the flow has a result. Cancel the event to
  stop the redirect.
- The attributes `logo`, `logo-dark` and `logo-alt` give a default logo. The account app
  shows the OathID lockup (an SVG file), and the reverse lockup in the dark mode. The logo of the
  theme of the tenant replaces it. The two apps have the OathID favicons. The logo files
  come from the brand folder of the owner.

## Licenses

The dependencies use only the MIT, Apache-2.0, BSD, ISC and 0BSD licenses.
`scripts/check-licenses.ts` does a check of each installed package.

One exception: axe-core uses MPL-2.0. CNCF has an exception for unmodified axe-core as a
separate component. Thus the tests inject the unchanged `axe.min.js` and call
`axe.run()` directly. Do not add wrappers such as `@axe-core/playwright`.

The workspace uses Vite 7, because Vite 8 needs lightningcss, which also uses MPL-2.0.
The license check fails if `yarn.lock` contains a resolved version of lightningcss.

Yarn adds node-gyp to each package with a `binding.gyp` file, for example fsevents. The
real node-gyp brings packages with the BlueOak-1.0.0 license. No package of the workspace
builds native code. Thus `package.json` replaces node-gyp with the stub in
`scripts/stubs/node-gyp`, and the license check fails if `yarn.lock` contains the real
node-gyp.
