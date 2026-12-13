#!/bin/sh
# pre-commit: runs "yarn check:fast" (the type check) if a staged file is a
# TypeScript, JSON, HTML or CSS file.
#
#   .github/scripts/hooks/check-fast.sh <staged files>
set -eu
for path in "$@"; do
  case "$path" in
    *.ts | *.tsx | *.json | *.html | *.css)
      exec "$(git rev-parse --show-toplevel)/.github/scripts/hooks/yarn.sh" check:fast
      ;;
  esac
done
