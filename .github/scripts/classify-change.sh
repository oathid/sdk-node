#!/bin/sh
# CI: classify the files of a push or a pull request as "docs only" or "code".
#
#   .github/scripts/classify-change.sh <event> <base> <head>
#
# The script writes "code=true" or "code=false" to standard output, in the
# format of $GITHUB_OUTPUT. A change is docs only when each changed file is a
# Markdown file (*.md) or a file in docs/. Then CI skips the jobs build, e2e
# and load, and thus the release. A moved file counts with the path before and
# the path after the move. In all other cases the result is "code=true":
#
# - the event is workflow_dispatch, or the base is empty or all zeros
# - git does not know the base (for example after a force push)
# - the change has no files.
#
# The script compares the merge base of <base> and <head> with <head>. Thus a
# pull request does not see the commits of main that it does not contain.
#
# For a push (CI starts only for a push on main), the script also examines each
# commit since the last release tag that is an ancestor of <head>. These
# commits have no release. If a new commit arrives on main during a run, that
# run makes no release. Thus the next docs-only push must release these
# commits. Without a release tag, only the files of the push count.
set -eu
event=${1:?usage: classify-change.sh <event> <base> <head>}
base=${2:-}
head=${3:?usage: classify-change.sh <event> <base> <head>}

code() {
  echo "code=$1"
  exit 0
}

[ "$event" = workflow_dispatch ] && code true
case "$base" in
  "" | 0000000000000000000000000000000000000000) code true ;;
esac
git cat-file -e "$base^{commit}" 2>/dev/null || code true
git cat-file -e "$head^{commit}" 2>/dev/null || code true

files=$(git diff --no-renames --name-only "$base...$head")
[ -n "$files" ] || code true

# The tag pattern and the commits (no merge commits) are the same as in
# .github/scripts/next-release.ts.
if [ "$event" = push ]; then
  tag=$(git describe --tags --abbrev=0 --match 'v[0-9]*.[0-9]*.[0-9]*' "$head" 2>/dev/null || true)
  if [ -n "$tag" ]; then
    files=$(printf '%s\n%s\n' "$files" "$(git log --no-merges --no-renames --format= --name-only "$tag..$head")")
  fi
fi

# A file that is not Markdown and not in docs/ makes the change "code".
other=$(printf '%s\n' "$files" | grep -v -E '(\.md$|^docs/)' || true)
[ -n "$other" ] && code true
code false
