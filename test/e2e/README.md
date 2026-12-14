# End-to-end tests

These tests are the release gates of OathID release 1. They run against a stack of
the server, the UIs and the sample app. The workspace member is `@oathid/e2e`.

| Gate | Command | File | Browsers |
|---|---|---|---|
| Each UI image sends only its own API paths: `account-ui` the public paths, `admin-ui` the Admin API | `yarn workspace @oathid/e2e e2e:images` | `specs/images.spec.ts` | None. The test sends HTTP requests from Node.js. |
| Behind a trusted load balancer (`OATHID_UI_TRUSTED_PROXIES`), the server gets the address of the client in `X-Forwarded-For`. Without the variable, the server gets the TCP peer of the image. The test reads `ip_address` in the audit event of a risk decision. | `yarn workspace @oathid/e2e e2e:images` | `specs/proxies.spec.ts` | None. The test sends HTTP requests from Node.js. The project `images` runs it. The test stack of this repository is necessary. |
| The quickstart: the sample app signs in with an email code and with a passkey | `yarn workspace @oathid/e2e e2e:quickstart` | `specs/quickstart.spec.ts` | Email code: Chromium, Firefox and WebKit. Passkey: Chromium only. |
| A standard OIDC client library (openid-client) signs in | `yarn workspace @oathid/e2e e2e:oidc` | `specs/oidc-client.spec.ts` | Chromium. The page does only the email code sign-in, and the quickstart gate does that sign-in in each browser. The OIDC client library runs in Node.js. |
| axe-core finds no WCAG 2.2 AA violation on each screen of the account app | `yarn workspace @oathid/e2e e2e:a11y` | `specs/a11y.spec.ts` | Chromium, Firefox and WebKit |
| The traceparent of the account app gets to the server log, and the log has no email address | `yarn workspace @oathid/e2e e2e:trace` | `specs/trace.spec.ts` | Chromium, Firefox and WebKit |
| A third-party client gets a code after the consent, and `access_denied` after a denied consent. It runs only with `OATHID_E2E_PREVIEW2` | `yarn workspace @oathid/e2e e2e:consent` | `specs/consent.spec.ts` | Chromium, Firefox and WebKit |
| A person recovers the account with an email code, adds a passkey and signs in with it. The test runs only on the Preview 2 server: set `OATHID_E2E_PREVIEW2=1`. | `yarn workspace @oathid/e2e e2e:recovery` | `specs/recovery.spec.ts` | Chromium only. The test adds a passkey after the recovery and signs in with it. |
| Second factors: TOTP with a software generator, a recovery code, and a step-up from `urn:oathid:aal1` to `urn:oathid:aal2`. The Preview 2 server is necessary for the flow tests of this gate. Set `OATHID_E2E_PREVIEW2=1`. | `yarn workspace @oathid/e2e e2e:mfa` | `specs/mfa.spec.ts` | Chromium only. The step-up uses a passkey. The TOTP and recovery-code tests use one test person in one stack. |
| The account page: profile, passkeys, consents, sessions and the deletion of the account. A revoke ends the session, and the deletion removes the identity. It runs only with `OATHID_E2E_PREVIEW2=1`. | `yarn workspace @oathid/e2e e2e:account` | `specs/account.spec.ts` | Chromium, Firefox and WebKit. The passkey test runs in Chromium only. |
| An end session request without `id_token_hint` shows the logout screen. The confirmation with the keyboard ends the session, and "Cancel" keeps it. The test runs only on the Preview 2 server: set `OATHID_E2E_PREVIEW2=1`. | `yarn workspace @oathid/e2e e2e:logout` | `specs/logout.spec.ts` | Chromium, Firefox and WebKit |
| The Admin API refuses a theme with too little contrast. The account app applies the dark colors of a theme in the dark mode, and the admin app follows the dark mode. The test runs only on the Preview 2 server: set `OATHID_E2E_PREVIEW2=1`. | `yarn workspace @oathid/e2e e2e:theme` | `specs/theme.spec.ts` | Chromium, Firefox and WebKit |
| The attack simulator: email code guesses, refresh token reuse, many identifiers from one IP address | `yarn workspace @oathid/e2e e2e:attacks` | `specs/attacks.spec.ts` | Chromium. The attacks send their requests from Node.js. The page does only the email code sign-in. |
| The load test of the flow steps writes the p95 baseline | `yarn workspace @oathid/e2e load` | `load/run.ts` | None |

