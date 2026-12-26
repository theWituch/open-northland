#!/usr/bin/env node
// The executable form of the "pipeline/schema changes need a real pipeline run" gate
// (docs/TEST-TOOLS.md "Real-content test modes"): run the full asset pipeline against the local data pack
// into a throwaway directory, then run the real-content suite over that FRESH output via
// `ON_CONTENT_DIR` - the checkout's `content/` is never touched. Manual/local only: it needs the
// unpacked data pack (`ON_DATA_ROOT`, default `.cache/data/unpacked`). On failure the output
// directory is kept for inspection.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { repoRoot } from '../content/dir.mjs';

const dataRoot = process.env.ON_DATA_ROOT ?? resolve(repoRoot, '.cache/data/unpacked');

if (!existsSync(dataRoot)) {
  console.error(`test:pipeline - no directory at ${dataRoot} (ON_DATA_ROOT)`);
  console.error('Point ON_DATA_ROOT at the unpacked data pack.');
  process.exit(1);
}

const outDir = mkdtempSync(join(tmpdir(), 'open-northland-pipeline-'));
const run = (cmd, args, extraEnv = {}) =>
  spawnSync(cmd, args, { stdio: 'inherit', cwd: repoRoot, env: { ...process.env, ...extraEnv } });

console.log(`test:pipeline - running the pipeline against "${dataRoot}" into ${outDir}`);
// What the import made of each map's script, beside the output: the content tree is served whole.
const scriptReport = `${outDir}.script-report.json`;
const pipeline = run('npm', [
  'run',
  'pipeline',
  '--',
  '--data-root',
  dataRoot,
  '--out',
  outDir,
  '--script-report',
  scriptReport,
]);
if (pipeline.status !== 0) {
  console.error(`pipeline run failed; partial output kept at ${outDir}`);
  process.exit(pipeline.status ?? 1);
}

// The stage reports a track without its file and carries on; here it fails the run.
const trackCount = (path) =>
  existsSync(path) ? Object.keys(JSON.parse(readFileSync(path, 'utf8')).tracks).length : 0;
const expected = trackCount(join(dataRoot, 'base', 'music', 'tracks.json'));
const actual = trackCount(join(outDir, 'music', 'manifest.json'));
if (actual !== expected) {
  console.error(`the pipeline served ${actual} of ${expected} music tracks; output kept at ${outDir}`);
  process.exit(1);
}

// The pack goes along so the checks against the original's map files run too.
const suite = run('node', ['scripts/test-modes/content.mjs'], {
  ON_CONTENT_DIR: outDir,
  ON_DATA_ROOT: dataRoot,
  ON_SCRIPT_REPORT: scriptReport,
});
if (suite.status !== 0) {
  console.error(`real-content suite failed over the fresh output; kept at ${outDir}`);
  process.exit(suite.status ?? 1);
}

rmSync(outDir, { recursive: true, force: true });
rmSync(scriptReport, { force: true });
console.log('test:pipeline green - the fresh pipeline output passed the real-content suite.');
