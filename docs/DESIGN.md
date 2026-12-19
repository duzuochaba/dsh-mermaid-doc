# Mermaid diagrams · Design and implementation

English | [中文](DESIGN.zh.md)

> Engineering doc; updated along with the code. Introduction in [`../README.md`](../README.md), full usage in [`DETAIL.md`](DETAIL.md).
> Reusable design conclusions (that hold for other plugins and survive refactoring) have been distilled into `知识/02_原理与技术/插件设计/`; this doc keeps only what is specific to this work.
> Doc updated 2026-11-28

---

## 1. Structure

| File | Role |
|:--|:--|
| `index.js` | Host plugin: serves `vendor/mermaid.iife.min.js` at `/mermaid-doc/runtime-11.17.2.js` (GET/HEAD). |
| `client.js` | Client plugin: registers the Markdown implementation (`md` / `markdown`) with `priority: 'extension'` and mounts its own body at `sidebar.right.tab.document`; the body mirrors the built-in `MarkdownBody`, wrapped in a `MarkdownDelegateProvider` that hands `mermaid` / `mmd` fences to the diagram component. |
| `vendor/mermaid.iife.min.js` | esbuild bundle of mermaid 11.17.2 (exposes `window.mermaid`). |
| `vendor/LICENSE.mermaid` | mermaid's MIT license. |
| `docs/sample.md` | Regression sample: flowchart, sequence diagram, class diagram, diagram with a clickable external link, broken syntax, plain code block, math. |
| `locale/*.json` | Plugin list title / description / detail entry (`detail` points to `docs/DETAIL.md` and `DETAIL.zh.md`). |

## 2. Security implementation

- mermaid options: `securityLevel: 'strict'` + `suppressErrorRendering: true` + `htmlLabels: false`;
- `sanitizeSvg`: removes `script` / `foreignObject` / `on*` / non-`#` `href|src` / `style` with external `url()`; `<a>` becomes text;
- `scopeCss`: `<style>` keeps only rules prefixed with this diagram's id, rejects `@import` and external `url()`, keeps internal `url(#…)` references;
- this is a heuristic hardened at the CSS-string level (including `\72` escape decoding), not a full CSS parser.

## 3. Rebuilding mermaid

```bash
mkdir -p ~/.dsh/cache/mermaid-build && cd ~/.dsh/cache/mermaid-build
npm init -y
npm i --cache ~/.dsh/cache/npm-cache mermaid@11.17.2 esbuild@0.25.10
printf "import mermaid from 'mermaid'\nwindow.mermaid = mermaid\n" > entry.mjs
./node_modules/.bin/esbuild entry.mjs --bundle --format=iife --minify --target=es2020 \
  --outfile="$HOME/智能体/插件/mermaid文档/vendor/mermaid.iife.min.js"
```

When changing versions, sync two places: `RUNTIME_PATH` in `index.js` and `RUNTIME_PATH` in `client.js` (both must carry the new version). A versioned address can be cached for a long time; swapping the contents of the same file name will not be re-fetched by the browser.

## 4. Maintenance points for following DSH upgrades

After upgrading DSH, check these places; the first already has a runtime guard (skip registration and keep the built-in Markdown if an export is missing), while errors in the last two require disabling the plugin to fall back.

1. **primitives exports** (top of `client.js`): `MarkdownText`, `MarkdownDelegateProvider`, `FenceCodeBlock`, `FenceMathBlock`; the `renderCode` input shape is `{ lang, code, streaming, meta? }`.
   - Source to check: fetch `src/index.ts` of the same `@deepseek-ai/dsh-client-ui-primitives` version from npm (`npm pack @deepseek-ai/dsh-client-ui-primitives@<version>`); in the Desktop installation the package is a virtual module compiled into the shell, with no standalone directory to read.
2. **Document preview registration**: `ctx.documentPreviews.register({ id, extensions, priority: 'extension', title, loading: 'text-pages', wrap: false })`, and the keyed slot for `sidebar.right.tab.document` (props: `content`, `resourceAddress`, `useResource`, `t`).
   - Source to check: `@deepseek-ai/dsh-client-ui-sidebar-documentpreview/src/client/document/registry.ts` and `src/client/markdown/MarkdownBody.tsx` in the installation.
3. **Copied pieces** (keep in sync with the built-in MarkdownBody): frontmatter splitting regex, `markdownImageUrl` / `fileMediaUrl` path rules, frontmatter / document container CSS, locale keys, and the `TextPreview` "Open with" behavior.

If rendering regresses or breaks after an upgrade: disable the plugin in Settings → Plugins; the Markdown preview immediately returns to the built-in reader.

## 5. Verification

- `node 自检/check.mjs` (exit code is the verdict: vendor exists, Host/Client paths match, path version matches vendor, engines.dsh gate);
- `node --check index.js` / `node --check client.js`;
- after installation, `curl -I http://127.0.0.1:56595/mermaid-doc/runtime-11.17.2.js` should return 200 and `text/javascript`;
- browser-side rendering (visual) is checked by refreshing and opening `docs/sample.md`;
- asset-level regression (no DSH page needed): open `自检/asset.html` in Chrome; the page should be all green — flowchart / class diagram / ER render text with `htmlLabels: false` and `foreignObject=0`; under `suppressErrorRendering` errors leave no nodes behind; `themeCSS` is prefixed by mermaid; `scopeCss` drops `body` / `@import` / external `url()` / `image-set()` and keeps `url(#…)` and same-id scoped rules.

## 6. Version and license

- mermaid 11.17.2 (MIT), bundled as a single IIFE file; license at `vendor/LICENSE.mermaid`;
- This plugin's code is original.

## 7. Change log

- 2026-11-28: split out of README; added the structure table, security implementation, bundling steps, upgrade maintenance points and verification.