`yarn workspace @oathid/e2e e2e` runs the twelve Playwright gates in Chromium, in this
sequence. The attack simulator runs last, because its last attack blocks the IP address
of the test computer for some minutes.

## Browsers

The gates that use the browser engine run in Chromium, Firefox and WebKit (record 0023).
A failure in one browser stops the release. Each gate in each browser is one Playwright
project:

| Browser | Projects | Command |
|---|---|---|
| Chromium | `images`, `quickstart`, `oidc-client`, `a11y`, `trace`, `consent`, `recovery`, `mfa`, `account`, `logout`, `theme`, `attacks` | `yarn workspace @oathid/e2e e2e` |
| Firefox | `quickstart-firefox`, `a11y-firefox`, `trace-firefox`, `consent-firefox`, `account-firefox`, `logout-firefox`, `theme-firefox` | `yarn workspace @oathid/e2e e2e:firefox` |
| WebKit | `quickstart-webkit`, `a11y-webkit`, `trace-webkit`, `consent-webkit`, `account-webkit`, `logout-webkit`, `theme-webkit` | `yarn workspace @oathid/e2e e2e:webkit` |

To run one gate in one browser, give its project:

```bash
yarn workspace @oathid/e2e playwright test --project=a11y-webkit
```

`OATHID_BROWSERS` selects the browsers, for example `chromium webkit`. The default is
the three browsers. The configuration has no projects for the other browsers. Thus put
`chromium` in the list for the script `e2e`, `firefox` for `e2e:firefox`, and `webkit` for
`e2e:webkit`. CI sets the
same variable in `.github/workflows/ci.yml`. Keep `chromium` in the list of CI, because
the passkey test and the attack simulator run in Chromium only.

The risk engine counts the flow submits of the IP address of the test computer in all
browsers. Thus run the gates in Firefox and WebKit on a new stack, not after the attack
simulator. CI runs the Chromium gates first. Then it starts a new stack with empty
volumes, and runs the gates in Firefox and WebKit. Each browser uses its own test
persons, for example `person-a-firefox`.

### Passkey tests run in Chromium only

Only Chromium has a virtual WebAuthn authenticator. Thus the passkey tests run in
Chromium only. Obey these rules:

- Each test with a WebAuthn ceremony calls `addVirtualAuthenticator()` from
  `support/webauthn.ts` first. That function skips the test in Firefox and WebKit, and
  the skip text gives the cause.
- Do not open a CDP session in a spec file.
- The WebKit of Playwright on Linux has no WebAuthn API. The account app then shows no
  passkey button, and the passkey offer after the email code has only its skip button.
  `answerPasskeyOffer()` in `support/account-ui.ts` finds the offer by that button.
- Do not skip a test in Firefox or WebKit for a different cause without a comment that
  gives the cause.

## Prerequisites

- Node.js 26 or a newer version, and Docker with Compose
- Go, for the load test only. The load test runs vegeta with `go run` if vegeta is
  not installed.

## Start a stack

Use one of these two stacks:

- **The test stack of this repository.** It uses the published server image
  `ghcr.io/oathid/oathid`. CI uses this stack. Log in to `ghcr.io` first.

  ```bash
  docker compose -f deploy/compose.yaml up --build --detach --wait
  ```

- **The stack of the quickstart.** It builds the server from the repository
  `oathid/oathid`. Clone that repository next to this repository, and start the stack
  there:

  ```bash
  docker compose -f deploy/compose.yaml up --build --detach --wait
  ```

## Run the gates

1. Install the workspace and the three browsers:

   ```bash
   yarn install
   ```

   ```bash
   yarn playwright install chromium firefox webkit
   ```

