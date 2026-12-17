# Sample web app

This app signs in to OathID with [oidc-client-ts](https://github.com/authts/oidc-client-ts):
the authorization code flow with PKCE. It shows the claims of the ID token, and calls
the userinfo endpoint. It uses only the standard OpenID Connect endpoints.

Each release of this repository pushes the image of this app,
`ghcr.io/oathid/sample-web`. The quickstart of the repository `oathid/oathid` starts the
image on <http://localhost:3001>: the release asset `compose.yaml` of each server release
pins it. Read the quickstart in that repository (`docs/how-to/quickstart.md`). The
development stack of that repository (`deploy/compose.yaml`) builds the image from this
folder.

## Run the app without Docker

1. In the `oathid` repository, start the stack without the sample app:

   ```bash
   docker compose -f deploy/compose.yaml up --build --detach --wait account-ui mailpit
   ```

2. In this repository, install the workspace and start the app:

   ```bash
   yarn install
   ```

   ```bash
   yarn workspace @oathid/sample-web dev
   ```

3. Open <http://localhost:3001>.

## Configuration

The app reads `/config.json`:

| Field | Value in the dev stack |
|---|---|
| `issuer` | `http://localhost:8000` |
| `client_id` | `cli_sample` |

The redirect URI is `<origin>/callback`. The client must accept this redirect URI and
the origin of the app (CORS).

In the container image, the environment variables `OATHID_ISSUER` and
`OATHID_CLIENT_ID` give the values of `/config.json`.

## Files

| File | Contents |
|---|---|
| `src/main.ts` | The sign-in, the callback, the claims and the userinfo call |
| `public/index.html` | The page |
| `build.ts` | The build and the dev server, with esbuild. Node.js 26 runs it directly. |
| `Dockerfile`, `Caddyfile` | The container image. The build context is the root of this repository. |
