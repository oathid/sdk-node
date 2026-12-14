#!/bin/sh
# CI: writes the cache key of the Playwright browser files as "key=<key>".
# The key has the runner OS and architecture, the installed version of
# playwright-core (it selects the browser builds) and the engines of
# OATHID_BROWSERS. Run it after "yarn install".
#
#   .github/scripts/browser-cache-key.sh >> "$GITHUB_OUTPUT"
set -eu
root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
cd "$root"
version=$(node -p 'require("playwright-core/package.json").version')
if [ -z "$version" ]; then
  echo "browser-cache-key.sh: playwright-core is not installed. Run yarn install first." >&2
  exit 1
fi
# A cache key cannot contain commas. "chromium, firefox webkit" becomes
# "chromium-firefox-webkit".
engines=$(printf '%s' "${OATHID_BROWSERS:-chromium firefox webkit}" | tr -s ', ' '--')
echo "key=playwright-${RUNNER_OS:-local}-${RUNNER_ARCH:-local}-${version}-${engines}"
