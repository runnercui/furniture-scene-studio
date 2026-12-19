# 家具场景工坊 · DX OS 画布插件

仓库英文名：`furniture-scene-studio`。这是面向 DX OS 无限画布的插件描述包，插件本身不调用图像模型，只输出引擎中立的场景图像提示词。

## 节点

插件 manifest 只有一个节点：

**家具场景工坊**（type 后缀 `prompt-composer`，app-bridge）
- 下拉选柜类（8 项）与材质色系（4 项），纯字符串拼装，瞬时返回，无模型调用
- 输出 `prompt`：拼装好的场景图像提示词
- 只能在画布 UI 手动运行；服务端与 Canvas Agent 调用返回 409
- 节点的 `type` 后缀保持 `prompt-composer` 不变——它是宿主匹配用的 id 类字段，改名只改展示用的 `title`

## 连接方式

```text
家具场景工坊.prompt  -> 图像生成节点.prompt
家具图片                 -> 图像生成节点.images
```

拼装器没有图片输入端口——产品图直接连生图卡，两条线在生图卡汇合。提示词经 ref 连线在生成时注入，不会回填到生图卡输入框（输入框空 ≠ 没连上）。

## 技术边界

- 插件不绑定任何图像模型，输出提示词是通用自然语言，可交给任意支持参考图编辑的模型。
- 插件不调用 OpenAI Images API，不读取或保存 API Key。
- 插件不声明 ComfyUI、Qwen、IC-Light、Flux 或其他执行框架。
- 最终出图由 DX OS 宿主的图像生成节点负责。

## 打包

这个 README 不进包——`pack-canvas-plugin.ps1` 只打包 `dx-app.json`、`index.html`、`canvas.nodes.json` 三个文件。

```powershell
./tools/pack-canvas-plugin.ps1 -Source dist/dxos-plugin/furniture-scene-composer -Output dist/furniture-scene-composer-plugin-<版本>.zip -Force
```

重打同版本前需先删除旧 zip（`-Force` 只跳过"已存在"检查，不覆盖）。`index.html` 中的 `GENERATED TEXTS` 标记块由 `tools/build-plugin-texts.mjs` 内联注入，改提示词正文后先跑该脚本再打包。

## 验证状态

- 宿主 manifest 校验 PASS（`node diagnostics/host-install-check.mjs --manifest canvas.nodes.json furniture-scene-composer`）。
- 端到端出图验证通过：拼装器提示词经连线进生图卡，`dxos/image-2` 出图成功（4096×4096），产品保真与场景逻辑符合预期。
- 宿主机制实测细节见 `diagnostics/canvas-host-compat-record.md`。
