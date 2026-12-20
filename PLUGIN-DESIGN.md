# 家具场景提示词插件 · 实施方案

> 目标：在 DX OS 画布上做一个插件节点，用户下拉选择「柜类」和「材质色系」，
> 节点输出拼装好的引擎中立场景图像提示词，连到任意内置生图卡，产品图接图片端口，点生成即可。
>
> 状态：**已实施并导入画布，端到端出图验证通过**（2026-12-19）。产物见 `dist/furniture-scene-composer-plugin-0.2.4.zip`。
> 2026-12-19 变更：用户确认不必锁定 GPT Image 2.5 → 端口 title 改为「场景图像提示词」、项目定位改为引擎中立；提示词正文未动（本就无引擎绑定）。
> 2026-12-19 再变更（0.2.2）：拼装器删掉 `host.output`（§4 草稿里的 output 声明已不采用）→ 宿主不再生成「结果输出 / 输出内容」两个下拉，界面只剩柜类 + 材质色系；结果仍落在节点自身 prompt 端口。依据：宿主 bundle `index-D_WrzLqg.js` 中这两个控件仅在 `host.output` 存在时注入。
> 2026-12-19 再变更（0.2.3）：拼装器 `defaultSize` 从 460×300 缩到 260×210（新节点即紧凑尺寸）；提示词拼装逻辑不变。
> 2026-12-19 再变更（0.2.4）：移除已失效的 `scene-planner`（家具场景规划器）节点——它依赖已删除的 Skill、无法运行；插件现只保留拼装器一个节点。宿主页与 dx-app 描述同步改为只介绍拼装器。
> 2026-12-19 再变更（0.2.5）：展示名更名——节点 `title` 与插件 `name` 由「家具提示词拼装器／家具场景合成器」统一为「家具场景工坊」，英文仓库名 `furniture-scene-studio`。**id 类字段不变**：节点 type 后缀仍为 `prompt-composer`，插件 id 仍为 `furniture-scene-composer`（宿主匹配用，改了会破坏覆盖导入）。正文方案稿里的旧名保留为历史记录。
> 2026-12-19 整改（0.3.0，按 `Furniture_Scene_Studio_整改计划.md`）：新增 `task-mode` 下拉（新场景洗图 / 同一产品换场景 / 同场景换产品，默认新场景洗图）；`cabinet-type` 扩为 9 项（新增 `coat-rack` 衣帽架）；`material-style` 标题改「材质表现」（下拉说明明确只影响光线与环境配色）；`defaultSize` 260×210 → 420×360；非法参数改为回传 `error`，缺失 `task-mode` 的旧节点默认按模式 A；内联文本新增任务 A/B 与模式 C 双图提示词 `reuse-scene.md`（无尺寸槽位，旧版另存 `reuse-scene-sized.md`）。节点 version/stateVersion/capabilityVersion、插件 id、type 后缀、输出端口与 app-bridge 协议全部不变。0.3.0 已过 manifest 校验、ZIP 模拟安装校验与插件脚本 80 例 headless 模拟（72 组合 + 模式C + 非法参数），**尚未在画布导入实测出图**。
> 2026-12-19 端到端验证：画布上拼装器→生图卡连线 + 图片→生图卡连线，`dxos/image-2` 出图成功（4096×4096，51 秒）；预览确认拼装器提示词经 ref 连线正确注入生图卡（输入框空是宿主显示行为，非未连上）。
> 2026-12-19 首次真实产品出图（0.3.0 内联文本，模式A + 原木 + 衣帽架，画布「123」）：`dxos/image-2` 1254×1254 出图成功，骨架/材质/柜类拼装被模型完整执行；对照原图发现衣帽架两处结构漂移——（1）底座右端缩到与右立柱外沿齐平、顶板在立柱外侧余量消失；（2）带金属支架的脚轮被简化成贴地小黑轮；衣物还遮住了挂衣横杆。据此 0.3.1：重写 `cabinet-coat-rack.md`——限定卧室场景、底座与立柱落点/顶板外挑/两块整幅抽屉+居中圆旋钮、带金属支架的万向脚轮、顶部挂钉与横杆数量、默认空置不挂衣物不摆覆盖顶板的小物；dx-app.json 升 0.3.1+13。其余片段未动。
> 2026-12-19 22:50 第二次出图（gen-1797691840108-0，1254×1254）：DX OS 已于 22:44:48 导入 0.3.1（安装目录 index.html 与源逐字节一致），但生成用的 `generationSourceCard.params.prompt` 长 3258 字符、含「入户玄关、门厅」「脚轮或支脚」「衣物可少量挂在横杆上」、不含「卧室是它的固定空间」——**画布上的工坊节点没在导入后重跑，输出还是 0.3.0 旧 `textResult`**，故 0.3.1 实际未生效。该张据此表现为：入户玄关场景、整架歪斜、脚轮仍不对、木色变深木纹变粗。0.3.2：衣帽架片段新增「竖直摆放」「木色与木纹」两段，脚轮改为四只金属轮架+灰黑色轮子；dx-app.json 0.3.2+14。**操作约定：覆盖导入后必须删除旧工坊节点、重拖并运行一次，确认输出含当版特征句再点生成。**
> 2026-12-19 23:23 / 23:28 第三、四次出图（gen-1797693801219-0、gen-1797694121739-0，1254×1254）：已确认生成用 `generationSourceCard.params.prompt` 长 3755 字符，含「卧室是它的固定空间 / 竖直摆放 / 金属轮架」，与 `out/composed/new-scene__natural-wood__coat-rack.txt` 逐字一致（0.3.2 真实生效）。成立：卧室语境、整架竖直、底座立柱落点与顶板外挑、金属轮架脚轮、开放框架。遗留：①两张都没靠墙——原文「卧室」段写“靠墙／墙边”，但「竖直摆放」否定里写了“侧靠墙”，自相矛盾，模型选择离墙站立；②画面全空置——旧段明确禁止挂衣物与顶板摆件，用户要求有饰品与衣物；③第 2 张（23:28）底座抽屉柜木色比立柱与顶板明显更深偏红。0.3.3：`cabinet-coat-rack.md` 改为明确「背面朝向墙面、贴近墙放、只留几厘米间隙」并删除“侧靠墙”否定；「空置」改为「少量挂衣与陈设，不遮结构」（横杆一侧 1–2 件衣物、挂钉最多 1–2 枚挂帽子/围巾/小包、顶板一侧小藤篮或薄毯，仍禁止遮立柱/顶板/抽屉/外轮廓/脚轮）；木色段补「整件家具自上而下同一木色同一明度，底座抽屉不能比立柱或顶板更深更红更棕」；dx-app.json 0.3.3+15。其余片段未动。
> 2026-12-20 0.3.5：仅给 `cabinet-coat-rack.md` 新增「渲染反射层（图2）」一段，其余正文与全部其他片段未动。用途：用户可再上传一张这件衣帽架的渲染图作为图2（反射参考层），段落规定图2 只提供材质光泽、环境反射、高光与光影过渡（须与当前场景光源、窗光、墙面地面关系一致）；衣帽架造型、比例、结构、部件数量、颜色、材质分区与细节仍以图1 产品参考图为准，冲突一律以图1 为准；只在提供图2 时才参考，没有图2 则忽略；不给衣帽架新增镜面/玻璃层板/灯带（该款没有「镜面与灯带」），不照搬图2 背景/家具/倒影，不出现第二个衣帽架或重影。写法模仿妆台「镜面与灯带」的条件句式（若…、只在…时、不要…）。dx-app.json 0.3.5+17，重打包 `dist/furniture-scene-composer-plugin-0.3.5.zip`，宿主 ZIP 模拟安装 PASS、ZIP 与源逐字节一致。此前我一度把整份衣帽架片段改成通用条件版（按参考图有什么保留什么），用户明确「只加一段」后已恢复 0.3.3 原文；「换个衣帽架款式是否还成立」仍是未解决的老问题（当前条款写死两根立柱/4 枚挂钉/两块抽屉/四只轮架脚轮，换款会强迫模型照这一款改）。
> 2026-12-20 0.3.6：用户确认「改成通用版，这是必须的」——重写 `cabinet-coat-rack.md` 为**通用版**：删掉所有写死的单款部件（两根立柱、4 枚挂钉、两块抽屉＋圆旋钮、四只金属轮架脚轮、顶部横档、短销等），新增「款式与部件完全以图1为准」核心段（品类可能形态仅作范围提示，部件数量/位置/高度/间距/朝向/连接方式全部以图1 为准，图1 没有的一个不加、图1 有的一个不少，并明确禁止套用常见固定衣帽架模板）；落地支撑与脚轮、开放框架与通透、挂衣陈设三段改为条件句（若带脚轮/若为支脚/若带横杆/若为挂钩挂钉/若带层板台面）；木色段改为同色部件跨上下一致、双色撞色分区按图1 保留；保留卧室靠墙、竖直摆放、少量陈设不遮结构、不整体变形与 0.3.5 的「渲染反射层（图2）」（材质词泛化为木饰面/漆面/金属/玻璃/五金）。dx-app.json 0.3.6+18，重打包 `dist/furniture-scene-composer-plugin-0.3.6.zip`，宿主 ZIP 模拟安装 PASS（0.3.6+18），headless 核对内联文本与 73 份产物逐字一致、正文无残留写死部件。**0.3.6 尚未出图验证；需用至少两款不同造型的衣帽架实测。**
> 2026-12-20 0.3.7：按提示词精简评估结果重写通用骨架、模式 A/B、4 个产品表现片段与 9 个柜类片段。产品保护和真实摄影规则合并去重，材质片段改为浅色产品、木纹产品、木纹套色产品、深色产品四种表现预设，衣帽架移除反射层并保留通用部件保护。节点参数、枚举 key、组装顺序和 app-bridge 协议不变；版本升至 0.3.7 / build 19。**0.3.7 尚未完成新版本画布出图验证。**
> 2026-12-20 0.3.8：根据 GPT Image 2.6 实际出图反馈，补强共用摄影段落的真实相机几何约束（水平机位、直线投影、中等焦距、垂直线保持垂直），补强统一现场光线、真实镜头和表面微结构的成像规则，并明确忽略产品参考图中原渲染环境或 HDR 环境造成的临时高光、斜向光斑、反射条带和环境倒影。模式 C 使用对应的图 2 版本规则，插件参数、提示词组装顺序和产品结构保护逻辑不变；版本升至 0.3.8 / build 20。**0.3.8 尚未完成新版本画布出图验证。**
> 2026-12-20 0.3.9：根据用户反馈修正 0.3.8 的反射规则。产品参考图中的高光和环境反射继续作为材质光泽度、粗糙度和反射强度的依据，反射内容重新映射到当前场景，不直接复制原渲染环境的 HDR 图案、反射条带和背景倒影；模式 C 对图 2 使用对应规则。版本升至 0.3.9 / build 21。**0.3.9 尚未完成新版本画布出图验证。**
> 2026-12-20 0.3.10：根据隔厅柜实图反馈，强化共用骨架中的产品取景比例，要求产品完整、醒目并减少无关背景；隔厅柜片段加入按格位和净空摆放陈设的物理关系，允许减少或留空，并让沙发等配套家具随产品和材质表现协调。插件参数和组装逻辑不变；版本升至 0.3.10 / build 22。**0.3.10 尚未完成新版本画布出图验证。**
> 2026-12-20 0.3.11：根据隔厅柜场景反馈，明确柜体窄侧与入口旁墙面零间隙贴合，另一侧沙发扶手与柜体仅留几厘米间距；门扇与柜前通行保持可用。沿用近 2 米独立家具的住宅尺度表达及产品参考图的比例优先级。插件参数和组装逻辑不变；版本升至 0.3.11 / build 23。**0.3.11 尚未完成新版本画布出图验证。**
> 2026-12-20 0.3.12：根据用户澄清删除左右镜像空间的表述，明确相机观察方向随产品渲染图中的侧向透视选择。家具的入口—隔厅柜—客厅关系保持不变，画面左右顺序由观察方向自然呈现。版本升至 0.3.12 / build 24，插件参数和组合逻辑不变。**0.3.12 尚未完成新版本画布出图验证。**
> 2026-12-20 0.3.13：针对隔厅柜枝叶越过隔板及沙发轮廓与柜体贴叠的问题，柜顶和板边不放陈设，柜体及格位内不放植物、藤蔓、长枝和垂坠物，每格最多一件紧凑摆件、边界不清时留空；沙发与柜体相邻留几厘米并保持轮廓分开。版本升至 0.3.13 / build 25，插件参数和组合逻辑不变。**0.3.13 尚未完成新版本画布出图验证。**
> 决策来源：2026-12-19 用户确认——柜类 8 项、材质 4 项、先出方案再动手。
>
> **实施时对方案的偏离（均以实测为准）**：
> 1. 文本没有用独立的 `plugin-texts.js`（打包脚本默认不含额外文件，且 opaque origin 下相对路径脚本未实测），
>    改为 `tools/build-plugin-texts.mjs` 把文本幂等内联进 `index.html` 的 `GENERATED TEXTS` 标记块。
> 2. manifest 校验器要求 `host.storage.enabled` 必须为 `true`、`capabilityVersion` 只支持 `2`——
>    方案中写的 `false` 和 `1` 已被宿主校验器拒绝并修正。
> 3. 材质列表第 4 项 `wood-two-tone` 只进插件与组合，不进 `furniture-prompt-writer` 技能包
>    （技能是“看图反推”另一条线，模板仍为 3 份）。

