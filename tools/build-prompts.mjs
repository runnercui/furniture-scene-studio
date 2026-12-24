// 组装 prompts/ 下的任务片段、通用骨架、材质表现片段与柜类片段，产出：
//   1. prompts/out/{material}.txt                                模式A（新场景洗图）· 材质成品
//   2. prompts/out/composed/new-scene__{material}__{cabinet}.txt 模式A 组合
//   3. prompts/out/composed/rescene__{material}__{cabinet}.txt   模式B（同一产品换场景）组合
//   4. prompts/out/composed/replace-product.txt                  模式C（同场景换产品，双图自包含）
//   5. prompts/out/color-adapter-{key}.txt                       可选环境色系适配片段单份正文（供核对，默认不叠加）
// 用法：node tools/build-prompts.mjs
// 插件运行时拼装逻辑由 tools/build-plugin-texts.mjs 内联进 index.html。
// 不进构建的文件：reuse-scene-sized.md（高级可选·精确尺寸版）、rotate-to-front.md（独立任务）、cover-rotate-to-front.md。
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const promptsDir = join(root, 'prompts');
const outDir = join(promptsDir, 'out');
const composedDir = join(outDir, 'composed');

const SLOT = '【风格片段插入位置】';

// 模式 A / B：任务片段 → 骨架〔材质片段插在末尾〕→ 柜类片段
const TASKS = [
  { key: 'new-scene', file: 'task-new-scene.md' },
  { key: 'rescene', file: 'task-rescene.md' },
];

// 模式 C：自包含双图提示词，不拼骨架/材质/柜类
const MODE_C_FILE = 'reuse-scene.md';

// 材质表现（色系）片段：与任务正交
const STYLES = [
  { key: 'bright-white', file: 'style-bright-white.md' },
  { key: 'dark-modern', file: 'style-dark-modern.md' },
  { key: 'natural-wood', file: 'style-natural-wood.md' },
  { key: 'wood-two-tone', file: 'style-wood-two-tone.md' },
];

// 环境色系适配片段：模式 A/B 可选叠加，插在骨架（含材质片段）之后、柜类片段之前；模式 C 不使用
const COLOR_ADAPTERS = [
  { key: 'dark-wood', file: 'color-dark-wood.md' },
  { key: 'light-wood', file: 'color-light-wood.md' },
  { key: 'solid-lacquer', file: 'color-solid-lacquer.md' },
];

// 柜类片段：9 类，与材质片段正交，拼在材质片段之后
const CABINETS = [
  { key: 'shoe-cabinet', file: 'cabinet-shoe-cabinet.md' },
  { key: 'side-cabinet', file: 'cabinet-side-cabinet.md' },
  { key: 'dining-sideboard', file: 'cabinet-dining-sideboard.md' },
  { key: 'chest-of-drawers', file: 'cabinet-chest-of-drawers.md' },
  { key: 'vanity', file: 'cabinet-vanity.md' },
  { key: 'divider-cabinet', file: 'cabinet-divider-cabinet.md' },
  { key: 'entry-cabinet', file: 'cabinet-entry-cabinet.md' },
  { key: 'side-table', file: 'cabinet-side-table.md' },
  { key: 'coat-rack', file: 'cabinet-coat-rack.md' },
];

