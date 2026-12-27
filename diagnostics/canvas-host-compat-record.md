# Canvas host compatibility record

> **档案状态（2026-12-19）**：本文是历史实测记录，忠实保留当时的验证过程与结论，
> 不随项目清理改写。文中提到的旧插件包、探针、`furniture-scene-composer.skill.zip`、
> 规范层 `references/` 等文件多数已在 2026-12-19 删除；文末 bundle 版本号也是当时的快照。
> 这些依旧是**可复用的宿主机制知识**（控件注入条件、连线传值、skillId 推导等），
> 但不是当前项目结构。项目现状见根目录 `README.md` / `AGENTS.md`。

Source of truth for "what did the host actually do", as opposed to what the SDK
document says it should do. Verified against the installed runtime, not inferred.

- Host: **DX OS 0.6.2** (portable), runtime
  `runtime-0.6.2-2c39b8c2-cdd3-497c-8401-dad75001c531`
- App root: `D:\Program Files\DXOS`
- Data root: `D:\Program Files\DXOS\data` (confirmed by `[desktop] data directory selected`
  in `data/logs/desktop.log`)
- Canvas UI: an installed developer app, `data/developer-apps/.versions/canvas/1.0.288+10288-*/source/assets/index-*.js`
- SDK document under review: infinite canvas plugin & node SDK `2026.09.15-1`

---

## 0. Direct answer

**Yes — `executor.type: "skill"` is implemented and open to third-party canvas nodes.**
It is not gated by app author, signature, or marketplace status.

Both supported executors were confirmed by reading the shipped code:

| Executor | Implemented where | Runs third-party plugin nodes |
| --- | --- | --- |
| `skill` | `server/index.ts:3313` → `runSkill(skillId, args)` | **yes** |
| `app-bridge` | canvas app frontend → hidden sandboxed iframe | **yes** |
| `mcp-tool` | `server/index.ts:3314` → `mcpCallDirect(serverId, toolName, args)` | yes (needs an MCP server) |
| `agent-tool` | `server/index.ts:3315` → `runCatalogTool(toolName, args, user)` | only for catalog tools |
| `workflow` | `server/index.ts:3316-3319` → `runSkillPack(workflowId, entryPointId, argStrings)` | yes (needs a workflow skill pack) |
| `builtin` | — | **no**: `403 插件不能调用宿主 builtin 执行器` |

So the SDK's tension — "`skill` is listed as a legal executor" versus "third-party
operations only support app-bridge" — resolves in favor of the executor table:
`skill` works. `app-bridge` also works, but only through the canvas front-end
container, not through the server route.

One correction to the naive reading of that table: `skill` resolves `skillId` by
**exact stored Skill id**, and a Skill's stored id is not its frontmatter `name`. See
section 2.8 — the id originally declared by our node could never have resolved.

## 1. Why "uploaded, canvas did nothing" — resolved

Two separate causes, both verified.

### 1.1 The packages were rejected by the host's own validator (L1)

`simulateDeveloperAppInstall()` in `server/developerApps.ts` is the exact pre-install
check the DX Developer UI runs before import. It shares `prepareDeveloperApp()` with
the real importer. Run against the actual zips:

| Package | Result |
| --- | --- |
| `furniture-scene-composer-plugin-0.1.2.zip` | **FAIL** — `开发者应用包错误：canvas.nodes.json 校验失败：furniture-scene-composer.scene-planner.inputs[0].id 不合法` |
| `dxos-canvas-probe-0.1.0.zip` | **FAIL** — `开发者应用包错误：canvas.nodes.json 校验失败：dxos-canvas-probe.echo.executor.action 不能为空且不能超过 160 字符` |

Cause of the plugin failure: port ids must match `/^[a-z][a-z0-9-]{0,63}$/`
(`shared/canvasPluginValidation.ts`), which **forbids the underscore**. The node
declared `product_image` and `user_request`.

Cause of the probe failure: `executor()` calls `required('action')` for
`app-bridge`, and the 0.1.0 manifest declared `{ "type": "app-bridge" }` with no
`action`.

### 1.2 Nothing was ever installed (L2)

Evidence from the live data directory:

| Check | Result |
| --- | --- |
| `data/developer-apps/index.json` | 5 apps: `comfyui`, `dataset-maker`, `vectorcraft`, `canvas`, `photocraft`. Neither of our packages. |
| `data/developer-apps/.versions/` | no `furniture-scene-composer`, no `dxos-canvas-probe` |
| `data/developer-apps/.history/` | none for either id |
| `data/developer-apps/.staging/` | empty |
| `data/canvas-plugins/registry.json` | `plugins: []`, `nodes: []`, `templates: []`, `updatedAt = 2026-09-12T08:39:55Z` |
| full-text search of `data/` for both ids | no hits |
| `data/logs/desktop.log`, `api.log` | no hits for either id |

Because the registry is empty, the canvas palette contains no third-party nodes at
all. There is nothing to drag in, which is exactly what "no reaction" looks like.

The four `PayloadTooLargeError: request entity too large` entries in
`data/logs/api.error.log` are **not** ours: the JSON body limit is 4 MB
(`server/index.ts:413`) and the import route is a multipart upload
(`POST /api/market/developer-apps/import`, `server/index.ts:10527`).

### 1.3 Import route behaviour worth knowing

`server/index.ts:10527-10542`:

```ts
const app = importDeveloperApp(req.file.buffer, filename)
// Canvas extensions are host-scoped plugins, not account-installed desktop applications.
if (app.manifest.canvas) removeInstalledAppEverywhere(app.id)
else if (app.id.startsWith('dev-')) { /* sync to all active users */ }
else setAppInstalled(req.auth!.user.id, app.id, true, app.manifest)
```

A canvas plugin is deliberately **not** listed as an installed desktop app. On failure
the route returns `fail(res, message)` with the verbatim validator text, so the error
is surfaced to the caller; it is not silently swallowed by the host.

## 2. Host-side facts (source-verified)

### 2.1 Registry (`server/canvasPlugins.ts`)

- Built only from developer-app installs whose `dx-app.json` declares `canvas`.
- `pluginId = pack.manifest.id` (no `dev-` prefix); `appId = dev-<pluginId>`.
- Node owner recorded as `{ kind: 'plugin', pluginId, releaseKey }`.
- Per-manifest failures do **not** abort the rebuild: the entry is kept with
  `status: 'incompatible'` and `error` = the validator message. This is why a broken
  manifest shows up as a registry entry instead of an install crash.
- Uninstall tombstones: a previously seen plugin that disappears becomes
  `status: 'missing'` and its code/data are kept.
- `getCanvasPluginRegistry()` rebuilds automatically when the release key of an
  installed app no longer matches the snapshot — no admin action is needed to pick up
  a re-imported package.
- Registry file: `data/canvas-plugins/registry.json`.

### 2.2 Node type namespacing

`validateCanvasNodeManifest(value, pluginId)` requires every node `type` to start with
`<pluginId>.`. Our nodes already comply:

- `furniture-scene-composer.scene-planner` (pluginId `furniture-scene-composer`)
- `dxos-canvas-probe.echo` (pluginId `dxos-canvas-probe`)

### 2.3 Execution dispatch (canvas frontend, `index-BNPFwRtS.js`)

```js
if (executor.type === 'app-bridge') {
  if (owner.kind !== 'plugin') throw new Error('app-bridge 只允许插件节点使用')
  result = await bridge(owner.pluginId, executor.action, {
    nodeType, nodeId, inputs, parameters,
    canvas: { id, title }
  }, signal)
} else {
  result = (await api.post('/canvas/plugins/execute', {
    nodeType, inputs, parameters, prompt: textPrompt(inputs, parameters)
  }, { signal })).result
}
```

`textPrompt(inputs, parameters)` = `[parameters.prompt || parameters.instruction, ...all
string values inside inputs].join('\n')`. **String inputs are folded into the prompt;
non-string inputs are not.**

### 2.4 Server route (`server/index.ts:3304-3325`)

```ts
const node = getCanvasPluginRegistry().nodes.find(
  (item) => item.type === nodeType && item.owner.kind === 'plugin')
if (!node) return fail(res, '插件节点未注册、已停用或不兼容', 404)
const args = { ...parameters, inputs,
  instruction: String(parameters.instruction || parameters.prompt || req.body?.prompt || '').trim() }
// skill → runSkill(skillId, args)      mcp-tool → mcpCallDirect(serverId, toolName, args)
// agent-tool → runCatalogTool(...)     workflow → runSkillPack(workflowId, entryPointId, parameters.args)
// app-bridge → 409 插件前端运行容器不可用   builtin → 403 插件不能调用宿主 builtin 执行器
```

### 2.5 Result normalisation (canvas frontend, `KT`)