---

## 0. 结论先行

**能做，而且这是该项目至今最干净的一条落地路径。**

核心判断：提示词生成是**确定性字符串拼装**，不是模型推理。现有 `tools/build-prompts.mjs`
已经证明：骨架 + 风格片段 = 成品提示词，纯 `replace` 即可。把这件事搬进画布，
只需一个 `app-bridge` 执行器的插件节点，不需要 Skill、不需要 LLM、不受 64,000 字符上限约束。

之前卡住的 L3（节点自动跑）走的是 `skill` 执行器 + 91,501 字符规范层，那条路确实死了；
本方案绕开它，用的是诊断记录 §2.16 已实测验证过的 `app-bridge` 路径。

---

## 1. 已确认的需求

### 1.1 柜类下拉（8 项，顺序按用户提供）

| # | 柜类 | id（kebab-case） | 摆放模块 | 关键专项规则 |
| --- | --- | --- | --- | --- |
| 1 | 鞋柜 | `shoe-cabinet` | 靠墙 | 入户/玄关/过渡走廊；柜前可站立开门；不挡入户门；鞋物不堆满 |
| 2 | 边柜/玄关柜 | `side-cabinet` | 靠墙 | 餐区/起居区侧墙/玄关；配套家具体现用途；台面陈设克制 |
| 3 | 餐边柜 | `dining-sideboard` | 靠墙 | 餐区专属关联；桌椅不遮挡主体；台面陈设克制 |
| 4 | 斗柜 | `chest-of-drawers` | 靠墙 | 抽屉数量/顺序/缝隙/拉手严格保留；避免床体或椅子挡住下部 |
| 5 | 妆台 | `vanity` | 组合 | 镜面反射与当前相机一致；灯带按原结构处理；主桌与附柜关系保留；腿部空间 |
| 6 | 隔厅柜 | `divider-cabinet` | 空间分隔 | 保留通道与前后空间；开放格/玻璃保持通透；不新增实心背板 |
| 7 | 门厅柜 | `entry-cabinet` | 组合 | 挂衣区/挂钩/下柜原样保留；衣物不遮盖主要结构；不擅自改成通顶定制柜 |
| 8 | 边几 | `side-table` | 独立小件 | 尺度可信；不喧宾夺主；落地/接触关系；不遮挡主体 |