function payload(file) {
  // 去掉标题、说明块和首个 --- 分隔线，只留真正要交给模型的正文
  const text = readFileSync(join(promptsDir, file), 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const cut = lines.findIndex((line) => line.trim() === '---');
  const body = (cut >= 0 ? lines.slice(cut + 1) : lines).join('\n');
  // 成品是给图像模型的纯文本：去掉 markdown 粗体标记，只留标签文字本身
  return body.trim().replace(/\*\*/g, '');
}

// ---------- 构建期校验 ----------
function assert(cond, message) {
  if (!cond) throw new Error(`构建校验失败：${message}`);
}

const uniqueKeys = (list, label) => {
  const keys = new Set(list.map((i) => i.key));
  assert(keys.size === list.length, `${label} key 重复`);
};

uniqueKeys(TASKS, '任务片段');
uniqueKeys(STYLES, '材质片段');
uniqueKeys(COLOR_ADAPTERS, '环境色系适配片段');
uniqueKeys(CABINETS, '柜类片段');
assert(STYLES.length === 4, `材质片段应为 4 个，实际 ${STYLES.length}`);
assert(COLOR_ADAPTERS.length === 3, `环境色系适配片段应为 3 个，实际 ${COLOR_ADAPTERS.length}`);
assert(CABINETS.length === 9, `柜类片段应为 9 个，实际 ${CABINETS.length}`);
assert(TASKS.length === 2, `默认任务片段（模式A/B）应为 2 个，实际 ${TASKS.length}`);

const skeleton = payload('skeleton.md');
assert(skeleton.includes(SLOT), `skeleton.md 缺少 ${SLOT} 占位符`);
assert(skeleton.split(SLOT).length === 2, `skeleton.md 里 ${SLOT} 只能出现一次`);

const tasks = Object.fromEntries(TASKS.map(({ key, file }) => [key, payload(file)]));
const styles = Object.fromEntries(STYLES.map(({ key, file }) => [key, payload(file)]));
const colorAdapters = Object.fromEntries(COLOR_ADAPTERS.map(({ key, file }) => [key, payload(file)]));
const cabinets = Object.fromEntries(CABINETS.map(({ key, file }) => [key, payload(file)]));
const modeC = payload(MODE_C_FILE);

// 1) 任何片段正文都不允许残留未替换占位符（骨架里的 SLOT 除外，它由组装逻辑替换）
for (const [label, text] of [
  ...Object.entries(tasks).map(([k, v]) => [`task:${k}`, v]),
  ...Object.entries(styles).map(([k, v]) => [`style:${k}`, v]),
  ...Object.entries(colorAdapters).map(([k, v]) => [`colorAdapter:${k}`, v]),
  ...Object.entries(cabinets).map(([k, v]) => [`cabinet:${k}`, v]),
  [`modeC:${MODE_C_FILE}`, modeC],
]) {
  assert(!/[【】]/.test(text), `${label} 正文残留了 【】 占位符或未替换标记`);
}
assert(!skeleton.replace(SLOT, '').match(/[【】]/), 'skeleton.md 除风格插入位置外仍有 【】 标记');

// 2) 跨文件共用段落：只能有一种写法
//   · 摄影语言段：独立任务片段（模式C、转正面）复用，必须与 skeleton.md 逐字相同
//   · 产品保护段：模式C 中为两张图，只允许「与参考图一致」→「与图2一致」一处替换
const paragraph = (text, prefix) => {
  const line = text.split('\n').find((l) => l.trim().startsWith(prefix));
  if (!line) throw new Error(`找不到以「${prefix}」开头的段落`);
  return line.trim();
};

const vision = paragraph(skeleton, '采用真实专业室内摄影的视觉逻辑：');
for (const file of [MODE_C_FILE, 'rotate-to-front.md']) {
  assert(payload(file).includes(vision), `${file} 的摄影语言段与 skeleton.md 不一致（要求逐字相同）`);
}

const protection = paragraph(skeleton, '严格保持产品本身完全不变：').replace('与参考图一致', '与图2一致');
assert(modeC.includes(protection), `${MODE_C_FILE} 的产品保护段与 skeleton.md 不一致（只允许「与参考图一致」→「与图2一致」一处替换）`);

// 新增的镜头与空间比例段只允许在骨架（模式A/B）里，模式C 与转正面必须保持焦距服从原图
assert(skeleton.includes('镜头与空间比例：'), 'skeleton.md 缺少「镜头与空间比例：」段落');
assert(!modeC.includes('镜头与空间比例：'), 'reuse-scene.md 不得包含「镜头与空间比例：」段（模式C 焦距以图1为准）');
assert(!payload('rotate-to-front.md').includes('镜头与空间比例：'), 'rotate-to-front.md 不得包含「镜头与空间比例：」段');

// 3) 默认流程（模式A/B）不得再出现必须手工填写的尺寸槽位文案
for (const [label, text] of [...Object.entries(tasks), ['modeC', modeC]]) {
  assert(!/实际宽度|实际高度|宽度倍数|高度倍数/.test(text), `${label} 仍含手工尺寸/倍率槽位文案`);
}

console.log('构建校验：通过（key 完整 · 无残留占位符 · 共用段落逐字一致 · 无手工尺寸槽位）\n');

// ---------- 产出 ----------
mkdirSync(outDir, { recursive: true });
// composed 是纯生成物目录：先清空，避免旧命名（如 0.2.5 的 32 份组合）残留在新产物旁边
rmSync(composedDir, { recursive: true, force: true });
mkdirSync(composedDir, { recursive: true });

const rows = [];
for (const { key } of STYLES) {
  const modeA = `${tasks['new-scene']}\n\n${skeleton.replace(SLOT, styles[key]).trim()}\n`;
  writeFileSync(join(outDir, `${key}.txt`), modeA, 'utf8');
  rows.push({ kind: 'A-only', style: key, chars: modeA.trim().length });
}

let composedCount = 0;
for (const task of TASKS) {
  for (const { key: styleKey } of STYLES) {
    for (const { key: cabinetKey } of CABINETS) {
      const full = `${tasks[task.key]}\n\n${skeleton.replace(SLOT, styles[styleKey]).trim()}\n\n${cabinets[cabinetKey]}\n`;
      writeFileSync(join(composedDir, `${task.key}__${styleKey}__${cabinetKey}.txt`), full, 'utf8');
      composedCount += 1;
    }
  }
}
writeFileSync(join(composedDir, 'replace-product.txt'), `${modeC}\n`, 'utf8');
composedCount += 1;

// 可选环境色系适配片段：单份正文输出到 out/color-adapter-*.txt；out/composed/ 保持 73 份默认（不叠加）基线
for (const [key, text] of Object.entries(colorAdapters)) {
  writeFileSync(join(outDir, `color-adapter-${key}.txt`), `${text}\n`, 'utf8');
}

// 产物自检：组合数量 = 任务 × 材质 × 柜类 + 模式C 单份
const expected = TASKS.length * STYLES.length * CABINETS.length + 1;
assert(composedCount === expected, `组合数量 ${composedCount} != 预期 ${expected}`);

console.log('字符数（骨架 / 材质片段 / 模式A单份）');
console.log('风格'.padEnd(16), '骨架'.padStart(6), '片段'.padStart(6), '合计'.padStart(6));
console.log('-'.repeat(40));
for (const r of rows) {
  console.log(
    r.style.padEnd(16),
    String(skeleton.length).padStart(6),
    String(styles[r.style].length).padStart(6),
    String(r.chars).padStart(6),
  );
}
console.log(`\n任务片段: 任务A ${tasks['new-scene'].length} 字符 · 任务B ${tasks['rescene'].length} 字符 · 模式C ${modeC.length} 字符`);
console.log(`成品目录: ${outDir}`);
console.log(`组合目录: ${composedDir}`);
console.log(`  ${composedCount} 份 = 任务模式A/B ${TASKS.length} × 材质 ${STYLES.length} × 柜类 ${CABINETS.length} = ${TASKS.length * STYLES.length * CABINETS.length}，外加 replace-product.txt 1 份`);