```js
if (result && typeof result === 'object' && result.outputs && typeof result.outputs === 'object')
  return result.outputs          // ← used verbatim as the port map
```

So a result of the form `{ outputs: { <portId>: value } }` is taken as-is, with keys
matched to declared output port ids. The SDK sample's `outputs.data` is simply the
`data` output port of the sample node — **`data` is not a magic envelope**. Our probe
declaring port `text` and returning `outputs.text` is the same mechanism.

After normalisation the first string value found also becomes the node's inline
`textResult`; object values carrying `nodeId` become the node's `result` card.

### 2.6 app-bridge protocol (canvas frontend, verbatim)

Container: hidden iframe, `sandbox="allow-scripts allow-forms"` (**no
`allow-same-origin`**, so the plugin runs in an opaque origin), 1×1 px, offscreen.

```text
src = /api/market/developer-apps/dev-<pluginId>/files/<entry>?canvasPluginRuntime=1&v=<importedAt>
```

Lookup uses `GET /market/developer-apps` and requires an app whose id is
`dev-<pluginId>`; otherwise it throws `插件应用不存在：<pluginId>`.

| Direction | Message |
| --- | --- |
| host → plugin | `{ type: 'dx-canvas-plugin:execute', requestId, action, nodeType, nodeId, inputs, parameters, canvas: { id, title } }` |
| host → plugin | `{ type: 'dx-canvas-plugin:cancel', requestId, action }` (sent on abort) |
| plugin → host | `{ type: 'dx-canvas-plugin:result', requestId, result }` |
| plugin → host | `{ type: 'dx-canvas-plugin:result', requestId, error }` |
| plugin → host | `{ type: 'dx-canvas-plugin:host-call', requestId, operation, key, value }` |
| host → plugin | `{ type: 'dx-canvas-plugin:host-result', requestId, operation, result \| error }` |

Timeouts and limits:

- container load: 15 s → `插件运行容器加载超时` / `插件运行容器加载失败`
- single action: 120 s → `插件动作超时：<action>`
- only `operation` starting with `storage.` is accepted; anything else is rejected with
  `不支持的宿主调用：<operation>`
- `storage.<action>` is forwarded to `POST /canvas/plugins/<pluginId>/data` with
  `{ action, key, value }`
- error objects are flattened via `message || code || '插件执行失败'`

### 2.7 What each executor receives

| Executor | Receives `inputs`? | Notes |
| --- | --- | --- |
| `skill` (kind `text`) | **no** | `runSkillWithQuota` sends `instruction` + the skill's `systemPrompt` only. `args.inputs` is unused. String inputs still arrive because the frontend folds them into `instruction`. |
| `skill` (kind `procedure`) | **no** | `runProcedureSkill` builds `用户请求：<instruction>` plus resource templates; `args.inputs` unused. |
| `app-bridge` | **yes, verbatim** | full `inputs` object including media |
| `mcp-tool` | **yes** | whole `args` forwarded to the MCP tool |
| `agent-tool` | **yes** | whole `args` forwarded |
| `workflow` | **no** | args are `parameters.args.map(String)` only |

Consequences for this project:

- A `skill` node can carry a **text** request to the model but can never carry the
  furniture image. For "furniture image + request → blueprint/prompt", `skill` alone is
  insufficient.
- `app-bridge` is the only third-party path that sees media inputs, and it is
  implemented. It does, however, move the work into the plugin package's own front end.
- `read` / `configure` are agent-facing action declarations; nothing in the canvas host
  dispatches them, so they have no host-side handler to rely on.

### 2.8 Skill id resolution — the node's `skillId` was unresolvable

`skill` nodes are dispatched by `runSkill(node.executor.skillId, args)`, and `runSkill`
looks the skill up in `allDefs(store)` by **exact `id` match**. That id is generated at
import time and has nothing to do with the skill's frontmatter `name`.

Derivation chain (source-verified):

```ts
// server/skillImport.ts:146
function slug(sourcePath, index) {
  const base = sourcePath.split('/').filter(Boolean).at(-2) || `skill_${index + 1}`
  const normalized = base.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return /^[a-z]/.test(normalized) ? normalized.slice(0, 48) : `skill_${index + 1}`
}

// server/skillImport.ts:190 — idPrefix is only set on the skill-pack path
const id = options.idPrefix ? `${options.idPrefix}_${candidate.id}`.slice(0, 64) : candidate.id

// server/skillPacks.ts:400
const idPrefix = `pack_${pack.id.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 10)}`

// server/skillPacks.ts:307 — a locally imported pack gets a RANDOM id
const id = randomUUID()

// server/skills.ts:546 — the rule that forbids hyphens
if (!/^[a-z][a-z0-9_]*$/.test(id)) throw new Error('id 必须以小写字母开头，只能含小写字母、数字、下划线')
```

Three consequences:

1. **Hyphens are impossible in a stored Skill id.** The rule is
   `/^[a-z][a-z0-9_]*$/`, so the original `skillId: "furniture-scene-composer"` could
   never match any installed skill; it would have thrown
   `未知技能：furniture-scene-composer`.
2. **The id is derived from the SKILL.md parent folder name**, not from frontmatter:
   folder `furniture-scene-composer` → id `furniture_scene_composer`.
3. **Only the single-skill import route is predictable.** `POST /api/skills/import`
   (`server/index.ts:8837`) calls `importSkillPackage(buffer)` with no `idPrefix`, so the
   id is exactly `slug(...)`. The other two routes are not usable for a fixed reference:
   - `POST /api/skill-packs/import` → `pack_<first 10 chars of a random UUID>_<slug>`,
     unpredictable by construction.
   - `POST /api/skills/import-confirm` → the id comes from the agent's own document
     analysis, so it is whatever the model produced.

Empirical confirmation from the live host — all 9 installed skills are pack imports with
generated, underscore-style ids, and none contains a hyphen:

```text
data/skills.json  custom[].id
  pack_officialmi_skill_1                             3D动画短片生成器
  pack_officialmi_brand_promo_video_generator         品牌宣传短片生成器
  pack_officialmi_papercraft_stop_motion_explainer    纸艺定格科普视频生成器
  ...  (9 total);  enabled map is empty, so no skill is disabled
```

The `officialmi` prefix is explained by `pack.id` = `official-mi` →
`'official-mi'.replace(/[^a-z0-9]/gi,'').toLowerCase().slice(0,10)` = `officialmi`.

Also note `slug()` falls back to `skill_1` when SKILL.md sits at the zip root with no
parent folder, so a flat skill zip silently produces a useless id.

Verified end to end with the host's own previewer rather than by reasoning — new
`--skill` mode in `diagnostics/host-install-check.mjs`:

```text
$ node diagnostics/host-install-check.mjs --skill dist/furniture-scene-composer.skill.zip
PASS  furniture-scene-composer.skill.zip
        id="furniture_scene_composer"  name="furniture-scene-composer"
        sourcePath=furniture-scene-composer/SKILL.md  promptChars=4696
```

So the node now declares `skillId: "furniture_scene_composer"`, and the skill must be installed
under exactly that id. The route described here turned out to be unreachable from the UI —
see section 2.9, which supersedes this paragraph on *how* to install it.

### 2.9 Skill import paths, and the 64 000-character systemPrompt cap

Two host behaviours discovered by installing the skill for real. Both are load-bearing for
any canvas node that uses `executor.type: skill`.

**The Skills UI has no single-skill import.** `dist/assets/SkillsApp-*.js` offers exactly
three ways to add a skill:

| UI button | Endpoint | Resulting id |
| --- | --- | --- |
| 新建 | `POST /skills` | the id typed in the form, validated by `saveCustomSkill` |
| 导入技能包 | `POST /skill-packs/import` | `pack_<first 10 of a random UUID>_<slug>` |
| 在线导入 | `POST /skill-packs/import-online` | derived from the online source |

Scanning every frontend asset for a caller of `POST /skills/import` found none — that route
exists only on the server (`server/index.ts:8837`). So the deterministic single-skill import
described in section 2.8 is **not reachable from the UI**, and any file import a user can
perform produces a random-prefixed id. The id form field is `disabled: !g.isNew`, so an id
can only be chosen at creation time, never corrected afterwards.

Consequence: a canvas node's `skillId` cannot durably reference a skill pack the user
imported through the UI. A skill the node points at must be created through 新建 with an
explicitly typed id, or the node must be pinned to the generated id and re-pinned whenever
the pack is re-imported.

**The pack route injects sibling references, but caps the result.**

```ts
// server/skillImport.ts:195 — only the pack route injects references
...(options.packId ? { systemPrompt: doc.markdown.slice(0, 64_000) } : {}),
```

`doc.markdown` is SKILL.md followed by `===== 参考文件：<path> =====` blocks for the
sibling files, so the pack route gives the model far more context than the single-skill
route (which keeps only SKILL.md). The price is a hard 64 000-character cap, and it bites
this project — the skill's spec layer is ~156 KB of markdown.

