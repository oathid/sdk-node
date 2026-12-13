# OathId UIs and the TypeScript flow SDK

This folder is a pnpm workspace. It contains the web parts of OathId release 1.

| Folder | Package | Contents |
|---|---|---|
| `packages/flow` | `@oathid/flow` | The TypeScript flow SDK. It starts, reads, submits and cancels flows. It does the passkey ceremonies and PKCE. It contains no UI. |
| `packages/elements` | `@oathid/elements` | Lit web components for the sign-in, registration, verification and error screens. |
| `apps/account` | `@oathid/account-app` | The standalone account app. It is static files around the web components. |
| `apps/admin` | `@oathid/admin-app` | The admin app. It is a static React app on the Admin API. |

The UIs use only the public APIs: the account app uses the Flow API, and the admin app
uses the Admin API. The contract is in `docs/reference/api-design.md`.

## Requirements

- Node.js 22 or a more recent version
- pnpm 12 (Corepack reads the version from `package.json`)
- Google Chrome or the Chromium of Playwright, for the accessibility tests

## Commands

Run these commands from the root of the repository:

```bash
pnpm -C ui install
```

```bash
pnpm -C ui build
```

```bash
pnpm -C ui test
```

The build writes the apps to `ui/apps/account/dist` and `ui/apps/admin/dist`.

`pnpm -C ui test` does these steps:

1. The unit tests of the flow SDK and of the components (Vitest).
2. A build, and then the accessibility tests of each screen and each admin page
   (Playwright and axe-core). The tests use the WCAG 2.2 level A and AA rules and the
   best practices of axe-core. They also move through each screen with the Tab key,
   and they make sure that you can see the focus indicator of each control.
3. The license check of all installed packages.

## The browser of the accessibility tests

If the Chromium of Playwright is installed, the tests use it. If not, the tests use
Google Chrome. To install the Chromium of Playwright, run this command:

```bash
pnpm -C ui exec playwright install --with-deps chromium
```

To select a browser channel, set `OATHID_BROWSER_CHANNEL`, for example to `chrome`.
To do the tests of one app only, set `OATHID_A11Y_APPS` to `account` or `admin`.

## Development servers

```bash
pnpm -C ui --filter @oathid/account-app dev
```

```bash
pnpm -C ui --filter @oathid/admin-app dev
```

The account app sends `/v1`, `/oauth2`, `/.well-known` and `/health` to
`OATHID_API_URL`. The default is `http://localhost:8000`, the Compose proxy.

## Account app

The Flow API sends the browser to these routes:

| Route | Screen |
|---|---|
| `/sign-in?flow={flow_id}` | Sign-in. The `sign_in` flow also does registration. |
| `/registration?flow={flow_id}` | Registration |
| `/verification?flow={flow_id}` | Verification of an email address or a phone number |
| `/error?code={code}&trace_id={trace_id}` | The error screen, with a next action |

- If the URL has no flow ID, the app starts a browser flow with the `client_id` and the
  `return_to` of the URL. Then it puts the new flow ID in the URL. If the URL has no
  `client_id`, the app starts no flow and shows a message, because a client ID is
  necessary for the Flow API.
- When a flow loads, the app also puts the client ID of the flow in the URL. Thus
  "Start again" can start a new flow after the flow expired.
- The build writes `index.html` also into each route folder. Thus a static server
  without a fallback to `index.html` also serves each route.
- The app must be on the same origin as the Flow API. The proxy sends the API paths to
  the server and all other paths to the app.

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

- Browser mode sends the flow cookie and the `X-OathId-CSRF` header.
- Native mode sends the `X-OathId-Flow-Token` header. Use `startNative()`: it makes the
  PKCE pair, and it returns the verifier for the token request.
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

- One generic renderer shows the nodes `input`, `button`, `passkey` and `text` of each
  step. New code is not necessary for a new flow. The renderer ignores node types that it does not
  know.
- The components render into the light DOM. Thus browser autofill and passkey autofill
  operate as on a normal page.
- The theme of the client (`GET /v1/theme`) sets CSS custom properties with the prefix
  `--oathid-`, for example `--oathid-color-primary`.
- Each text comes from a label key. The English default text is in `src/i18n.ts`. The
  theme can replace the text of each key.
- The `oathid-complete` event occurs when the flow has a result. Cancel the event to
  stop the redirect.

## Licenses

The dependencies use only the MIT, Apache-2.0, BSD, ISC and 0BSD licenses.
`scripts/check-licenses.mjs` does a check of each installed package.

One exception: axe-core uses MPL-2.0. CNCF has an exception for unmodified axe-core as a
separate component. Thus the tests inject the unchanged `axe.min.js` and call
`axe.run()` directly. Do not add wrappers such as `@axe-core/playwright`.

The workspace uses Vite 7, because Vite 8 needs lightningcss, which also uses MPL-2.0.
The license check fails if the lock file contains a resolved version of lightningcss.
