# node-gyp stub

This folder replaces node-gyp in the ui/ workspace. `package.json` of the workspace
points to it with the resolution `"node-gyp": "portal:./scripts/stubs/node-gyp"`.

## Cause

- Yarn adds node-gyp to each package that has a `binding.gyp` file, for example
  fsevents.
- node-gyp 13 brings tar, graceful-fs and isexe, which use the BlueOak-1.0.0 license.
  That license is not on the project allowlist, and the CNCF exceptions database has no
  item for it (examined on 2026-12-13).
- No package of the workspace builds native code. fsevents ships a prebuilt binary.

The stub has only `package.json` and this file: no code and no dependencies (record
0015 permits no JavaScript files, and Node.js does not strip types below
`node_modules`). Thus a call of node-gyp fails. `package.json` of the workspace also sets
`"dependenciesMeta": { "fsevents": { "built": false } }`, thus Yarn never starts a build
of fsevents. `scripts/check-licenses.ts` fails if `yarn.lock` contains the real
node-gyp.

## When a package must have a native build

The rule of the supervisor (2026-12-13) is: "Replace with a CNCF exception or a real
node-gyp if a package needs a native build."