Read back from the installed skill:

```text
systemPrompt  = 64000 chars   (exactly at the cap, therefore truncated)
injected files = 6
  references/gpt-image-prompt-spec.md
  references/product-protection-spec.md
  references/quality-control-spec.md
  references/scene-blueprint-spec.md
  references/scene-variation-spec.md
  styles/modern-fashion.md
missing (cut off) = styles/natural-wood.md and all 6 templates
```

So the installed skill knows the Blueprint and prompt contracts but **not** the
`natural-wood` style that the node's 风格方案 parameter offers, and not the space
templates. `saveCustomSkill` (`POST /skills`, the 新建 path) has **no** length cap — only
"must be non-empty" — so a hand-created skill can carry the full spec layer.

For text skills the runtime uses only that system prompt plus the instruction:

```ts
// server/skills.ts:2127 — runSkillWithQuota, kind 'text'
const instruction = String(args?.instruction ?? '').trim()
if (!instruction) throw new Error('缺少 instruction')
const r = await callChat(provider, model, { prompt: instruction, system: def.systemPrompt }, {}, 180000)
```

`source.files` is stored but never read at run time, so references only ever reach the model
through the system prompt. The same applies to the static `references/` on disk.

Local API access for future diagnostics: the server listens on **`127.0.0.1:5275`**
(`PORT` is overridden from the default `5175`). `/health` is public; `/api/skills` returns
`401 未授权`, so any API-side automation needs a token. The earlier attempt against port
5175 failed to connect, which is a port mismatch, not a missing server.

### 2.10 A reference library only works under a procedure Skill, not a text Skill

Section 2.9 showed a text Skill can only ever see one flat system prompt, capped at 64 000
characters. There is a second execution model, and it is the one built for reference
libraries.

| | `kind: 'text'` | `kind: 'procedure'` |
| --- | --- | --- |
| Driven by | `def.systemPrompt` + `instruction` | an agent loop over `v2.steps` |
| Reference files | unreachable | reachable on demand |
| Retrieval tool | **none** | `read_skill_resource` |
| Per-read cap | n/a | 16 000 chars |
| Inline resources | the whole system prompt | up to 6 × `v2.resources`, 3 000 chars each |
| Loop budget | one call | `PROC_MAX_ROUNDS = 12`, `PROC_MAX_CALLS = 16` |

```ts
// server/skills.ts:2268 — the procedure-only retrieval tool
if (call.name === 'read_skill_resource') {
  const path = String(callArgs.path || '').replace(/\\/g, '/')
  const file = def.source?.files.find((item) => item.path === path)
  if (!file) throw new Error(`Skill 资源不存在：${path}`)
  observation = file.content.slice(0, 16_000)
  ...
}
```

The procedure system prompt even instructs the model to use it:

```text
- SKILL.md 引用外部资料时，必须用 read_skill_resource 读取对应原文，不要凭印象补全
```

**The content is already stored.** `def.source.files` on the installed skill holds 14
entries, each with `path` **and** full `content` — about 86 900 characters in total,
including `styles/natural-wood.md` and every template. Every file the truncated text Skill
dropped is sitting in the skill record, fully intact; the text path simply never reads it.

Two caveats before treating this as a fix:

- **A procedure Skill cannot be produced by the pack-import route.** `previewSkillPackage`
  returns only `{ id, name, description, systemPrompt, sourcePath }`, so no `v2.steps`
  survives a `.skill.zip` import and every pack import lands as `kind: 'text'`. Only the
  AI-analyze/confirm flow or a direct `POST /skills` call (which needs a token) can create a
  procedure Skill. This is why switching model is not a small mechanical change.
- **The per-read cap still binds the largest file.** `references/scene-blueprint-spec.md` is
  30 160 chars against a 16 000-char read limit, so even with retrieval it cannot be read in
  one piece.

### 2.11 What `host.output.targets` really does, and what the built-in nodes already cover

Read from the shipped canvas app bundle (`index-BNPFwRtS.js`), not from the SDK prose.

**`targets` is result materialisation, not data routing.** The host function `XT(card,
result, params)` returns early unless the resolved target is `text-node` or `table-node`:

```js
const r = String(params.canvasOutputTarget || host.output.defaultTarget || 'inline')
if (r !== 'text-node' && r !== 'table-node') return      // 'inline' → nothing happens
const { port, value } = ZT(card, result, params.canvasOutputPort || host.output.defaultPort)
if (r === 'text-node') {
  // creates or reuses a card titled `<portTitle> · 文本预览`, kind === 'prompt',
  // writes the value (stringified if needed) into it, then auto-creates the edge
  // { from: card.id, to: preview.id, fromPort: port.id, toPort: 'text' }
}
// 'table-node' does the same into a kind === 'table' card via toPort 'rows'
```

| target | effect at run time |
| --- | --- |
| `inline` | nothing; the value lands on the node's own output port |
| `text-node` | host **creates** a prompt card `<portTitle> · 文本预览` beside the node, writes the value in, and **auto-wires** `port → text` |
| `table-node` | same, into a multi-dimensional table card, `port → rows` |

The parameter panel mirrors this: a `canvasOutputTarget` field labelled 节点内预览 /
文本节点 / 多维表格, plus a `canvasOutputPort` field listing the node's own output ports.

**Port-to-port wiring is a separate mechanism and needs no intermediate node.** Relevant
built-in declarations in this build:

| Node | Input ports | Output ports |
| --- | --- | --- |
| `builtin.prompt` | `text` (text) | `text` (text) |
| `builtin.image-generator` | `prompt` (text, multiple, optional), `images` (media.image[]), `videos`, `audios`, `table`, `artifacts` | `images` (media.image[]) |
| `builtin.llm` | same as `builtin.image-generator` | `text` (text), `table` (table) |
| `builtin.table` | `rows` (artifact, multiple) | `table`, `rows` (json, multiple) |

Full built-in node list in this build: `image-asset`, `video-asset`, `audio-asset`,
`file-asset`, `image-generator`, `video-generator`, `audio-generator`,
`midjourney-generator`, `llm`, `prompt`, `sticky`, `table`, `group`, `junction`,
`mosaic`, `image-compare`, `generation`, `director-*`.

Consequences for our node:

- Our `prompt` output is `type: "text"` and `builtin.image-generator.prompt` is also
  `type: "text"`, so they connect directly. **No text node is needed in between.**
- Our declared `targets: ["inline", "table-node"]` mismatches a text output — `table-node`
  would materialise the prompt into a multi-dimensional table card. It should be
  `["inline", "text-node"]`.

**The host already implements the "image → prompt" loop, twice.**

1. A text/prompt card exposes 反推 (describe) and 润色 (polish) actions (`I4` in the
   bundle). 反推 collects the card's connected images, looks up the library prompt whose
   `promptRole === 'image-describe'`, calls
   `generateText({ canvasId, prompt, systemPrompt, skillId?, params, inputNodeIds, background })`,
   then writes `text.trim()` back into the card's own `params.prompt`.
2. `builtin.llm` runs through `SU`, calling `generateText` with the node's own `prompt`,
   its `skillId` if set, and `inputNodeIds` — **so the built-in LLM node can see images and
   can be bound to a Skill.**

The library's two built-in system prompts (`i2` in the bundle, roles `image-describe` and
`prompt-polish`) are ordinary library items with `kind: 'prompt'`, a `promptRole`, a
`content`, and an optional `skillId`. The library editor exposes exactly that: the title
图片提示词反推 / 生成提示词润色, a 启用 Skill checkbox, a Skill dropdown whose values are
stored Skill ids, and a 20 000-character textarea.

There is also a batch compose pattern: canvas agent tool `canvas_compose_workflow` with
`patternId: "llm-table-batch"`, documented as source → LLM(`outputMode: "list"`) →
multi-dimensional table → image/video generator → several result groups. `builtin.llm`
with `outputMode: "list"` runs a four-stage path (planning → generating → parse → repair)
and emits a `kind: 'table'` document.

**Net effect on this project.** The plugin's remaining unique contribution is the
`style_id` dropdown (a fixed style fragment) plus the `variation_*` parameters. Everything
else — reading the product image, carrying free text, producing text for a generator, and
even batch fan-out — already exists natively. In particular the installed Skill can be
used **without the plugin at all**, by binding it in the library system-prompt editor or in
an LLM node, which sidesteps the unresolvable `skillId` of section 7.1 entirely.

The buttons and the library editor have not been seen rendered. The image path *is*
confirmed in code, in section 2.12.

### 2.12 How a Skill is attached to the canvas text/vision call

`server/index.ts` → `executeCanvasPromptTool`, the route behind a card's 反推 / 润色 actions
and behind `builtin.llm` (`POST /api/canvas/generate-text`):

