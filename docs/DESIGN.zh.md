# Mermaid 图 · 设计与实现

中文 | [English](DESIGN.md)

> 工程文档，随代码改。介绍在 [`../README.zh.md`](../README.zh.md)，完整用法在 [`DETAIL.zh.md`](DETAIL.zh.md)。
> 可复用的设计结论（换插件也成立、重构不用改的）已提炼到 `知识/02_原理与技术/插件设计/`，本文只留本工件的东西。
> 文档更新 2026-11-28

---

## 1. 结构

| 文件 | 作用 |
|:--|:--|
| `index.js` | Host 插件：把 `vendor/mermaid.iife.min.js` 从 `/mermaid-doc/runtime-11.17.2.js` 发出（GET/HEAD）。 |
| `client.js` | Client 插件：注册 `priority: 'extension'` 的 Markdown 实现（`md` / `markdown`），在 `sidebar.right.tab.document` 挂自己的 body；body 与内置 `MarkdownBody` 同构，外面包一层 `MarkdownDelegateProvider` 把 `mermaid` / `mmd` fence 交给图组件。 |
| `vendor/mermaid.iife.min.js` | mermaid 11.17.2 的 esbuild 打包产物（挂 `window.mermaid`）。 |
| `vendor/LICENSE.mermaid` | mermaid 的 MIT 许可证。 |
| `docs/sample.zh.md` | 回归样例：流程图、时序图、类图、带 click 外链的图、错误语法、普通代码块、公式。 |
| `locale/*.json` | 插件列表里的标题 / 描述 / 详情入口（`detail` 指向 `docs/DETAIL.zh.md` 与 `DETAIL.md`）。 |

## 2. 安全实现

- mermaid 选项：`securityLevel: 'strict'` + `suppressErrorRendering: true` + `htmlLabels: false`；
- `sanitizeSvg`：去 `script` / `foreignObject` / `on*` / 非 `#` 的 `href|src` / 带外部 `url()` 的 `style`；`<a>` 拆成文本；
- `scopeCss`：`<style>` 只保留以本次图 id 为前缀的规则，拒绝 `@import` 与外部 `url()`，保留 `url(#…)` 内部引用；
- 这是按 CSS 字符串（含 `\72` 转义解码）加固的启发式，不是完整 CSS 解析器。

## 3. 重新打包 mermaid

```bash
mkdir -p ~/.dsh/cache/mermaid-build && cd ~/.dsh/cache/mermaid-build
npm init -y
npm i --cache ~/.dsh/cache/npm-cache mermaid@11.17.2 esbuild@0.25.10
printf "import mermaid from 'mermaid'\nwindow.mermaid = mermaid\n" > entry.mjs
./node_modules/.bin/esbuild entry.mjs --bundle --format=iife --minify --target=es2020 \
  --outfile="$HOME/智能体/插件/mermaid文档/vendor/mermaid.iife.min.js"
```

换版本时同步改两个地方：`index.js` 的 `RUNTIME_PATH` 与 `client.js` 的 `RUNTIME_PATH`（两处都要带新版本号）。有版本名的地址可以长缓存；同名文件换内容不会被浏览器重新拉取。

## 4. 跟随 DSH 升级的维护点

升级 DSH 后按这三处核对；第一处已有运行时 guard（缺导出就跳过注册、保留内置 Markdown），后两处出错需要停用插件回退。

1. **primitives 导出**（`client.js` 顶部）：`MarkdownText`、`MarkdownDelegateProvider`、`FenceCodeBlock`、`FenceMathBlock`；`renderCode` 入参形状 `{ lang, code, streaming, meta? }`。
   - 核对来源：npm 上取同版本 `@deepseek-ai/dsh-client-ui-primitives` 的 `src/index.ts`（`npm pack @deepseek-ai/dsh-client-ui-primitives@<version>`）；Desktop 安装里该包是打进的 shell 虚拟模块，没有独立目录可读。
2. **文档预览注册**：`ctx.documentPreviews.register({ id, extensions, priority: 'extension', title, loading: 'text-pages', wrap: false })`，以及 `sidebar.right.tab.document` 的 keyed 槽（props：`content`、`resourceAddress`、`useResource`、`t`）。
   - 核对来源：安装包内 `@deepseek-ai/dsh-client-ui-sidebar-documentpreview/src/client/document/registry.ts` 与 `src/client/markdown/MarkdownBody.tsx`。
3. **复刻清单**（与内置 MarkdownBody 同步）：frontmatter 切分正则、`markdownImageUrl` / `fileMediaUrl` 路径规则、frontmatter / 文档容器 CSS、locale 键、`TextPreview` 的「打开方式」行为。

升级后若渲染退化或崩：在「设置 → 插件」里停用本插件，Markdown 预览立即回到内置阅读器。

## 5. 验证

- `node 自检/check.mjs`（退出码即结论：vendor 存在、Host/Client 路径一致、路径版本与 vendor 一致、engines.dsh 门禁）；
- `node --check index.js` / `node --check client.js`；
- 安装后 `curl -I http://127.0.0.1:56595/mermaid-doc/runtime-11.17.2.js` 应返回 200 与 `text/javascript`；
- 浏览器侧渲染（视觉）以刷新后打开 `docs/sample.zh.md` 为准；
- 资产级回归（不依赖 DSH 页面）：用 Chrome 打开 `自检/asset.html`，页面应全绿——流程图 / 类图 / ER 在 `htmlLabels: false` 下出字且 `foreignObject=0`；`suppressErrorRendering` 下错误不残留节点；`themeCSS` 被 mermaid 前缀化；`scopeCss` 丢弃 `body` / `@import` / 外部 `url()` / `image-set()`、保留 `url(#…)` 与同 id 作用域规则。

## 6. 版本与许可

- mermaid 11.17.2（MIT），打包成单文件 IIFE，许可证在 `vendor/LICENSE.mermaid`；
- 本插件代码原创。

## 7. 变更记录

- 2026-11-28：从 README 拆出，纳入结构表、安全实现、打包步骤、升级维护点与验证。
