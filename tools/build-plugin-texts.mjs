// 把模式A任务片段、同款洗图（模式B）、模式C提示词、骨架、4 材质片段、场景片段、视角片段、环境风格片段、色系适配与柜类片段内联进插件 index.html 的标记块。
// 目的：app-bridge 节点运行时纯查表拼装，不读文件、不走网络、不调用模型。
// 同目录相对路径脚本在 opaque origin iframe 里未经实测，所以直接内联，最稳。
// 用法：node tools/build-plugin-texts.mjs（须先跑 tools/build-prompts.mjs，校验依赖同一套正文）
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const promptsDir = join(root, 'prompts');
const htmlPath = join(root, 'dist', 'dxos-plugin', 'furniture-scene-composer', 'index.html');
const manifestPath = join(root, 'dist', 'dxos-plugin', 'furniture-scene-composer', 'canvas.nodes.json');

const SLOT = '【风格片段插入位置】';
const START = '/* === GENERATED TEXTS:START === */';
const END = '/* === GENERATED TEXTS:END === */';
const NEG_LABEL = '负向提示词：';

// 与 build-prompts.mjs 的 payload() 完全一致：取第一个 --- 之后的正文，去 markdown 粗体。
function payload(file) {
  const text = readFileSync(join(promptsDir, file), 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const cut = lines.findIndex((line) => line.trim() === '---');
  const body = (cut >= 0 ? lines.slice(cut + 1) : lines).join('\n');
  return body.trim().replace(/\*\*/g, '');
}

// view/scene 片段必须恰好包含一行「负向提示词：」，拆成 positive / negative
function splitNegative(text, label) {
  const idx = text.indexOf(NEG_LABEL);
  if (idx < 0) throw new Error(`${label} 缺少「${NEG_LABEL}」行`);
  if (text.indexOf(NEG_LABEL, idx + 1) >= 0) throw new Error(`${label} 只能包含一条「${NEG_LABEL}」`);
  const positive = text.slice(0, idx).trim();
  const negative = text.slice(idx + NEG_LABEL.length).trim();
  if (!positive || !negative) throw new Error(`${label} 的正文或负向提示词为空`);
  return { positive, negative };
}

const SKELETON = payload('skeleton.md');
if (!SKELETON.includes(SLOT)) throw new Error(`skeleton.md 缺少 ${SLOT}`);
if (SKELETON.split(SLOT).length !== 2) throw new Error(`skeleton.md 里 ${SLOT} 只能出现一次`);

const TASKS = {
  'new-scene': payload('task-new-scene.md'),
  'set-scene': payload('task-set-scene.md'),
};
const RESTYLE = payload('task-restyle.md');
const REPLACE_PRODUCT = payload('reuse-scene.md');
const SET_RULES = splitNegative(payload('set-rules.md'), 'set-rules');

const MATERIALS = {
  'bright-white': payload('style-bright-white.md'),
  'dark-modern': payload('style-dark-modern.md'),
  'natural-wood': payload('style-natural-wood.md'),
  'wood-two-tone': payload('style-wood-two-tone.md'),
};
const COLOR_ADAPTERS = {
  'dark-wood': payload('color-dark-wood.md'),
  'light-wood': payload('color-light-wood.md'),
  'solid-lacquer': payload('color-solid-lacquer.md'),
};
const VIEWS = {
  auto: splitNegative(payload('view-auto.md'), 'view:auto'),
  front: splitNegative(payload('view-front.md'), 'view:front'),
  'front-left': splitNegative(payload('view-front-left.md'), 'view:front-left'),
  'front-right': splitNegative(payload('view-front-right.md'), 'view:front-right'),
};
const SET_VIEWS = {
  auto: splitNegative(payload('view-auto-set.md'), 'view-set:auto'),
  front: splitNegative(payload('view-front-set.md'), 'view-set:front'),
  'front-left': splitNegative(payload('view-front-left-set.md'), 'view-set:front-left'),
  'front-right': splitNegative(payload('view-front-right-set.md'), 'view-set:front-right'),
};
const SCENES = {
  auto: splitNegative(payload('scene-auto.md'), 'scene:auto'),
  entry: splitNegative(payload('scene-entry.md'), 'scene:entry'),
  bedroom: splitNegative(payload('scene-bedroom.md'), 'scene:bedroom'),
  bedside: splitNegative(payload('scene-bedside.md'), 'scene:bedside'),
  'bed-opposite': splitNegative(payload('scene-bed-opposite.md'), 'scene:bed-opposite'),
  'tv-wall': splitNegative(payload('scene-tv-wall.md'), 'scene:tv-wall'),
  'sofa-side': splitNegative(payload('scene-sofa-side.md'), 'scene:sofa-side'),
  dining: splitNegative(payload('scene-dining.md'), 'scene:dining'),
  'plain-wall': splitNegative(payload('scene-plain-wall.md'), 'scene:plain-wall'),
};
const AESTHETICS = {
  auto: splitNegative(payload('aesthetic-auto.md'), 'aesthetic:auto'),
  'italian-minimal': splitNegative(payload('aesthetic-italian-minimal.md'), 'aesthetic:italian-minimal'),
  cream: splitNegative(payload('aesthetic-cream.md'), 'aesthetic:cream'),
  'wabi-sabi': splitNegative(payload('aesthetic-wabi-sabi.md'), 'aesthetic:wabi-sabi'),
  'french-light': splitNegative(payload('aesthetic-french-light.md'), 'aesthetic:french-light'),
  'mid-century': splitNegative(payload('aesthetic-mid-century.md'), 'aesthetic:mid-century'),
  'new-chinese': splitNegative(payload('aesthetic-new-chinese.md'), 'aesthetic:new-chinese'),
  'warm-walnut': splitNegative(payload('aesthetic-warm-walnut.md'), 'aesthetic:warm-walnut'),
};
const CABINETS = {
  'shoe-cabinet': payload('cabinet-shoe-cabinet.md'),
  'side-cabinet': payload('cabinet-side-cabinet.md'),
  'dining-sideboard': payload('cabinet-dining-sideboard.md'),
  'chest-of-drawers': payload('cabinet-chest-of-drawers.md'),
  vanity: payload('cabinet-vanity.md'),
  'divider-cabinet': payload('cabinet-divider-cabinet.md'),
  'entry-cabinet': payload('cabinet-entry-cabinet.md'),
  'side-table': payload('cabinet-side-table.md'),
  'coat-rack': payload('cabinet-coat-rack.md'),
  'tv-console': payload('cabinet-tv-console.md'),
  'coffee-table': payload('cabinet-coffee-table.md'),
};

// 与 canvas.nodes.json 的枚举保持一致，防止 schema 与内联文本脱节
const MANIFEST = JSON.parse(readFileSync(manifestPath, 'utf8'));
const props = MANIFEST.nodes[0].parameters.properties;
const sameKeys = (actual, declared) => actual.length === declared.length && declared.every((k) => actual.includes(k));
// 成套生成的品类中文名以 manifest cabinet-type 的 enum/enumNames 为准
const CABINET_NAMES = Object.fromEntries(
  requirePropSafe('cabinet-type').enum.map((key, i) => [key, requirePropSafe('cabinet-type').enumNames[i]])
);
function requirePropSafe(name) {
  if (!props[name]) throw new Error(`canvas.nodes.json 缺少参数 ${name}`);
  return props[name];
}
if (!sameKeys(Object.keys(CABINET_NAMES), Object.keys(CABINETS))) {
  throw new Error('CABINET_NAMES 与 CABINETS/manifest cabinet-type 不一致');
}
// 成套配套槽位（companion-1-type / companion-2-type）：无 + 除隔厅柜外 10 类
const COMPANION_KEYS = ['none', ...Object.keys(CABINETS).filter((k) => k !== 'divider-cabinet')];
const COMPANION_NAMES = ['无', ...COMPANION_KEYS.slice(1).map((k) => CABINET_NAMES[k])];
for (const name of ['companion-1-type', 'companion-2-type']) {
  const p = requirePropSafe(name);
  if (JSON.stringify(p.enum) !== JSON.stringify(COMPANION_KEYS)) throw new Error(`manifest ${name} 的 enum 与配套槽位不一致`);
  if (JSON.stringify(p.enumNames) !== JSON.stringify(COMPANION_NAMES)) throw new Error(`manifest ${name} 的 enumNames 与配套槽位不一致`);
  if (p.default !== 'none') throw new Error(`manifest ${name} 的默认值应为 none`);
}
if (Object.keys(SET_VIEWS).length !== Object.keys(VIEWS).length || !Object.keys(VIEWS).every((k) => k in SET_VIEWS)) {
  throw new Error('SET_VIEWS 与 VIEWS 的 key 集合不一致');
}
if (!SET_RULES.positive || !SET_RULES.negative) throw new Error('set-rules 缺少正文或负向提示词');
const requireProp = (name) => {
  if (!props[name]) throw new Error(`canvas.nodes.json 缺少参数 ${name}`);
  return props[name];
};
if (!sameKeys(Object.keys(TASKS), requireProp('task-mode').enum.filter((v) => v !== 'restyle' && v !== 'replace-product'))) {
  throw new Error('TASKS 与 manifest task-mode 枚举（除 restyle/replace-product 外）不一致');
}
for (const selfContained of ['restyle', 'replace-product']) {
  if (!requireProp('task-mode').enum.includes(selfContained)) {
    throw new Error(`manifest task-mode 枚举缺少自包含模式 ${selfContained}`);
  }
}
if (requireProp('task-mode').enum.includes('rescene')) {
  throw new Error('manifest task-mode 枚举不应再包含已移除的旧模式 B key rescene');
}
if (!sameKeys(Object.keys(MATERIALS), requireProp('material-style').enum)) {
  throw new Error('MATERIALS 与 manifest material-style 枚举不一致');
}
if (!sameKeys(Object.keys(VIEWS), requireProp('view-mode').enum)) {
  throw new Error('VIEWS 与 manifest view-mode 枚举不一致');
}
if (!sameKeys(Object.keys(SCENES), requireProp('scene-space').enum)) {
  throw new Error('SCENES 与 manifest scene-space 枚举不一致');
}
if (!sameKeys(Object.keys(AESTHETICS), requireProp('aesthetic-style').enum)) {
  throw new Error('AESTHETICS 与 manifest aesthetic-style 枚举不一致');
}
if (!sameKeys(Object.keys(COLOR_ADAPTERS), requireProp('color-adapter').enum.filter((v) => v !== 'none'))) {
  throw new Error('COLOR_ADAPTERS 与 manifest color-adapter 枚举（除 none 外）不一致');
}
if (!sameKeys(Object.keys(CABINETS), requireProp('cabinet-type').enum)) {
  throw new Error('CABINETS 与 manifest cabinet-type 枚举不一致');
}
// enum 与 enumNames 长度必须一致
for (const name of ['task-mode', 'cabinet-type', 'companion-1-type', 'companion-2-type', 'material-style', 'view-mode', 'scene-space', 'aesthetic-style', 'color-adapter']) {
  const p = requireProp(name);
  if (!Array.isArray(p.enum) || !Array.isArray(p.enumNames) || p.enum.length !== p.enumNames.length) {
    throw new Error(`manifest ${name} 的 enum 与 enumNames 长度不一致`);
  }
  if (!p.enum.includes(p.default)) throw new Error(`manifest ${name} 的 default 不在 enum 中`);
}

// 用 JSON 序列化保证 JS 字符串字面量安全（换行、引号、反斜杠都转义）。
const values = { TASKS, RESTYLE, REPLACE_PRODUCT, SET_RULES, SKELETON, MATERIALS, COLOR_ADAPTERS, VIEWS, SET_VIEWS, SCENES, AESTHETICS, CABINETS, CABINET_NAMES };
const bundle = [
  START,
  ...Object.entries(values).map(([name, value]) => `const ${name} = ${JSON.stringify(value)};`),
  END,
].join('\n');

const html = readFileSync(htmlPath, 'utf8');
const s = html.indexOf(START);
const e = html.indexOf(END);
if (s < 0 || e < 0 || e < s) {
  throw new Error(`index.html 缺少成对的 ${START} / ${END} 标记块`);
}
const next = html.slice(0, s) + bundle + html.slice(e + END.length);

// 回读校验：内联块里每个正文都与 prompts/ 当前正文一致
for (const [name, value] of Object.entries(values)) {
  const literal = JSON.stringify(value);
  if (!next.includes(`const ${name} = ${literal};`)) {
    throw new Error(`内联回读校验失败：${name} 与 prompts/ 正文不一致`);
  }
}

writeFileSync(htmlPath, next, 'utf8');

const chars = (obj) => Object.values(obj).reduce((a, b) => a + (typeof b === 'string' ? b.length : b.positive.length + b.negative.length), 0);
const total = chars(TASKS) + RESTYLE.length + REPLACE_PRODUCT.length + chars(SET_RULES) + SKELETON.length + chars(MATERIALS) + chars(COLOR_ADAPTERS) + chars(VIEWS) + chars(SET_VIEWS) + chars(SCENES) + chars(AESTHETICS) + chars(CABINETS);
console.log(`内联完成: ${htmlPath}`);
console.log(`  骨架 ${SKELETON.length} + 模式A ${TASKS['new-scene'].length} + 成套生成 ${TASKS['set-scene'].length} + 成套规则 ${chars(SET_RULES)} + 模式B（同款洗图）${RESTYLE.length} + 模式C ${REPLACE_PRODUCT.length}`);
console.log(`  + ${Object.keys(MATERIALS).length} 材质 ${chars(MATERIALS)} + ${Object.keys(COLOR_ADAPTERS).length} 色系适配 ${chars(COLOR_ADAPTERS)} + ${Object.keys(VIEWS).length} 视角 ${chars(VIEWS)} + ${Object.keys(SET_VIEWS).length} 成套视角 ${chars(SET_VIEWS)} + ${Object.keys(SCENES).length} 场景 ${chars(SCENES)} + ${Object.keys(AESTHETICS).length} 环境风格 ${chars(AESTHETICS)} + ${Object.keys(CABINETS).length} 柜类 ${chars(CABINETS)} = ${total} 字符`);
console.log('  重跑本脚本是幂等的：只替换标记块之间的内容。');