> 说明：用户原话第 2 项是「边柜/玄关柜」，第 7 项是「门厅柜」。
> 二者语义有重叠（玄关柜可能指挂衣门厅柜，也可能指放在玄关的边柜），
> 本方案按"边柜/玄关柜=靠墙的矮柜、门厅柜=带挂衣区的成品高柜"区分，
> 若理解有误，改 `ids` 与对应片段即可，不影响架构。

### 1.2 材质色系下拉（4 项）

| # | 材质 | id | 片段来源 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | 浅色系 | `bright-white` | `prompts/style-bright-white.md` | ✅ 有实证基础 |
| 2 | 板木 | `natural-wood` | `prompts/style-natural-wood.md` | ⚠️ 草稿，未出图验证 |
| 3 | 板木套色 | `wood-two-tone` | **需新写** | ❌ 不存在 |
| 4 | 深色现代 | `dark-modern` | `prompts/style-dark-modern.md` | ⚠️ 草稿，未出图验证 |

「板木套色」= 木纹框体 + 撞色门板（如本例 7046.png 的木框 + 白色门板）。
现有 `natural-wood.md` 讲的是整件木纹，套色款有额外的"两种材质边界"要求，必须单独写，
不能直接复用板木片段。新增片段的要点见 §4.2。

---

