#!/bin/sh
# CI: classify the files of a push or a pull request as "docs only" or "code".
#
#   .github/scripts/classify-change.sh <event> <base> <head>
#
# The script writes "code=true" or "code=false" to standard output, in the
# format of $GITHUB_OUTPUT. A change is docs only when each changed file is a
# Markdown file (*.md) or a file in docs/. Then CI skips the jobs build, e2e
# and load, and thus the release. A Markdown file in packages/ is code, because
# the npm packages contain the README of each package. The changelog check
# reads changelog.d/ and CHANGELOG.md, but that check always runs. A moved file
# counts with the path before and the path after the move.
#
# The script compares the merge base of <base> and <head> with <head>. Thus a
# pull request does not see the commits of main that it does not contain.
#
# For a push (CI starts only for a push on main), the script also examines the
# commits since the last release tag that is an ancestor of <head>. If one of
# these commits makes a release and changes code, the result is "code=true".
# If a new commit arrives on main during a run, that run makes no release. Thus
# the next docs-only push must release these commits. A commit of type ci, test
# or chore got all the jobs at its own push. .github/scripts/next-release.ts
# gives the commits that make a release. Thus the two scripts use one rule.
#
# In these cases the result is also "code=true":
#
# - the event is workflow_dispatch, or the base is empty or all zeros
# - git does not know the base (for example after a force push)
# - the change has no files
# - the event is push, and <head> has no release tag
# - next-release.ts gives an error.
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

files=$(git diff --no-renames --name-only "$base...$head")
[ -n "$files" ] || code true
is_code "$files" && code true
[ "$event" = push ] || code false

# The tag pattern is the same as in next-release.ts.
tag=$(git describe --tags --abbrev=0 --match 'v[0-9]*.[0-9]*.[0-9]*' "$head" 2>/dev/null || true)
[ -n "$tag" ] || code true
releases=$(node "$(dirname "$0")/next-release.ts" commits "$head") || code true
for sha in $releases; do
  is_code "$(git show --no-renames --format= --name-only "$sha")" && code true
done
code false
