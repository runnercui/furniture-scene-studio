// 0.6.0：组装 prompts/ 下的任务片段、通用骨架、材质表现片段、场景片段、视角片段、环境风格片段、可选环境色系适配与柜类片段，产出：
//   1. prompts/out/{material}.txt                                模式A（新场景生成）· 材质成品（默认自动场景 + 自动视角 + 不指定风格）
//   2. prompts/out/composed/new-scene__{material}__{cabinet}.txt 模式A 默认组合（自动场景/自动视角/不指定风格/不叠加适配）
//   3. prompts/out/composed/restyle.txt                          模式B（同款洗图，单图自包含）
//   4. prompts/out/composed/replace-product.txt                  模式C（同场景换产品，双图自包含）
//   5. prompts/out/view-{key}.txt / scene-{key}.txt / aesthetic-{key}.txt  视角/场景/环境风格片段单份正文（含各自负向提示词）
//   6. prompts/out/color-adapter-{key}.txt                       可选环境色系适配片段单份正文（默认不叠加）
// 用法：node tools/build-prompts.mjs
// 插件运行时拼装逻辑由 tools/build-plugin-texts.mjs 内联进 index.html。
// 不进构建的文件：reuse-scene-sized.md（高级可选·精确尺寸版）、rotate-to-front.md（独立任务）、cover-rotate-to-front.md。
import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const promptsDir = join(root, 'prompts');
const outDir = join(promptsDir, 'out');
const composedDir = join(outDir, 'composed');

const SLOT = '【风格片段插入位置】';
const NEG_LABEL = '负向提示词：';

// 模式 A：任务片段 → 骨架〔材质片段插在末尾〕→ 场景 → 视角 → 环境风格 → 可选色系适配 → 柜类 → 汇总负向提示词
const TASKS = [
  { key: 'new-scene', file: 'task-new-scene.md' },
];

// 模式 B（同款洗图）：单图自包含提示词，不拼骨架/材质/场景/视角/环境风格/色系适配/柜类
const MODE_B_FILE = 'task-restyle.md';

// 模式 C：自包含双图提示词，不拼骨架/材质/场景/视角/环境风格/色系适配/柜类
const MODE_C_FILE = 'reuse-scene.md';

// 0.6.0 成套生成（模式 S，第四种任务模式）：任务片段 + 成套规则 + 成套视角，柜类按件拼入
const SET_TASK_FILE = 'task-set-scene.md';
const SET_RULES_FILE = 'set-rules.md';

// 材质表现（色系）片段：与任务正交
const STYLES = [
  { key: 'bright-white', file: 'style-bright-white.md' },
  { key: 'dark-modern', file: 'style-dark-modern.md' },
  { key: 'natural-wood', file: 'style-natural-wood.md' },
  { key: 'wood-two-tone', file: 'style-wood-two-tone.md' },
];

// 场景片段：房间类型与摆放关系，模式 A 使用；自带负向提示词行
const SCENES = [
  { key: 'auto', file: 'scene-auto.md' },
  { key: 'entry', file: 'scene-entry.md' },
  { key: 'bedroom', file: 'scene-bedroom.md' },
  { key: 'bedside', file: 'scene-bedside.md' },
  { key: 'bed-opposite', file: 'scene-bed-opposite.md' },
  { key: 'tv-wall', file: 'scene-tv-wall.md' },
  { key: 'sofa-side', file: 'scene-sofa-side.md' },
  { key: 'dining', file: 'scene-dining.md' },
  { key: 'plain-wall', file: 'scene-plain-wall.md' },
];

// 视角片段：机位角度与产品/背景透视一致性，模式 A 使用；自带负向提示词行
const VIEWS = [
  { key: 'auto', file: 'view-auto.md' },
  { key: 'front', file: 'view-front.md' },
  { key: 'front-left', file: 'view-front-left.md' },
  { key: 'front-right', file: 'view-front-right.md' },
];

// 成套视角片段（0.6.0）：模式 S 使用，多产品同框统一机位；自带负向提示词行
const SET_VIEWS = [
  { key: 'auto', file: 'view-auto-set.md' },
  { key: 'front', file: 'view-front-set.md' },
  { key: 'front-left', file: 'view-front-left-set.md' },
  { key: 'front-right', file: 'view-front-right-set.md' },
];

// 环境风格片段（0.5.0）：形式语言、色域边界与落地绿植，模式 A 使用；自带负向提示词行
const AESTHETICS = [
  { key: 'auto', file: 'aesthetic-auto.md' },
  { key: 'italian-minimal', file: 'aesthetic-italian-minimal.md' },
  { key: 'cream', file: 'aesthetic-cream.md' },
  { key: 'wabi-sabi', file: 'aesthetic-wabi-sabi.md' },
  { key: 'french-light', file: 'aesthetic-french-light.md' },
  { key: 'mid-century', file: 'aesthetic-mid-century.md' },
  { key: 'new-chinese', file: 'aesthetic-new-chinese.md' },
  { key: 'warm-walnut', file: 'aesthetic-warm-walnut.md' },
];

// 环境色系适配片段：模式 A 可选叠加；模式 B/C 不参与，隔厅柜仍可叠加
const COLOR_ADAPTERS = [
  { key: 'dark-wood', file: 'color-dark-wood.md' },
  { key: 'light-wood', file: 'color-light-wood.md' },
  { key: 'solid-lacquer', file: 'color-solid-lacquer.md' },
];

// 柜类片段：11 类（0.4.0 新增电视柜、茶几），拼在视角片段之后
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
  { key: 'tv-console', file: 'cabinet-tv-console.md' },
  { key: 'coffee-table', file: 'cabinet-coffee-table.md' },
];

// 0.6.0 成套生成：主产品与配套一/二的角色与中文名（配置顺序；配套槽位排除隔厅柜）
const CABINET_NAMES = {
  'shoe-cabinet': '鞋柜',
  'side-cabinet': '边柜/玄关柜',
  'dining-sideboard': '餐边柜',
  'chest-of-drawers': '斗柜',
  vanity: '妆台',
  'divider-cabinet': '隔厅柜',
  'entry-cabinet': '门厅柜',
  'side-table': '边几',
  'coat-rack': '衣帽架',
  'tv-console': '电视柜',
  'coffee-table': '茶几',
};
const COMPANION_TYPE_KEYS = CABINETS.map((c) => c.key).filter((k) => k !== 'divider-cabinet');

const DIVIDER_KEY = 'divider-cabinet';
const SET_TASK_KEY = 'set-scene';
const DEFAULT_TASK = 'new-scene';
const DEFAULT_STYLE = 'bright-white';
const DEFAULT_VIEW = 'auto';
const DEFAULT_SCENE = 'auto';
const DEFAULT_AESTHETIC = 'auto';
const DEFAULT_ADAPTER = 'none';

