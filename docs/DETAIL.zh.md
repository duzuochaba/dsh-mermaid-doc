# Mermaid 图

中文 | [English](DETAIL.md)

在右侧栏的 Markdown 文档预览里，把 ```mermaid 代码块画成图。

## 用法

打开任意 `.md` 文件（文件浏览、交付件、工作区文件都行），正文里的 mermaid 代码块会直接显示成 SVG。

**切回内置阅读器**：文档右上角的「打开方式」按钮里选 `Markdown`。那里一共三项：`Markdown（Mermaid 图）`（本插件，默认）、`Markdown`（内置阅读器，mermaid 显示为代码）、`纯文本`。切换只影响当前标签页；之前已经打开过的旧标签页如果显式存过选择，可能需要手动切一次。

## 行为

- 文档还在流式到达时先显示源码；内容短暂稳定（约 0.9 秒）后才画图，避免画半张图；
- 第一次遇到图时才向本机 Host 拉 mermaid 运行时（单文件约 3.5 MB），之后走浏览器缓存；
- 宽图保持自然宽度、在面板里横向滚动（mermaid 的 inline max-width 会被 `!important` 覆盖），不缩成看不清的小字；颜色和字体跟随 DSH token，切换主题会重画；
- 画不出来时显示一行错误 + 完整源码（不是只给「重试」），修好后再切回来即可。

## 安全边界

- 运行时只从本机插件路由加载（带 mermaid 版本的地址），不访问 CDN；
- mermaid 用 `securityLevel: 'strict'`、`htmlLabels: false` 解析，并开 `suppressErrorRendering`（语法错误不会往页面里插临时错误图）；
- 出图前再做一遍 SVG 消毒：
  - 去掉 `<script>`、`<foreignObject>`、所有 `on*` 事件属性；
  - 图里的 `<a>` 链接拆成纯文本，`href` / `xlink:href` / `src` 只保留 `#` 内部引用——**外链一律不可点**；
  - `<style>` 只保留以本次图 id 为前缀的规则，拒绝 `@import`、`image-set()` 与外部 `url()`（图内 `url(#…)` 渐变保留）；带外部资源的 `style` 属性整条移除；`fill` / `filter` / `mask` 等呈现属性同样检查；
  - 这是按 CSS 字符串（含 `\72` 转义解码）加固的启发式，不是完整的 CSS 解析器；
- 插件没有 Agent 工具、没有每步上下文注入、没有写接口。

## 边界（本单做到 / 不做）

- **做到**：Markdown 文档预览里的 mermaid / mmd 代码块；与内置阅读器同构的 frontmatter 元数据框、图片路径解析、公式与代码块。
- **不做**：聊天消息流里的 mermaid 代码块（那是 Chat 的另一条渲染链，需要单独一层 fence）；导出图片、缩放控件、拖拽；非 `.md` 文档里的 mermaid。
- **退步**：frontmatter 字段表是简化解析——只处理顶层 `key: value`、`>` / `|` 块和流式集合；嵌套 map、锚点、复杂 YAML 会退回原文显示。内置阅读器用完整 YAML 解析。所有 `.md` 都走本插件的 body（不只含 mermaid 的文档），所以这个退步对所有 md 生效；切回内置即可恢复。

## 跟随 DSH 升级

插件复用了 DSH 的客户端 primitives（不是稳定 API）。升级 DSH 后：

1. **导出检查（已内置）**：`client.js` 的 `apply` 会检查 `MarkdownText` / `MarkdownDelegateProvider` / `FenceCodeBlock` / `FenceMathBlock` 四个导出；缺一个就跳过注册并保留内置 Markdown，不会让文档页崩掉。
2. **API 形状**：核对这些来源，方法与当前版本一致：
   - `@deepseek-ai/dsh-client-ui-primitives` 的 `src/index.ts`（该包在 npm 上按版本发布，可 `npm pack` 取 source 核对；Desktop 安装里它是打包进 shell 的虚拟模块，没有独立目录）；
   - `@deepseek-ai/dsh-client-ui-sidebar-documentpreview` 的 `src/client/document/registry.ts` 与 `src/client/markdown/MarkdownBody.tsx`（安装包内可直接读）。
3. **复刻清单**：本插件照抄了内置 MarkdownBody 的几处逻辑，升级时要一起对：frontmatter 切分正则、`markdownImageUrl` / `fileMediaUrl` 路径规则、frontmatter/文档容器 CSS、locale 键、`TextPreview` 的「打开方式」行为。
4. 升级后若渲染退化或崩：在「设置 → 插件」里停用本插件，Markdown 预览立即回到内置阅读器。

## 版本与许可

- mermaid 11.17.2（MIT），打包成单文件 IIFE，许可证在 `vendor/LICENSE.mermaid`；
- 本插件代码原创。
