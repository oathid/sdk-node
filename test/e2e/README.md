# End-to-end tests

These tests are the release gates of OathID release 1. They run against a stack of
the server, the UIs and the sample app. The workspace member is `@oathid/e2e`.

| Gate | Command | File | Browsers |
|---|---|---|---|
| Each UI image sends only its own API paths: `account-ui` the public paths, `admin-ui` the Admin API | `yarn workspace @oathid/e2e e2e:images` | `specs/images.spec.ts` | None. The test sends HTTP requests from Node.js. |
| Behind a trusted load balancer (`OATHID_UI_TRUSTED_PROXIES`), the server gets the address of the client in `X-Forwarded-For`. Without the variable, the server gets the TCP peer of the image. The test reads `ip_address` in the audit event of a risk decision. | `yarn workspace @oathid/e2e e2e:images` | `specs/proxies.spec.ts` | None. The test sends HTTP requests from Node.js. The project `images` runs it. The test stack of this repository is necessary. |
| The quickstart: the sample app signs in with an email code and with a passkey | `yarn workspace @oathid/e2e e2e:quickstart` | `specs/quickstart.spec.ts` | Email code: Chromium, Firefox and WebKit. Passkey: Chromium only. |
| A person opens the link of a connection on the sign-in screen with the keyboard only. The server sends the browser to the authorization endpoint of the provider with the callback URL, `state` and PKCE. The axe-core check finds no violation on the screen with the link. The test makes an OAuth 2 connection to a provider in the reserved domain `example`, and removes it at the end. It skips if the server has no connections. | `yarn workspace @oathid/e2e e2e:quickstart` | `specs/connections.spec.ts` | Chromium, Firefox and WebKit. The project `quickstart` runs it. |
| A person signs in to the sample app through an OIDC connection with the keyboard only. A second tenant of the same oathid (`e2e-upstream`) is the provider. The redirect nodes are one group, and the link has the name of the connection. The test does the sign-in at the provider through its Flow API, with the cookies of the browser. The sample app then shows the email address of the person. The stack runs oathid in the dev role, and publishes its public listener at `OATHID_UPSTREAM_URL`. The test skips if the server has no connections, or if the runner cannot get to that listener. | `yarn workspace @oathid/e2e e2e:quickstart` | `specs/connections.spec.ts` | Chromium, Firefox and WebKit. The project `quickstart` runs it. |
| A step-up through an OIDC connection. A person signs in to the sample app through the connection to the upstream tenant `e2e-upstream`. Then the authorization request of the sample app has `max_age=0`, and the step-up screen shows the link of the connection in the step `step_up`. The person confirms through the provider with the keyboard only. The start URL sends `max_age=0` to the provider, and the provider confirms the person with its own step-up. The sample app then gets an ID token with the same subject and a new `auth_time`. The axe-core check finds no violation on the step-up screen with the link. The test skips if the server does not have one of these features: the connections, the step-up and the step-up through a connection. It also skips if the runner cannot get to the listener at `OATHID_UPSTREAM_URL`. | `yarn workspace @oathid/e2e e2e:quickstart` | `specs/connections.spec.ts` | Chromium, Firefox and WebKit. The project `quickstart` runs it. |
| A standard OIDC client library (openid-client) signs in | `yarn workspace @oathid/e2e e2e:oidc` | `specs/oidc-client.spec.ts` | Chromium. The page does only the email code sign-in, and the quickstart gate does that sign-in in each browser. The OIDC client library runs in Node.js. |
| axe-core finds no WCAG 2.2 AA violation on each screen of the account app | `yarn workspace @oathid/e2e e2e:a11y` | `specs/a11y.spec.ts` | Chromium, Firefox and WebKit |
| The traceparent of the account app gets to the server log, and the log has no email address | `yarn workspace @oathid/e2e e2e:trace` | `specs/trace.spec.ts` | Chromium, Firefox and WebKit |
| A third-party client gets a code after the consent, and `access_denied` after a denied consent. It skips if the server has no consent step. | `yarn workspace @oathid/e2e e2e:consent` | `specs/consent.spec.ts` | Chromium, Firefox and WebKit |
| A person recovers the account with an email code, adds a passkey and signs in with it. It skips if the server has no recovery flow. | `yarn workspace @oathid/e2e e2e:recovery` | `specs/recovery.spec.ts` | Chromium only. The test adds a passkey after the recovery and signs in with it. |
| Second factors: TOTP with a software generator, a recovery code, and a step-up from `urn:oathid:aal1` to `urn:oathid:aal2`. The flow tests skip if the server has no `settings` flow or no step-up. | `yarn workspace @oathid/e2e e2e:mfa` | `specs/mfa.spec.ts` | Chromium only. The step-up uses a passkey. The TOTP and recovery-code tests use one test person in one stack. |
| The account page: profile, passkeys, consents, sessions, known devices and the deletion of the account. A revoke ends the session. A revoke of a known device stops its device cookie, and its session stays. The deletion removes the identity. A test skips if the server does not have its feature. | `yarn workspace @oathid/e2e e2e:account` | `specs/account.spec.ts` | Chromium, Firefox and WebKit. The passkey test runs in Chromium only. |
| A person links an account of a test provider on the account page and removes the link, with the keyboard only. The account page then shows the result in the section of the linked accounts. The test provider is the upstream tenant `e2e-upstream` of the connections gate (`support/upstream.ts`). The axe-core check finds no violation on the account page with the linked accounts. The test removes the connection at the end. It skips if the server has no connections or no link of a connection, or if the runner cannot get to the listener at `OATHID_UPSTREAM_URL`. | `yarn workspace @oathid/e2e e2e:account` | `specs/linked-accounts.spec.ts` | Chromium, Firefox and WebKit. The project `account` runs it. |
| An end session request without `id_token_hint` shows the logout screen. The confirmation with the keyboard ends the session, and "Cancel" keeps it. It skips if the server has no logout flow. | `yarn workspace @oathid/e2e e2e:logout` | `specs/logout.spec.ts` | Chromium, Firefox and WebKit |
| The Admin API refuses a theme with too little contrast. The account app applies the dark colors of a theme in the dark mode, and the admin app follows the dark mode. The two tests of the dark colors skip if the server has no dark colors. | `yarn workspace @oathid/e2e e2e:theme` | `specs/theme.spec.ts` | Chromium, Firefox and WebKit |
| The admin app shows only the actions of the role of the API key. The test makes a key for each role with the key of the stack, signs in with each key, and revokes the keys at the end. The app sends no request that the Admin API refuses with 403. Each role lists the tenants of its key, and the tenant page has no action to change or delete the tenant. A support agent signs in with the keyboard only, and opens the overview of the tenant and then its identities. It skips if the server has no `GET /admin/v1/me`. The tests of a support agent skip if the server does not give a summary of the tenants to that role. | `yarn workspace @oathid/e2e e2e:admin` | `specs/admin-roles.spec.ts` | Chromium, Firefox and WebKit |
| A support agent reads only a summary of the tenants of its API key. The test makes two tenants and a `support_agent` key with only the first tenant. A person signs in with that key with the keyboard only. The list shows the first tenant and not the second tenant. The overview of the first tenant shows only the fields of a `TenantSummary`, with no action to change or delete the tenant. The page of the second tenant shows "Page not found", and the app sends no request for that tenant. The Admin API gives the summary without `settings` and without an `ETag` header, and `404 not_found` for the second tenant. The axe-core check finds no violation on the list and on the overview. The test revokes the key and deletes the two tenants at the end. It skips if the server has no `GET /admin/v1/me`, or if it does not give a summary of the tenants to that role. | `yarn workspace @oathid/e2e e2e:admin` | `specs/admin-support-agent.spec.ts` | Chromium, Firefox and WebKit |
| A person makes a client with the method `client_secret_post` in the admin app with the keyboard only. The axe-core check finds no violation on the form and on the new client. The page shows the client secret one time, and the Admin API keeps the method. Then the client gets tokens with `client_id` and `client_secret` in the form body, and PKCE (S256). The secret in the HTTP Basic header gets `invalid_client`, and a request with two methods gets `invalid_request`. The test deletes the client at the end. It skips if the discovery document does not list `client_secret_post`. | `yarn workspace @oathid/e2e e2e:admin` | `specs/admin-clients.spec.ts` | Chromium, Firefox and WebKit |
| An API key of a role that is not `owner` gets access to all tenants with `tenant_ids` = `["*"]`. The test makes two tenants. A person makes a `tenant_admin` key with "All tenants" in the admin app, with the keyboard only. The new key and the list of the keys show "All tenants", and the Admin API and `GET /admin/v1/me` give `["*"]`. A person signs in with the new key with the keyboard only. The start page lists the two tenants and the dev tenant, and the person opens a tenant and its clients. A second test shows that the Admin API refuses a key without tenants (`required` at `/tenant_ids`), and `"*"` with a tenant ID or for an owner key (`not_permitted`). The test revokes the keys and deletes the two tenants at the end. It skips if the server has no `GET /admin/v1/me`, or if it does not have the value `["*"]`. | `yarn workspace @oathid/e2e e2e:admin` | `specs/admin-all-tenants.spec.ts` | Chromium, Firefox and WebKit |
| A person creates, updates and deletes a connection with the keyboard only, and the page never shows the client secret. A person uploads an NDJSON file with the keyboard only, and the job page shows the result and the lines with an error. The tests use a tenant of their own, and delete it at the end. Each test skips if the server does not have its feature. | `yarn workspace @oathid/e2e e2e:admin` | `specs/admin-connections.spec.ts` | Chromium, Firefox and WebKit |
| A person starts an import from the directory with the keyboard only. The page shows the `409` response of a tenant without a directory module, and the `503` response of a directory server that gives no response. The test stack has no directory server, thus no job starts. A person changes the hook `migrate_credential` to the directory module and back to an HTTPS endpoint with the keyboard only. The Admin API then shows each form of the hook, and never the signing secret. The tests use a tenant of their own, and delete it at the end. Each test skips if the server has no module `directory.ldap`. | `yarn workspace @oathid/e2e e2e:admin` | `specs/admin-directory.spec.ts` | Chromium, Firefox and WebKit |
| The admin pages of the configuration resources, the keys, the modules and the secrets. Each test skips if the server does not have its feature. | `yarn workspace @oathid/e2e e2e:admin` | `specs/admin-*.spec.ts` | Chromium, Firefox and WebKit |
| Passwords: a person registers with a password and signs out on the logout screen. Then the person signs in to the sample app with the password, with the keyboard only. The test adds the method `password` to the flow definitions `sign_in` and `registration`, and restores them at the end. The server accepts the method `sms_code` only with a phone identifier trait in the identity schema. Thus the SMS test makes such a schema for the flow definition `sign_in`, and restores `sign_in` and the tenant at the end. The Admin API cannot delete a schema, thus the new schema of each test stays in the dev tenant. The identifier field takes a phone number, and a phone number of a region that is not in `sms_countries` gets an error. The test stack has no SMS receiver and no SMS module, thus the test sends no SMS. Magic links: a person asks for a sign-in link on one device, and continues the sign-in on a second device with the keyboard only. A reload of the link page loses the token, and "Sign in" then starts a new sign-in for the client of the preview. The person opens the link again, and the token stays valid. When the person opens the link again after the sign-in, the sign-in page shows the error. No log has the token. The test adds the method `magic_link` to the flow definition `sign_in`, and restores it at the end. Each test skips if the server does not have its feature. The test of the access log of `account-ui` runs on each server. | `yarn workspace @oathid/e2e e2e:methods` | `specs/password.spec.ts`, `specs/sms.spec.ts`, `specs/magic-link.spec.ts` | Chromium, Firefox and WebKit |
| The attack simulator: email code guesses, refresh token reuse, many identifiers from one IP address | `yarn workspace @oathid/e2e e2e:attacks` | `specs/attacks.spec.ts` | Chromium. The attacks send their requests from Node.js. The page does only the email code sign-in. |
| The load test of the flow steps writes the p95 baseline | `yarn workspace @oathid/e2e load` | `load/run.ts` | None |

