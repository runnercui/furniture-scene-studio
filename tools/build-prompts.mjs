// 组装 prompts/ 下的骨架与风格片段，产出两样东西：
//   1. prompts/out/*.txt                    可直接粘贴的成品提示词（按材质）
//   2. prompts/out/composed/*.txt           材质 × 柜类 32 份组合，供人工核对
// 用法：node tools/build-prompts.mjs
// 插件运行时的拼装逻辑由 tools/build-plugin-texts.mjs 内联进 index.html。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const promptsDir = join(root, 'prompts');
const outDir = join(promptsDir, 'out');

const SLOT = '【风格片段插入位置】';

const STYLES = [
  { key: 'bright-white', file: 'style-bright-white.md' },
  { key: 'dark-modern', file: 'style-dark-modern.md' },
  { key: 'natural-wood', file: 'style-natural-wood.md' },
  { key: 'wood-two-tone', file: 'style-wood-two-tone.md' },
];

// 柜类片段：与材质片段正交，拼在材质片段之后。
const CABINETS = [
  { key: 'shoe-cabinet', file: 'cabinet-shoe-cabinet.md' },
  { key: 'side-cabinet', file: 'cabinet-side-cabinet.md' },
  { key: 'dining-sideboard', file: 'cabinet-dining-sideboard.md' },
  { key: 'chest-of-drawers', file: 'cabinet-chest-of-drawers.md' },
  { key: 'vanity', file: 'cabinet-vanity.md' },
  { key: 'divider-cabinet', file: 'cabinet-divider-cabinet.md' },
  { key: 'entry-cabinet', file: 'cabinet-entry-cabinet.md' },
  { key: 'side-table', file: 'cabinet-side-table.md' },
];

function payload(file) {
  // 去掉标题、说明横幅和首个 --- 分隔线，只留真正要交给模型的正文
  const text = readFileSync(join(promptsDir, file), 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const cut = lines.findIndex((line) => line.trim() === '---');
  const body = (cut >= 0 ? lines.slice(cut + 1) : lines).join('\n');
  // 成品是给图像模型的纯文本：去掉 markdown 粗体标记，只留标签文字本身
  return body.trim().replace(/\*\*/g, '');
}

const skeleton = payload('skeleton.md');
if (!skeleton.includes(SLOT)) throw new Error(`skeleton.md 缺少 ${SLOT} 占位符`);

// 跨任务共用的段落只能有一种写法，靠构建期校验，不靠人记。
//   · 摄影语言段：所有复用了它的任务片段都必须与 skeleton.md 逐字相同
//   · 产品保护段：目前只有 reuse-scene.md 用到，且只允许一处替换（参考图 → 图2），
//     因为那一份提示词里有两张图，写「参考图」会指代不清。
//     rotate-to-front.md 不需要产品保护段 —— 那里的产品是场景的一部分，不是替换目标。
{
  const paragraph = (text, prefix) => {
    const line = text.split('\n').find((l) => l.trim().startsWith(prefix));
    if (!line) throw new Error(`找不到以「${prefix}」开头的段落`);
    return line.trim();
  };

  const vision = paragraph(skeleton, '采用真实专业室内摄影的视觉逻辑：');
  for (const file of ['reuse-scene.md', 'rotate-to-front.md']) {
    if (!payload(file).includes(vision)) {
      throw new Error(`${file} 的摄影语言段与 skeleton.md 不一致（这一份要求逐字相同）`);
    }
  }

  const protection = paragraph(skeleton, '严格保持产品本身完全不变：').replace('与参考图一致', '与图2一致');
  if (!payload('reuse-scene.md').includes(protection)) {
    throw new Error('reuse-scene.md 的产品保护段与 skeleton.md 不一致（只允许「与参考图一致」→「与图2一致」这一处替换）');
  }

  console.log('共用段落校验：通过（摄影语言逐字一致 ×2 · 产品保护仅一处替换）\n');
}

mkdirSync(outDir, { recursive: true });

const assembled = new Map();
const sizes = [];
for (const { key, file } of STYLES) {
  const fragment = payload(file);
  const full = `${skeleton.replace(SLOT, fragment)}\n`;
  writeFileSync(join(outDir, `${key}.txt`), full, 'utf8');
  assembled.set(key, full.trim());
  sizes.push({ key, skeleton: skeleton.length, fragment: fragment.length, full: full.length });
}

console.log('baseline: 版本A(暗)=813  版本B(亮)=1842\n');
console.log('风格'.padEnd(16), '骨架'.padStart(6), '片段'.padStart(6), '合计'.padStart(6), '  vs版本B');
console.log('-'.repeat(56));
for (const s of sizes) {
  const delta = ((s.full / 1842 - 1) * 100).toFixed(0);
  console.log(
    s.key.padEnd(16),
    String(s.skeleton).padStart(6),
    String(s.fragment).padStart(6),
    String(s.full).padStart(6),
    `  ${delta > 0 ? '+' : ''}${delta}%`,
  );
}
// 材质 × 柜类 32 份组合，供人工核对；插件运行时是按这两个维度查表拼装的。
const composedDir = join(outDir, 'composed');
mkdirSync(composedDir, { recursive: true });
const cabinetPayloads = CABINETS.map(({ key, file }) => ({ key, body: payload(file) }));
let composedCount = 0;
for (const { key: styleKey, file: styleFile } of STYLES) {
  const base = skeleton.replace(SLOT, payload(styleFile));
  for (const { key: cabinetKey, body: cabinet } of cabinetPayloads) {
    const full = `${base}\n\n${cabinet}\n`;
    writeFileSync(join(composedDir, `${styleKey}__${cabinetKey}.txt`), full, 'utf8');
    composedCount += 1;
  }
}

console.log(`\n成品目录: ${outDir}`);
console.log(`组合目录: ${composedDir}  (${composedCount} 份 = ${STYLES.length} 材质 × ${CABINETS.length} 柜类)`);
