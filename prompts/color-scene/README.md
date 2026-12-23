# 色景版提示词内容层（实验分支）

对应独立 DX OS 插件「家具场景工坊·色景版」（`furniture-scene-composer-color`），与原版 `prompts/` 根下的骨架/柜类体系互不混用。

## 拼装公式

`base.md（第0部分固定）` + 第1组三选一 + 第2组四选一 + 第3组三选一，四段之间用两个换行连接。

- 第 1 组（色系适配）：`dark-wood`（1A）、`light-wood`（1B）、`solid-lacquer`（1C）
- 第 2 组（空间场景）：`entry`（2A）、`living-dining`（2B）、`divider`（2C）、`bedroom`（2D）
- 第 3 组（陈设逻辑）：`surface`（3A）、`hanging`（3B）、`display-vanity`（3C）

首版原则：正文按提供的提示词原文保留（含 `【】` 小标题、`3C` 内的柜类/妆台两条分支），便于与原版做干净 A/B 对比；选项编号标题（如「1A. 深木色…」）只作下拉标签，不进最终提示词。

## 构建产物

运行：

```bash
node tools/build-color-scene-plugin.mjs
```

- `out/composed/`：36 份自由组合，`{color}__{scene}__{styling}.txt`
- `out/presets/`：用户给出的 5 份快捷拼装速查成品

5 份速查映射：

| 速查 | 组合 |
| --- | --- |
| 胡桃木隔厅柜 | 第0 + 1A + 2C + 3C |
| 胡桃木衣帽架（卧室） | 第0 + 1A + 2D + 3B |
| 木纹套白妆台 | 第0 + 1B + 2D + 3C |
| 纯实色漆玄关鞋柜 | 第0 + 1C + 2A + 3A |
| 深色玻璃高装饰柜 | 第0 + 1A + 2B + 3C |