`yarn workspace @oathid/e2e e2e` runs the fourteen Playwright gates in Chromium, in this
sequence. The attack simulator runs last, because its last attack blocks the IP address
of the test computer for some minutes.

## Server features of Preview 2

Some gates use a server feature of Preview 2. Before such a gate, a probe in
`support/capabilities.ts` asks the server of the stack for the feature. Without the
feature, the gate skips, and the skip text gives the feature and the response of the
server. Thus a gate starts to run when the server image of the stack gets its feature.
In CI, this occurs in the pull request that moves the server version (read
"Server version of the test stack"). The probes do not submit an identifier and do not send a code. Thus they do not change
the counts of the risk rules.

| Feature | Probe: the server has the feature if | Gates |
|---|---|---|
| Recovery flow | `POST /v1/flows` with the type `recovery` gives `201` | `recovery` |
| `settings` flow | `POST /v1/flows` with the type `settings` and without a session gives `401` | `mfa`, `account` |
| Session endpoints | `GET /v1/sessions` without a session gives `401` | `account` (sessions) |
| Known devices | `GET /v1/devices` without a session gives `401`, not `404` | `account` (devices) |
| Account deletion | `GET /v1/session/export` without a session gives `401` | `account` (deletion) |
| Step-up | `acr_values_supported` of the discovery document contains `urn:oathid:aal2` | `mfa` |
| Consent | The Admin API makes a client without the first-party flag. Release 0.1 refuses it with `consent_not_supported`. | `consent`, `account` (consents) |
| Logout flow | The end session endpoint without `id_token_hint` sends the browser to `/logout?flow=` | `logout` |
| Dark colors | The theme schema of the Admin API has `tokens_dark`: an incorrect value gets an error at `/tokens_dark` | `theme` (dark colors) |
| The credential of the request (Preview 3) | `GET /admin/v1/me` with the key of the stack gives `200` with a `role`. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (roles) |
| Connections (Preview 3) | `GET /admin/v1/tenants/{tenant_id}/connections` gives `200` with a list. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `quickstart` (connections), `admin` (connections) |
| Passwords (Preview 3) | A flow definition with the method `password` gets no `invalid_enum` error at `/methods/0`. The probe sends no `enabled`, thus the definition does not change. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `methods` (passwords) |
| SMS codes (Preview 3) | A flow definition with the method `sms_code` gets no `invalid_enum` error at `/methods/0`, as for the passwords | `methods` (SMS codes) |
| Identity import (Preview 3) | `GET /admin/v1/tenants/{tenant_id}/identity-imports` gives `200` with a list. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (identity imports) |
| The module catalog (Preview 3) | `GET /admin/v1/modules` gives `200` with a list. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (modules) |
| Tenant secrets (Preview 3) | `GET /admin/v1/tenants/{tenant_id}/secrets` gives `200` with a list. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (secrets) |
| Module configuration (Preview 3) | The read of the dev tenant gives the object `settings.module_config`. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (modules) |
| Tenant warnings (Preview 3) | The read of the dev tenant gives the list `warnings`. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (warnings) |
| The link of a connection (Preview 3) | A session is necessary for the probe, thus the test calls it after the sign-in. The step `settings` of the account page has the redirect node `link_connection` of the connection of the test. The probe reads the flow of the page, and starts no flow. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `account` (linked accounts) |
| The step-up through a connection (Preview 3) | A session is necessary for the probe. Thus the test calls it on the step-up screen, after the sign-in through the connection. The step `step_up` of the page has the redirect node `connection` of the connection in the group `connection`. The probe reads the flow of the page, and starts no flow. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `quickstart` (connections) |
| Magic links (Preview 3) | `POST /v1/links` with an unknown token gives `410` with the problem `flow_expired`. The probe uses no token and changes no data. | `methods` (magic links) |
| The directory module (Preview 3) | `GET /admin/v1/modules` lists the permitted module `directory.ldap` in the slot `directory`. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (directory) |
| The tenant summary of the role `support_agent` (Preview 3) | A key of that role with a tenant is necessary for the probe, thus the test calls it after it makes the key. `GET /admin/v1/tenants` with that key gives `200` with a `TenantSummary` for each tenant: no member `settings`. An earlier server gives `403` or a full `Tenant`. The probe changes no data. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (roles, support agent) |
| The method `client_secret_post` (Preview 3) | `token_endpoint_auth_methods_supported` of the discovery document contains `client_secret_post`. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (clients) |
| The value `["*"]` for all tenants of an API key (Preview 3) | `POST /admin/v1/api-keys` with the role `auditor`, without a name and without `tenant_ids`, gives `400` with the code `required` at `/tenant_ids` and an error at `/name`. An earlier server gives no error at `/tenant_ids`. No server makes a key without a name. `OATHID_E2E_PREVIEW2` does not apply to this probe. | `admin` (all tenants, keys) |
| The client of a link preview (Preview 3) | A token is necessary for the probe. The preview response of the link page in the magic link test has `client_id`. The probe sends no request. Without the feature, only the reload steps skip, and the skip text is an annotation of the test. | `methods` (magic links) |

