#!/bin/sh
# pre-commit and CI: the repository contains no JavaScript files (records
# 0015 and 0016). TypeScript is the only language of the Node.js code.
# The check fails if git tracks a file that ends in .js, .mjs or .cjs. The
# one exception is the Yarn release in .yarn/releases/. The index includes
# the staged files.
#
#   .github/scripts/hooks/no-js-files.sh
set -eu
root=$(git rev-parse --show-toplevel)
cd "$root"
files=$(git ls-files -- '*.js' '*.mjs' '*.cjs' | grep -v '^\.yarn/releases/' || true)
if [ -n "$files" ]; then
  echo "The repository must not contain JavaScript files. Use TypeScript:" >&2
  printf '%s\n' "$files" | sed 's/^/  /' >&2
  exit 1
fi