```ts
const skillId = String(body.skillId || '').trim()
const selectedSkill = skillId ? listSkills().find((skill) => skill.id === skillId) : undefined
if (skillId && (!selectedSkill || selectedSkill.enabled === false))
  throw ...('选择的 Skill 不存在或已停用')
if (selectedSkill && selectedSkill.kind !== 'text' && selectedSkill.kind !== 'procedure')
  throw ...('这个 Skill 不能在 LLM 节点中运行')

const requestedSystem = String(body.systemPrompt || '').trim().slice(0, 80_000)
const skillSystem = [requestedSystem, String(selectedSkill?.systemPrompt || '').trim()]
  .filter(Boolean).join('\n\n')
```

Rules, verbatim from that code:

- The library prompt's `content` and the Skill's `systemPrompt` are **concatenated**, not
  substituted: `library + '\n\n' + skill`.
- Only `kind: 'text'` and `kind: 'procedure'` Skills are accepted. Anything else is refused
  with 这个 Skill 不能在 LLM 节点中运行.
- A Skill that is absent or has `enabled === false` is refused with 选择的 Skill 不存在或已停用.
- The library half is capped at 80 000 chars. The Skill half is used **as stored**, so the
  binding limit is whatever the install path imposed (section 2.9), not this one.
- **Images really are sent.** Every id in `inputNodeIds` is read, compressed to ≤512 KB /
  1536 px (`compressCanvasGenerationImage`) and passed to `describeImage(...)` as a vision
  request. Ids present but no readable image → 没有找到可读取的图片素材，请重新添加图片。
- Route selection: with images and no explicit `providerId`/`model` it resolves
  vision-capable targets (`resolveVisionTargets`); with no images it uses `pickLlm`.

Consequence: the Skill id only has to resolve at *this* lookup, and the value comes from a
dropdown of installed Skills. The plugin's unresolvable `skillId` (section 7.1) is therefore
irrelevant on this path.

### 2.13 What the model actually receives, and which import route the UI uses

Follow-up to 2.9 and 2.12, read while packaging a second Skill (`furniture-prompt-writer`).

**The final request carries no system message.** `describeImage` (`server/protocols.ts:6714`)
builds one user turn and nothing else — checked across all three branches:

```ts
// openai-style            messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, ...images] }]
// anthropic_messages      messages: [{ role: 'user', content: [...images, { type: 'text', text: prompt }] }]
// gemini / apimart        contents: [{ role: 'user', parts: [{ text: prompt }, ...inlineImages] }]
```

And the caller (2.12) passes the whole concatenation as that single `prompt`:

```ts
// server/index.ts:5657
describeImage(route.provider, route.model, imageDataUrls,
  skillSystem ? `${skillSystem}\n\n用户请求：\n${prompt}` : prompt, ...)
```

So the layout is exactly:

```text
<library prompt content>

<skill systemPrompt>

用户请求：
<the 反推 / 润色 instruction>
+ <images>
```

Practical consequences: the library prompt and the Skill sit **side by side in the user turn**,
with no system-level precedence separating them; the last thing the model reads is the
`用户请求` block. A Skill that needs to override the library wording has to say so in its own
text.

**The Skills dropdown is `listFunctionalSkills()`** (`server/index.ts:8805` →
`server/skills.ts:522`), which is `listSkills().filter(skill => skill.layer !== 'capability'
&& skill.id !== 'chat')`. An imported skill gets `layer: 'workflow'` (because
`saveCustomSkill` sees a `source`) and `enabled` defaults to true, so it appears — 2.12's
`kind !== 'text' | 'procedure'` check is the only other gate, and an import without a `v2`
block is stored as `kind: 'text'`.

**Which import route a UI file-import really takes.** `importSkillPack`
(`server/skillPacks.ts:304`) is structure-agnostic: it unzips, counts `SKILL.md` files, and
registers. It assigns the pack a fresh `randomUUID()`, then:

```ts
// server/skillPacks.ts:400
const idPrefix = `pack_${pack.id.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 10)}`
return importSkillPackage(archive, { idPrefix, packId: pack.id, packName: pack.name }).skills
```

That reproduces the recorded `pack_5257fb85a1_furniture_scene_composer` exactly, confirming
the UI button takes this path and not `POST /api/skills/import`.

| Route | UI entry | Resulting id | `systemPrompt` |
| --- | --- | --- | --- |
| `POST /api/skills/import` | none found | `slug(SKILL.md parent folder)` | SKILL.md only, no cap |
| `POST /api/skill-packs/import` | 导入技能包 | `pack_<10>_<slug>`, `.slice(0, 64)` | SKILL.md + sibling `.md`/`.txt`, `.slice(0, 64_000)` |

So a pack whose skill directory contains **only `SKILL.md`** imports with
`systemPrompt === SKILL.md` verbatim — the 64 000 cap cannot bite, and no sibling is
duplicated in. That is why the new prompt Skill inlines all three templates instead of
shipping them as `references/`.

Two consequences worth remembering:

- The pack route mints a **random** id, and `saveCustomSkill` upserts by id. Re-importing the
  same `.skill.zip` therefore creates a *second* skill rather than replacing the first; the
  old one has to be deleted by hand. Only the 新建 path can pin an id (and it has no length
  cap either).
- `diagnostics/host-install-check.mjs --skill` reports the **single-skill** id (`slug(folder)`),
  so it validates the package, not the id the UI will produce.

### 2.14 反推 is a card action, not a node — the shortest wiring is one card

Read from the canvas frontend while answering "图片→反推→生成?". Corrects an implicit
assumption in 2.11 and 2.12 that 反推 could be wired between nodes.

**It cannot.** `I4` in the canvas bundle is the 反推 / 润色 implementation, and it is invoked on
a card, not by an edge:

```js
async function I4(t, e, o) {                       // t = the card, e = 'describe' | 'polish'
  const r = nL(e === 'describe' ? 'image-describe' : 'prompt-polish')   // the library item
  if (!r) throw new Error('资产库中缺少对应的系统推理提示词')
  const d = o ? ((o.kind || 'image') === 'image' ? [o] : [])
              : t.inputs.filter(x => (x.kind || 'image') === 'image')   // the card's OWN inputs
  if (e === 'describe' && !d.length) throw new Error('请先添加需要反推的图片')
  const w = await b.generateText({
    canvasId: M.value.id, prompt: h, systemPrompt: r.content,
    ...(r.skillId ? { skillId: r.skillId } : {}),
    params: { max_tokens: 4096 },
    inputNodeIds: d.map(x => x.nodeId), background: true,
  })
  t.params.prompt = w.text.trim()                  // ← writes into the SAME card's prompt box
}
```

So the whole flow is **one card**, but the two actions sit in different places — which is why the
prompt row looks like it only offers 润色:

```text
builtin.image-asset ──(image)──▶ builtin.image-generator 卡片
                                   │
     ┌─────────────────────────────┴──────────────────────────────┐
     │ 输入素材   [缩略图] ✦ ✕      ← 反推是这里的小图标按钮            │
     │                    ↑ class "thumb-describe"                 │
     │                      只在 C.kind === "image" 时渲染           │
     │                                                             │
     │ 提示词区   [ ✦ 润色 ] [ 提示词输入框 ]                          │
     │              ↑ class "prompt-polish-button"，带文字，一直可见   │
     └─────────────────────────────────────────────────────────────┘
```

```js
// 反推：挂在图片缩略图上，一次只反推你点的那一张
C.kind === 'image' ? h('button', { class: 'thumb-describe',
  title: '反推这张图片的提示词',
  onClick: mt => I4(i, 'describe', C) }) : null

// 润色：提示词区里带文字的按钮，常驻
h('button', { class: 'prompt-polish-button',
  title: i.inputs.some(C => (C.kind || 'image') === 'image') ? '结合输入图片润色提示词' : '润色提示词',
  onClick: C => I4(i, 'polish') }, [ h('span', ...), h('b', null, '润色') ])
```

So 反推 does **not** exist as a labelled button, and it does not render at all until the card
actually holds an image in `inputs`. Reading only the prompt row, the card appears to offer 润色
alone. Corollary: a freshly created 图片生成 card with no wired image cannot 反推 anything.

Four consequences that matter for testing:

- 反推 **overwrites `t.params.prompt`**. Any prompt typed into that card is replaced.
- 反推 is **per image**: the third argument sets `d = [o]`, so it uses only the thumbnail you
  clicked, never every input at once.
- 润色 is the opposite: it needs a non-empty prompt (`请先输入需要润色的需求`) and no image.
- `max_tokens: 4096` is passed explicitly, so a ~1 550-character Chinese prompt cannot be
  truncated on this path. The earlier worry about the provider default does not apply here.