Set `OATHID_E2E_PREVIEW2=1` for a server that must have all features, for example the
server of a Preview 2 release. Then a gate does not pass if the server does not have its
feature.

## Browsers

The gates that use the browser engine run in Chromium, Firefox and WebKit (record 0023).
A failure in one browser stops the release. Each gate in each browser is one Playwright
project:

| Browser | Projects | Command |
|---|---|---|
| Chromium | `images`, `quickstart`, `oidc-client`, `a11y`, `trace`, `consent`, `recovery`, `mfa`, `account`, `logout`, `theme`, `admin`, `methods`, `attacks` | `yarn workspace @oathid/e2e e2e` |
| Firefox | `quickstart-firefox`, `a11y-firefox`, `trace-firefox`, `consent-firefox`, `account-firefox`, `logout-firefox`, `theme-firefox`, `admin-firefox`, `methods-firefox` | `yarn workspace @oathid/e2e e2e:firefox` |
| WebKit | `quickstart-webkit`, `a11y-webkit`, `trace-webkit`, `consent-webkit`, `account-webkit`, `logout-webkit`, `theme-webkit`, `admin-webkit`, `methods-webkit` | `yarn workspace @oathid/e2e e2e:webkit` |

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

- **The test stack of this repository.** It uses one exact release of the published
  server image `ghcr.io/oathid/oathid` (read "Server version of the test stack"). CI
  uses this stack. The image is public, thus a docker login is not necessary.

  ```bash
  docker compose -f deploy/compose.yaml up --build --detach --wait
  ```

  The server does not start on a database of a different release. The volume
  `postgres-data` keeps the database of the stack. After a change of the server
  version, remove the volumes of the stack before the next start.

  Caution: This command removes the database of the local test stack. The data
  does not come back.

  ```bash
  docker compose -f deploy/compose.yaml down --volumes
  ```