## 2. 技术依据（已实测，不是推测）

全部来自 `diagnostics/canvas-host-compat-record.md`：

| 事实 | 出处 |
| --- | --- |
| `app-bridge` 执行器已实现，对第三方插件节点开放 | §0 执行器表 |
| 参数→文本的节点**不需要模型调用**，唯一可行执行器是 `app-bridge` | §2.16 |
| `enum` + `enumNames` 渲染下拉，两者长度必须相等 | §2.16 |
| 插件返回 `{ outputs: { prompt: "..." } }`，宿主把首个字符串 output 提升为文本结果 | §2.16 |
| 文本输出连到 `builtin.image-generator.prompt` 即可作为提示词 | §2.16 |
| `app-bridge` 收到完整 `inputs`（含媒体），`skill` 收不到 | §2.7 |
| 画布原生有 `dxos` 渠道 `image-2-5`（GPT-Image 2.5-超分），5 积分/次，`bridgeExecution: true` | 本次实测 `list_image_models` |
| 产品图能被 `read_images` 读取为图像内容，图生图链路通 | 本次实测 `read_images` |
| `image-2-5` 的 `image.edit` 支持 0–20 张参考图、`execution.available: true` | 本次实测 `get_model_parameters` |
| id / 参数键 / 端口 / 动作 id 必须 kebab-case：`/^[a-z][a-z0-9-]{0,63}$/` | §0.1.4 段落 |
| 插件前端在隐藏 iframe 运行，15s 加载超时 / 120s 单动作超时 | §2.6 |
| `/api/canvas/plugins/execute` 服务端调 `app-bridge` 返回 409 —— 只能在画布 UI 跑 | §2.16 |

