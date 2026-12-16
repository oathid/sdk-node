// The next version and the release notes, from the Conventional Commits since
// the last tag (record 0018). No dependencies: Node.js 26 runs this file
// directly.
//
//   node .github/scripts/next-release.ts version   writes the next version (for
//                                                  example v0.2.0), or nothing
//   node .github/scripts/next-release.ts notes     writes the release notes in
//                                                  Markdown
//   node .github/scripts/next-release.ts commits   writes the SHA of each commit
//                                                  that makes a release, one on
//                                                  each line (for the change
//                                                  classifier of CI)
//
// An optional second argument gives the commit to examine in place of HEAD.
//
// Rules:
//   - No tag v*.*.* yet: v0.1.0.
//   - Before 1.0: a breaking change or feat gives the next minor version. fix
//     or perf gives the next patch version.
//   - From 1.0: a breaking change gives the next major version, feat the next
//     minor version, fix or perf the next patch version.
//   - Other types (docs, ci, chore and others) give no release.
// A breaking change is "<type>!:" in the subject, or a "BREAKING CHANGE:" footer.

import { execFileSync } from 'node:child_process';

interface Commit {
  sha: string;
  subject: string;
  body: string;
}

type Bump = 'none' | 'patch' | 'minor' | 'major';

const SEPARATOR = '\u001e';
const FIELD = '\u001f';

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function lastTag(rev: string): string | undefined {
  try {
    return git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*.[0-9]*.[0-9]*', rev);
  } catch {
    return undefined;
  }
}

function commitsSince(tag: string | undefined, rev: string): Commit[] {
  const range = tag ? [`${tag}..${rev}`] : [rev];
  const out = git('log', '--no-merges', `--format=%H${FIELD}%s${FIELD}%b${SEPARATOR}`, ...range);
  return out
    .split(SEPARATOR)
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [sha, subject, body] = record.split(FIELD);
      return { sha, subject: subject ?? '', body: body ?? '' };
    });
}

const BREAKING_SUBJECT = /^[a-z]+(\([^)]*\))?!:/;
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE:/m;

function isBreaking(c: Commit): boolean {
  return BREAKING_SUBJECT.test(c.subject) || BREAKING_FOOTER.test(c.body);
}

function bumpOf(c: Commit): Bump {
  if (isBreaking(c)) return 'major';
  if (/^feat(\([^)]*\))?:/.test(c.subject)) return 'minor';
  if (/^(fix|perf)(\([^)]*\))?:/.test(c.subject)) return 'patch';
  return 'none';
}

const ORDER: Bump[] = ['none', 'patch', 'minor', 'major'];

export function nextVersion(tag: string | undefined, commits: Commit[]): string {
  if (!tag) return 'v0.1.0';
  let bump: Bump = 'none';
  for (const c of commits) {
    const b = bumpOf(c);
    if (ORDER.indexOf(b) > ORDER.indexOf(bump)) bump = b;
  }
  if (bump === 'none') return '';
  const [major, minor, patch] = tag.replace(/^v/, '').split('-')[0].split('.').map(Number);
  // Before 1.0, a breaking change gives the next minor version.
  if (major === 0 && bump === 'major') bump = 'minor';
  if (bump === 'major') return `v${major + 1}.0.0`;
  if (bump === 'minor') return `v${major}.${minor + 1}.0`;
  return `v${major}.${minor}.${patch + 1}`;
}

const GROUPS: { title: string; match: (c: Commit) => boolean }[] = [
  { title: 'Breaking changes', match: isBreaking },
  { title: 'Features', match: (c) => /^feat(\([^)]*\))?:/.test(c.subject) },
  { title: 'Bug fixes', match: (c) => /^fix(\([^)]*\))?:/.test(c.subject) },
  { title: 'Performance', match: (c) => /^perf(\([^)]*\))?:/.test(c.subject) },
  { title: 'Documentation', match: (c) => /^docs(\([^)]*\))?:/.test(c.subject) },
  { title: 'Build and CI', match: (c) => /^(build|ci)(\([^)]*\))?:/.test(c.subject) },
  { title: 'Other changes', match: () => true },
];

export function releaseNotes(commits: Commit[]): string {
  const used = new Set<string>();
  const parts: string[] = [];
  for (const group of GROUPS) {
    const items = commits.filter((c) => !used.has(c.sha) && group.match(c));
    if (items.length === 0) continue;
    items.forEach((c) => used.add(c.sha));
    parts.push(`## ${group.title}\n\n${items.map((c) => `- ${c.subject} (${c.sha.slice(0, 7)})`).join('\n')}`);
  }
  return parts.join('\n\n') + '\n';
}

const mode = process.argv[2];
const rev = process.argv[3] ?? 'HEAD';
const tag = lastTag(rev);
const commits = commitsSince(tag, rev);
if (mode === 'version') {
  const v = nextVersion(tag, commits);
  if (v) console.log(v);
} else if (mode === 'notes') {
  process.stdout.write(releaseNotes(commits));
} else if (mode === 'commits') {
  for (const c of commits) if (bumpOf(c) !== 'none') console.log(c.sha);
} else {
  console.error('Usage: node .github/scripts/next-release.ts version | notes | commits [<commit>]');
  process.exit(2);
}