**The library item is `{role, title, content, skillId}`.** `i2` seeds the two built-ins
(`image-describe`, `prompt-polish`); the asset-library editor exposes exactly
「启用 Skill」 + a `<select>` over `ka()`. A Skill is therefore bound by storing its id on the
library item, which is what 2.12 reads back as `body.skillId`.

**`ka()` is the Skill list behind both pickers** (the library editor *and* the LLM node):

```js
function ka(){ return gd.value.filter(t => t.enabled !== false && t.builtin !== true
  && (t.kind === 'text' || t.kind === 'procedure')) }
```

`builtin !== true` excludes the host's own presets. An imported pack's skills carry
`builtin: false`, so they appear.

**`builtin.llm` can replace 反推 as an explicit node.** It shares the generators' port set
(`Oh`), and its params carry `llmSkillEnabled` / `llmSkillCategory` / `llmSkillId` /
`llmExecutionMode`. Its run reads images the same way
(`t.inputs.filter(x => x.kind === 'image').map(x => x.nodeId)`), passes `skillId` when the
toggle is on, and refuses with 请先选择 Skill otherwise. It materialises its output as a **new
`kind: 'prompt'` card** titled `${skillName}输出`.

**Gotcha: the pack name comes from the uploaded filename.** `importSkillPack` strips only
`.zip`:

```js
const name = decodedSourceName.replace(/\.zip$/i, '').replace(/[-_]+/g, ' ').trim() || '未命名 Skill 包'
```

so `furniture-prompt-writer.skill.zip` imports as the pack name `furniture prompt writer.skill`.
That string is what `r4()` shows as the Skill **category** label in both pickers. Fix after
import with `renameSkillPack`, or use the one-click `translateSkillPackDisplay` (which also
translates the in-pack skill names).

### 2.15 反推 calls an LLM vision endpoint, not an image API

`I4` sends the request to `/api/canvas/generate-text`, **not** to `/api/canvas/generate`. Those are
two independent chains with two independent model selections. 反推 / 润色 is a **vision chat
completion**; only 出图 touches an image model.

`executeCanvasPromptTool` (`server/index.ts` 5587), in order:

1. Requires canvas edit permission; `prompt` must be non-empty.
2. Resolves the Skill and rejects anything that is not `kind: 'text' | 'procedure'`.
3. `systemPrompt = [libraryPrompt.slice(0, 80_000), skill.systemPrompt].filter(Boolean).join('\n\n')`.
4. Reads each `inputNodeIds` node's blob; for every `image/*` it runs
   `compressCanvasGenerationImage({buf, mime, name}, 512 * 1024, 1536)` and inlines the result as a
   data URL. The source comment is explicit that this is a *separate* vision request, so the bound
   applies even when the card's generation-compression switch is off — a raw PNG would exceed the
   vision gateway's body limit once Base64-expanded.
5. Picks a route. `I4` passes **no** `providerId` / `model`, so `explicitSelection` is false and the
   `imageDataUrls.length` branch runs `resolveVisionTargets({}, imageCount)`.
6. `runWithAgentModelFallback` walks the route list; only transient errors advance to the next route.
7. `describeImage(route.provider, route.model, imageDataUrls, prompt, timeout, maxTokens, signal)`
   with `timeout = CANVAS_PROMPT_TOOL_TIMEOUT_MS = 15 * 60_000`. There is **no system-prompt
   channel**: the caller folds it in as `${skillSystem}\n\n用户请求：\n${prompt}` into the single
   user turn.

`resolveVisionTargets` (`server/skills.ts` 672) requires all of `llm.chat.vision` plus enough image
slots (`inputs.images.max >= imageCount`) and returns every match. With no vision-capable model it
throws `没有可用的视觉模型。请在「API 设置」中启用支持看图的模型。` The frontend narrows the list
to one route when auto-fallback is off.

Endpoints come from the site's protocol package, `capabilities.vlm.endpoint` in
`server/protocols.ts`, with auth built by that protocol's own scheme
(`buildAuthHeaders(def, provider.api_key)`):

| Protocol | Endpoint | Body shape |
| --- | --- | --- |
| `openai`, `ollama`, other OpenAI-style packages | `/v1/chat/completions` | `openai_chat` |
| `anthropic` | `/v1/messages` | `anthropic_messages` |
| `gemini` | `/v1beta/models/{model}:generateContent` | `gemini_content` |
| `apimart` (gemini shape) | `https://api.apimart.ai/v1beta/models/{model}:generateContent` | `gemini_content` |
| `apimart` (anthropic shape) | `https://api.apimart.ai/v1/messages` | `anthropic_messages` |

A protocol without a `vlm` capability fails with `当前协议 <proto> 不支持图片理解。`; an aborted call
surfaces `图片理解超时，请重试或换视觉模型。`

**The library item's `model` field is stored and displayed but unused.** `I4` forwards only
`r.content` and `r.skillId`, so the 反推 model cannot be pinned per library item — it is always the
auto-resolved vision model. Changing it means changing the site or the model's capabilities in
「API 设置」.

### 2.16 A style dropdown needs one plugin node on `app-bridge` — and nothing else

Verified while answering whether a style dropdown could replace 反推 entirely. A node that turns a
parameter into text needs **no model call**, but it has to be a third-party plugin node, and its
only workable executor is `app-bridge`:

- `skill` always calls an LLM, so it would swap "look at the image" for "read one word" — same
  cost, same drift risk, and it is the thing we were trying to remove.
- `builtin` is refused for plugins (`server/index.ts` 3322: `插件不能调用宿主 builtin 执行器`, 403).
- `app-bridge` runs the plugin's `index.html` in a sandboxed hidden iframe (1×1 px, positioned
  off-screen, `allow-scripts` + `allow-forms`), cached per plugin.

Contract, all three sides confirmed:

```js
// host → plugin
{ type: 'dx-canvas-plugin:execute', requestId, action,
  nodeType, nodeId, inputs, parameters, canvas: { id, title } }

// plugin → host
{ type: 'dx-canvas-plugin:result', requestId, result: { outputs: { <portId>: value } } }
```

`KT(t, e)` short-circuits on exactly that shape:

```js
if (e && typeof e === 'object' && !Array.isArray(e) && e.outputs && typeof e.outputs === 'object')
  return e.outputs
```

and the run branch then lifts the first string output into the node's text result:

```js
const L = KT(t, R)
const Q = Object.values(L).find((v) => typeof v === 'string')
typeof Q === 'string' && Q && (t.textResult = { artifactId: `${t.id}:${Date.now()}`, text: Q, role: 'result' })
XT(t, L, a)
```

so declaring `{ id: 'prompt', type: 'text' }` and wiring it into `builtin.image-generator.prompt` is
enough — `textPrompt` folds it in like any other connected text. `enum` + `enumNames` are legal in a
plugin parameter schema; the validator enforces equal lengths
(`shared/canvasPluginValidation.ts:89`, `enumNames 必须与 enum 等长`), which is what renders the
dropdown control.

Runtime facts: a load timeout of 15 s and a per-action timeout of 120 s apply; cancellation arrives
as `dx-canvas-plugin:cancel` carrying the same `requestId`; a `result.error` rejects the run with
that message. Server-side the executor cannot run at all — `/api/canvas/plugins/execute` returns
`app-bridge 执行器需要插件前端运行容器` (409) — so such a node works only from the canvas UI, never
from a server-side or agent-driven run. That is a real limitation for the Canvas Agent path.

Middle path worth remembering: `dx-canvas-templates/v1` lets a plugin ship a workflow template that
lays down nodes, connections and initial parameters, so "three pre-filled style cards" can ship as a
template without any runtime code.

### 2.17 Multi-image image-to-image already works — adding a second cabinet needs no node

Investigated while designing "add another size of the same series into an already generated scene"
and whether that needs a plugin. The built-in 图片生成 card already covers it.

**The mode is derived, not chosen.** `Es(kind, inputs)` returns `i2i` as soon as any wired input is
an image:

```js
function Es(t, e) {
  if (t === 'image') return e.some((d) => d.kind === 'image') ? 'i2i' : 't2i'
  ...
}
// run path
const w = [...t.inputs, ...(e?.media) || []].filter(/* dedupe by nodeId */)
const x = g === 'audio' ? t.params.mode : Es(h, w)
g !== 'audio' && !e && (t.params.mode = x)
if (!d && (x === 'i2i' || x === 'i2v') && !w.length) { f.notify('该模式需要至少一张输入图'); return }
```

Wiring any image flips the card to image-edit on its own, and an empty `i2i` run is refused rather
than silently degrading to text-to-image.

**Multiple references do reach the model.** `builtin.image-generator.inputs` is the shared `Oh`
array, whose `images` port is `media.image[]` with `multiple: true`. The OpenAI-style package
declares

