// 构建「家具场景工坊·色景版」内容与插件内联文本（独立于原 furniture-scene-composer）。
// 用法：node tools/build-color-scene-plugin.mjs
// 产出：
//   1. prompts/color-scene/out/composed/{color}__{scene}__{styling}.txt（36 份自由组合）
//   2. prompts/color-scene/out/presets/{preset}.txt（5 份快捷速查成品）
//   3. 将 BASE / COLORS / SCENES / STYLINGS / PRESET_COMBOS 内联进色景版 index.html
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = join(root, 'prompts', 'color-scene');
const outDir = join(sourceDir, 'out');
const composedDir = join(outDir, 'composed');
const presetOutDir = join(outDir, 'presets');
const pluginDir = join(root, 'dist', 'dxos-plugin', 'furniture-scene-composer-color');
const htmlPath = join(pluginDir, 'index.html');
const manifestPath = join(pluginDir, 'canvas.nodes.json');
const pluginId = 'furniture-scene-composer-color';

const COLORS = [
  { key: 'dark-wood', file: 'color-dark-wood.md' },
  { key: 'light-wood', file: 'color-light-wood.md' },
  { key: 'solid-lacquer', file: 'color-solid-lacquer.md' },
];
const SCENES = [
  { key: 'entry', file: 'scene-entry.md' },
  { key: 'living-dining', file: 'scene-living-dining.md' },
  { key: 'divider', file: 'scene-divider.md' },
  { key: 'bedroom', file: 'scene-bedroom.md' },
];
const STYLINGS = [
  { key: 'surface', file: 'styling-surface.md' },
  { key: 'hanging', file: 'styling-hanging.md' },
  { key: 'display-vanity', file: 'styling-display-vanity.md' },
];
const PRESETS = [
  { key: 'walnut-divider', color: 'dark-wood', scene: 'divider', styling: 'display-vanity' },
  { key: 'walnut-coat-rack-bedroom', color: 'dark-wood', scene: 'bedroom', styling: 'hanging' },
  { key: 'wood-white-vanity', color: 'light-wood', scene: 'bedroom', styling: 'display-vanity' },
  { key: 'solid-shoe-cabinet', color: 'solid-lacquer', scene: 'entry', styling: 'surface' },
  { key: 'dark-glass-display-cabinet', color: 'dark-wood', scene: 'living-dining', styling: 'display-vanity' },
];

function assert(cond, message) {
  if (!cond) throw new Error(`色景版构建校验失败：${message}`);
}

