# Furniture Scene Studio（家具场景工坊）

> **这是一款给 [DX OS 无限画布](https://www.dxos.com/) 用的画布插件节点。**
> 在画布上放一个节点，下拉选柜类和材质色系，节点自动拼装出一句话提示词；把家具产品图连到生图卡，提示词连到生图卡的 prompt 端口，点生成就出带场景的家具产品图。

- 仓库地址：https://github.com/runnercui/furniture-scene-studio.git
- 仓库英文名 `furniture-scene-studio`，插件与节点显示名统一为「家具场景工坊」
- 插件交付包：`dist/furniture-scene-composer-plugin-0.2.5.zip`（导入 DX OS 即可用）

## 它解决什么问题

给柜类家具产品图（鞋柜、边柜、斗柜、妆台、隔厅柜、门厅柜等）配一个可信的室内场景背景。核心原则是 **Enhance the presentation of the product, never redesign the product**——家具本体是主角，环境只做衬托，家具的比例、结构、门抽屉数量、腿脚、把手、木纹等特征必须保持。

工具输出的是**引擎中立的场景图像提示词**：通用自然语言，不含模型专属语法。用哪家图像模型出图由使用者决定，不锁定 GPT Image 2.5 或任何单一引擎。

## 快速开始

1. 从 Releases 或 `dist/` 下载 `furniture-scene-composer-plugin-0.2.5.zip`。
2. 在 DX OS 里导入该插件包（同 id 覆盖导入即升级，不用卸载旧版）。
3. 画布上添加「家具场景工坊」节点，下拉选**柜类**（8 项）和**材质色系**（4 项）。
4. 在节点上手动运行一次（app-bridge 节点只能在画布 UI 里运行）。
5. 连两条线：家具产品图 → 生图卡的 `images` 端口；工坊节点的 `prompt` → 生图卡的 `prompt` 端口。
6. 选好图像模型和参考图参数，点生成。

> 注意：生图卡的 prompt 输入框看起来是空的，这是宿主显示行为——连线文本在生成时才注入，输入框空 ≠ 没连上。

## 两条已落地的线

- **内容层**（`prompts/`）：骨架 + 材质片段 + 柜类片段，构建出可直接粘贴的成品提示词。这是提示词正文的单一事实来源。
- **画布插件**（`dist/dxos-plugin/furniture-scene-composer/`，当前 0.2.5）：DX OS 上的「家具场景工坊」节点，下拉选柜类（8 项）与材质色系（4 项），纯字符串拼装出提示词，连到生图卡出图。已端到端验证通过。

## 提示词组装

```
skeleton.md（一字不改）
  + 材质片段（bright-white / dark-modern / natural-wood / wood-two-tone 四选一）
  + 柜类片段（鞋柜 / 边柜·玄关柜 / 餐边柜 / 斗柜 / 妆台 / 隔厅柜 / 门厅柜 / 边几 八选一）
  → 成品提示词
```

骨架末尾的 `【风格片段插入位置】` 是材质片段的插入点，柜类片段拼在其后。4 材质 × 8 柜类 = 32 份组合在 `prompts/out/composed/` 供人工核对。插件运行时按这两个维度查表拼装，零 LLM 调用、零漂移。

## 技术边界

项目输出引擎中立的提示词，本身不实现图像生成执行链，也不接入本地推理或多模型编排框架：ComfyUI、Qwen-Image-Edit、IC-Light、Flux、3ds Max、Corona。实际出图由宿主画布的图像生成节点或其它图像模型完成，用哪家模型由使用者决定。

插件的 `app-bridge` 节点只能在画布 UI 手动运行；服务端和 Canvas Agent 调用会返回 409。

## 协作：一键开工 / 一键收工

仓库根目录有两个 Windows 批处理脚本，双击即可：

- **`一键开工.bat`**：拉取远程最新改动（`git pull`）。每天开始干活前先跑一次，避免和别人的改动冲突。
- **`一键收工.bat`**：把你本地的改动提交并推送（`git add` → `git commit` → `git push`）。会提示你输入本次改了什么，作为提交说明。

首次使用：先跑「一键开工」时会引导你初始化本地仓库并关联远程地址；脚本可重复运行。脚本需要在仓库目录里双击（或右键"以管理员身份运行"）。

## 当前状态（2026-12-19）

- 已删除早期"规范层自动执行"重路径（Scene Blueprint / Skill 包 / test-cases / 诊断探针源），项目瘦身为内容层 + 画布插件。
- 端到端出图验证通过：工坊节点 → 生图卡连线，产品图 → 生图卡 images 连线，`dxos/image-2` 出图成功（4096×4096，51 秒）。产品保真、场景逻辑均符合预期。
- 插件当前 0.2.5；宿主兼容性实测见 `diagnostics/canvas-host-compat-record.md`。
- 4 种材质、8 类柜的片段均为草稿状态，尚未逐条按真实失败图回填负面约束——出图后按实际失败样子更新片段的 `**不要**：`。

已确认的项目决策见 [`PROJECT-BRIEF.md`](PROJECT-BRIEF.md)；插件实施方案与验证记录见 [`PLUGIN-DESIGN.md`](PLUGIN-DESIGN.md)。

## 当前文件

```text
Furniture-Scene-Composer/
├── AGENTS.md                 # 项目指导与现状边界
├── PROJECT-BRIEF.md          # 项目交接与产品决策
├── README.md                 # 本文件
├── PLUGIN-DESIGN.md          # 插件实施方案与验证记录
├── 一键开工.bat               # 拉取远程最新改动
├── 一键收工.bat               # 提交并推送本地改动
├── .gitignore                # 排除内部记忆与临时文件
├── prompts/                  # 内容层：提示词正文单一事实来源
│   ├── README.md
│   ├── skeleton.md           # 骨架（含插入位置占位符）
│   ├── style-*.md            # 4 种材质片段
│   ├── cabinet-*.md          # 8 类柜片段
│   ├── reuse-scene.md        # 任务片段：同场景换产品
│   ├── rotate-to-front.md    # 任务片段：机位转正面
│   ├── rotate-to-front.svg   # 机位原理示意
│   ├── cover-rotate-to-front.md  # 封面图草稿，不参与构建
│   └── out/                  # 构建产物：成品 + 32 份组合
├── dist/
│   ├── dxos-plugin/furniture-scene-composer/  # 画布插件源
│   └── furniture-scene-composer-plugin-0.2.5.zip  # 当前插件包
├── diagnostics/
│   ├── canvas-host-compat-record.md  # 宿主机制实测记录
│   ├── host-install-check.mjs        # 宿主校验工具
│   └── host-resolve-ts.mjs           # 校验工具的 TS 解析钩子
└── tools/
    ├── build-prompts.mjs       # 产出成品 + 32 份组合
    ├── build-plugin-texts.mjs  # 内联文本进插件 HTML
    └── pack-canvas-plugin.ps1  # 打插件包
```

原始家具产品图不复制到仓库。