```js
'image.edit': { method: 'POST', path: '/v1/images/edits', requestMode: 'multipart',
  bodyTemplate: { model: '{{model}}', prompt: '{{prompt}}', image: '{{inputs.images}}', ... } }
```

and `buildProtocolMultipartBody` appends one part per entry under the same field name — both for
`{$files: [...]}` descriptors and for plain arrays (`if (Array.isArray(item)) item.forEach(...)`).
Repeated `image` parts are what the edits endpoint expects.

**i2i locks the output ratio to the reference.** The ratio buttons are disabled, labelled
`该模型图生图的输出比例由参考图决定` — exactly what is wanted when the goal is to keep an existing
scene's framing.

**The three roles are not distinguished on the wire.** Every image becomes `reference_image`
(`PF`: `f === 'image.edit' && b.kind === 'image' && (T = 'reference_image')`). Which image is the base
and which is the thing to insert can therefore only be expressed **in the prompt** — 图1 is the
scene, 图2 is the product. This is a prompt-writing problem, not a plumbing problem, which is why it
needs no node.


## 3. `dx-app.json` field audit — corrected

The earlier audit in this file was wrong. `server/developerApps.ts` `normalizeManifest`
parses all of these, and `shared/developerGuides.ts` documents them as part of
`dx-app/v2`. Unknown keys are **ignored**, not rejected.

| Field | Status |
| --- | --- |
| `format`, `id`, `version`, `build`, `name`, `description`, `entry` | required |
| `canvas` | required for a canvas plugin; otherwise the app is treated as a desktop app |
| `releaseChannel` | real: `stable` \| `beta` \| `dev` |
| `minSystemVersion` / `maxSystemVersion` | real; a hard install gate via `systemSupportsApp()` |
| `dataVersion` | real; project-data migration counter |
| `releaseNotes`, `category`, `subtitle` | real |
| `icon` (`gradient` + `svg`/`image`), `defaultSize`, `backgroundMode`, `multiInstance`, `permissions`, `network`, `appApi` | real |
| any other key | silently ignored |

Install gates that apply to our packages: `entry` must exist in the zip; `name` ≥ 2
chars; `description` ≥ 8 chars; `minSystemVersion` must be ≤ the running 0.6.2 (we
declare `0.5.0`, fine).

`diagnostics/reference/dx-app.min.json` is therefore **not** a fix for anything and
should not be applied. Retained only as a record of a disproven hypothesis.

## 4. Offline validation results

`diagnostics/host-install-check.mjs` imports the host's own
`simulateDeveloperAppInstall()` / `validateCanvasNodeManifest()` and runs them against
our packages. No rule is reimplemented. It needs Node 22.7+ (Node 24.15 was used) and
re-executes itself with `--experimental-transform-types`; a resolve hook
(`host-resolve-ts.mjs`) reproduces the app's bundler-style extensionless imports.

```text
$ node diagnostics/host-install-check.mjs
FAIL  furniture-scene-composer-plugin-0.1.2.zip   inputs[0].id 不合法
PASS  furniture-scene-composer-plugin-0.1.3.zip   dev-furniture-scene-composer 0.1.3+4
PASS  furniture-scene-composer-plugin-0.1.4.zip   dev-furniture-scene-composer 0.1.4+5
FAIL  dxos-canvas-probe-0.1.0.zip                 executor.action 不能为空
PASS  dxos-canvas-probe-0.2.0.zip                 dev-dxos-canvas-probe 0.2.0+2
```

Manifest-only mode, for a single node file:

```text
$ node diagnostics/host-install-check.mjs --manifest <canvas.nodes.json> <pluginId>
PASS  dist\dxos-plugin\furniture-scene-composer\canvas.nodes.json
        type=furniture-scene-composer.scene-planner executor={"type":"skill","skillId":"furniture_scene_composer"}
```

Skill-id mode, which answers "what id will this skill get, and does it match the node?":

```text
$ node diagnostics/host-install-check.mjs --skill dist/furniture-scene-composer.skill.zip
PASS  furniture-scene-composer.skill.zip
        id="furniture_scene_composer"  name="furniture-scene-composer"
```

A node manifest is only accepted by this check if the port ids, parameter schema,
actions and executor all pass `validateCanvasNodeManifest()`, so a PASS here is the same
verdict the host's importer reaches.

## 5. Changes applied

Earlier round, 0.1.2 → 0.1.3: port ids `product_image` → `product-image` and
`user_request` → `user-request` in `canvas.nodes.json`, `dx-app.json` bumped to
`0.1.3` / build `4`, matching `README.md` references, and the new flat artifact
`dist/furniture-scene-composer-plugin-0.1.3.zip`.

### 5.1 Version 0.1.3 → 0.1.4 (node `skillId` correctness)

- `canvas.nodes.json`: `executor.skillId` `furniture-scene-composer` →
  `furniture_scene_composer`, the id the host actually generates on import
  (section 2.8). Without this the node could never resolve its skill; it would have
  failed at run time with `未知技能：furniture-scene-composer`.
- `dx-app.json`: version `0.1.4`, build `5`, release notes.
- New artifact `dist/furniture-scene-composer-plugin-0.1.4.zip` (3 files, flat).

### 5.2 Node UI translated to Chinese

The node card is rendered by the canvas host from our manifest strings, so this is a
manifest change, not a code change. Verified against the host's own parameter-panel
builder, which reads exactly these fields:

```js
// canvas index-BNPFwRtS.js — plugin parameter panel builder
const L = property as object
const z = Array.isArray(L.enum) ? L.enum : []
const Q = Array.isArray(L.enumNames) ? L.enumNames : []
return { key: P, title: String(L.title || P), type: ..., description: String(L.description || ''),
         options: z.map((value, i) => ({ value, label: String(Q[i] ?? value) })),
         defaultValue: L.default, min: L.minimum, max: L.maximum, step: L.multipleOf }
```

| Field | Before | After |
| --- | --- | --- |
| node `title` | Furniture Scene Planner | 家具场景规划器 |
| node `description` | Analyze a furniture product image… | 分析家具产品图，保护家具本体的比例与结构… |
| node `category` | Furniture Product Presentation | 家具产品展示 |
| input `product-image` | Furniture Product Image | 家具产品图 |
| input `user-request` | Scene Request | 场景要求 |
| output `blueprint` | Scene Blueprint | 场景蓝图 |
| output `prompt` | GPT Image 2.5 Prompt | GPT Image 2.5 提示词 |
| param `style_id` | Style (free text) | 风格方案 + `enum`/`enumNames` dropdown (现代时尚（时尚款）/ 现代原木（板木／实木款）) |
| param `variation_count` | Variation Count | 变体数量 + description |
| param `variation_strength` | Variation Strength | 改动幅度 + `enumNames` 保守/均衡/大胆 + description |
| agent `aliases` | 3 English aliases | 家具场景规划 / 家具背景替换 / 家具场景合成 / Furniture Scene Composer |
| agent action titles | Generate / Read / Configure Scene Plan | 生成场景规划 / 读取场景规划 / 配置场景规划 |

Naming rules this had to respect: port ids, parameter keys, action ids and node `type`
stay lowercase kebab-case (`identifier()` is `/^[a-z][a-z0-9-]{0,63}$/`), and
`enumNames` must be the same length as `enum`. Only display strings were translated;
no id, port, or executor semantic changed.

`index.html` was also rewritten in Chinese. It is the plugin's host page, not the node
card, but it previously held an English placeholder paragraph. It now states the node's
inputs/outputs and, explicitly, the current limitation that a `skill` executor does not
receive the furniture image (section 2.7).

The DX app `name`/`description` moved to `家具场景合成器` for consistency. `name` is
display-only — the app is keyed by `id`/`appId` (`dev-furniture-scene-composer`), so this
cannot affect registry lookup.

### 5.3 New Skill artifact

- `dist/furniture-scene-composer.skill.zip` — **new**. Built by the new
  `tools/pack-skill.ps1` from the authoritative `.agents/skills/furniture-scene-composer/`,
  with every entry nested under `furniture-scene-composer/` so the host derives
  `furniture_scene_composer`. `SKILL.cn.md` is excluded on purpose: per `AGENTS.md` it is
  a leftover Chinese pointer, not a copy to ship.
- `tools/pack-skill.ps1` — new. Refuses to build unless `SKILL.md` exists and opens with
  frontmatter carrying a `name`, and asserts the archive has exactly one root folder.
  That guard exists because without frontmatter a skill is silently skipped, and without
  a root folder the id collapses to `skill_1` (section 2.8).

### 5.4 Tooling bugs found and fixed

Both packers had latent bugs that only surfaced with non-ASCII content:

- `tools/pack-canvas-plugin.ps1`: `Get-Content -Raw | ConvertFrom-Json` read manifests
  through the ANSI codepage, so the first Chinese manifest failed its own JSON pre-check
  with `Invalid JSON … 读取的值应为…}`. Now reads `-Encoding UTF8`.