function payload(file) {
  const text = readFileSync(join(sourceDir, file), 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const cut = lines.findIndex((line) => line.trim() === '---');
  assert(cut >= 0, `${file} 缺少 --- 正文分隔线`);
  return lines.slice(cut + 1).join('\n').trim().replace(/\*\*/g, '');
}

const BASE = payload('base.md');
const colorMap = Object.fromEntries(COLORS.map(({ key, file }) => [key, payload(file)]));
const sceneMap = Object.fromEntries(SCENES.map(({ key, file }) => [key, payload(file)]));
const stylingMap = Object.fromEntries(STYLINGS.map(({ key, file }) => [key, payload(file)]));
const presetMap = Object.fromEntries(PRESETS.map(({ key, color, scene, styling }) => {
  assert(colorMap[color] && sceneMap[scene] && stylingMap[styling], `预设 ${key} 引用了不存在的片段`);
  return [key, { color, scene, styling }];
}));

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
assert(manifest.nodes.length === 1, '色景版 manifest 应只有 1 个节点');
const node = manifest.nodes[0];
assert(node.type.startsWith(`${pluginId}.`), `节点 type 必须以 ${pluginId}. 开头`);
assert(node.executor && node.executor.type === 'app-bridge' && node.executor.action === 'compose-prompt', '节点须为 app-bridge / compose-prompt');
assert(node.parameters && node.parameters.properties && !manifest.nodes[0].host?.output, '参数结构异常或不应声明 host.output');
const props = node.parameters.properties;
const sameKeys = (actual, declared) => Array.isArray(declared)
  && actual.length === declared.length
  && declared.every((k) => actual.includes(k));

assert(sameKeys(COLORS.map((x) => x.key), props['color-adapter'].enum), 'color-adapter 枚举与内容表不一致');
assert(sameKeys(SCENES.map((x) => x.key), props['space-scene'].enum), 'space-scene 枚举与内容表不一致');
assert(sameKeys(STYLINGS.map((x) => x.key), props['styling-logic'].enum), 'styling-logic 枚举与内容表不一致');
assert(sameKeys(['custom', ...PRESETS.map((x) => x.key)], props['combo-preset'].enum), 'combo-preset 枚举与预设表不一致');
for (const [key, prop] of Object.entries(props)) {
  assert(Array.isArray(prop.enum) && Array.isArray(prop.enumNames) && prop.enum.length === prop.enumNames.length, `${key} enum/enumNames 长度不一致`);
  assert(prop.enum.includes(prop.default), `${key} default 不在 enum 内`);
}

const compose = (color, scene, styling) => [BASE, colorMap[color], sceneMap[scene], stylingMap[styling]].join('\n\n');

mkdirSync(outDir, { recursive: true });
rmSync(composedDir, { recursive: true, force: true });
rmSync(presetOutDir, { recursive: true, force: true });
mkdirSync(composedDir, { recursive: true });
mkdirSync(presetOutDir, { recursive: true });

let count = 0;
for (const { key: color } of COLORS) {
  for (const { key: scene } of SCENES) {
    for (const { key: styling } of STYLINGS) {
      writeFileSync(join(composedDir, `${color}__${scene}__${styling}.txt`), `${compose(color, scene, styling)}\n`, 'utf8');
      count += 1;
    }
  }
}
assert(count === 36, `自由组合应为 36 份，实际 ${count}`);

for (const { key, color, scene, styling } of PRESETS) {
  const presetText = compose(color, scene, styling);
  const matching = readFileSync(join(composedDir, `${color}__${scene}__${styling}.txt`), 'utf8').trim();
  assert(presetText === matching, `预设 ${key} 与对应自由组合不一致`);
  writeFileSync(join(presetOutDir, `${key}.txt`), `${presetText}\n`, 'utf8');
}

const START = '/* === GENERATED TEXTS:START === */';
const END = '/* === GENERATED TEXTS:END === */';
const values = { BASE, COLORS: colorMap, SCENES: sceneMap, STYLINGS: stylingMap, PRESET_COMBOS: presetMap };
const bundle = [
  START,
  ...Object.entries(values).map(([name, value]) => `const ${name} = ${JSON.stringify(value)};`),
  END,
].join('\n');

const html = readFileSync(htmlPath, 'utf8');
const s = html.indexOf(START);
const e = html.indexOf(END);
assert(s >= 0 && e > s, 'index.html 缺少成对的 GENERATED TEXTS 标记');
const next = html.slice(0, s) + bundle + html.slice(e + END.length);
for (const [name, value] of Object.entries(values)) {
  assert(next.includes(`const ${name} = ${JSON.stringify(value)};`), `内联回读失败：${name}`);
}
writeFileSync(htmlPath, next, 'utf8');

const lengths = [];
for (const { key: c } of COLORS) for (const { key: sKey } of SCENES) for (const { key: st } of STYLINGS) {
  lengths.push(compose(c, sKey, st).length);
}
console.log(`色景版构建完成：36 份自由组合 + ${PRESETS.length} 份快捷预设，正文长度 ${Math.min(...lengths)}～${Math.max(...lengths)} 字符`);
console.log(`组合目录：${composedDir}`);
console.log(`预设目录：${presetOutDir}`);
console.log(`已内联：${htmlPath}`);
