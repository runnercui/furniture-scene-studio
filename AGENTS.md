# AGENTS.md

## 项目范围

Furniture Scene Composer 是面向家具产品图的场景提示词工具。它输出**引擎中立的场景图像提示词**（通用自然语言，不含模型专属语法），可交给任意支持参考图编辑的图像模型出图，不锁定 GPT Image 2.5 或任何单一引擎。项目本身不实现图像生成执行链。

项目现状由两条已落地的线构成，二者都产出引擎中立的提示词正文：

- **内容层**（`prompts/`）：骨架 + 产品表现片段 + 柜类片段，构建出可直接粘贴的成品提示词。这是提示词正文的单一事实来源。
- **画布插件**（`dist/dxos-plugin/furniture-scene-composer/`，当前 0.3.22）：DX OS 上的「家具场景工坊」节点，下拉选任务模式（3 项）、柜类（9 项）与产品表现（4 项），纯字符串拼装出提示词，连到生图卡出图。0.3.22 按用户实图反馈放宽隔厅柜陈设：开放格摆件由每格最多一件、整体一至两件改为每格一至两件、整体三到五件，要求低饱和但有辨识度的彩色器物形成层次，避免全部白色与样板间感；空间关系、机位、禁植物等核心约束不变。0.3.21 更正的机位（镜头位于入户门一侧左下方斜向右上方、左侧入户门留空间、门完整可见不裁切，平面示意图相机箭头指向右上方）与空间关系最高优先级、正面贴墙即失败判据均保留。插件参数和组合逻辑不变。

目标产品以柜体类家具为主：鞋柜、边柜、斗柜、妆台、隔厅柜、玄关柜等，分时尚款和板木款两大类。**背景服务于柜子本身**：柜子是主角，露出的背景只需可信，不要求明确交代房间用途。

提示词引擎中立不等于项目要自带执行链：除非用户明确改变方向，不得引入或依赖 ComfyUI、Qwen-Image-Edit、IC-Light、Flux、3ds Max、Corona、多模型路由、节点工作流或本地推理流程。实际出图交给宿主画布的图像生成节点完成，"用哪家模型"由使用者在画布上选择，不在本项目的规范或提示词里写死。

## 核心产品原则

> Enhance the presentation of the product, never redesign the product.

家具本体是画面主体，环境用于衬托。必须保护家具的比例、外轮廓、结构、门抽屉数量和位置、腿脚、把手、五金及主要装饰特征；尽量保留板件厚度、缝隙、倒角、木纹、玻璃分割和材质细节。只允许在不改变产品身份的前提下微调曝光、白平衡、对比度、光影和环境融合。

无法从输入图可靠确认的尺寸、材质或结构，不得当作事实写入约束。

## 场景设计逻辑

场景作为空间关系系统设计，而非物品罗列：

`家具主体 → 墙面 → 视觉锚点 → 配套家具 → 动线 → 光源 → 摄影机`

用户提出变体时，改变空间叙事、建筑背景、光线、构图或房间关系，同时保持产品身份、结构、可见性和主体地位。生成后检查产品本体与场景逻辑；发现问题时优先针对性调整，不无理由推翻整套场景。

## 当前开发边界

以下状态以工作区实际内容为准，不要沿用旧描述推断项目阶段。

- 项目已于 2026-12-19 完成一次结构性清理：删除了早期"规范层自动执行"重路径（Scene Blueprint / references / styles / templates / Skill 包 / test-cases / 诊断探针源），只保留实际出图的内容层与画布插件。不再维护 Scene Blueprint 体系，也不再把提示词渲染成 Blueprint。
- 内容层 4 种产品表现（bright-white 浅色、natural-wood 木纹、wood-two-tone 木纹套色、dark-modern 深色）× 9 类柜（鞋柜、边柜/玄关柜、餐边柜、斗柜、妆台、隔厅柜、门厅柜、边几、衣帽架）× 任务模式 A/B，共 72 份组合 + 模式C 的 `replace-product.txt`，在 `prompts/out/composed/` 供人工核对。
- 插件当前 0.3.21（`dist/furniture-scene-composer-plugin-0.3.21.zip`），manifest 只有一个节点：type 后缀 `prompt-composer`、展示名「家具场景工坊」（app-bridge），3 个下拉参数：任务模式 / 柜类 / 产品表现（无动态表单，同场景换产品模式下柜类与产品表现两项被忽略）。隔厅柜支持第二张图（图2 俯视平面示意图，`prompts/divider-cabinet-plan.png`，相机箭头在左下方指向右上方）：图1 定产品外观，图2 只定入户门、沙发同在一面后墙、隔厅柜垂直后墙在两者之间像隔断一样伸入室内、只有靠入户门一侧窄侧板整面贴住紧挨门框的后墙墙面且门框与侧板之间不出现可见墙面或踢脚线、侧板与墙面全高零间隙贴合、禁止平放成背板贴后墙的普通边柜、柜体保持紧凑窄进深；空间关系为最高优先级，镜头位于入户门一侧左下方、斜向右上方客厅方向拍摄，画面左侧入户门周围留出空间、门完整可见不贴边裁切不被遮挡，必须同时看到柜体展示面、贴墙窄侧面和纵深透视，取景保留门—柜—沙发关系，不拉近成产品特写；沙发靠背贴同一面后墙、摆正且完整可见并位于柜体侧后方、与柜体留几厘米窄缝；图2 为非比例线稿，不读取款式、尺寸、材质、光线，不把线稿、色块、箭头、标注与俯视视角带入成图；未提供图2 时按文字规则摆放。另含入户门颜色与柜体协调、开放格保留一至两件紧凑小摆件、柜顶与板边不摆陈设、柜体及格位内不放植物、沙发相邻留缝且轮廓分开。插件显示名同为「家具场景工坊」，仓库英文名 `furniture-scene-studio`。改名只改展示用的 `title`/`name`，type 后缀 `prompt-composer` 与插件 id `furniture-scene-composer` 不变（宿主匹配用，改了会破坏覆盖导入）。
- 0.2.4 已移除历史上的 `scene-planner`（家具场景规划器）节点——它走 `skill` 执行器、依赖已删除的 Skill，跑不通。
- 端到端已验证：拼装器 → 生图卡的 prompt 连线 + 图片 → 生图卡 images 连线，`dxos/image-2` 出图成功（4096×4096）。连线文本在生成时沿 ref 边注入，不回填生图卡输入框——输入框空 ≠ 没连上。
- 拼装器的「结果输出 / 输出内容」两个下拉已通过删除 manifest 的 `host.output` 去除；结果仍落在节点自身 prompt 端口。端口 title 为「场景图像提示词」，界面文案全中文。
- `app-bridge` 节点只能在画布 UI 手动运行；服务端和 Canvas Agent 调用返回 409。
- 宿主机制实测记录仍保留在 `diagnostics/canvas-host-compat-record.md`（含 bundle 路径、控件注入条件、连线传值机制等），是排查画布问题的依据。`host-install-check.mjs` 直接调用宿主自带校验函数：`--manifest <canvas.nodes.json> <pluginId>` 校验 manifest，无参模式校验默认插件包。
- 所有新文件创建前，先检查工作区并避免覆盖现有文件。
- 修改前说明修改范围和风险；完成后说明验证范围和未验证部分。

