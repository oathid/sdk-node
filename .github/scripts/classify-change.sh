#!/bin/sh
# CI: classify a push or a pull request as "docs only" or "code".
#
#   .github/scripts/classify-change.sh <event> <base> <head>
#
# The script writes "code=true" or "code=false" to standard output, in the
# format of $GITHUB_OUTPUT. For "code=false", CI skips the jobs build, e2e and
# load, and thus the release. workflow_dispatch always gives "code=true".
#
# Docs are the Markdown files (*.md) and the files in docs/. A file that a
# skipped job reads is not docs. The npm packages contain the README of each
# package, thus each file in packages/ is code. The changelog check reads
# changelog.d/ and CHANGELOG.md, but that check always runs. A moved file
# counts with the path before and the path after the move.
#
# A pull request: the script examines the files since the merge base of <base>
# and <head>. Thus a pull request does not see the commits of main that it does
# not contain. One code file, or no file, gives "code=true". If git does not
# know <base> or <head>, the result is "code=true".
#
# A push has three rules (CI starts only for a push on main):
#   1. If <base> is empty, all zeros, not a commit or not an ancestor of
#      <head>, the result is "code=true".
#   2. One code file in the push (<base>..<head>) gives "code=true". No file
#      is the same as no code file.
#   3. Else the script runs .github/scripts/next-release.ts on <head>, as the
#      release job does. A version gives "code=true", and no version gives
#      "code=false".
# Rule 3 releases the commits of a previous run on main. That run made no
# release, because a new commit arrived on main during the run. Without a
# release tag, next-release.ts gives the first version. The release commit has
# its own tag, thus it gives no version. If next-release.ts gives an error, the
# result is "code=true". The variable NEXT_RELEASE gives a different path of
# next-release.ts.
#
# A commit of a type that makes no release (for example refactor, test or
# chore) does not cause a run: its pull request ran all the jobs. Accepted risk:
# a docs-only push does not examine such a commit again on main. If the run of
# its own push did not complete, no other run examines it. For example, a
# newer push can cancel the run while it waits in the queue.
set -eu
event=${1:?usage: classify-change.sh <event> <base> <head>}
base=${2:-}
head=${3:?usage: classify-change.sh <event> <base> <head>}

code() {
  echo "code=$1"
  exit 0
}

# is_code <files>: true if one of the files (one on each line) is code.
is_code() {
  printf '%s\n' "$1" | awk '/^packages\// || !(/\.md$/ || /^docs\// || /^$/) { found = 1 } END { exit !found }'
}

[ "$event" = workflow_dispatch ] && code true
case "$base" in
  "" | 0000000000000000000000000000000000000000) code true ;;
esac
git cat-file -e "$base^{commit}" 2>/dev/null || code true
git cat-file -e "$head^{commit}" 2>/dev/null || code true

if [ "$event" = push ]; then
  # Rule 1. A force push can give a <base> that is not an ancestor of <head>.
  git merge-base --is-ancestor "$base" "$head" || code true
  # Rule 2.
  files=$(git diff --no-renames --name-only "$base" "$head") || code true
  is_code "$files" && code true
  # Rule 3: the same decision as the release job.
  next_release=${NEXT_RELEASE:-$(dirname "$0")/next-release.ts}
  if ! version=$(node "$next_release" version "$head"); then
    echo "::warning::classify-change: $next_release gave an error, thus the result is code=true." >&2
    code true
  fi
  [ -n "$version" ] && code true
  code false
fi

files=$(git diff --no-renames --name-only "$base...$head")
[ -n "$files" ] || code true
is_code "$files" && code true
code false
