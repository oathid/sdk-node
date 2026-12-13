#!/bin/sh
# Runs the Yarn release of the repository with Node.js. .yarnrc.yml gives the
# release file (yarnPath). Thus a global Yarn and Corepack are not necessary.
#
#   .github/scripts/hooks/yarn.sh <yarn arguments>
set -eu
root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
cd "$root"
yarn_js=$(sed -n 's/^yarnPath:[[:space:]]*//p' .yarnrc.yml | tr -d "\"'")
if [ -z "$yarn_js" ] || [ ! -f "$yarn_js" ]; then
  echo "yarn.sh: .yarnrc.yml has no yarnPath, or the file $yarn_js does not exist." >&2
  exit 1
fi
exec node "$yarn_js" "$@"
