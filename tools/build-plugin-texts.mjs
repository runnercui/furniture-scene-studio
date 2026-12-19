// 把骨架 + 4 材质片段 + 8 柜类片段内联进插件 index.html 的标记块。
// 目的：app-bridge 节点运行时纯查表拼装，不读文件、不走网络、不调用模型。
// 同目录相对路径脚本在 opaque origin iframe 里未经实测，所以直接内联，最稳。
// 用法：node tools/build-plugin-texts.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const promptsDir = join(root, 'prompts');
const htmlPath = join(root, 'dist', 'dxos-plugin', 'furniture-scene-composer', 'index.html');

const SLOT = '【风格片段插入位置】';
const START = '/* === GENERATED TEXTS:START === */';
const END = '/* === GENERATED TEXTS:END === */';

// 与 build-prompts.mjs 的 payload() 完全一致：取第一个 --- 之后的正文，去 markdown 粗体。
function payload(file) {
  const text = readFileSync(join(promptsDir, file), 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const cut = lines.findIndex((line) => line.trim() === '---');
  const body = (cut >= 0 ? lines.slice(cut + 1) : lines).join('\n');
  return body.trim().replace(/\*\*/g, '');
}

const skeleton = payload('skeleton.md');
if (!skeleton.includes(SLOT)) throw new Error(`skeleton.md 缺少 ${SLOT}`);
// 内联的是去掉占位符标记的骨架；拼装时把材质+柜类插到骨架末尾。
const skeletonBody = skeleton.replace(SLOT, '').trimEnd();

const MATERIALS = {
  'bright-white': payload('style-bright-white.md'),
  'dark-modern': payload('style-dark-modern.md'),
  'natural-wood': payload('style-natural-wood.md'),
  'wood-two-tone': payload('style-wood-two-tone.md'),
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
};

// 用 JSON 序列化保证 JS 字符串字面量安全（换行、引号、反斜杠都转义）。
const bundle = [
  START,
  `const SKELETON = ${JSON.stringify(skeletonBody)};`,
  `const MATERIALS = ${JSON.stringify(MATERIALS)};`,
  `const CABINETS = ${JSON.stringify(CABINETS)};`,
  END,
].join('\n');

const html = readFileSync(htmlPath, 'utf8');
const s = html.indexOf(START);
const e = html.indexOf(END);
if (s < 0 || e < 0 || e < s) {
  throw new Error(`index.html 缺少成对的 ${START} / ${END} 标记块`);
}
const next = html.slice(0, s) + bundle + html.slice(e + END.length);
writeFileSync(htmlPath, next, 'utf8');

const total = skeletonBody.length + Object.values(MATERIALS).reduce((a, b) => a + b.length, 0)
  + Object.values(CABINETS).reduce((a, b) => a + b.length, 0);
console.log(`内联完成: ${htmlPath}`);
console.log(`  骨架 ${skeletonBody.length} + ${Object.keys(MATERIALS).length} 材质 + ${Object.keys(CABINETS).length} 柜类 = ${total} 字符`);
console.log('  重跑本脚本是幂等的：只替换标记块之间的内容。');
