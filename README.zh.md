# Mermaid 图

中文 | [English](README.md)

> 包名 `dsh-mermaid-doc` · 版本 v0.1.0 · 文档更新 2026-12-20

在右侧栏的 Markdown 文档预览里，把 ```mermaid 代码块画成图（语言标记写 `mmd` 也认）。运行时由本机插件发出，第一次遇到图才加载，不访问 CDN。

**它能帮你省什么：** Markdown 里直接看到流程图，不用打开 Mermaid 在线编辑器再来回复制粘贴。

![在 DSH 文档预览里渲染的 mermaid 流程图与时序图](docs/screenshot.jpg)

> 截图：DSH 真界面 + 虚构演示数据，不含真实账号或项目。


## 现在能做什么

- 打开任意 `.md` 文件（文件浏览、交付件、工作区文件都行），正文里的 mermaid 代码块直接显示成 SVG；
- 流程图、时序图、类图、ER、状态图等 mermaid 支持的图型都走同一渲染器；
- 文档还在流式到达时先显示源码，内容短暂稳定（约 0.9 秒）后才画图，不会画半张；
- 宽图保持自然宽度、横向滚动，不缩成看不清的小字；颜色字体跟随 DSH 主题；
- 画不出来时显示一行错误 + 完整源码，修好后再切回来即可；运行时没加载出来时另给「重试」，语法错误不给（重试必然同样失败）。

**切回内置阅读器**：文档右上角「打开方式」里选 `Markdown`（本插件这一项叫 `Markdown（Mermaid 图）`，是默认项；切回后 mermaid 显示为代码）。

## 边界

- **不做**：聊天消息流里的 mermaid 代码块（那是另一条渲染链）、点击图放大或复制图、导出图片、缩放控件、拖拽；非 `.md` 文档里的 mermaid。
- **退步**：frontmatter 用简化解析（只处理顶层 `key: value`、`>` / `|` 块与流式集合），嵌套 map、锚点、复杂 YAML 会退回原文显示；所有 `.md` 都走本插件 body，切回内置即可恢复。
- **安全**：mermaid 用 `securityLevel: 'strict'`、`htmlLabels: false` 解析，出图前再做一遍 SVG 消毒——脚本、`foreignObject`、事件属性全去掉，外链一律不可点，`<style>` 只保留本图作用域的规则。细节见 [`docs/DETAIL.zh.md`](docs/DETAIL.zh.md)。

## 成本

| 项 | 量 |
|:--|:--|
| 每步注入 | **0 字** |
| 新工具 | **0 个** |
| 依赖 | 无 npm 依赖；DSH 需 0.2.2-rc.5 及以上、0.3.0 以下 |
| 磁盘 | mermaid 运行时单文件约 3.5 MB（首次遇到图才拉，之后走浏览器缓存） |
| 最坏情况 | 渲染器不注册，Markdown 退回内置阅读器，文档页不崩 |

## 文件

- [`docs/DETAIL.zh.md`](docs/DETAIL.zh.md) — 完整用法、行为细节、安全边界（插件详情页正文）
- [`docs/DESIGN.zh.md`](docs/DESIGN.zh.md) — 结构、重新打包、跟随 DSH 升级、验证
- [`docs/sample.zh.md`](docs/sample.zh.md) — 回归样例

## 变更记录

- 2026-11-28 README 改为介绍文档；结构、打包、升级与验证移入 `docs/DESIGN.zh.md`，完整用法仍在 `docs/DETAIL.zh.md`。
- 2026-11-28 首版：文档预览的 Markdown 扩展渲染器 + 本地 mermaid 运行时（11.17.2），SVG 消毒与外链剥离。