**必须记住的限制**：`app-bridge` 节点**不能被 Canvas Agent 或服务端驱动**，只能用户在画布上手动运行。
对本场景无影响（用户本来就是手动点），但不要指望它做自动流水线。

---

## 3. 架构与拼装链路

```
                    ┌─ 下拉1: cabinet-type (8 选 1)
                    │
插件节点 ───────────┤
(prompt-composer)   └─ 下拉2: material-style (4 选 1)
   executor:
   app-bridge
        │
        │  前端读到 parameters → 查表拼装 → 返回 { outputs: { prompt } }
        ▼
   prompt 文本端口 ──连线──▶ 内置生图卡 的 prompt 输入
   产品图卡 ────────连线──▶ 内置生图卡 的 图片输入（自动切 i2i）
                                    │
                                    └─ 用户点「生成」→ image-2-5 出图
```

拼装公式（在插件前端 JS 里执行）：

```js
const SLOT = '【风格片段插入位置】';
const composite = `${materialFragment}\n\n${cabinetFragment}`;
const prompt = skeleton.replace(SLOT, composite).trim();
return { outputs: { prompt } };
```

- `skeleton` 取自 `prompts/skeleton.md` 的正文（`---` 之后、去掉 `【风格片段插入位置】` 说明），**一字不改**。
- `materialFragment` 按 `material-style` 取 4 份之一。
- `cabinetFragment` 按 `cabinet-type` 取 8 份之一。
- 三段都作为**字符串常量内联进 `index.html`**，不走文件读取、不走网络、不走模型。

