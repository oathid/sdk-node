# End-to-end tests

These tests are the release gates of OathID release 1. They run against a stack of
the server, the UIs and the sample app. The workspace member is `@oathid/e2e`.

| Gate | Command | File |
|---|---|---|
| Each UI image sends only its own API paths: `account-ui` the public paths, `admin-ui` the Admin API | `yarn workspace @oathid/e2e e2e:images` | `specs/images.spec.ts` |
| The quickstart: the sample app signs in with an email code and with a passkey | `yarn workspace @oathid/e2e e2e:quickstart` | `specs/quickstart.spec.ts` |
| A standard OIDC client library (openid-client) signs in | `yarn workspace @oathid/e2e e2e:oidc` | `specs/oidc-client.spec.ts` |
| axe-core finds no WCAG 2.2 AA violation on each screen of the account app | `yarn workspace @oathid/e2e e2e:a11y` | `specs/a11y.spec.ts` |
| The traceparent of the account app gets to the server log, and the log has no email address | `yarn workspace @oathid/e2e e2e:trace` | `specs/trace.spec.ts` |
| A third-party client gets a code after the consent, and `access_denied` after a denied consent. It runs only with `OATHID_E2E_PREVIEW2` | `yarn workspace @oathid/e2e e2e:consent` | `specs/consent.spec.ts` |
| A person recovers the account with an email code, adds a passkey and signs in with it. The test runs only on the Preview 2 server: set `OATHID_E2E_PREVIEW2=1`. | `yarn workspace @oathid/e2e e2e:recovery` | `specs/recovery.spec.ts` |
| Second factors: TOTP with a software generator, a recovery code, and a step-up from `urn:oathid:aal1` to `urn:oathid:aal2`. The Preview 2 server is necessary for the flow tests of this gate. Set `OATHID_E2E_PREVIEW2=1`. | `yarn workspace @oathid/e2e e2e:mfa` | `specs/mfa.spec.ts` |
| The attack simulator: email code guesses, refresh token reuse, many identifiers from one IP address | `yarn workspace @oathid/e2e e2e:attacks` | `specs/attacks.spec.ts` |
| The load test of the flow steps writes the p95 baseline | `yarn workspace @oathid/e2e load` | `load/run.ts` |

`yarn workspace @oathid/e2e e2e` runs the nine Playwright gates in this sequence. The
attack simulator runs last, because its last attack blocks the IP address of the test
computer for some minutes.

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

1. Install the workspace and Chromium:

   ```bash
   yarn install
   ```

   ```bash
   yarn playwright install chromium
   ```

2. Run all gates:

   ```bash
   yarn workspace @oathid/e2e e2e
   ```

3. If a test does not pass, open the report:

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
| `OATHID_SAMPLE_URL` | `http://localhost:3001` |
| `OATHID_MAILPIT_URL` | `http://localhost:8025` |
| `OATHID_DEV_ADMIN_KEY` | `oak_dev_local_only_0000000000000000` |
| `OATHID_CLIENT_ID` | `cli_sample` |
| `OATHID_REDIRECT_URI` | `http://localhost:3001/callback` |
| `OATHID_COMPOSE_FILE` | `deploy/compose.yaml` of this repository. The trace gate reads the server log through it. |
| `OATHID_E2E_PREVIEW2` | Not set: the flow tests of `specs/consent.spec.ts`, `specs/recovery.spec.ts` and `specs/mfa.spec.ts` do not run. `1`: they run. Set it for a server with the features of Preview 2. |
| `OATHID_BROWSER_CHANNEL` | Not set: the Chromium of Playwright. `chrome`: Google Chrome. |

## Change the tests after a UI change

All selectors of the account app are in `support/account-ui.ts`. The selectors use the
accessible names of the elements: the node labels of the Flow API. If a label changes,
change it in that file only. The expected actions and cause codes of the risk engine
are in `support/risk.ts`.
