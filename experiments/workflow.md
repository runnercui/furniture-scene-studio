# 家里 / 公司协作、公开仓库与测试借用规范

## 1. 什么进公开 Git，什么不进

### 进公开 Git（两台电脑靠它同步）

- 提示词正文源、构建脚本、插件源、各版本插件 zip。
- `HANDOFF.md`（当前进度快照）、`experiments/test-log.md`（测试台账）、`experiments/borrow-log.md`（旧版规则借用台账）。
- 必要的产品外观结论写成**文字描述**，配合匿名编号（如 `P01`、`P02`）。

### 不进公开 Git（默认放 `local-assets/`，已加入 `.gitignore`）

- 公司产品图、客户/竞品未公开款式、原始渲染图、实图测试输出、`composites/` 新增大图、`.miora` 讨论画布、导出的 DX OS 画布 JSON（可能内嵌图片、路径、卡片参数）。
- API Key、GitHub Token、Cookie、`.env`、公司内网地址或账号信息，任何时候都不能进公开仓库（也不要放进 `HANDOFF.md`）。
- 注意：`一键收工.bat` 会执行 `git add -A`。把本地文件放进 `local-assets/` 是最稳妥的隔离方式；每次收工前仍要先看一眼 `git status --short`。
- 仓库历史上已跟踪了少量 `composites/` 文件与一个 `.miora`，不要误删；本规则约束**今后新增**素材。

### WorkBuddy / DX OS 本地状态（不要指望 Git 同步）

- `.workbuddy/` 在 `.gitignore` 里，WorkBuddy 本地记忆、项目日志和会话上下文不会跨电脑同步。跨地点记忆必须写进上述 tracked 文件。
- DX OS 本机已安装的开发者插件、画布上的旧节点和节点缓存的 `textResult` 也不靠 Git 同步。换电脑后的稳妥做法：
  1. `git pull` 拿到仓库中的对应版本 zip；
  2. 在 DX OS 导入该 zip；
  3. 重新拖入色景版节点（同 id 升级插件时删掉旧节点重拖），连好生图卡；
  4. 改参数后手动运行节点，再生成图片。

## 2. 参考图和结果图怎样在两地对应

图片本体走**符合公司规定的私有渠道**（私有网盘 / NAS / 公司批准的文件同步），不要传公开 GitHub。建议两台电脑都在仓库下建同样的本地路径：

```text
local-assets/
  P01/
    ref-01.png          # 参考图
    2026-12-23/         # 这台电脑出的图
```

公开测试台账里只记：`参考图编号`（如 `P01/ref-01.png`）和该图的 **SHA-256 前 12 位**。这样两边即使不公开图片，也能确认用的是不是同一张参考图。

PowerShell 计算哈希（只读本地文件）：

```powershell
(Get-FileHash "local-assets/P01/ref-01.png" -Algorithm SHA256).Hash.Substring(0,12).ToLower()
```

## 3. 家里 / 公司的 Git 日常流程

前提：两台电脑都装好 Git；另一台首次用 `git clone https://github.com/runnercui/furniture-scene-studio.git` 拉取，或用仓库里的「一键开工.bat」初始化并关联 `origin`。公开仓库拉取一般不需密码，但**推送**需要 GitHub 登录（PAT 或 Git Credential Manager），且推送账号对 `runnercui/furniture-scene-studio` 有写权限。不要把 PAT 写进仓库文件或远程 URL。

### 开工（到公司 / 回家）

1. 确认工作区干净：`git status --short`。
2. 双击 `一键开工.bat`，或执行 `git pull --ff-only origin main`。
3. 让 WorkBuddy 阅读 `AGENTS.md`、`HANDOFF.md`、`experiments/workflow.md` 和最近的测试/借用记录。

### 收工（离开公司 / 离开家）

1. 更新 `HANDOFF.md`、`experiments/test-log.md`，有借规则则更新 `experiments/borrow-log.md`。
2. **先看** `git status --short`，确认没有 `local-assets/` 之外的参考图、大图、`.miora`、临时导出被带进来。
3. 双击 `一键收工.bat` 提交并推送；提交说明写清“色景版版本 + 测了什么/借了什么”。
4. 收工后必须做一次推送闭环确认：