**关键收益**：整个节点零 LLM 调用 → 零token成本、零漂移、瞬时返回、结果可预测。
这正是它比现有 `skill` 节点优越的地方。

---

## 4. 内容方案

### 4.1 骨架

直接复用 `prompts/skeleton.md` 现有正文，不改动。理由：
- 它已有实证基础（来自两版真实提示词对比中的版本 A）；
- `build-prompts.mjs` 有构建期校验，要求共用段落逐字一致，改骨架会破坏现有 `out/*.txt` 的一致性。

### 4.2 新增「板木套色」片段（`style-wood-two-tone.md`）

要点（写进该片段的 `**不要**：` 里，用"能认出来的坏图样子"描述）：

- 木纹框体与撞色门板的**两种材质边界**清晰，框体木纹连续、门板纯色均匀；
- 门板颜色以参考图为准，不被统一提亮成白色，也不被木色染黄；
- **不要**：门板被改回木纹、框体木纹被洗掉、两种材质边界糊成一团、门板出现木纹/树结、撞色变成整体套色。
- 曝光以"木纹可读 + 门板颜色准确"双重上限，不追求单纯提亮。

### 4.3 新增 8 份柜类片段（`cabinet-*.md`）

内容来源：当时 `优化提示词未完成.txt`（已于 2026-12-19 清理删除）里写好的「品类专项规则」表格，
把每个品类的小段独立成文件，并追加到骨架之后。规则本身已落进 `prompts/cabinet-*.md`，不依赖原文件。

每份片段的结构建议：

```
**{柜类名}的摆放与结构**
{1–2 句该柜类的空间关联与摆放规则}
**不要**：{该类最常见的 2–4 种失败样子}
```

例如 `cabinet-divider-cabinet.md`：

```
**隔厅柜的摆放与结构**
按普通住宅约 2 米高的独立成品家具尺度组织入口与客厅关系，实际比例仍以产品参考图为准；画面由左向右呈现部分入户门、隔厅柜、近旁沙发，也可整体镜像。柜体靠入口侧窄侧板与墙面零间隙贴合，柜体另一侧的沙发扶手或靠背与柜体只留几厘米间隙，门扇和柜前通道保持可用。开放格与镂空区域显示其后方真实场景，玻璃保留参考图的特征与符合新环境的反射、透射。
**不要**：拉开沙发与柜体的距离、让柜体与墙面留缝、堵住通道、把开放格填实、新增实心背板、改写玻璃结构或让柜体悬空。
```

8 份都要遵守"背景服务于柜子"的总原则，且只写该品类特有规则，
不重复骨架里已有的产品保护/摄影语言段落（避免 `build-prompts.mjs` 的逐字校验冲突）。

### 4.4 内容产出顺序

1. 先写 `style-wood-two-tone.md` 和 8 份 `cabinet-*.md`（共 9 个新文件）。
2. 扩展 `tools/build-prompts.mjs`：新增 `CABINETS` 数组和 `MATERIALS` 第 4 项，
   产出 `prompts/out/composed/<material>__<cabinet>.txt` 共 32 份组合，供人工核对。
3. 新增构建脚本把三段文本内联进插件前端（见 §5.3），**不手改生成物**。

---

## 5. 插件改造方案

### 5.1 新增节点 manifest（`canvas.nodes.json`）

在现有 `nodes` 数组里新增一个节点（保留原 `scene-planner` 节点不动，避免破坏已装插件）：

