# 家具场景工坊·色景版 · DX OS 画布插件

独立并行实验插件，当前版本 **0.1.2**（build 3）。0.1.0（build 1）与 0.1.1（build 2）zip 仍保留在 `dist/` 作存档。

- 插件 id：`furniture-scene-composer-color`
- 节点 type：`furniture-scene-composer-color.prompt-composer`
- 展示名：`家具场景工坊·色景版`
- 执行器：`app-bridge`（纯字符串拼装，不调用模型），action：`compose-prompt`
- 交付包：`dist/furniture-scene-composer-color-plugin-0.1.2.zip`

与原插件 `furniture-scene-composer`（「家具场景工坊」0.3.25）的 plugin id 和节点 type 都不同，可同时安装、同画布并存，互不占位覆盖。

## 参数

1. **快捷预设**（`combo-preset`）：默认 `custom`（自定义）；另含用户给出的 5 条速查组合。选非自定义预设时，下面三项完全不参与拼装（即使残留旧值也不影响）。
2. **色系适配**（`color-adapter`）：3 项（1A/1B/1C）。
3. **空间场景**（`space-scene`）：4 项（2A/2B/2C/2D）。
4. **陈设逻辑**（`styling-logic`）：3 项（3A/3B/3C）。

自由组合共 3 × 4 × 3 = 36 种。输出顺序固定为：第 0 部分 → 第 1 组 → 第 2 组 → 第 3 组，正文来自 `prompts/color-scene/`。

## 连接方式

```text
家具场景工坊·色景版.prompt  ->  生图卡.prompt
产品参考图                  ->  生图卡.images（参考图端口）
```

插件无图片输入端口。多张参考图直接接到生图卡；文字中的「多张参考图互为补充」按生图卡与模型本身的多图能力生效。

需在**画布 UI 手动运行**本节点后再运行生图卡；连线文本通过 ref 在生成时注入，生图卡输入框为空不代表未连上。

## 与原版的设计差异（本实验刻意保留）

- 不拼接原版 `skeleton.md`、`style-*.md`、`cabinet-*.md` 或任务模式 A/B/C。
- 不含原版隔厅柜的「图2 俯视平面示意图」与「靠门框窄侧板零间隙贴后墙」规则；色景版 2C 使用其自带的「禁止靠实墙、垂直侧墙或独立摆放为半通透隔断」逻辑。
- 3C 同时含高装饰柜/隔厅柜与妆台两段分支，按原文保留，观察模型按品类取用是否稳定。
- 0.1.1 起正文替换为「明亮日间自然光 / 棚拍级商业照明」修订版：第 0 部分新增【明亮商业布光与曝光标准】，各组剔除压暗与微弱暖光触发词；参数枚举 key 与 5 条速查映射不变。
- 0.1.2 在构图段加入 50mm–85mm 中长焦与纵深/比例约束；2D 首句改为紧凑有序卧室局部 + 墙面/门洞转角依托 + 侧面适中尺度窗，去掉「开阔通透、大面积落地窗」。

## 构建与打包

本 README 不进包，只打 `dx-app.json`、`index.html`、`canvas.nodes.json`。

```bash
node tools/build-color-scene-plugin.mjs
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ./tools/pack-canvas-plugin.ps1 -Source dist/dxos-plugin/furniture-scene-composer-color -Output dist/furniture-scene-composer-color-plugin-0.1.2.zip -Force
```

注意：首次导入属于新插件安装。后续色景版自身迭代须提高 `version`/`build`，覆盖导入后删除画布上的旧「家具场景工坊·色景版」节点、重拖并手动运行一次（插件升级不会自动刷新旧节点已保存的输出）。
