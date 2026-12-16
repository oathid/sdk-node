# Security policy

OathID is an identity server. A security problem in OathID can put the accounts of
many persons at risk. Thus each report gets attention from the maintainers.

## Report a vulnerability

Do not open a public issue, a discussion or a pull request for a vulnerability.

Report each vulnerability privately through GitHub private vulnerability reporting:

1. Open [the security advisories of the repository](https://github.com/oathid/sdk-node/security/advisories/new).
2. Write the report. Give the version or the commit, the steps to reproduce the
   problem, and its effect.
3. Submit the report. Only the maintainers can read it.

If you cannot open the link, send a private message to a maintainer in
[MAINTAINERS.md](MAINTAINERS.md). In the message, tell the maintainer that you have a
security report. Do not send the details in that message.

## What occurs after a report

1. A maintainer sends a first reply in 14 days or less.
2. The maintainers examine the report and tell you if they accept it.
3. The maintainers prepare a correction in a private fork. They tell you the planned
   release date.
4. The maintainers publish a release and a GitHub security advisory. The advisory gives
   your name, if you want it.

Do not disclose the vulnerability before the advisory is public.

## Supported versions

| Version | Supported |
|---|---|
| The most recent 0.x minor release (developer preview) | Yes. Corrections go into the next release. |
| Earlier 0.x releases | No. Install the most recent release. |

A developer preview is not for production use. Each merge to `main` can make a release.
Thus a correction comes in a new patch or minor release, not in an earlier minor
release.

## Scope

These items are in scope:

- The npm packages `@oathid/flow`, `@oathid/elements` and `@oathid/theme`
- The first-party UIs and the images `account-ui` and `admin-ui` in `ghcr.io/oathid`
  and in `docker.io/oathid`
- The sample app and the test stack in `deploy/`, but not the public development
  secrets of the test stack

Report a problem of the server in the repository `oathid/oathid`.

The test stack uses public secrets and plain HTTP on `localhost` by design. Do
not report these.