```json
{
  "type": "furniture-scene-composer.prompt-composer",
  "version": 1,
  "stateVersion": 1,
  "capabilityVersion": 1,
  "title": "家具提示词拼装器",
  "description": "选择柜类与材质，自动拼装引擎中立的场景图像提示词，无需模型调用。",
  "category": "家具产品展示",
  "semanticRoles": ["transform", "data"],
  "defaultSize": { "width": 460, "height": 300 },
  "inputs": [],
  "outputs": [
    { "id": "prompt", "title": "场景图像提示词", "type": "text" }
  ],
  "parameters": {
    "type": "object",
    "properties": {
      "cabinet-type": {
        "type": "string",
        "title": "柜类",
        "description": "选择要加背景的柜子类型。",
        "enum": ["shoe-cabinet", "side-cabinet", "dining-sideboard", "chest-of-drawers", "vanity", "divider-cabinet", "entry-cabinet", "side-table"],
        "enumNames": ["鞋柜", "边柜/玄关柜", "餐边柜", "斗柜", "妆台", "隔厅柜", "门厅柜", "边几"],
        "default": "shoe-cabinet"
      },
      "material-style": {
        "type": "string",
        "title": "材质色系",
        "description": "选择柜体材质与色系。",
        "enum": ["bright-white", "natural-wood", "wood-two-tone", "dark-modern"],
        "enumNames": ["浅色系", "板木", "板木套色", "深色现代"],
        "default": "bright-white"
      }
    }
  },
  "host": {
    "output": { "targets": ["inline"], "defaultTarget": "inline", "defaultPort": "prompt" },
    "storage": { "enabled": false }
  },
  "agent": {
    "aliases": ["家具提示词拼装", "柜类提示词"],
    "actions": [
      { "id": "compose", "title": "拼装提示词", "kind": "run" }
    ]
  },
  "executor": { "type": "app-bridge", "action": "compose-prompt" }
}
```

⚠️ **命名校验点**：`executor.action` 必须非空且 ≤160 字符（§2.6 记载 0.1.0 探针就死在这里）。
所有 id 用 kebab-case，不用下划线。现有 `scene-planner` 的 `style_id` 等下划线参数
是历史遗留，新节点不沿用。

### 5.2 前端消息处理（`index.html`）

在现有 `index.html` 里加一段脚本，注册 `message` 监听：

```js
addEventListener('message', (event) => {
  const msg = event.data;
  if (msg?.type !== 'dx-canvas-plugin:execute') return;
  if (msg.action !== 'compose-prompt') return;
  try {
    const p = msg.parameters || {};
    const material = MATERIALS[p['material-style']] || MATERIALS['bright-white'];
    const cabinet = CABINETS[p['cabinet-type']] || CABINETS['shoe-cabinet'];
    const prompt = SKELETON.replace('【风格片段插入位置】', `${material}\n\n${cabinet}`).trim();
    parent.postMessage({
      type: 'dx-canvas-plugin:result',
      requestId: msg.requestId,
      result: { outputs: { prompt } }
    }, '*');
  } catch (error) {
    parent.postMessage({
      type: 'dx-canvas-plugin:result',
      requestId: msg.requestId,
      error: String(error?.message || error)
    }, '*');
  }
});
```

注意：iframe 是 opaque origin（`sandbox="allow-scripts allow-forms"`，无 `allow-same-origin`），
所以 `postMessage` 的 targetOrigin 用 `'*'`；这是该环境的标准做法。

### 5.3 文本内联与构建

新增 `tools/build-plugin-texts.mjs`：
- 读 `prompts/skeleton.md`、`prompts/style-*.md`、`prompts/cabinet-*.md`；
- 用与 `build-prompts.mjs` 相同的 `payload()` 逻辑（去标题/说明横幅、去 `**`）；
- 生成 `dist/dxos-plugin/furniture-scene-composer/plugin-texts.js`，
  内容为 `const SKELETON = "..."; const MATERIALS = {...}; const CABINETS = {...};`；
- `index.html` 用 `<script src="plugin-texts.js"></script>` 引入（同目录相对路径在 iframe 里可加载）。

**不要手改生成物**，每次改提示词后重跑构建。

### 5.4 打包与导入

沿用现有工具链，只改插件包：

```powershell
./tools/pack-canvas-plugin.ps1 -Source dist/dxos-plugin/furniture-scene-composer -Output dist/furniture-scene-composer-plugin-0.2.0.zip -Force
```