- **The stack of the quickstart.** It builds the server from the repository
  `oathid/oathid`. Clone that repository next to this repository, and start the stack
  there:

  ```bash
  docker compose -f deploy/compose.yaml up --build --detach --wait
  ```

## Server version of the test stack

`deploy/compose.yaml` uses one exact release of the server image: a version tag and the
digest of the image. One line has the version: the `image` of `x-oathid-image`. The
services `migrate` and `oathid` use that line.

CI never uses the tag `latest`. `.github/scripts/server-image.sh` examines the images
in the e2e job and in the load job. It stops the job if an image of the stack uses
`latest`. It also stops the job if the server image does not have an exact version and
a digest.

The version moves in a pull request:

1. `oathid/oathid` publishes a new server release.
2. Dependabot examines the server releases one time each day. For a new release, it
   opens a pull request `build(deps): bump oathid/oathid ...`. The pull request
   changes the tag and the digest together.
3. CI runs all the gates against the new release in that pull request. If a gate does
   not pass, only that pull request stops. The branch `main` does not change.
4. Repair the gate before you merge the pull request.

To move the version without Dependabot, change the tag and the digest of that line
together. This command gives the digest of a release:

```bash
docker buildx imagetools inspect ghcr.io/oathid/oathid:0.25.0 --format '{{.Manifest.Digest}}'
```