- `tools/pack-skill.ps1`: the single-root assertion used `$rootLevel.Count` on a
  one-element `Sort-Object -Unique` result, which `Set-StrictMode -Version Latest`
  rejects. Now wrapped in `@()`. `-Force` also failed to overwrite an existing archive
  because `ZipFile.Open(..., Create)` refuses an existing path; the file is now removed
  first.

### 5.5 Artifact state and backups

- `dist/furniture-scene-composer-plugin-0.1.2.zip`, `dist/dxos-canvas-probe-0.1.0.zip` —
  kept as evidence of the rejected-manifest state.
- `dist/dxos-skill-pack/furniture-scene-composer/` — **regenerated and back in sync** with
  `.agents/skills/furniture-scene-composer/`. It had drifted badly: 12 files against the
  source tree's 16 (missing `styles/natural-wood.md` and three templates), five files
  differing (`SKILL.md`, `SKILL.cn.md`, `references/gpt-image-prompt-spec.md`,
  `references/scene-blueprint-spec.md`, `templates/gpt-image-prompt.md`,
  `templates/modern-fashion-living-room.md`, `templates/scene-blueprint.yaml`), and its
  `SKILL.md` carried **no YAML frontmatter** — the exact condition `AGENTS.md` warns makes
  a skill silently undiscoverable.
  The old content is preserved rather than destroyed, at
  `dist/dxos-skill-pack/.stale-20261018/source/furniture-scene-composer/` (12 files), and
  is the evidence that the drift was real. Verification: all 16 regenerated files hash
  identically to the authority, mismatches `0`. `pack-skill.ps1` now also owns this
  mirroring step via `-MirrorDir`, which re-copies and hash-verifies every file, so the
  drift is both fixed and reproducible rather than a one-off manual copy.

### 5.6 Spec-layer consolidation — one residential template, not two

The two style-bound residential templates were merged into one style-agnostic
`templates/residential.md`, and the two deprecated pointer files were deleted.

**What was removed, and why it was safe.** The two templates were ~62–64 % identical by
substantial line. More decisively, **every style-specific value they carried is already
defined in the corresponding style file** — and `styles/natural-wood.md` §12 states the
project's own rule for this:

```text
以下内容属于跨风格通用机制，本文件不重复维护，沿用现有唯一定义
> 现状说明：上述通用机制的唯一定义目前位于 styles/modern-fashion.md，因为它是第一套风格。
  当风格数量继续增加时，应把它们抽取到共享位置，只保留一处定义。
```

So the templates were not the only home of those values; they were a second copy. Removing
a second copy is what that rule asks for. Each removed block, and where it now lives:

| Removed from the templates | Canonical home |
| --- | --- |
| `architecture.wall` direction + palette | `styles/modern-fashion.md` §3, §10.1 · `styles/natural-wood.md` §3 |
| `architecture.floor` direction + options + avoid | `styles/modern-fashion.md` §10.1 · `styles/natural-wood.md` §3, §7 |
| `architecture.visual_anchor` default + forbidden | `styles/modern-fashion.md` §10.1 · `styles/natural-wood.md` §4 |
| `decoration` combination + avoid | `styles/modern-fashion.md` §5, §12 · `styles/natural-wood.md` §5, §10 |
| `lighting.primary_source.direction`, `lighting.avoid` | `styles/modern-fashion.md` §6, §13.1 · `styles/natural-wood.md` §6, §7 |
| `composition.negative_space` readability emphasis | style files' readability rules (§13.2 / §4) |
| "product has wood grain → prefer `natural-wood`" rule | `SKILL.md` step 5 (style selection) |
| "floor is the easiest thing to get wrong" (wood) | `styles/natural-wood.md` §3, §7 |
| per-style scene quality checks | `references/quality-control-spec.md` + the style files |

That deferral is also what the existing flow already requires: `SKILL.md` step 5 tells the
model to compile the style file into `room.compiled_style_direction`, so the style file was
always going to be read.

**Not merged**, kept verbatim: the shared spatial skeleton (`room`, `placement`,
`supporting_furniture`, `camera`, and the style-independent parts of `architecture`,
`lighting`, `composition`), the instantiation rules, the variable parameters, and the
shared scene checks.

**Verification**

| Check | Result |
| --- | --- |
| Host's own skill validator | `PASS`, `id="furniture_scene_composer"`, `promptChars=4734` |
| Dangling references to the 4 deleted files | none (scanned every file in the skill tree) |
| `references/` hits for "residential" | only value strings like `everyday residential entry`, unrelated |
| Spec layer size | **97 861 → 91 501 chars** (−6 360), 16 → 13 files |
| `dist/furniture-scene-composer.skill.zip` | rebuilt, 12 entries, flat root `furniture-scene-composer/` |
| Mirror `dist/dxos-skill-pack/…/source/…` | 13/13, all hashes verified, stale files removed |
| Backup of the 4 deleted files | `dist/dxos-skill-pack/.removed-20261018/templates/`, SHA-256 matches the originals |

**Not verified, and what this does not achieve**

- No skill run was executed; this is a content restructure, and the only end-to-end check
  remains the host validator plus hash comparison. Whether output quality is unchanged can
  only be seen by running the skill.
- **Truncation is not fixed.** 91 501 chars still exceeds the 64 000-char text-skill cap, so
  a pack-imported text skill would still be cut mid-file. The remaining bulk is
  `references/scene-blueprint-spec.md` (30 160), `templates/scene-blueprint.yaml` (9 279) and
  `templates/gpt-image-prompt.md` (8 769).

## 6. Upload record

Copy a block per attempt. Record the raw host wording; do not paraphrase it into
"failed".

### Attempt template

```text
date:
package:            (exact zip filename)
host/system version:
L1 import result:   (verbatim host message, or "installed with no message")
L2 registry:        (data/canvas-plugins/registry.json entry: status + error)
L3 execution:       (added? ran? error state on the card?)
visible output:     (what appeared on the node / canvas)
console errors:     (host devtools, and probe bridge logs if reachable)
conclusion:
next action:
```

Fastest way to read L1/L2 without the UI:

```powershell
# L1 — run the host's own pre-install check against a package
node diagnostics/host-install-check.mjs path\to\package.zip

# L2 — the registry the canvas reads
node -e "const r=require('D:/Program Files/DXOS/data/canvas-plugins/registry.json');console.log(JSON.stringify(r.plugins,null,2))"
```

### Attempts

| # | Date | Package | L1 import | L2 registry | L3 execution | Conclusion |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-10-18 | `furniture-scene-composer-plugin-0.1.2.zip` | rejected offline: `inputs[0].id 不合法` | absent | n/a | Package is invalid; nothing to register. |
| 2 | 2026-10-18 | `dxos-canvas-probe-0.1.0.zip` | rejected offline: `executor.action 不能为空` | absent | n/a | Package is invalid; nothing to register. |
| 3 | 2026-10-18 | `furniture-scene-composer-plugin-0.1.3.zip` | **accepted** — installed with no error; the node appeared on the canvas (user-reported) | **present and active** (read directly, below) | not yet run | L1 + L2 confirmed end to end. The earlier "no reaction" was purely the invalid manifest. A third-party canvas node does register and shows up in the palette. |
| 4 | 2026-10-18 | `furniture-scene-composer-plugin-0.1.4.zip` | **accepted** | **present and active**: `releaseKey "0.1.4+5"`, node `title "家具场景规划器"`, `executor {"type":"skill","skillId":"furniture_scene_composer"}` | **blocked — see evidence below** | Chinese node UI and corrected `skillId` both landed in the registry. |
| 5 | 2026-10-18 | `furniture-scene-composer.skill.zip` | **accepted**, but via 导入技能包 (the only UI route) | installed as `pack_5257fb85a1_furniture_scene_composer` | not reachable | **Id does not match the node.** Imported id carries a random prefix; systemPrompt truncated at 64 000 chars. See 2.9 and the open decision in section 7. |
| 6 | | `dxos-canvas-probe-0.2.0.zip` | | | | Isolates the app-bridge path from the skill path. |

Attempt 4, L2 read back from the live registry:

```text
$ node -e "const r=require('D:/Program Files/DXOS/data/canvas-plugins/registry.json');console.log(JSON.stringify(r.plugins[0],null,2))"
name        家具场景合成器
releaseKey  0.1.4+5
status      active      enabled true
nodeTypes   ["furniture-scene-composer.scene-planner"]
node.title  家具场景规划器
node.executor  {"type":"skill","skillId":"furniture_scene_composer"}
```

Attempt 5, L2 read back from the live skill store:

```text
$ node -e "const s=require('D:/Program Files/DXOS/data/skills.json');console.log(s.custom.filter(x=>/furniture/.test(x.id)))"
id           pack_5257fb85a1_furniture_scene_composer
name         furniture-scene-composer
kind / layer text / workflow
packId       5257fb85-a120-4795-8135-fb340de42c10
packName     furniture scene composer.skill
systemPrompt 64000 chars (at the cap)
```

**Where this leaves L3.** The node is registered and the skill is installed, but the two ids
disagree, so running the node right now would throw
`未知技能：furniture_scene_composer`. L3 remains unverified, and it is blocked on a product
decision rather than on more diagnosis.


Attempt 3, L2 read back from the live registry — taken right after attempt 3, i.e. before
attempts 4 and 5 (verbatim, abridged to the meaningful fields):

```text
$ node -e "const r=require('D:/Program Files/DXOS/data/canvas-plugins/registry.json');console.log(JSON.stringify(r.plugins,null,2))"
pluginId      furniture-scene-composer
appId         dev-furniture-scene-composer
releaseKey    0.1.3+4
enabled       true
status        active
nodeTypes     ["furniture-scene-composer.scene-planner"]
```

Two things this read also proves:

1. `pluginId` really is `manifest.id` with no `dev-` prefix for registry purposes, while
   `appId` is `dev-furniture-scene-composer` — as section 2.1 predicted.
2. The registered node still carries the **old** strings and, decisively,
   `"executor": { "type": "skill", "skillId": "furniture-scene-composer" }`. So the
   currently installed node would fail at run time with
   `未知技能：furniture-scene-composer` even if the skill were installed. Re-importing
   0.1.4 is therefore required, not cosmetic.

The skill side is still absent — read back from the live store:

```text
$ node -e "const s=require('D:/Program Files/DXOS/data/skills.json');console.log(s.custom.map(x=>x.id))"
9 entries, all pack_* imports; furniture_scene_composer is NOT among them
```


## 7. Ordered next experiments

Change one variable per upload. Stop at the first failure and record it.

1. ~~**Plugin 0.1.3** — same `skill` executor, only the invalid port ids fixed.~~
   **Done** (attempt 3): installed, node registered, node visible on the canvas.
2. ~~**Skill install** before the next plugin import.~~ **Done** (attempt 5), but by the only
   route the UI actually offers, which is the skill-pack import — so the id came out as
   `pack_5257fb85a1_furniture_scene_composer`, not `furniture_scene_composer`. The
   single-skill import this step originally assumed has no UI entry point (section 2.9).
3. ~~**Plugin 0.1.4** — re-import over 0.1.3.~~ **Done** (attempt 4). L2 confirmed: registry
   shows `releaseKey "0.1.4+5"`, node `title "家具场景规划器"`, and
   `skillId: "furniture_scene_composer"`. The L3 half of this step is **still outstanding**.

### 7.1 Open decision blocking L3

The node and the installed skill disagree on the id, so L3 cannot be taken yet. Two ways
out, not yet chosen (user asked to decide later, 2026-10-18):

**Option A — create the skill by hand under the exact id.** 技能界面 → 新建, type
`furniture_scene_composer` into the id field, paste the content into the system prompt.
Consequences: the id is stable and already matches the shipped manifest, so **the plugin
needs no re-import**; and `saveCustomSkill` has no length cap, so the full spec layer can go
in (removing the `natural-wood` / templates gap from section 2.9). Cost: the content has to
be pasted once, and a full-fidelity system prompt is large — roughly tens of thousands of
tokens on every run.

**Option B — pin the node to the generated id.** Change `canvas.nodes.json`
`executor.skillId` to `pack_5257fb85a1_furniture_scene_composer`, repack as 0.1.5, re-import
the plugin. Consequences: no pasting, works immediately. Cost: the id embeds a random UUID,
so **re-importing the skill pack later silently breaks the node again**, and the content
stays capped at the truncated 64 000 characters.

Sizing input for option A: after section 5.6 the markdown layer is 148 993 bytes /
91 501 chars — `SKILL.md` (9.5 KB) + `references/` (89 KB) + `styles/` (23 KB) +
`templates/` (25 KB). The host's own cap for the text route is 64 000 **characters**, so
roughly 27 500 characters would still be dropped, and the largest single file
(`references/scene-blueprint-spec.md`, 30 160 chars) is itself about half the cap.

**This decision may be moot.** Section 2.11 shows the installed Skill can be bound from the
library system-prompt editor or from a `builtin.llm` node, both of which pass `inputNodeIds`
and therefore *do* let the Skill's run see the product image — the one thing the plugin node
cannot do. If that path is taken, the node's `skillId` never has to resolve, and neither
option A nor option B is required.

### 7.2 Remaining experiments

4. **Probe 0.2.0** — confirms the app-bridge path independently of the skill path.
5. **Executor decision for the real node** — `skill` cannot see the product image
   (section 2.7). If the node must consume the image, `app-bridge` is the only
   implemented third-party path. This is a product decision, not a mechanical change.
   **Decided 2026-10-18: run the `skill` path to completion first and take a real L3
   record, then re-evaluate `app-bridge`.** Until that decision is revisited, 0.1.4 stays
   on `skill` and the image port remains unused by the model.
6. **Re-add `text-node` to `host.output.targets`** — `CanvasOutputTarget` is
   `'inline' | 'text-node' | 'table-node'`, so `text-node` is legal. Only `inline` is
   needed for now.

## 8. Still unverified

- **L3: no node has actually been executed yet.** The node is registered and visible but
  has never been run, so nothing here confirms what the host returns at run time. It is
  currently blocked on the id decision in section 7.1, not on missing diagnosis.
- The Chinese node UI is confirmed at the manifest/registry level only. After the 0.1.4
  import, `registry.json` holds `title "家具场景规划器"`, `家具产品图` / `场景要求` port
  titles, and Chinese parameter titles and `enumNames`, i.e. the host's own normaliser kept
  the translations. The parameter panel *rendering* is verified against the host's renderer
  source, but has not been seen visually.
- How a plugin node's run control presents itself on the card has not been confirmed
  visually, and no hard gate on an unconnected `required` port was found in the frontend.
- Whether a canvas plugin app survives a host update, and how the `missing` tombstone
  behaves in practice.
- Whether `read` / `configure` actions are consulted by the Canvas Agent Runtime.
- Whether `network` is required for a plugin that makes no outbound requests
  (`server/index.ts:3300` rejects the network route with 403 without a declared
  whitelist, but that route is only used when the plugin calls it).
- Whether the hidden bridge iframe works under `file://` packaging versus the API-served
  `/api/market/developer-apps/dev-<id>/files/...` URL (only the latter is used by 0.6.2).

## 9. Local host patch — plugin prompt output height (2026-12-27)

Plugin packages cannot carry host CSS; the canvas host caps `.active-plugin-output` at
`max-height:110px` inside the scrollable `.active-plugin-node` column. To make the
Furniture Scene Composer prompt box fill the remaining node card height down to the
footer, the local DX OS **canvas developer app** was patched — not the shell
`runtime-*/dist/index.html`, which is a different page.

- Active canvas entry (`data/developer-apps/index.json`, id `canvas`):
  `data/developer-apps/.versions/canvas/1.1.4+10899-b8a2ec15/source/index.html`
  (served at runtime as `/api/developer-runtime/<token>/index.html`; CSS is scoped
  `data-v-ea0332a0`)
- Backup: `local-assets/dxos-host-patches/canvas-1.1.4+10899-b8a2ec15-index.html.orig`
  (gitignored)
- Injected before `</head>` (scope-agnostic selector, so a rebuild with a new
  `data-v-*` hash still matches):

```html
<style id="furniture-scene-composer-output-fill">
  /* Local DX OS canvas patch: let the plugin node prompt output fill the card height. */
  .active-plugin-node .active-plugin-output {
    flex: 1 1 110px !important;
    min-height: 110px !important;
    max-height: none !important;
  }
</style>
```

- Verified: original canvas HTML preserved verbatim except the inserted style block;
  `GET http://127.0.0.1:5275/api/developer-runtime/<token>/index.html` returns HTML
  containing the style block with `Cache-Control: private, no-cache`. The earlier
  speculative patch to `runtime-1.0.9-.../resources/app.asar.unpacked/dist/index.html`
  was reverted from its backup because canvas does not load that file.
- Scope and caveats: applies to **all** active plugin nodes (the DOM exposes no
  plugin-id attribute), lives outside Git and outside the plugin zip, is reset when the
  canvas app is re-imported/updated, and requires restarting DX OS or reloading the
  canvas to take effect. Visual confirmation in the running canvas is still pending.
- 0.5.8 (view prompt left/right clarification and forced front view) does not change
  this host CSS patch; the patch remains local-only and is still pending visual
  confirmation after restarting DX OS. 0.5.9 (entry-scene / front-view priority fix)
  and 0.6.0 (multi-product set generation) also do not change this host CSS patch.