```bash
git status --short
git fetch origin
git log origin/main..HEAD --oneline
```

第一条无输出、最后一条无输出，才代表**本地无未提交改动且所有提交都已到 GitHub**。只看脚本窗口说“完成”不够保险。

## 4. 「一键开工 / 一键收工」批处理行为与人工兜底

2026-12-23 已更新两个脚本并做隔离 Git 仓库测试：

- **一键开工**：检查工作区（含未跟踪文件）有改动时拒绝拉取并列出改动；干净时执行 `git pull --rebase origin main`，因此本地已有未推送提交且远端也更新时（分叉）也能同步。rebase 冲突时保留现场停下，不乱覆盖。
- **一键收工**：不再因“本次没有新暂存改动”提前退出，而是继续检查并推送之前未推送的本地提交；推送前先 `fetch` + `git pull --rebase origin main`，再 `git push`；结束时自动列出 `git status --short` 和 `git log origin/main..HEAD --oneline` 供闭环确认。若检测到上次 rebase 未完成会停止，避免把冲突现场误提交成新 commit。

编码维护注意：两个 `.bat` 必须保存为 **UTF-8 无 BOM + CRLF**（首行 `@echo off`，第二行 `chcp 65001`）。实测带 UTF-8 BOM 时，`cmd.exe` 执行到 `chcp 65001` 后会发生字节偏移回跳、把前半段再执行一遍；不要用编辑器另存成“UTF-8 带 BOM”。

仍需人工判断的情况：
- **rebase 冲突**：脚本会把冲突留给现场，不会自动选边。交给 WorkBuddy 分析两边改动后解决并 `git rebase --continue`，或执行 `git rebase --abort` 回到操作前再商量方案。
- **远程 URL 配错、账号无写权限或网络不通**：先解决网络/权限（公司账号需要被加入仓库协作者，或登录有权限的 GitHub 账号），再重跑脚本；本地提交不会丢。
- 原则：共享 `main` 上**永远不要 `git push --force`，也不要用 `git reset --hard` 清掉未确认的工作**。

## 5. 色景版“测试 → 借用旧版规则”的迭代纪律

### 版本号不可复用

- 只要改了 `prompts/color-scene/` 下任何正文，就同步提升 `dist/dxos-plugin/furniture-scene-composer-color/dx-app.json` 的 `version` 和 `build`（如 `0.1.0+1` → `0.1.1+2`），更新 `releaseNotes`，再构建和打**新版本号文件名的 zip**。
- 不覆盖已经用于出图对比的旧版本 zip。因为旧 zip 是复现当时提示词和实验条件的凭证。
- 每次正文改动至少有一次独立 commit，提交说明写清借用编号（如 `色景版 0.1.1：借入 B-02 反射不重绘纹理`）。

### 借用规则的三条防串味原则

1. **只改色景版的源文件**（`prompts/color-scene/`），不要为了借用而修改旧版 `prompts/skeleton.md`、`style-*.md` 或 `cabinet-*.md`。
2. **注意作用域变化**：旧版“材质片段”只作用于选中材质，旧版“柜类片段”只作用于选中柜类；新版第 0 部分对所有产品全局生效，1/2/3 组也会被不同品类共用。因此：
   - 木纹专属句借入时写成条件句（如“若参考图含木纹……；实色漆面保持纯净”）或放进对应色系片段，不能无条件让纯实色漆也长木纹。
   - 妆台、斗柜、衣帽架等品类专属句借进 `styling-*` 或 `scene-*` 时，优先写成由参考图特征触发的条件句（“若参考图带固定镜面……”“若产品为带抽屉柜体……”），避免 3C 的妆凳规则串到隔厅柜、3A 的台面规则串到无台面产品。
3. **小步借用、留对照**：一轮优先解决一类明确问题（例如只借“反射内容重映射且不借反射重绘纹理”）。若一次必须同时改多处，在台账里逐项列清，方便出问题时定位或回滚。

### 每次借用必须重跑两类图

- **目标验证组**：之前暴露该问题的那款产品/组合（最好同一参考图），看借入后问题是否真的消失。
- **回归对照组**：至少一个之前在新版表现正常的不同品类/色系组合，确认借来的句子没有把正常产品带偏。