// 去掉标题、说明块和首个 --- 分隔线，只留真正要交给模型的正文
function payload(file) {
  const text = readFileSync(join(promptsDir, file), 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const cut = lines.findIndex((line) => line.trim() === '---');
  const body = (cut >= 0 ? lines.slice(cut + 1) : lines).join('\n');
  // 成品是给图像模型的纯文本：去掉 markdown 粗体标记，只留标签文字本身
  return body.trim().replace(/\*\*/g, '');
}

// 拆分正文与末尾的「负向提示词：」行；view/scene 必须恰有一条
function splitNegative(text, label) {
  const matches = text.split(NEG_LABEL).length - 1;
  if (matches === 0) return { positive: text.trim(), negative: '' };
  assert(matches === 1, `${label} 只能包含一条「${NEG_LABEL}」`);
  const idx = text.indexOf(NEG_LABEL);
  const before = text.slice(0, idx).trimEnd();
  const negative = text.slice(idx + NEG_LABEL.length).trim();
  assert(negative.length > 0, `${label} 的负向提示词为空`);
  return { positive: before.trim(), negative };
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
uniqueKeys(VIEWS, '视角片段');
uniqueKeys(SET_VIEWS, '成套视角片段');
uniqueKeys(SCENES, '场景片段');
uniqueKeys(AESTHETICS, '环境风格片段');
uniqueKeys(COLOR_ADAPTERS, '环境色系适配片段');
uniqueKeys(CABINETS, '柜类片段');
assert(STYLES.length === 4, `材质片段应为 4 个，实际 ${STYLES.length}`);
assert(VIEWS.length === 4, `视角片段应为 4 个，实际 ${VIEWS.length}`);
assert(SET_VIEWS.length === 4, `成套视角片段应为 4 个，实际 ${SET_VIEWS.length}`);
assert(SCENES.length === 9, `场景片段应为 9 个，实际 ${SCENES.length}`);
assert(AESTHETICS.length === 8, `环境风格片段应为 8 个（自动 + 7 风格），实际 ${AESTHETICS.length}`);
assert(COLOR_ADAPTERS.length === 3, `环境色系适配片段应为 3 个，实际 ${COLOR_ADAPTERS.length}`);
assert(CABINETS.length === 11, `柜类片段应为 11 个，实际 ${CABINETS.length}`);
assert(TASKS.length === 1, `默认任务片段（仅模式A）应为 1 个，实际 ${TASKS.length}`);
assert(TASKS[0].key === 'new-scene', '模式 A 任务 key 应为 new-scene');

const skeleton = payload('skeleton.md');
assert(skeleton.includes(SLOT), `skeleton.md 缺少 ${SLOT} 占位符`);
assert(skeleton.split(SLOT).length === 2, `skeleton.md 里 ${SLOT} 只能出现一次`);

const tasks = Object.fromEntries(TASKS.map(({ key, file }) => [key, payload(file)]));
const styles = Object.fromEntries(STYLES.map(({ key, file }) => [key, payload(file)]));
const colorAdapters = Object.fromEntries(COLOR_ADAPTERS.map(({ key, file }) => [key, payload(file)]));
const cabinets = Object.fromEntries(CABINETS.map(({ key, file }) => [key, payload(file)]));
const views = Object.fromEntries(VIEWS.map(({ key, file }) => [key, splitNegative(payload(file), `view:${key}`)]));
const setViews = Object.fromEntries(SET_VIEWS.map(({ key, file }) => [key, splitNegative(payload(file), `view-set:${key}`)]));
const scenes = Object.fromEntries(SCENES.map(({ key, file }) => [key, splitNegative(payload(file), `scene:${key}`)]));
const aesthetics = Object.fromEntries(AESTHETICS.map(({ key, file }) => [key, splitNegative(payload(file), `aesthetic:${key}`)]));
const modeB = payload(MODE_B_FILE);
const modeC = payload(MODE_C_FILE);
const setTask = payload(SET_TASK_FILE);
const setRules = splitNegative(payload(SET_RULES_FILE), 'set-rules');
assert(Object.keys(CABINET_NAMES).length === CABINETS.length && CABINETS.every((c) => typeof CABINET_NAMES[c.key] === 'string' && CABINET_NAMES[c.key].length > 0), 'CABINET_NAMES 必须覆盖全部柜类 key');
assert(COMPANION_TYPE_KEYS.length === 10 && !COMPANION_TYPE_KEYS.includes(DIVIDER_KEY), '成套配套类型应为 10 个且不含隔厅柜');

// 1) 任何片段正文都不允许残留未替换占位符（骨架里的 SLOT 除外，它由组装逻辑替换）
for (const [label, text] of [
  ...Object.entries(tasks).map(([k, v]) => [`task:${k}`, v]),
  ...Object.entries(styles).map(([k, v]) => [`style:${k}`, v]),
  ...Object.entries(colorAdapters).map(([k, v]) => [`colorAdapter:${k}`, v]),
  ...Object.entries(cabinets).map(([k, v]) => [`cabinet:${k}`, v]),
  ...Object.entries(views).map(([k, v]) => [`view:${k}`, `${v.positive}\n${v.negative}`]),
  ...Object.entries(setViews).map(([k, v]) => [`view-set:${k}`, `${v.positive}\n${v.negative}`]),
  ...Object.entries(scenes).map(([k, v]) => [`scene:${k}`, `${v.positive}\n${v.negative}`]),
  ...Object.entries(aesthetics).map(([k, v]) => [`aesthetic:${k}`, `${v.positive}\n${v.negative}`]),
  [`modeB:${MODE_B_FILE}`, modeB],
  [`modeC:${MODE_C_FILE}`, modeC],
  [`setTask:${SET_TASK_FILE}`, setTask],
  [`setRules:${SET_RULES_FILE}`, `${setRules.positive}\n${setRules.negative}`],
]) {
  assert(!/[【】]/.test(text), `${label} 正文残留了 【】 占位符或未替换标记`);
}
assert(!skeleton.replace(SLOT, '').match(/[【】]/), 'skeleton.md 除风格插入位置外仍有 【】 标记');
for (const [key, v] of Object.entries(views)) assert(v.negative.length > 0, `view:${key} 缺少负向提示词`);
for (const [key, v] of Object.entries(setViews)) assert(v.negative.length > 0, `view-set:${key} 缺少负向提示词`);
assert(setRules.negative.length > 0, 'set-rules 缺少负向提示词');
for (const [key, v] of Object.entries(scenes)) assert(v.negative.length > 0, `scene:${key} 缺少负向提示词`);
for (const [key, v] of Object.entries(aesthetics)) assert(v.negative.length > 0, `aesthetic:${key} 缺少负向提示词`);
// 其余片段不得夹带「负向提示词：」，避免绕过末尾汇总
for (const [label, text] of [
  ...Object.entries(tasks).map(([k, v]) => [`task:${k}`, v]),
  ...Object.entries(styles).map(([k, v]) => [`style:${k}`, v]),
  ...Object.entries(colorAdapters).map(([k, v]) => [`colorAdapter:${k}`, v]),
  ...Object.entries(cabinets).map(([k, v]) => [`cabinet:${k}`, v]),
  ...Object.entries(aesthetics).map(([k, v]) => [`aesthetic:${k}`, v.positive]),
  ['skeleton', skeleton.replace(SLOT, '')],
  ['modeB', modeB],
  ['modeC', modeC],
  ['setTask', setTask],
  ['setRules', setRules.positive],
]) {
  assert(!text.includes(NEG_LABEL), `${label} 不应包含「${NEG_LABEL}」（负向提示词只允许放在视角/场景/环境风格/成套规则片段，由构建统一汇总到末尾）`);
}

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

const protectionBase = paragraph(skeleton, '严格保持产品本身完全不变：');
const protection = protectionBase.replace('与参考图一致', '与图2一致');
assert(modeC.includes(protection), `${MODE_C_FILE} 的产品保护段与 skeleton.md 不一致（只允许「与参考图一致」→「与图2一致」一处替换）`);
assert(modeB.includes(protectionBase), `${MODE_B_FILE} 的产品保护段与 skeleton.md 不一致（单图要求逐字相同）`);

// 新增的镜头与空间比例段只允许在骨架（模式A/B）里，模式C 与转正面必须保持焦距服从原图
assert(skeleton.includes('镜头与空间比例：'), 'skeleton.md 缺少「镜头与空间比例：」段落');
assert(!modeC.includes('镜头与空间比例：'), 'reuse-scene.md 不得包含「镜头与空间比例：」段');
assert(!payload('rotate-to-front.md').includes('镜头与空间比例：'), 'rotate-to-front.md 不得包含「镜头与空间比例：」段');

// 3) 默认流程（模式A）不得再出现必须手工填写的尺寸槽位文案
for (const [label, text] of [...Object.entries(tasks), ['modeB', modeB], ['modeC', modeC], ['setTask', setTask]]) {
  assert(!/实际宽度|实际高度|宽度倍数|高度倍数/.test(text), `${label} 仍含手工尺寸/倍率槽位文案`);
}

// 4) 场景/视角模块的职责边界（0.4.0）：
//   · 骨架不再把房间叙事交给模型自由选择，改为指向场景片段
assert(!skeleton.includes('模型可以自由选择合适的房间叙事和陈设组合'), 'skeleton.md 仍保留「自由选择房间叙事和陈设组合」');
assert(skeleton.includes('以场景片段为准') || skeleton.includes('以对应片段为准'), 'skeleton.md 缺少以场景/视角片段为准的收口句');
//   · 旧柜类片段不得再硬写房间位置或机位角度（隔厅柜自带固定布局除外）
const legacyCabinetFragments = ['shoe-cabinet', 'side-cabinet', 'dining-sideboard', 'chest-of-drawers', 'vanity', 'entry-cabinet', 'side-table', 'coat-rack', 'tv-console', 'coffee-table'];
for (const key of legacyCabinetFragments) {
  const text = cabinets[key];
  assert(!/优先放在|适合放在|适合卧室|适合餐厅|约 30°|30°–45°|侧前方机位|正视角/.test(text), `cabinet:${key} 仍残留场景/视角硬编码`);
}
assert(cabinets[DIVIDER_KEY].includes('镜头位于入户门前方偏左'), 'divider-cabinet 应保留自身固定机位描述'); // 隔厅柜自包含，允许写机位

// 4b) 0.5.1 架构一致性：
//   · 落地绿植在包括单纯背景墙在内的所有场景都成立
assert(scenes['plain-wall'].positive.includes('落地绿植'), 'scene:plain-wall 应允许一盆落地绿植');
//   · 场景片段只写房间与摆放关系，不写镜头/机位方向（交给视角片段）
for (const [key, v] of Object.entries(scenes)) {
  assert(!/镜头/.test(v.positive), `scene:${key} 不应规定镜头/机位方向（由视角片段控制）`);
  assert(!/已选环境色系适配|已选色系适配/.test(v.positive), `scene:${key} 不应假设已选色系适配（默认不叠加）`);
}
//   · 环境风格：都含落地绿植且不再排除单纯背景墙；不改场景未出现的元素；与色系适配分工清晰
for (const [key, v] of Object.entries(aesthetics)) {
  assert(v.positive.includes('落地绿植') && !/不放绿植/.test(v.positive), `aesthetic:${key} 应包含落地绿植且不再排除单纯背景墙`);
  assert(v.positive.includes('场景片段未出现'), `aesthetic:${key} 缺少「不因风格添加场景未出现元素」约束`);
  assert(v.positive.includes('环境明度落点以该适配为准'), `aesthetic:${key} 缺少与色系适配的分工句`);
}
//   · 环境色系适配：只管明度落点/明度差/去黄防串色，不覆盖风格的材质与冷暖
for (const [key, v] of Object.entries(colorAdapters)) {
  assert(v.includes('本片段不覆盖所选环境风格'), `colorAdapter:${key} 缺少与风格的分工句`);
}
//   · 木纹/木色产品在默认木地板或木饰面的风格里必须有退让条件
for (const key of ['cream', 'french-light', 'mid-century', 'new-chinese', 'wabi-sabi', 'italian-minimal', 'warm-walnut']) {
  assert(aesthetics[key].positive.includes('若产品本身为木纹'), `aesthetic:${key} 缺少木纹/木色产品的环境木元素退让条件`);
}

// 4c) 0.5.2 软装品质与点缀色硬要求：
//   · 所有涉及饰品/软装/陈设/衣物的片段都必须写明「精致、有质感、有品位」
//   · 点缀色由「许可」改为硬要求，不得再残留许可式措辞
//   · 衣帽架必须补开放格/台面不得空置的摆件要求，以及衣物/挂件/包袋的点缀色要求
const QUALITY_PHRASE = '精致、有质感、有品位';
assert(skeleton.includes(QUALITY_PHRASE), `skeleton.md 缺少软装/饰品品质总则「${QUALITY_PHRASE}」`);
assert(skeleton.includes('色相明确'), 'skeleton.md 缺少点缀色硬要求');
for (const [key, v] of Object.entries(aesthetics)) {
  assert(v.positive.includes(QUALITY_PHRASE), `aesthetic:${key} 缺少「${QUALITY_PHRASE}」`);
  assert(v.positive.includes('色相明确'), `aesthetic:${key} 缺少点缀色硬要求`);
  assert(v.positive.includes('场景为单纯背景墙时'), `aesthetic:${key} 缺少单纯背景墙的点缀色落位说明`);
  assert(!/允许加入|允许少量低饱和彩色|允许酒红|允许鼠尾草绿|允许竹青|允许在/.test(v.positive), `aesthetic:${key} 仍保留许可式点缀措辞`);
}
for (const [key, v] of Object.entries(scenes)) {
  assert(v.positive.includes(QUALITY_PHRASE), `scene:${key} 缺少「${QUALITY_PHRASE}」`);
  assert(v.positive.includes('色相明确'), `scene:${key} 缺少点缀色硬要求`);
  assert(!/可有一处低饱和|可带一处低饱和|可为低饱和彩色|允许一到两处/.test(v.positive), `scene:${key} 仍保留许可式点缀措辞`);
}
for (const [key, text] of Object.entries(styles)) {
  assert(text.includes(QUALITY_PHRASE), `style:${key} 缺少「${QUALITY_PHRASE}」`);
  assert(text.includes('色相明确'), `style:${key} 缺少点缀色硬要求`);
  assert(!/(允许|可在|可有).{0,30}(低饱和彩色|低饱和点缀)/.test(text), `style:${key} 仍保留许可式点缀措辞`);
}
for (const [key, text] of Object.entries(colorAdapters)) {
  assert(text.includes(QUALITY_PHRASE), `colorAdapter:${key} 缺少「${QUALITY_PHRASE}」`);
  assert(text.includes('色相明确'), `colorAdapter:${key} 缺少点缀色硬要求`);
  assert(!/允许在织物/.test(text), `colorAdapter:${key} 仍保留许可式点缀措辞`);
}
for (const [key, text] of Object.entries(cabinets)) {
  assert(text.includes(QUALITY_PHRASE), `cabinet:${key} 缺少软装/饰品品质要求「${QUALITY_PHRASE}」`);
}
assert(cabinets['coat-rack'].includes('不得全部空置'), 'coat-rack 缺少开放格/台面不得空置的陈设要求');
assert(cabinets['coat-rack'].includes('开放格') && cabinets['coat-rack'].includes('台面'), 'coat-rack 缺少开放格/台面陈设落位说明');
assert(cabinets['coat-rack'].includes('低饱和点缀色') && cabinets['coat-rack'].includes('避免整套挂件全部素色'), 'coat-rack 缺少衣物/挂件/包袋的点缀色要求');

// 4d) 0.5.3 日照主光、光斑枝叶投影与灯具低亮度：
//   · 骨架新增日间光照段：晴朗日间侧窗斜射主光 + 光斑/窗框/枝叶投影 + 光斑轻扫产品底边但正面不过曝 + 灯具可开但低亮度
//   · 产品表现/场景/色系适配全部改为「充足、明亮而有方向感的日间侧窗光」，不得再以柔和为主调
//   · 环境风格的灯具一律由「保持关闭」改为「可亮起，低亮度暖色、不抢自然主光与产品」
assert(skeleton.includes('日间光照：') && skeleton.includes('晴朗日间经侧窗或开口斜射入室的自然阳光'), 'skeleton.md 缺少 0.5.3 日间光照段');
assert(skeleton.includes('斜向光斑') && skeleton.includes('枝叶') && skeleton.includes('窗框投影'), 'skeleton.md 缺少光斑/窗框/枝叶投影要求');
assert(skeleton.includes('允许开启') && skeleton.includes('低亮度、暖色、克制的氛围辅助光') && skeleton.includes('灯罩不过曝'), 'skeleton.md 缺少灯具可开但低亮度的约束');
assert(skeleton.includes('叶影与枝叶投影不落在产品表面'), 'skeleton.md 缺少叶影不落产品表面的约束');
assert(!skeleton.includes('光线柔和均匀'), 'skeleton.md 不应再保留均匀柔和的光线描述');
assert(cabinets['divider-cabinet'].includes('日间侧窗光') && cabinets['divider-cabinet'].includes('斜向光斑'), 'divider-cabinet 缺少 0.5.3 日照与光斑要求');
for (const [key, text] of Object.entries(styles)) {
  assert(text.includes('有方向感') && text.includes('光斑') && text.includes('枝叶'), `style:${key} 缺少有方向感侧窗光与光斑/枝叶投影要求`);
  assert(!/柔和而有方向性|柔和而自然的日间光线|明亮的日间光线为主基调/.test(text), `style:${key} 仍以柔和光为主调`);
}
for (const [key, v] of Object.entries(scenes)) {
  assert(v.positive.includes('有方向感') && v.positive.includes('光斑') && v.positive.includes('枝叶'), `scene:${key} 缺少有方向感侧窗光与光斑/枝叶投影要求`);
  assert(!/灯具关闭|台灯关闭|柔和进入|光线柔和/.test(v.positive), `scene:${key} 仍保留关灯或柔和光措辞`);
}
assert(scenes['plain-wall'].positive.includes('斜向光带') && scenes['plain-wall'].positive.includes('枝叶光影'), 'scene:plain-wall 缺少无窗斜射光带与枝叶光影说明');
assert(scenes['bedside'].negative.includes('太亮抢光') && scenes['sofa-side'].negative.includes('太亮抢光'), 'bedside/sofa-side 负向应按「太亮抢光」而非禁止开灯');
for (const [key, v] of Object.entries(aesthetics)) {
  assert(v.positive.includes('可亮起') && v.positive.includes('不抢自然主光与产品'), `aesthetic:${key} 缺少灯具可亮起但低亮度不抢主体的条款`);
  assert(!v.positive.includes('保持关闭'), `aesthetic:${key} 仍保留灯具保持关闭`);
  assert(v.positive.includes('枝叶光影') && v.positive.includes('不把叶影投在产品表面'), `aesthetic:${key} 缺少枝叶光影落位与不落产品表面的说明`);
}
for (const [key, text] of Object.entries(colorAdapters)) {
  assert(text.includes('有方向感') && text.includes('光斑') && text.includes('枝叶'), `colorAdapter:${key} 缺少有方向感侧窗光与光斑/枝叶投影要求`);
}

// 4e) 0.5.4 现代简洁盆器 / 窗角必须有纱帘 / 床对面与床边区分：
//   · 骨架新增「窗与窗帘」「落地绿植与盆器」两段总则；窗角/窗框出现即必须挂白色纱帘，无窗场景与自带构图柜类除外
//   · 7 个环境风格的盆器选型去掉红陶/粗陶/做旧/麻绳/藤编等乡村风，改为现代简洁、有质感的哑光盆器；风格句不残留旧式盆器词
//   · 床对面场景必须排除床头/枕头/床头柜/床头台灯等床边特征，只允许下缘露床尾，并明确不是床边
assert(skeleton.includes('窗与窗帘：') && skeleton.includes('窗角') && skeleton.includes('白色纱帘') && skeleton.includes('不得出现完全裸露'), 'skeleton.md 缺少 0.5.4 窗角必须有纱帘条款');
assert(skeleton.includes('落地绿植与盆器：') && skeleton.includes('微水泥盆') && skeleton.includes('不使用红陶盆') && skeleton.includes('不因本条新增植物'), 'skeleton.md 缺少 0.5.4 现代盆器条款');
assert(scenes['plain-wall'].positive.includes('哑光釉面') && !scenes['plain-wall'].positive.includes('藤编本色'), 'scene:plain-wall 盆器描述仍偏乡村风');
for (const [key, v] of Object.entries(aesthetics)) {
  const line = (v.positive.match(/落地绿植：[^；]*；/) || [''])[0];
  assert(line.includes('哑光') && !/藤编|粗陶|麻绳|做旧陶|红陶|陶土盆/.test(line), `aesthetic:${key} 的盆器仍是乡村或旧式描述`);
}
for (const key of ['cream', 'french-light', 'italian-minimal', 'mid-century', 'new-chinese', 'wabi-sabi', 'warm-walnut']) {
  assert(aesthetics[key].positive.includes('白色纱帘'), `aesthetic:${key} 缺少与骨架一致的纱帘描述`);
}
assert(scenes['bed-opposite'].positive.includes('不是床边') && scenes['bed-opposite'].positive.includes('床头板、枕头、床头柜或床头台灯') && scenes['bed-opposite'].positive.includes('最前景下缘'), 'scene:bed-opposite 缺少与床边场景的区分');
assert(scenes['bed-opposite'].negative.includes('不要做成床边场景') && scenes['bed-opposite'].negative.includes('床头板'), 'scene:bed-opposite 负向缺少床边特征排除');
assert(scenes['bedside'].positive.includes('床头、枕头、床头板') && scenes['bedside'].positive.includes('床体一侧'), 'scene:bedside 应保留床边特征以与床对面区分');

// 4f) 0.5.6 模式 B（同款洗图，单图自包含）：
//   · 保持主产品与空间构图不变；更换主产品以外所有物品的款式/材质/颜色；可调整墙地/护墙板等饰面
//   · 位置/数量/前后遮挡关系保持，轮廓尺度接近；光线方向/明暗关系/色温基调保持
//   · 品质「精致、有质感、有品位」+ 款式丰富 + 饱和度不要太高（不沿用「色相明确/一到两处」硬要求）
assert(modeB.includes('同款洗图'), `${MODE_B_FILE} 缺少「同款洗图」任务说明`);
assert(modeB.includes('保持画面中的主要家具产品') && modeB.includes('整体空间构图不变'), `${MODE_B_FILE} 缺少主产品与空间构图锁定`);
assert(modeB.includes('不给主产品换色、换材质或换款'), `${MODE_B_FILE} 缺少主产品不换色/材质/款约束`);
assert(modeB.includes('机位、相机高度、焦距、透视、朝向、画幅比例和取景范围与原图一致'), `${MODE_B_FILE} 缺少机位/透视/画幅锁定`);
assert(modeB.includes('房间的空间格局、吊顶结构与高度、门窗洞口的位置、尺寸和轮廓保持不变'), `${MODE_B_FILE} 缺少房间/吊顶/门窗洞口结构位置锁定`);
assert(modeB.includes('墙体材质与颜色、地面材质与颜色、护墙板款式'), `${MODE_B_FILE} 缺少可调整硬装饰面范围`);
assert(modeB.includes('位置、数量、前后遮挡关系保持不变') && modeB.includes('轮廓尺度与原物品接近'), `${MODE_B_FILE} 缺少位置/数量/遮挡/轮廓尺度约束`);
assert(modeB.includes('主产品上原有的可替换物件') && modeB.includes('受力关系') && modeB.includes('不遮挡主产品的关键结构'), `${MODE_B_FILE} 缺少主产品上可替换物件的保留规则`);
assert(modeB.includes('光线方向') && modeB.includes('明暗关系') && modeB.includes('色温基调'), `${MODE_B_FILE} 缺少光线/明暗/色温锁定`);
assert(modeB.includes(QUALITY_PHRASE), `${MODE_B_FILE} 缺少「${QUALITY_PHRASE}」`);
assert(modeB.includes('丰富多样') && modeB.includes('不要雷同'), `${MODE_B_FILE} 缺少款式丰富/不雷同要求`);
assert(modeB.includes('饱和度不要太高') && !modeB.includes('色相明确') && !modeB.includes('一到两处低饱和彩色点缀'), `${MODE_B_FILE} 饱和度要求应为「不要太高」而非硬性点缀色要求`);
assert(!modeB.includes('同一产品换场景') && !/rescene/.test(modeB), `${MODE_B_FILE} 不应残留旧模式 B 语义`);

// 4g) 0.5.8 视角片段：左右一律以观者面向产品正面时的画面左右定义；正视角强制覆盖参考图角度
assert(views['front'].positive.includes('无论产品参考图原本是什么角度') && views['front'].positive.includes('左右两块侧板都完全不露出') && views['front'].positive.includes('不得沿用参考图的斜侧角度'), 'view:front 缺少强制转正面/不沿用参考图角度的约束');
assert(views['front'].negative.includes('不要沿用参考图原有的 3/4 或侧前方角度'), 'view:front 负向缺少沿用参考图角度的排除');
assert(views['front-left'].positive.includes('观者面向产品正面时的左前方') && views['front-left'].positive.includes('位于画面左边的那块左侧板') && views['front-left'].positive.includes('画面右侧的侧板不露出'), 'view:front-left 缺少观者/画面左右定义');
assert(views['front-left'].positive.includes('无论产品参考图原本是什么角度') && views['front-left'].positive.includes('只改变观察角度与可见面'), 'view:front-left 缺少按机位重新呈现同一件产品的约束');
assert(views['front-left'].negative.includes('不要从观者右手边拍摄') && views['front-left'].negative.includes('不要露出右侧板'), 'view:front-left 负向缺少观者侧与右侧板排除');
assert(views['front-right'].positive.includes('观者面向产品正面时的右前方') && views['front-right'].positive.includes('位于画面右边的那块右侧板') && views['front-right'].positive.includes('画面左侧的侧板不露出'), 'view:front-right 缺少观者/画面左右定义');
assert(views['front-right'].positive.includes('无论产品参考图原本是什么角度') && views['front-right'].positive.includes('只改变观察角度与可见面'), 'view:front-right 缺少按机位重新呈现同一件产品的约束');
assert(views['front-right'].negative.includes('不要从观者左手边拍摄') && views['front-right'].negative.includes('不要露出左侧板'), 'view:front-right 负向缺少观者侧与左侧板排除');
assert(views['auto'].positive.includes('按产品参考图原本的朝向与可见面呈现产品'), 'view:auto 应保持跟随参考图朝向');

// 4h) 0.5.9 视角优先与入户场景冲突修正：固定视角声明优先于参考图角度与场景位置描述；入户场景不再埋斜侧/侧墙暗示
for (const key of ['front', 'front-left', 'front-right']) {
  assert(views[key].positive.includes('本条机位优先级最高'), `view:${key} 缺少视角优先级声明`);
  assert(views[key].positive.includes('并不要求沿用参考图的拍摄角度或透视'), `view:${key} 缺少产品保真不等于沿用参考图角度的说明`);
  assert(views[key].positive.includes('只限定相对摆放位置'), `view:${key} 缺少场景位置描述让位声明`);
}
assert(scenes['entry'].positive.includes('门厅主墙前') && !scenes['entry'].positive.includes('玄关侧墙前'), 'scene:entry 不应允许产品摆在玄关侧墙前');
assert(!scenes['entry'].positive.includes('画面左侧或侧后方可露出'), 'scene:entry 不应保留画面左侧或侧后方的斜侧机位暗示');
assert(scenes['entry'].positive.includes('共用同一正面透视') && scenes['entry'].positive.includes('不得把入户门安排在垂直于产品后墙的侧墙上'), 'scene:entry 缺少正视角下入户门与产品共用正面透视的约束');
assert(views['front-left'].positive.includes('不得改变本条机位的左右方向') && views['front-right'].positive.includes('不得改变本条机位的左右方向'), 'view:front-left/right 缺少场景/风格描述不得改动左右方向的声明');

// 4i) 0.6.0 成套生成（多产品参考图）：图序角色、分件身份、统一透视、组合体渲染图、成套视角与电视柜组合形态
assert(setTask.includes('图1 为主产品') && setTask.includes('图2 为配套一') && setTask.includes('图3 为配套二'), 'task:set-scene 缺少图序角色约定');
assert(setTask.includes('同一张参考图内若本身画有多件固定组合或成套柜体') && setTask.includes('整组视为该槽位的一件产品'), 'task:set-scene 缺少固定组合图视为一件产品的规则');
assert(setTask.includes('每张参考图只决定其对应那一件产品的外观'), 'task:set-scene 缺少每图只管对应产品身份的来源约定');
for (const [label, text] of [['task-new-scene', tasks[DEFAULT_TASK]], ['task-set-scene', setTask]]) {
  assert(text.includes('干净的产品棚拍或渲染图（中性底、无房间背景与道具、整组完整无遮挡、各件视角统一）'), `${label} 缺少固定组合体参考图的干净棚拍/渲染要求`);
  assert(text.includes('茶几、边几等需要独立摆放的家具不并入组合图'), `${label} 缺少需独立摆放家具另占槽位的规则`);
}
assert(tasks[DEFAULT_TASK].includes('整组视为同一件产品') && tasks[DEFAULT_TASK].includes('高柜—矮柜—高柜组合'), 'task:new-scene 缺少组合体参考图视为一件产品的规则');
assert(setRules.positive.includes('固定组合体参考图') && setRules.positive.includes('整组视为该槽位的一件产品'), 'set-rules 缺少固定组合体按单槽位整组保留的规则');
assert(setRules.positive.includes('干净的产品棚拍或渲染图（中性底、无房间背景与道具、整组完整无遮挡、各件视角统一）') && setRules.positive.includes('茶几、边几等需要独立摆放的家具不并入组合图'), 'set-rules 缺少组合体棚拍图要求与独立家具另占槽位');
assert(setRules.negative.includes('不要把固定组合参考图中的高柜削低、拆散、合并成单一矮柜或简化') && setRules.negative.includes('不要把带室内背景的成图或拼贴图当产品参考图拼进画面'), 'set-rules 负向缺少组合体防拆散/防背景拼贴排除');
assert(setRules.positive.includes('同属「产品」本体') && setRules.positive.includes('通指本组成套产品'), 'set-rules 缺少多产品「产品」口径重定义');
assert(setRules.positive.includes('只以它自己的参考图为准') && setRules.positive.includes('不得互相串色、串木纹、串材质、串部件'), 'set-rules 缺少分件身份独立锁定与防串色');
assert(setRules.positive.includes('同一柜类出现多件时') && setRules.positive.includes('不合并成一件、不复制成同款'), 'set-rules 缺少同类多件（四斗柜+五斗柜）不合并/不复制约束');
assert(setRules.positive.includes('主产品是整套的视觉锚点') && setRules.positive.includes('五到七成') && setRules.positive.includes('整套合计约占画面六到八成'), 'set-rules 缺少主产品 5–7 成 / 整组 6–8 成占比约束');
assert(setRules.positive.includes('每件产品按其自身柜类条款的落位习惯放置'), 'set-rules 缺少按各件柜类条款落位约束');
assert(setRules.positive.includes('共用同一台相机、同一消失方向、同一主光方向与色温'), 'set-rules 缺少统一相机/光线/透视约束');
assert(setRules.positive.includes('不把本次列明的配套产品视为违规的') && setRules.positive.includes('包括单纯背景墙场景在内') && setRules.positive.includes('不再新增任何名单外的家具、同类柜体或陈设'), 'set-rules 缺少对场景单产品限制的适配与新增家具限制');
assert(setRules.negative.includes('不要遗漏本次成套中的任何一件产品') && setRules.negative.includes('不要只画出主产品或只画出配套产品'), 'set-rules 负向缺少遗漏/单件排除');
assert(setRules.negative.includes('不要在不同产品之间串色、串木纹'), 'set-rules 负向缺少串色串木纹排除');
assert(setRules.negative.includes('不要让每件产品各自一套透视'), 'set-rules 负向缺少各自透视排除');

const setViewKeys = ['auto', 'front', 'front-left', 'front-right'];
assert(JSON.stringify(Object.keys(setViews)) === JSON.stringify(setViewKeys), 'setViews 的 key 顺序/集合应与 VIEWS 一致');
assert(setViews['auto'].positive.includes('以图1主产品参考图的拍摄角度、朝向与可见面作为整套产品与全图的统一机位锚点'), 'view-set:auto 缺少以图1主机位为锚点的约束');
assert(setViews['auto'].positive.includes('配套产品按这一主机位') && setViews['auto'].positive.includes('不另起一套透视'), 'view-set:auto 缺少配套产品按主机位统一透视约束');
assert(setViews['auto'].positive.includes('不强行把主产品转到正面'), 'view-set:auto 不应强制转正面');
for (const key of setViewKeys) {
  assert(setViews[key].positive.includes('整套') && setViews[key].positive.includes('不遗漏') === false, `view-set:${key} 缺少整套口径`);
  assert(!setViews[key].positive.includes('只看到产品正面这一个立面'), `view-set:${key} 不应残留单产品正立面口径`);
}
assert(setViews['front'].positive.includes('图1主产品只呈现正面立面') && setViews['front'].positive.includes('极窄的内侧边') && setViews['front'].positive.includes('不得成为展示面'), 'view-set:front 缺少主产品不露侧板/配套仅极窄内侧边的物理透视约束');
assert(setViews['front'].positive.includes('无论各张参考图原本是什么角度'), 'view-set:front 缺少覆盖参考图角度的约束');
assert(setViews['front'].positive.includes('本条机位优先级最高'), 'view-set:front 缺少机位优先级声明');
assert(setViews['front'].negative.includes('不要遗漏任一产品') && setViews['front'].negative.includes('不要产品之间互相遮挡正面或关键结构'), 'view-set:front 负向缺少防遗漏/防互遮');
for (const key of ['front-left', 'front-right']) {
  assert(setViews[key].positive.includes('本条机位优先级最高'), `view-set:${key} 缺少机位优先级声明`);
  assert(setViews[key].positive.includes('相机高度取图1主产品高度中部附近'), `view-set:${key} 缺少成套相机高度基准`);
  assert(setViews[key].positive.includes('不得其中某件露出左侧板而另一件露出右侧板') || setViews[key].positive.includes('不得其中某件露出右侧板而另一件露出左侧板'), `view-set:${key} 缺少整套可见侧板一致的约束`);
}
assert(setViews['front-left'].positive.includes('观者面向图1主产品正面时的画面左右为准') && setViews['front-left'].positive.includes('位于画面左边的那块左侧板'), 'view-set:front-left 缺少观者/画面左右定义');
assert(setViews['front-left'].negative.includes('不要有的产品露左侧板而有的露右侧板'), 'view-set:front-left 负向缺少侧板方向一致排除');
assert(setViews['front-right'].positive.includes('位于画面右边的那块右侧板') && setViews['front-right'].negative.includes('不要有的产品露右侧板而有的露左侧板'), 'view-set:front-right 左右未镜像');
assert(cabinets['tv-console'].includes('高低组合（高柜—矮电视柜—高柜）') && cabinets['tv-console'].includes('不削低或移除高柜'), 'cabinet:tv-console 缺少高低组合按参考图保留的规则');
assert(cabinets['tv-console'].includes('不把悬空款改成落地款或反之') && cabinets['tv-console'].includes('高柜之间的中段矮柜上方'), 'cabinet:tv-console 缺少支撑方式/居中电视组合规则');
assert(!cabinets['tv-console'].includes('电视柜通常为低矮横向体量'), 'cabinet:tv-console 不应再用固定低矮单品口径压组合式电视柜');

// 4j) 0.7.0 暖调胡桃木·轻奢环境风格 + 光学质感与氛围：
//   · 新风格只作用于环境，含胡桃木饰面/退让条款/低饱和暖调点缀/现代哑光盆器/完整负向
assert(aesthetics['warm-walnut'].positive.includes('通顶胡桃木饰面') && aesthetics['warm-walnut'].positive.includes('竖向直纹') && aesthetics['warm-walnut'].positive.includes('哑光或缎面清漆'), 'aesthetic:warm-walnut 缺少胡桃木饰面硬装描述');
assert(aesthetics['warm-walnut'].positive.includes('若产品本身为木纹') && aesthetics['warm-walnut'].positive.includes('明度差或纹理方向差'), 'aesthetic:warm-walnut 缺少木纹/深色产品的木饰面退让与明度差/纹理方向差条款');
assert(aesthetics['warm-walnut'].positive.includes('低饱和暖调点缀色') && aesthetics['warm-walnut'].positive.includes('面积合计不超过画面约一成'), 'aesthetic:warm-walnut 缺少低饱和暖调点缀色面积约束');
assert(aesthetics['warm-walnut'].positive.includes('拉丝古铜') && aesthetics['warm-walnut'].positive.includes('细窄方向性高光'), 'aesthetic:warm-walnut 缺少金属克制高光描述');
assert(aesthetics['warm-walnut'].positive.includes('深色石质直筒盆') && aesthetics['warm-walnut'].positive.includes('不把叶影投在产品表面'), 'aesthetic:warm-walnut 缺少现代盆器/叶影落位约束');
for (const kw of ['欧式古典', '亮面香槟金', '水晶吊灯', '冷灰冷白', '糖果色', '做旧', '同色胡桃木饰面', '淹没串色', '加到产品本身', '柜顶、格内或台面', '塑料假绿', '改变产品本身的颜色、材质或纹理']) {
  assert(aesthetics['warm-walnut'].negative.includes(kw), `aesthetic:warm-walnut 负向缺少「${kw}」`);
}
//   · 骨架光学质感段：独立段落、位于日间光照与镜头比例之间，涵盖材质差异/受控反射/折射/接触阴影/纵深与负向
const opticalLine = skeleton.split('\n').find((l) => l.trim().startsWith('光学质感与氛围：'));
assert(opticalLine, 'skeleton.md 缺少「光学质感与氛围：」段落');
const optical = opticalLine.trim();
assert(optical.length >= 180 && optical.length <= 320, `骨架光学段长度 ${optical.length} 超出紧凑区间 180–320`);
assert(skeleton.indexOf('日间光照：') < skeleton.indexOf('光学质感与氛围：') && skeleton.indexOf('光学质感与氛围：') < skeleton.indexOf('镜头与空间比例：'), '骨架光学段应位于日间光照之后、镜头与空间比例之前');
for (const kw of ['吸光', '半哑柔光', '清透', '高光与倒影沿主光方向', '柔和、受控', '保留材质本色与纹理', '轻微折射位移', '弯月面高光', '接触阴影', '缝隙遮蔽', '背光侧略冷暗', '纵深', '均匀 CG 反光', '全哑平涂', '雾蒙低对比', '过度泛光', '强 HDR']) {
  assert(optical.includes(kw), `骨架光学段缺少「${kw}」`);
}
const opticalKeywordsByStyle = {
  'bright-white': ['漫反射高光', '淡淡窗光映带', '不出现镜面亮斑'],
  'natural-wood': ['缎面清漆的柔和反光带', '沿木纹走向', '不出现塑料式镜面反光'],
  'wood-two-tone': ['缎面清漆的柔和反光带', '两区反光性格', '高光不串区'],
  'dark-modern': ['受控高光', '不整片镜面反光', '不死黑无层次'],
};
for (const [key, kws] of Object.entries(opticalKeywordsByStyle)) {
  for (const kw of kws) assert(styles[key].includes(kw), `style:${key} 缺少光学质感句「${kw}」`);
}
assert(modeB.includes('反射克制真实') && modeB.includes('轻微折射') && modeB.includes('实心塑料玻璃感'), `${MODE_B_FILE} 缺少反射/折射/玻璃质感约束`);
assert(modeC.includes('通透、透射与轻微折射') && modeC.includes('不遮盖产品结构线'), `${MODE_C_FILE} 缺少通透/透射/折射约束`);
//   · 去重后品质总则仍覆盖全部片段，但骨架只保留一次品质短语，避免默认正文重复堆叠
assert(skeleton.split(QUALITY_PHRASE).length - 1 === 1, 'skeleton.md 的品质短语应去重为 1 处');

// ---------- 组装 ----------
const dividerCabinet = cabinets[DIVIDER_KEY];
function compose({ task = DEFAULT_TASK, style = DEFAULT_STYLE, scene = DEFAULT_SCENE, view = DEFAULT_VIEW, aesthetic = DEFAULT_AESTHETIC, adapter = DEFAULT_ADAPTER, cabinet }) {
  const parts = [tasks[task].trim(), skeleton.replace(SLOT, styles[style]).trim()];
  const negatives = [];
  if (cabinet !== DIVIDER_KEY) {
    parts.push(scenes[scene].positive.trim());
    parts.push(views[view].positive.trim());
    parts.push(aesthetics[aesthetic].positive.trim());
    negatives.push(scenes[scene].negative.trim(), views[view].negative.trim(), aesthetics[aesthetic].negative.trim());
  }
  if (adapter !== 'none') parts.push(colorAdapters[adapter].trim());
  parts.push(cabinets[cabinet].trim());
  if (negatives.length) parts.push(`${NEG_LABEL}${negatives.join(' ')}`);
  return parts.join('\n\n').trim();
}

// 0.6.0 成套生成拼装：任务 → 骨架(材质) → 成套规则 → 场景 → 成套视角 → 环境风格 → 可选色系适配 → 分件柜类(按图序锁定) → 负向汇总(场景+成套视角+环境风格+成套规则)
function setRoles(main, companion1, companion2 = 'none') {
  assert(main !== DIVIDER_KEY, '隔厅柜不支持成套生成');
  assert(companion1 !== 'none' && COMPANION_TYPE_KEYS.includes(companion1), `配套一无效: ${companion1}`);
  assert(companion2 === 'none' || COMPANION_TYPE_KEYS.includes(companion2), `配套二无效: ${companion2}`);
  const roles = [
    { index: 1, role: '主产品', type: main },
    { index: 2, role: '配套一', type: companion1 },
  ];
  if (companion2 !== 'none') roles.push({ index: 3, role: '配套二', type: companion2 });
  return roles;
}
function setRoleList(roles) {
  return `本次成套清单：${roles.map((r) => `图${r.index} ${r.role}：${CABINET_NAMES[r.type]}`).join('；')}。`;
}
function setCabinetSections(roles) {
  const groups = [];
  for (const r of roles) {
    let g = groups.find((x) => x.type === r.type);
    if (!g) { g = { type: r.type, roles: [] }; groups.push(g); }
    g.roles.push(r);
  }
  return groups.map((g) => {
    const name = CABINET_NAMES[g.type];
    const labels = g.roles.map((r) => `图${r.index} ${r.role}`).join('、');
    const header = g.roles.length > 1
      ? `【${labels}：${name}｜以下条款分别适用于这些产品，各件独立锁定：不合并成一件、不把一件的尺寸/抽数/木纹复制给另一件】`
      : `【${labels}：${name}｜以下条款中的「产品」只指 ${labels}（${name}）】`;
    return `${header}\n${cabinets[g.type].trim()}`;
  });
}
function composeSet({ style = DEFAULT_STYLE, scene = DEFAULT_SCENE, view = DEFAULT_VIEW, aesthetic = DEFAULT_AESTHETIC, adapter = DEFAULT_ADAPTER, main, companion1, companion2 = 'none' }) {
  const roles = setRoles(main, companion1, companion2);
  const parts = [
    `${setTask.trim()}\n\n${setRoleList(roles)}`,
    skeleton.replace(SLOT, styles[style]).trim(),
    setRules.positive.trim(),
    scenes[scene].positive.trim(),
    setViews[view].positive.trim(),
    aesthetics[aesthetic].positive.trim(),
  ];
  if (adapter !== 'none') parts.push(colorAdapters[adapter].trim());
  parts.push(...setCabinetSections(roles));
  const negs = [scenes[scene].negative.trim(), setViews[view].negative.trim(), aesthetics[aesthetic].negative.trim(), setRules.negative.trim()];
  parts.push(`${NEG_LABEL}${negs.join(' ')}`);
  return parts.join('\n\n').trim();
}

mkdirSync(outDir, { recursive: true });
mkdirSync(composedDir, { recursive: true });
// 0.5.6 移除旧模式 B（rescene 组合 22 份）；新同款洗图为单图自包含，不再按材质×柜类展开
for (const name of readdirSync(composedDir)) {
  if (/^rescene__.*\.txt$/.test(name)) unlinkSync(join(composedDir, name));
}

// 单份视角/场景片段正文（含负向提示词，供人工核对）
for (const { key } of VIEWS) {
  const v = views[key];
  writeFileSync(join(outDir, `view-${key}.txt`), `${v.positive}\n\n${NEG_LABEL}${v.negative}\n`, 'utf8');
}
for (const { key } of SET_VIEWS) {
  const v = setViews[key];
  writeFileSync(join(outDir, `view-${key}-set.txt`), `${v.positive}\n\n${NEG_LABEL}${v.negative}\n`, 'utf8');
}
writeFileSync(join(outDir, 'set-rules.txt'), `${setRules.positive}\n\n${NEG_LABEL}${setRules.negative}\n`, 'utf8');
writeFileSync(join(outDir, 'task-set-scene.txt'), `${setTask}\n`, 'utf8');
for (const { key } of SCENES) {
  const s = scenes[key];
  writeFileSync(join(outDir, `scene-${key}.txt`), `${s.positive}\n\n${NEG_LABEL}${s.negative}\n`, 'utf8');
}
for (const { key } of AESTHETICS) {
  const a = aesthetics[key];
  writeFileSync(join(outDir, `aesthetic-${key}.txt`), `${a.positive}\n\n${NEG_LABEL}${a.negative}\n`, 'utf8');
}

// 默认模式A成品（不含柜类）：任务A + 骨架/材质 + 自动场景 + 自动视角 + 负向汇总
for (const { key: styleKey } of STYLES) {
  // 默认模式A成品（不含柜类）：任务A + 骨架/材质 + 自动场景 + 自动视角 + 负向汇总
  const parts = [tasks[DEFAULT_TASK].trim(), skeleton.replace(SLOT, styles[styleKey]).trim()];
  parts.push(scenes[DEFAULT_SCENE].positive.trim(), views[DEFAULT_VIEW].positive.trim(), aesthetics[DEFAULT_AESTHETIC].positive.trim());
  parts.push(`${NEG_LABEL}${scenes[DEFAULT_SCENE].negative.trim()} ${views[DEFAULT_VIEW].negative.trim()} ${aesthetics[DEFAULT_AESTHETIC].negative.trim()}`);
  writeFileSync(join(outDir, `${styleKey}.txt`), `${parts.join('\n\n')}\n`, 'utf8');
}

// 默认基线（自动场景 / 自动视角 / 不指定风格 / 不叠加色系适配）——沿用原文件名，直接覆盖，不整目录清空
const baselineFiles = new Set();
let composedCount = 0;
for (const task of TASKS) {
  for (const { key: styleKey } of STYLES) {
    for (const { key: cabinetKey } of CABINETS) {
      const name = `${task.key}__${styleKey}__${cabinetKey}.txt`;
      baselineFiles.add(name);
      writeFileSync(join(composedDir, name), `${compose({ task: task.key, style: styleKey, cabinet: cabinetKey })}\n`, 'utf8');
      composedCount += 1;
    }
  }
}
writeFileSync(join(composedDir, 'restyle.txt'), `${modeB}\n`, 'utf8');
baselineFiles.add('restyle.txt');
composedCount += 1;
writeFileSync(join(composedDir, 'replace-product.txt'), `${modeC}\n`, 'utf8');
baselineFiles.add('replace-product.txt');
composedCount += 1;

for (const [key, text] of Object.entries(colorAdapters)) {
  writeFileSync(join(outDir, `color-adapter-${key}.txt`), `${text}\n`, 'utf8');
}

// 产物自检：默认基线数量 = 模式A任务 × 材质 × 柜类 + 同款洗图 1 份 + 模式C 1 份
const expected = TASKS.length * STYLES.length * CABINETS.length + 2;
assert(composedCount === expected, `默认基线数量 ${composedCount} != 预期 ${expected}`);

// 5) 全组合虚拟遍历校验（模式A × 材质 × 场景 × 视角 × 环境风格 × 色系适配 × 柜类 = 50688）
const adapterKeys = ['none', ...Object.keys(colorAdapters)];
const aestheticKeys = Object.keys(aesthetics);
let comboCount = 0;
let minLen = Infinity;
let maxLen = 0;
for (const task of TASKS) {
  for (const { key: styleKey } of STYLES) {
    for (const { key: sceneKey } of SCENES) {
      for (const { key: viewKey } of VIEWS) {
        for (const aestheticKey of aestheticKeys) {
          for (const adapterKey of adapterKeys) {
            for (const { key: cabinetKey } of CABINETS) {
              const prompt = compose({ task: task.key, style: styleKey, scene: sceneKey, view: viewKey, aesthetic: aestheticKey, adapter: adapterKey, cabinet: cabinetKey });
              comboCount += 1;
              minLen = Math.min(minLen, prompt.length);
              maxLen = Math.max(maxLen, prompt.length);
              const isDivider = cabinetKey === DIVIDER_KEY;
              assert(
                prompt.endsWith(`${NEG_LABEL}${scenes[sceneKey].negative.trim()} ${views[viewKey].negative.trim()} ${aesthetics[aestheticKey].negative.trim()}`) === !isDivider,
                `组合负向提示词位置错误: ${task.key}/${styleKey}/${sceneKey}/${viewKey}/${aestheticKey}/${adapterKey}/${cabinetKey}`
              );
              if (isDivider) {
                assert(!prompt.includes(scenes[sceneKey].positive.trim()), `隔厅柜不应拼入场景片段: ${sceneKey}`);
                assert(!prompt.includes(views[viewKey].positive.trim()), `隔厅柜不应拼入视角片段: ${viewKey}`);
                assert(!prompt.includes(aesthetics[aestheticKey].positive.trim()), `隔厅柜不应拼入环境风格片段: ${aestheticKey}`);
                assert(!prompt.includes(NEG_LABEL), '隔厅柜不应追加汇总负向提示词');
                assert(prompt.includes(dividerCabinet.trim()), '隔厅柜正文缺失');
              } else {
                assert(prompt.includes(scenes[sceneKey].positive.trim()), `场景正文缺失: ${sceneKey}`);
                assert(prompt.includes(views[viewKey].positive.trim()), `视角正文缺失: ${viewKey}`);
                assert(prompt.includes(aesthetics[aestheticKey].positive.trim()), `环境风格正文缺失: ${aestheticKey}`);
                const sceneIdx = prompt.indexOf(scenes[sceneKey].positive.trim());
                const viewIdx = prompt.indexOf(views[viewKey].positive.trim());
                const aestheticIdx = prompt.indexOf(aesthetics[aestheticKey].positive.trim());
                const cabinetIdx = prompt.indexOf(cabinets[cabinetKey].trim());
                assert(sceneIdx < viewIdx && viewIdx < aestheticIdx && aestheticIdx < cabinetIdx, `片段顺序错误: ${task.key}/${styleKey}/${sceneKey}/${viewKey}/${aestheticKey}/${adapterKey}/${cabinetKey}`);
                assert((prompt.split(NEG_LABEL).length - 1) === 1, `负向提示词标签应只在末尾汇总出现一次: ${task.key}/${styleKey}/${sceneKey}/${viewKey}/${aestheticKey}/${adapterKey}/${cabinetKey}`);
              }
              if (adapterKey !== 'none') assert(prompt.includes(colorAdapters[adapterKey].trim()), `色系适配正文缺失: ${adapterKey}`);
              else assert(!Object.values(colorAdapters).some((t) => prompt.includes(t.trim())), '不叠加色系适配时不应出现适配正文');
            }
          }
        }
      }
    }
  }
}
assert(comboCount === 50688, `全组合数 ${comboCount} != 50688`);
// 模式B / 模式C 独立性：都不包含任何场景/视角/负向标签/材质/柜类正文
assert(!modeB.includes(NEG_LABEL), 'task-restyle.md 不应含负向提示词标签');
assert(!modeC.includes(NEG_LABEL), 'reuse-scene.md 不应含负向提示词标签');
for (const t of [...Object.values(styles), ...Object.values(views).map((v) => v.positive), ...Object.values(scenes).map((s) => s.positive), ...Object.values(aesthetics).map((a) => a.positive), ...Object.values(cabinets).map((c) => c.trim())]) {
  assert(!modeB.includes(t), 'task-restyle.md 不应拼入材质/场景/视角/环境风格/柜类正文');
  assert(!modeC.includes(t), 'reuse-scene.md 不应拼入材质/场景/视角/环境风格/柜类正文');
}
assert(!modeB.includes(tasks[DEFAULT_TASK].trim()), 'task-restyle.md 不应拼入模式A任务片段');
assert(!modeC.includes(tasks[DEFAULT_TASK].trim()), 'reuse-scene.md 不应拼入模式A任务片段');
assert(!modeB.includes(setTask.trim()) && !modeC.includes(setTask.trim()), '模式B/C 不应拼入成套生成任务片段');
for (const t of [setTask, setRules.positive, ...Object.values(setViews).map((v) => v.positive), ...Object.values(setViews).map((v) => v.negative)]) {
  assert(!modeB.includes(t) && !modeC.includes(t), '模式B/C 不应拼入成套规则/成套视角正文');
}

// 5b) 0.6.0 成套生成校验：角色槽位全枚举（10 主 × 10 配套一 × 11 配套二含无 = 1100）+ 代表性组合全量网格全文拼装
const roleAll = [];
for (const { key: main } of CABINETS) {
  for (const c1 of COMPANION_TYPE_KEYS) {
    for (const c2 of ['none', ...COMPANION_TYPE_KEYS]) {
      if (main === DIVIDER_KEY) continue;
      const roles = setRoles(main, c1, c2);
      assert(roles.length === (c2 === 'none' ? 2 : 3), '成套角色数量错误');
      assert(roles[0].role === '主产品' && roles[1].role === '配套一' && (roles.length === 2 || roles[2].role === '配套二'), '成套角色顺序错误');
      const sections = setCabinetSections(roles).join('\n\n');
      for (const r of roles) assert(sections.includes(`图${r.index} ${r.role}`), `成套分件角色头缺失: ${main}/${c1}/${c2}/${r.role}`);
      const distinct = [...new Set(roles.map((r) => r.type))];
      for (const t of distinct) assert(sections.includes(cabinets[t].trim()), `成套柜类片段缺失: ${main}/${c1}/${c2}/${t}`);
      for (const t of distinct) assert(sections.split(cabinets[t].trim()).length - 1 === 1, `同类型多件片段应只出现一次: ${main}/${c1}/${c2}/${t}`);
      assert((sections.match(/【/g) || []).length === distinct.length && (sections.match(/】/g) || []).length === distinct.length, '成套分件头数量应与去重后柜类数一致');
      roleAll.push([main, c1, c2]);
    }
  }
}
assert(roleAll.length === 10 * 10 * 11, `成套角色槽位组合数 ${roleAll.length} != 1100`);

const sampleSets = [
  { main: 'tv-console', c1: 'coffee-table', c2: 'none' },
  { main: 'chest-of-drawers', c1: 'chest-of-drawers', c2: 'none' }, // 同柜类两件（如四斗柜+五斗柜）
  { main: 'entry-cabinet', c1: 'shoe-cabinet', c2: 'coat-rack' }, // 三件套
  { main: 'vanity', c1: 'coat-rack', c2: 'none' },
  { main: 'dining-sideboard', c1: 'chest-of-drawers', c2: 'side-table' },
];
let setFullCount = 0;
let setMinLen = Infinity;
let setMaxLen = 0;
const adapterKeysAll = ['none', ...Object.keys(colorAdapters)];
for (const s of sampleSets) {
  for (const { key: styleKey } of STYLES) {
    for (const { key: sceneKey } of SCENES) {
      for (const viewKey of setViewKeys) {
        for (const aestheticKey of aestheticKeys) {
          for (const adapterKey of adapterKeysAll) {
            const prompt = composeSet({ style: styleKey, scene: sceneKey, view: viewKey, aesthetic: aestheticKey, adapter: adapterKey, main: s.main, companion1: s.c1, companion2: s.c2 });
            setFullCount += 1;
            setMinLen = Math.min(setMinLen, prompt.length);
            setMaxLen = Math.max(setMaxLen, prompt.length);
            const idxTask = prompt.indexOf(setTask.trim());
            const idxSkel = prompt.indexOf(skeleton.replace(SLOT, styles[styleKey]).trim());
            const idxRules = prompt.indexOf(setRules.positive.trim());
            const idxScene = prompt.indexOf(scenes[sceneKey].positive.trim());
            const idxView = prompt.indexOf(setViews[viewKey].positive.trim());
            const idxAes = prompt.indexOf(aesthetics[aestheticKey].positive.trim());
            const idxCab = prompt.indexOf('【图1 主产品');
            assert(idxTask === 0 && idxTask < idxSkel && idxSkel < idxRules && idxRules < idxScene && idxScene < idxView && idxView < idxAes && idxAes < idxCab, `成套片段顺序错误: ${s.main}/${s.c1}/${s.c2}/${styleKey}/${sceneKey}/${viewKey}/${aestheticKey}/${adapterKey}`);
            assert((prompt.split(NEG_LABEL).length - 1) === 1, `成套负向标签应只在末尾汇总一次: ${s.main}/${s.c1}/${s.c2}/${sceneKey}/${viewKey}`);
            const tail = `${NEG_LABEL}${scenes[sceneKey].negative.trim()} ${setViews[viewKey].negative.trim()} ${aesthetics[aestheticKey].negative.trim()} ${setRules.negative.trim()}`;
            assert(prompt.endsWith(tail), `成套负向汇总顺序/内容错误: ${s.main}/${s.c1}/${s.c2}/${sceneKey}/${viewKey}/${aestheticKey}`);
            if (adapterKey === 'none') assert(!Object.values(colorAdapters).some((t) => prompt.includes(t.trim())), '成套不叠加适配时不应出现适配正文');
            else assert(prompt.includes(colorAdapters[adapterKey].trim()), `成套色系适配缺失: ${adapterKey}`);
            // 单件正文不得串入成套专用规则/视角（除任务A自身新增的组合体句外）
            if (s.main === 'tv-console' && sceneKey === 'tv-wall' && viewKey === 'front' && styleKey === 'wood-two-tone' && aestheticKey === 'new-chinese' && adapterKey === 'none') {
              assert(prompt.includes('本次成套清单：图1 主产品：电视柜；图2 配套一：茶几。'), '成套清单角色/品类错误');
              assert(prompt.includes('高低组合（高柜—矮电视柜—高柜）'), '电视柜组合形态规则缺失');
            }
          }
        }
      }
    }
  }
}
assert(setFullCount === sampleSets.length * STYLES.length * SCENES.length * SET_VIEWS.length * AESTHETICS.length * adapterKeysAll.length, '成套代表性组合全文校验数量不符');

// 6) 0.7.0 字符预算：新增风格与光学质感段后仍保持提示词紧凑，超限即构建失败
const CHAR_BUDGET = { modeA: 9000, modeSet: 12000, modeB: 2000, modeC: 2000 };
assert(maxLen <= CHAR_BUDGET.modeA, `模式A单件正文最长 ${maxLen} 字符，超过预算 ${CHAR_BUDGET.modeA}`);
assert(setMaxLen <= CHAR_BUDGET.modeSet, `成套正文最长 ${setMaxLen} 字符，超过预算 ${CHAR_BUDGET.modeSet}`);
assert(modeB.length <= CHAR_BUDGET.modeB, `模式B（同款洗图）${modeB.length} 字符，超过预算 ${CHAR_BUDGET.modeB}`);
assert(modeC.length <= CHAR_BUDGET.modeC, `模式C（同场景换产品）${modeC.length} 字符，超过预算 ${CHAR_BUDGET.modeC}`);

console.log('构建校验：通过（key 完整 · 无残留占位符 · 共用段落逐字一致 · 无手工尺寸槽位 · 场景/视角/环境风格/成套规则负向提示词汇总位置正确）\n');
console.log('字符数（骨架 / 材质片段 / 默认模式A不含柜类）');
console.log('风格'.padEnd(16), '骨架'.padStart(6), '片段'.padStart(6), '合计'.padStart(6));
console.log('-'.repeat(40));
for (const { key: styleKey } of STYLES) {
  const modeA = [tasks[DEFAULT_TASK], skeleton.replace(SLOT, styles[styleKey]).trim(), scenes[DEFAULT_SCENE].positive.trim(), views[DEFAULT_VIEW].positive.trim(), aesthetics[DEFAULT_AESTHETIC].positive.trim(), `${NEG_LABEL}${scenes[DEFAULT_SCENE].negative.trim()} ${views[DEFAULT_VIEW].negative.trim()} ${aesthetics[DEFAULT_AESTHETIC].negative.trim()}`].join('\n\n');
  console.log(styleKey.padEnd(16), String(skeleton.length).padStart(6), String(styles[styleKey].length).padStart(6), String(modeA.length).padStart(6));
}
console.log(`\n任务片段: 任务A ${tasks['new-scene'].length} 字符 · 成套生成 ${setTask.length} 字符 · 成套规则 ${setRules.positive.length + setRules.negative.length} 字符 · 模式B（同款洗图）${modeB.length} 字符 · 模式C ${modeC.length} 字符`);
console.log(`场景 ${SCENES.length} 个（${SCENES.map((s) => s.key).join('/')}）· 视角 ${VIEWS.length} 个（${VIEWS.map((v) => v.key).join('/')}）· 成套视角 ${SET_VIEWS.length} 个 · 环境风格 ${AESTHETICS.length} 个（${AESTHETICS.map((a) => a.key).join('/')}）· 色系适配 ${COLOR_ADAPTERS.length} 个 · 柜类 ${CABINETS.length} 个`);
console.log(`全组合虚拟校验（单件）: ${comboCount} 种（模式A任务 ${TASKS.length} × 材质 ${STYLES.length} × 场景 ${SCENES.length} × 视角 ${VIEWS.length} × 环境风格 ${AESTHETICS.length} × 色系 ${adapterKeys.length} × 柜类 ${CABINETS.length}），正文长度 ${minLen}–${maxLen} 字符`);
const setComboSymbolic = COMPANION_TYPE_KEYS.length * COMPANION_TYPE_KEYS.length * (1 + COMPANION_TYPE_KEYS.length) * STYLES.length * SCENES.length * SET_VIEWS.length * AESTHETICS.length * adapterKeysAll.length;
console.log(`成套组合校验: 角色槽位 ${roleAll.length} 种（主产品 ${COMPANION_TYPE_KEYS.length} × 配套一 ${COMPANION_TYPE_KEYS.length} × 配套二含无 ${1 + COMPANION_TYPE_KEYS.length}），全文抽样 ${setFullCount} 种（${sampleSets.length} 组角色 × 材质 ${STYLES.length} × 场景 ${SCENES.length} × 成套视角 ${SET_VIEWS.length} × 环境风格 ${AESTHETICS.length} × 色系 ${adapterKeysAll.length}），正文长度 ${setMinLen}–${setMaxLen} 字符；符号组合总量 ${setComboSymbolic} 种`);
console.log(`字符预算: 模式A 最长 ${maxLen}/${CHAR_BUDGET.modeA} 字符 · 成套 最长 ${setMaxLen}/${CHAR_BUDGET.modeSet} 字符 · 模式B ${modeB.length}/${CHAR_BUDGET.modeB} 字符 · 模式C ${modeC.length}/${CHAR_BUDGET.modeC} 字符`);
console.log(`默认基线: ${composedCount} 份（模式A 任务 ${TASKS.length} × 材质 ${STYLES.length} × 柜类 ${CABINETS.length} + 同款洗图 1 份 + 模式C 1 份，自动场景/自动视角/不指定风格/不叠加色系适配；成套生成不落全量成品，仅产出片段单份供核对）`);
console.log(`成品目录: ${outDir}`);
console.log(`组合目录: ${composedDir}`);