2. Run the gates in Chromium:

   ```bash
   yarn workspace @oathid/e2e e2e
   ```

3. Start a new stack with empty volumes:

   ```bash
   docker compose -f deploy/compose.yaml down --volumes
   ```

   ```bash
   docker compose -f deploy/compose.yaml up --build --detach --wait
   ```

4. Run the gates in Firefox and in WebKit:

   ```bash
   yarn workspace @oathid/e2e e2e:firefox
   ```

   ```bash
   yarn workspace @oathid/e2e e2e:webkit
   ```

5. If a test does not pass, open the report:

   ```bash
   yarn workspace @oathid/e2e playwright show-report
   ```

To run the tests again immediately after the attack simulator, restart the server:

```bash
docker compose -f deploy/compose.yaml restart oathid
```

## Load test

The load test sends the requests of each flow step at a constant rate with
[vegeta](https://github.com/tsenart/vegeta). It records the 95th percentile (p95) of
the latency of each step in `baseline.json`, for each environment. The script sets a
risk policy with very high thresholds (`load/risk-policy-load.json`), and restores the
original policy after the run.

```bash
docker compose -f deploy/compose.yaml restart oathid
```

```bash
LOAD_RISK_POLICY_FILE=load/risk-policy-load.json yarn workspace @oathid/e2e load
```

| Mode | Function |
|---|---|
| `--mode=auto` (default) | Compares with the baseline of this environment. If there is no baseline for this environment, it records one. |
| `--mode=record` | Writes the result to `baseline.json` |
| `--mode=check` | Stops with an error if the p95 of a step is more than the baseline plus `LOAD_TOLERANCE` (default 25 %) |

Set `LOAD_ENV` to the name of the environment. CI uses `ci-ubuntu-24.04`. Compare
results only from the same environment.

## Environment variables

The default values agree with the two stacks.

| Variable | Default |
|---|---|
| `OATHID_ISSUER` | `http://localhost:8000` |
| `OATHID_ADMIN_URL` | `http://localhost:8001` |
| `OATHID_BEHIND_LB_URL` | `http://localhost:8002`: the service `account-ui-behind-lb` of the test stack, an `account-ui` with `OATHID_UI_TRUSTED_PROXIES` |
| `OATHID_RUNNER_ADDRESS` | `172.30.57.1`: the address of the test computer for the UI containers, the gateway of the network of the test stack. `deploy/compose.yaml` also reads this variable. If you change it, set it for `docker compose up` too. |
| `OATHID_SAMPLE_URL` | `http://localhost:3001` |
| `OATHID_MAILPIT_URL` | `http://localhost:8025` |
| `OATHID_DEV_ADMIN_KEY` | `oak_dev_local_only_0000000000000000` |
| `OATHID_CLIENT_ID` | `cli_sample` |
| `OATHID_REDIRECT_URI` | `http://localhost:3001/callback` |
| `OATHID_COMPOSE_FILE` | `deploy/compose.yaml` of this repository. The trace gate reads the server log through it. |
| `OATHID_E2E_PREVIEW2` | Not set: the flow tests of `specs/consent.spec.ts`, `specs/recovery.spec.ts` and `specs/mfa.spec.ts` do not run. `1`: they run. Set it for a server with the features of Preview 2. |
| `OATHID_BROWSER_CHANNEL` | Not set: the Chromium of Playwright. `chrome`: Google Chrome. It has no effect on Firefox and WebKit. |
| `OATHID_BROWSERS` | `chromium firefox webkit`: the browsers of the gates |
| `OATHID_E2E_OUTPUT` | Not set. A name, for example `firefox`, puts the results and the report of the run in `test-results/<name>` and `playwright-report/<name>`. |

## Change the tests after a UI change

All selectors of the account app are in `support/account-ui.ts`. The selectors use the
accessible names of the elements: the node labels of the Flow API. If a label changes,
change it in that file only. The expected actions and cause codes of the risk engine
are in `support/risk.ts`.