## 文件组织约定

内容层根目录是 `prompts/`：

- `skeleton.md`：通用骨架，末尾有 `【风格片段插入位置】` 占位符，构建时一字不改。
- `task-new-scene.md` / `task-rescene.md`：模式 A/B 任务片段，拼在骨架之前。
- `style-*.md`：4 种产品表现片段（bright-white / dark-modern / natural-wood / wood-two-tone），只控光线、曝光、背景对比和材质可读性，不替换产品材质。
- `cabinet-*.md`：9 类柜的摆放与结构片段，与材质正交，拼在材质片段之后。衣帽架（`cabinet-coat-rack.md`）是**通用版**：不写死任何款式部件，款式与部件完全以图1 为准，换任意款式衣帽架都适用。
- `reuse-scene.md`：模式 C 任务片段（同场景换产品，双图、无尺寸槽位，自包含、不拼骨架/材质/柜类），有旧版实测基础，2026-12-19 整改后待实测。`reuse-scene-sized.md`：带六个手工槽位的旧版，高级可选、不参与构建。`rotate-to-front.md`：任务片段（机位转正面），独立使用，有真实出图实证。
- `out/`：构建产物。按产品表现成品在 `out/*.txt`，73 份组合在 `out/composed/`（`{task}__{style}__{cabinet}.txt` + `replace-product.txt`）。
- `README.md`：内容层说明。

仓库其他位置：

- `AGENTS.md`：本文件，项目指导与现状边界。
- `PROJECT-BRIEF.md`：项目交接与已确认的产品决策。
- `README.md`：项目概览与当前状态。
- `PLUGIN-DESIGN.md`：插件实施方案，含实施偏离与端到端验证记录。
- `dist/dxos-plugin/furniture-scene-composer/`：画布插件源。`dx-app.json` / `index.html` / `canvas.nodes.json` 三个文件进包；`index.html` 内的 `GENERATED TEXTS` 标记块由构建脚本内联注入。
- `dist/furniture-scene-composer-plugin-<版本>.zip`：插件交付包，当前 0.3.22。同 id 覆盖导入即升级，不用卸载旧插件。**覆盖导入后必须删除旧「家具场景工坊」节点、重拖并运行一次**——画布上的旧节点不会自动改用新内联文本，生成前先确认节点输出包含隔厅柜「图1 是产品参考图、图2 是俯视平面示意图、图2 只定空间关系且不把图纸元素带入成图」的两图分工，以及「空间关系最高优先级、镜头位于入户门一侧左下方斜向右上方、左侧入户门周围留出空间、必须同时看到展示面与贴墙窄侧面和纵深、正面与后墙平行即失败」的规则，再加入户门与沙发同在后墙、柜体垂直后墙伸入室内、靠门窄侧板零间隙贴门旁后墙、禁止平放成背板贴后墙的边柜、沙发摆正完整可见、门色协调、开放格三到五件彩色小摆件（不再全部白色）和禁止跨格植物的规则。
- `diagnostics/canvas-host-compat-record.md`：宿主兼容性实测记录；`host-install-check.mjs` 与 `host-resolve-ts.mjs`：宿主校验工具。
- `tools/build-prompts.mjs`：产出按材质成品 + 73 份组合（含构建期校验：key 完整、无残留占位符、共用段落逐字一致、无手工尺寸槽位）；`tools/build-plugin-texts.mjs`：把任务片段+骨架+模式C+材质+柜类内联进 `index.html`（并校验与 manifest 枚举一致）；`tools/pack-canvas-plugin.ps1`：打插件包。

构建顺序：改提示词正文 → `node tools/build-prompts.mjs` 产出核对文件 → `node tools/build-plugin-texts.mjs` 内联文本 → 用 `pack-canvas-plugin.ps1` 重打包 → 导入画布验证。

打包插件：

```powershell
./tools/pack-canvas-plugin.ps1 -Source dist/dxos-plugin/furniture-scene-composer -Output dist/furniture-scene-composer-plugin-<版本>.zip -Force
```

注意：该脚本的 `-Force` 只跳过"文件已存在"检查，重打同版本前需先删除旧 zip；PowerShell 执行策略需 `-ExecutionPolicy Bypass -File`。
