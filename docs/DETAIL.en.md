# Mermaid diagrams

Draws ```mermaid fences in the right-side Markdown document preview as SVG diagrams.

## Usage

Open any `.md` file; mermaid code blocks render as diagrams.

To go back to the built-in viewer, open **Open with** in the document header and pick `Markdown`. The list has three entries: `Mermaid` (this plugin, default), `Markdown` (built-in; mermaid stays code), `Plain text`. The choice applies to the current tab.

## Behavior

- While the document is still streaming, the fence shows as source; the diagram is drawn once the content settles (about 0.9 s).
- The mermaid runtime (one ~3.5 MB file) is fetched from this local plugin only when the first diagram appears, then served from the browser cache.
- Wide diagrams keep their natural width and scroll horizontally inside the panel; colors and font follow DSH tokens, and diagrams re-render when the theme changes.
- A diagram that fails shows an error line plus its full source, so it can be fixed in place.

## Security

- The runtime is loaded from the local plugin route only, never from a CDN.
- mermaid runs with `securityLevel: 'strict'`, `htmlLabels: false`, and `suppressErrorRendering`.
- Before insertion the SVG is sanitized: no `script`, no `foreignObject`, no `on*` handlers; `<a>` links become plain text; `href` / `xlink:href` / `src` keep only `#` targets; `<style>` keeps only rules scoped to this diagram id and rejects `@import` and external `url()` (internal `url(#…)` gradients stay); `style` attributes carrying external `url()` are dropped.
- No agent tools, no per-step context injection, no write endpoints.

## Boundaries

- **In scope**: mermaid / mmd fences in the Markdown document preview; the same frontmatter box, image path resolution, math and code blocks as the built-in viewer.
- **Out of scope**: mermaid fences in the chat transcript (a separate fence chain); image export, zoom controls, dragging; mermaid in non-`.md` documents.
- **Regression**: frontmatter fields use a simplified parser (top-level `key: value`, `>` / `|` blocks, flow collections). Nested maps, anchors and complex YAML fall back to the verbatim source. Every `.md` uses this body, not only documents with diagrams; switching back to the built-in viewer restores the full YAML parser.

## Following DSH upgrades

The plugin reuses DSH client primitives, which are not a stable API.

1. The `apply` function checks the four primitives exports (`MarkdownText`, `MarkdownDelegateProvider`, `FenceCodeBlock`, `FenceMathBlock`) and skips registration, keeping the built-in viewer, if any is missing.
2. When the API shape changes, check `@deepseek-ai/dsh-client-ui-primitives` (published on npm per version) and `@deepseek-ai/dsh-client-ui-sidebar-documentpreview` (`registry.ts`, `MarkdownBody.tsx`).
3. The copied pieces — frontmatter regex, image path rules, container CSS, locale keys, and the `TextPreview` "Open with" behavior — must be kept in sync.
4. If rendering regresses after an upgrade, disable the plugin in Settings → Plugins; the built-in Markdown viewer takes over immediately.

## Version and license

- mermaid 11.17.2 (MIT), bundled as a single IIFE; license in `vendor/LICENSE.mermaid`.
- Plugin code is original.
