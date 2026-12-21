import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const frontendDir = process.cwd();
const repoRoot = path.resolve(frontendDir, '..');
const distDir = path.join(frontendDir, 'dist');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run `npm run build` inside frontend/ first.');
  process.exit(1);
}

const runRoot = (args) => execFileSync('git', args, { cwd: repoRoot, stdio: 'inherit' });
const worktreeDir = path.join(os.tmpdir(), `filming-robot-ghpages-${Date.now()}`);

function syncDirSelective(srcD, dstD) {
  fs.mkdirSync(dstD, { recursive: true });
  for (const e of fs.readdirSync(srcD, { withFileTypes: true })) {
    const sp = path.join(srcD, e.name);
    const dp = path.join(dstD, e.name);
    if (e.isDirectory()) {
      syncDirSelective(sp, dp);
    } else if (!fs.existsSync(dp) || fs.statSync(dp).size !== fs.statSync(sp).size) {
      fs.copyFileSync(sp, dp);
    }
  }
}

try {
  execFileSync('git', ['fetch', '--depth=1', 'origin', 'gh-pages:refs/remotes/origin/gh-pages'], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  try {
    execFileSync('git', ['branch', '-D', 'gh-pages'], { cwd: repoRoot, stdio: 'ignore' });
  } catch {
    // ignore
  }
  runRoot(['worktree', 'add', '-b', 'gh-pages', worktreeDir, 'origin/gh-pages']);

  const KEEP_HEAVY = new Set(['.git', 'slides']);
  for (const entry of fs.readdirSync(worktreeDir)) {
    if (KEEP_HEAVY.has(entry)) continue;
    fs.rmSync(path.join(worktreeDir, entry), { recursive: true, force: true });
  }

  for (const entry of fs.readdirSync(distDir)) {
    if (KEEP_HEAVY.has(entry)) {
      syncDirSelective(path.join(distDir, entry), path.join(worktreeDir, entry));
    } else {
      fs.cpSync(path.join(distDir, entry), path.join(worktreeDir, entry), { recursive: true });
    }
  }

  const runWt = (args) => execFileSync('git', args, { cwd: worktreeDir, stdio: 'inherit' });
  runWt(['config', 'core.quotepath', 'false']);
  runWt(['config', 'http.postBuffer', '524288000']);
  runWt(['config', 'http.version', 'HTTP/1.1']);
  runWt(['add', '-A']);
  const status = execFileSync('git', ['status', '--porcelain'], {
    cwd: worktreeDir,
    encoding: 'utf8',
  }).trim();
  if (!status) {
    console.log('No changes to deploy to gh-pages.');
  } else {
    runWt(['commit', '-m', `Upgrade Filming Robot QA Studio to 4-theme PWA & DS mockbank (${new Date().toISOString().slice(0, 10)})`]);
    runWt(['push', '--progress', 'origin', 'gh-pages']);
    console.log('Successfully deployed frontend/dist to gh-pages.');
  }
} finally {
  try {
    execFileSync('git', ['worktree', 'remove', '--force', worktreeDir], {
      cwd: repoRoot,
      stdio: 'ignore',
    });
  } catch {
    // ignore
  }
  fs.rmSync(worktreeDir, { recursive: true, force: true });
}