- 版本升到 `0.2.0`（`dx-app.json` 的 `version`/`build`/`releaseNotes` 同步改）。
- 导入后**必须换一次画布配对码**（或对画布做一次编辑），否则宿主可能沿用旧快照（§2.6）。
- 新节点显示名「家具提示词拼装器」，与原「家具场景规划器」并存。
- 原 `scene-planner` 节点继续用 `skill` 执行器、继续报"未知技能"——本方案不修它，
  它在插件里变成"历史节点"，不影响新节点。是否删除留到实施时决定。

### 5.5 用户操作流程（最终形态）

1. 画布上放一个「家具提示词拼装器」节点；
2. 下拉选柜类（如"斗柜"）、下拉选材质（如"板木套色"）→ prompt 端口立即出成品提示词；
3. 把 prompt 端口连到内置生图卡的 prompt 输入；
4. 把产品图卡连到同一张生图卡的图片输入（自动切 i2i）；
5. 生图卡任选一个支持参考图编辑的图像模型（如 `dxos / image-2-5`，也可用其它模型），点生成——提示词是引擎中立的，模型由使用者决定。

一次连线后，日常只改两个下拉 + 换产品图 + 点生成。

---

## 6. 风险与未决项

| 风险 | 说明 | 缓解 |
| --- | --- | --- |
| 插件前端 iframe 加载相对路径脚本 | opaque origin 下 `<script src>` 同目录相对路径应可加载，但未经实测 | 实施第一步先做一个最小页面验证；失败则把文本直接内联进 `index.html` |
| 下拉参数键名 | 现有 0.1.4 用下划线且导入成功，记录却说必须 kebab-case | 新节点按 kebab-case；导入时用 `host-install-check.mjs` 校验 |
| 9 份新片段质量 | 4 份里 3 份未出图验证、1 份不存在 | 先出 32 份组合文本人工核对；真实出图后再按失败图回填 `**不要**：` |
| 玄关柜 vs 门厅柜边界 | 用户清单里两者并存，语义重叠 | 按 §1.1 的区分写；如理解错，改片段即可 |
| 生图授权 | 当前画布 `generationAuthorization.approved: false` | 首次生成走 preview + 用户确认，不自动扣积分 |
| 服务端/Agent 不可驱动 | `app-bridge` 在服务端返回 409 | 接受限制，定位为"手动节点" |

---

## 7. 实施步骤（动手时按此顺序）

1. **验证前置**：写最小 `app-bridge` 插件，确认 iframe 能加载相对路径 JS、能收到 `execute` 消息、能回 `outputs`。
2. **补内容**：写 `style-wood-two-tone.md` + 8 份 `cabinet-*.md`。
3. **扩构建**：改 `build-prompts.mjs` 产出 32 份组合供核对；写 `build-plugin-texts.mjs` 内联文本。
4. **改插件**：`canvas.nodes.json` 加新节点、`index.html` 加消息处理、升版本到 0.2.0。
5. **打包导入**：`pack-canvas-plugin.ps1` → 导入 → 换配对码 → 画布上确认两个下拉出现。
6. **端到端验证**：用 7046.png 实际出一张图，核对产品保真（门抽屉数、木纹、拉手）与场景合理性。
7. **回填**：按真实出图的失败样子，把对应规则补进片段的 `**不要**：`（"从真实失败图长出来"）。

---

## 8. 与旧体系的关系（2026-12-19 清理后更新）

> 以下是清理后的现状。方案撰写时（本节原文）设想规范层保留、技能包并存；
> 用户随后决定彻底删除重路径，实际结果以本节为准。

- `.agents/skills/furniture-scene-composer/` 的 91,501 字符规范层**已在 2026-12-19 删除**——超出宿主 64,000 字符上限、无法在画布节点自动执行、不贡献出图质量。其实测过程作为历史档案保留在 `diagnostics/canvas-host-compat-record.md`。
- `furniture-prompt-writer` 技能包（"模型看图反推提示词"）也一并删除，不再维护。
- 项目现在只有两条线：`prompts/` 内容层（提示词正文单一事实来源）+ 本方案的画布拼装器插件（下拉确定性拼装）。两者共享同一份骨架与片段，构建脚本内联进插件。
- 插件 manifest 中的 `scene-planner` 节点依赖已删除的 Skill，属历史残留、不可再用；实际只有 `prompt-composer` 在工作。
