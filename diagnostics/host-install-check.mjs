// Runs the DX OS host's OWN canvas plugin validator against our packages.
//
// This does not reimplement any rule. It imports the validator that ships inside
// the installed DX OS runtime, so a PASS here means the same code path the host
// uses at import time accepted the package. `simulateDeveloperAppInstall()` is the
// pre-install check the DX Developer UI runs, and it shares prepareDeveloperApp()
// with the real importer (POST /api/market/developer-apps/import).
//
// Usage:
//   node diagnostics/host-install-check.mjs                 # check the default zips
//   node diagnostics/host-install-check.mjs <zip> [<zip>...]
//   node diagnostics/host-install-check.mjs --manifest <canvas.nodes.json> <pluginId>
//   node diagnostics/host-install-check.mjs --skill <skill.zip> [<skill.zip>...]
//
// Env:
//   DXOS_ROOT   DX OS portable root (default: D:\Program Files\DXOS)
//
// Requirements: Node 22.7+ (uses --experimental-transform-types, re-executed
// automatically). Node 24.15 was used to produce the recorded results.

import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { register } from 'node:module';

const NEEDED_FLAG = '--experimental-transform-types';
const SELF = fileURLToPath(import.meta.url);

// Node's type stripping cannot handle TypeScript parameter properties (the host
// uses them, e.g. server/mcp.ts), so a full transform is required.
if (!process.execArgv.includes(NEEDED_FLAG)) {
  const child = spawnSync(
    process.execPath,
    [NEEDED_FLAG, '--disable-warning=ExperimentalWarning', SELF, ...process.argv.slice(2)],
    { stdio: 'inherit' },
  );
  process.exit(child.status ?? 1);
}

function findDxosRoot() {
  if (process.env.DXOS_ROOT) return process.env.DXOS_ROOT;
  const roots = ['D:\\Program Files\\DXOS'];
  try {
    for (const entry of readdirSync('D:\\Program Files')) {
      if (/^DXOS/i.test(entry)) roots.push(join('D:\\Program Files', entry));
    }
  } catch { /* 目录不可读时只试默认路径 */ }
  for (const candidate of roots) {
    if (existsSync(join(candidate, '.dx-runtime', '.active-runtime'))) return candidate;
  }
  throw new Error(`找不到 DX OS 运行时指针：已尝试 ${roots.join(', ')}；可用 DXOS_ROOT 指定 DX OS 根目录`);
}

function findUnpackedRoot() {
  const dxosRoot = findDxosRoot();
  const pointers = join(dxosRoot, '.dx-runtime', '.active-runtime');
  if (!existsSync(pointers)) throw new Error(`找不到 DX OS 运行时指针：${pointers}`);
  const active = readFileSync(pointers, 'utf8').trim();
  const unpacked = join(dxosRoot, '.dx-runtime', 'versions', active, 'resources', 'app.asar.unpacked');
  if (!existsSync(unpacked)) throw new Error(`找不到运行时目录：${unpacked}`);
  return unpacked;
}

const unpacked = findUnpackedRoot();
register('./host-resolve-ts.mjs', import.meta.url);

const args = process.argv.slice(2);
const manifestFlag = args.indexOf('--manifest');
const skillFlag = args.indexOf('--skill');

if (skillFlag !== -1) {
  // A canvas node's `skillId` is matched against the stored Skill id, and the stored
  // id is derived by the host from the SKILL.md parent folder name, not from
  // frontmatter. Ask the host's own previewer so the recorded id is not a guess.
  const { previewSkillPackage } = await import(pathToFileURL(join(unpacked, 'server', 'skillImport.ts')).href);
  const zips = args.slice(skillFlag + 1).filter((a) => !a.startsWith('--'));
  if (!zips.length) {
    console.error('用法：node diagnostics/host-install-check.mjs --skill <skill.zip> [...]');
    process.exit(2);
  }
  for (const zip of zips) {
    const name = resolve(zip);
    if (!existsSync(name)) {
      console.log(`SKIP  ${name}  (missing)`);
      continue;
    }
    try {
      const candidates = previewSkillPackage(readFileSync(name));
      console.log(`PASS  ${name.split(/[\\/]/).pop()}`);
      for (const candidate of candidates) {
        console.log(`        id=${JSON.stringify(candidate.id)}  name=${JSON.stringify(candidate.name)}`);
        console.log(`        sourcePath=${candidate.sourcePath}  promptChars=${candidate.systemPrompt.length}`);
      }
    } catch (error) {
      console.log(`FAIL  ${name.split(/[\\/]/).pop()}`);
      console.log(`        ${error.message}`);
      process.exitCode = 1;
    }
  }
} else if (manifestFlag !== -1) {
  const [, file, pluginId] = args.slice(manifestFlag);
  if (!file || !pluginId) {
    console.error('用法：node diagnostics/host-install-check.mjs --manifest <canvas.nodes.json> <pluginId>');
    process.exit(2);
  }
  const { validateCanvasNodeManifest } = await import(pathToFileURL(join(unpacked, 'shared', 'canvasPluginValidation.ts')).href);
  try {
    const parsed = validateCanvasNodeManifest(JSON.parse(readFileSync(resolve(file), 'utf8')), pluginId);
    console.log(`PASS  ${file}`);
    for (const node of parsed.nodes) {
      console.log(`        type=${node.type} executor=${JSON.stringify(node.executor)}`);
      console.log(`        inputs =${node.inputs.map((p) => `${p.id}:${p.type}`).join(', ') || '(none)'}`);
      console.log(`        outputs=${node.outputs.map((p) => `${p.id}:${p.type}`).join(', ') || '(none)'}`);
    }
  } catch (error) {
    console.log(`FAIL  ${file}`);
    console.log(`        ${error.message}`);
    process.exitCode = 1;
  }
} else {
  const { simulateDeveloperAppInstall } = await import(pathToFileURL(join(unpacked, 'server', 'developerApps.ts')).href);
  const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const zips = args.length
    ? args
    : [
      join(repo, 'dist', 'furniture-scene-composer-plugin-0.3.13.zip'),
    ];

  console.log(`host runtime: ${unpacked}\n`);
  let failures = 0;
  for (const zip of zips) {
    const name = zip.split(/[\\/]/).pop();
    if (!existsSync(zip)) {
      console.log(`SKIP  ${name}  (missing)`);
      continue;
    }
    try {
      const result = simulateDeveloperAppInstall(readFileSync(zip));
      console.log(`PASS  ${name}`);
      console.log(`        appId=${result.appId} ${result.version}+${result.build} entry=${result.entry} files=${result.fileCount}`);
      console.log(`        minSystemVersion=${result.minSystemVersion} channel=${result.releaseChannel}`);
    } catch (error) {
      failures += 1;
      console.log(`FAIL  ${name}`);
      console.log(`        ${error.message}`);
    }
  }
  if (failures) process.exitCode = 1;
}
