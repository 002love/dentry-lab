import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';

function run(cmd, args, { allowFail = false } = {}) {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    if (allowFail) return '';
    throw err;
  }
}

function parseSemver(v) {
  const clean = v.replace(/^v/, '').trim();
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(clean);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemver(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function bumpSemver([major, minor, patch], bump) {
  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function writeOutput(key, value) {
  const outFile = process.env.GITHUB_OUTPUT;
  if (outFile) {
    appendFileSync(outFile, `${key}=${value}\n`);
  }
  console.log(`${key}=${value}`);
}

const pkg = JSON.parse(readFileSync('packages/lab/package.json', 'utf8'));
const pkgName = pkg.name;
const pkgVersion = parseSemver(pkg.version) ?? [0, 1, 0];

const npmVersionRaw = run('npm', ['view', pkgName, 'version'], { allowFail: true });
const npmVersion = parseSemver(npmVersionRaw);

const tagsRaw = run('git', ['tag', '--list', 'v*', '--sort=-v:refname'], { allowFail: true });
const lastTag = tagsRaw ? tagsRaw.split('\n')[0].trim() : '';
const tagVersion = parseSemver(lastTag);

let baseVersion = pkgVersion;
if (npmVersion && compareSemver(npmVersion, baseVersion) > 0) baseVersion = npmVersion;
if (tagVersion && compareSemver(tagVersion, baseVersion) > 0) baseVersion = tagVersion;

const manualBump = (process.env.MANUAL_BUMP || 'auto').trim();
const beforeSha = (process.env.BEFORE_SHA || '').trim();
const isValidBefore = beforeSha && !/^0+$/.test(beforeSha);

const range = lastTag
  ? `${lastTag}..HEAD`
  : isValidBefore
    ? `${beforeSha}..HEAD`
    : 'HEAD~1..HEAD';

const changedLabFiles = run('git', ['diff', '--name-only', range, '--', 'packages/lab'], {
  allowFail: true,
});

if (manualBump === 'auto' && !changedLabFiles) {
  console.log(`No changes in packages/lab for range ${range}. Skipping release.`);
  writeOutput('should_release', 'false');
  process.exit(0);
}

let bump = manualBump;
if (bump === 'auto') {
  const log = run('git', ['log', range, '--format=%s%n%b', '--', 'packages/lab'], {
    allowFail: true,
  });

  if (/BREAKING CHANGE:/i.test(log) || /^[a-z]+(\([^)]+\))?!:/m.test(log)) {
    bump = 'major';
  } else if (/^feat(\([^)]+\))?:/m.test(log)) {
    bump = 'minor';
  } else {
    bump = 'patch';
  }
}

const nextVersion = bumpSemver(baseVersion, bump);
console.log(
  `Base version: ${baseVersion.join('.')} | Range: ${range} | Bump: ${bump} | Next: ${nextVersion}`,
);

writeOutput('should_release', 'true');
writeOutput('next_version', nextVersion);
writeOutput('bump', bump);
