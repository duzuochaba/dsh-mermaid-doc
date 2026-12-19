# Mermaid diagrams

English | [中文](DETAIL.zh.md)

Draws ```mermaid code blocks in the right-side Markdown document preview as diagrams.

## Usage

Open any `.md` file (file browser, deliverables, workspace files) — mermaid code blocks in the body render directly as SVG.

**Switch back to the built-in reader**: choose `Markdown` in the **Open with** button at the top right of the document. The menu has three entries: `Markdown（Mermaid 图）` (this plugin, default), `Markdown` (built-in reader; mermaid shows as code), `Plain text`. The choice only affects the current tab; old tabs opened earlier that explicitly stored a choice may need one manual switch.

## Behavior

- While a document is still streaming, the source is shown first; the diagram is drawn only after the content is briefly stable (about 0.9 s), so you never see half a diagram;
- The first time a diagram appears, the mermaid runtime is fetched from the local Host (a single file, about 3.5 MB); later loads come from the browser cache;
- Wide diagrams keep their natural width and scroll horizontally inside the panel (mermaid's inline max-width is overridden with `!important`), instead of shrinking to unreadable small text; colors and fonts follow DSH tokens, and diagrams redraw when the theme changes;
- When a diagram cannot be drawn, one error line plus the full source is shown (not just "Retry"); fix it and switch back.

## Security boundaries

- The runtime is loaded only from the local plugin route (a URL carrying the mermaid version); no CDN is accessed;
- mermaid parses with `securityLevel: 'strict'` and `htmlLabels: false`, with `suppressErrorRendering` on (a syntax error does not insert a temporary error diagram into the page);
- Before output, the SVG is sanitized again:
  - remove `<script>`, `<foreignObject>` and all `on*` event attributes;
  - `<a>` links in the diagram become plain text; `href` / `xlink:href` / `src` keep only internal `#` references — **external links are never clickable**;
  - `<style>` keeps only rules prefixed with this diagram's id; `@import`, `image-set()` and external `url()` are rejected (internal `url(#…)` gradients are kept); `style` attributes carrying external resources are removed entirely; presentation attributes such as `fill` / `filter` / `mask` are checked too;
  - this is a heuristic hardened at the CSS-string level (including `\72` escape decoding), not a full CSS parser;
- The plugin has no Agent tools, no per-step context injection and no write endpoints.

## Boundaries (in scope / out of scope)

- **In scope**: mermaid / mmd code fences in the Markdown document preview; the frontmatter metadata box, image path resolution, math and code blocks that mirror the built-in reader.
- **Out of scope**: mermaid fences in the chat message stream (a separate Chat rendering chain that needs its own fence layer); image export, zoom controls, dragging; mermaid in non-`.md` documents.
- **Regression**: the frontmatter field table uses a simplified parser — only top-level `key: value`, `>` / `|` blocks and flow collections; nested maps, anchors and complex YAML fall back to the verbatim text. The built-in reader uses a full YAML parser. All `.md` files go through this plugin's body (not only documents with mermaid), so this regression applies to every md; switch back to the built-in reader to restore it.

## Following DSH upgrades

The plugin reuses DSH client primitives (not a stable API). After upgrading DSH:

1. **Export check (built in)**: `apply` in `client.js` checks the four exports `MarkdownText` / `MarkdownDelegateProvider` / `FenceCodeBlock` / `FenceMathBlock`; if any is missing, registration is skipped and the built-in Markdown stays, so the document page does not break.
2. **API shape**: verify these sources still match the current version:
   - `src/index.ts` of `@deepseek-ai/dsh-client-ui-primitives` (published on npm per version; `npm pack` gets the source; in the Desktop installation it is a virtual module bundled into the shell, with no standalone directory);
   - `src/client/document/registry.ts` and `src/client/markdown/MarkdownBody.tsx` of `@deepseek-ai/dsh-client-ui-sidebar-documentpreview` (readable directly in the installation).
3. **Copied pieces to keep in sync**: the plugin copies several pieces of the built-in MarkdownBody; check them together on upgrade: the frontmatter splitting regex, `markdownImageUrl` / `fileMediaUrl` path rules, frontmatter/document container CSS, locale keys, and the `TextPreview` "Open with" behavior.
4. If rendering regresses or breaks after an upgrade: disable the plugin in Settings → Plugins; the Markdown preview immediately returns to the built-in reader.

## Version and license

- mermaid 11.17.2 (MIT), bundled as a single IIFE file; license at `vendor/LICENSE.mermaid`;
- This plugin's code is original.