To run the gates against a different server image, set `OATHID_SERVER_IMAGE` for each
`docker compose up` of the test stack. The value is a full image reference, for example
an earlier release or a local build of `oathid/oathid`:

```bash
OATHID_SERVER_IMAGE=ghcr.io/oathid/oathid:0.24.1 docker compose -f deploy/compose.yaml up --build --detach --wait
```

A gate of a server feature skips if the image does not have the feature (read "Server
features of Preview 2").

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

| Step | Request |
|---|---|
| `start_flow` | `POST /v1/flows`: start a `sign_in` flow |
| `read_flow` | `GET /v1/flows/{id}` |
| `submit_identifier` | The `identifier` step of the `sign_in` flow, with a new address for each request |
| `recovery_identifier` | The `identifier` step of the `recovery` flow, with a verified address. Each request sends an email code. |
| `recovery_code` | The `code` step of the `recovery` flow, with the code from Mailpit |
| `settings_start` | `POST /v1/flows`: start a `settings` flow with a session |
| `settings_save_profile` | The `settings` step: the action `save_profile` with `traits.name` |
| `settings_done` | The `settings` step: the action `done` |

The script makes the persons of the `recovery` and `settings` steps with the Admin API,
and reads their email codes in Mailpit (`OATHID_MAILPIT_URL`). If the server does not
have the `recovery` or the `settings` flow, the script skips the steps of that flow.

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

The check compares only the steps that the baseline of the environment has. A new step
gets its value at the next record. Each mode stops with an error if less than 99 % of
the requests of a step are successful.

Set `LOAD_ENV` to the name of the environment. CI uses `ci-ubuntu-24.04`. Compare
results only from the same environment.

## Environment variables

The default values agree with the two stacks.

| Variable | Default |
|---|---|
| `OATHID_ISSUER` | `http://localhost:8000` |
| `OATHID_ADMIN_URL` | `http://localhost:8001` |
| `OATHID_BEHIND_LB_URL` | `http://localhost:8002`: the service `account-ui-behind-lb` of the test stack, an `account-ui` with `OATHID_UI_TRUSTED_PROXIES` |
| `OATHID_UPSTREAM_URL` | `http://localhost:8080`: the published public listener of `oathid`. The issuer of the upstream tenant of the connections gate has this base, and oathid gets to it at the same URL. |
| `OATHID_RUNNER_ADDRESS` | `172.30.57.1`: the address of the test computer for the UI containers, the gateway of the network of the test stack. `deploy/compose.yaml` also reads this variable. If you change it, set it for `docker compose up` too. |
| `OATHID_SERVER_IMAGE` | The exact release of `x-oathid-image` in `deploy/compose.yaml`. Only `deploy/compose.yaml` reads this variable, thus set it for `docker compose up`. Read "Server version of the test stack". |
| `OATHID_SAMPLE_URL` | `http://localhost:3001` |
| `OATHID_MAILPIT_URL` | `http://localhost:8025` |
| `OATHID_DEV_ADMIN_KEY` | `oak_dev_local_only_0000000000000000` |
| `OATHID_CLIENT_ID` | `cli_sample` |
| `OATHID_REDIRECT_URI` | `http://localhost:3001/callback` |
| `OATHID_COMPOSE_FILE` | `deploy/compose.yaml` of this repository. The trace gate reads the server log through it. |
| `OATHID_E2E_PREVIEW2` | Not set: a gate of a Preview 2 server feature runs if the server has the feature, and skips if not. `1`: each of these gates runs, and it does not pass if the server does not have the feature. `0`: each of these gates skips. Read "Server features of Preview 2". |
| `OATHID_BROWSER_CHANNEL` | Not set: the Chromium of Playwright. `chrome`: Google Chrome. It has no effect on Firefox and WebKit. |
| `OATHID_BROWSERS` | `chromium firefox webkit`: the browsers of the gates |
| `OATHID_E2E_OUTPUT` | Not set. A name, for example `firefox`, puts the results and the report of the run in `test-results/<name>` and `playwright-report/<name>`. |

## Change the tests after a UI change

All selectors of the account app are in `support/account-ui.ts`. The selectors use the
accessible names of the elements: the node labels of the Flow API. If a label changes,
change it in that file only. The expected actions and cause codes of the risk engine
are in `support/risk.ts`.
