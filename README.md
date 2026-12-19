# Mermaid diagrams · dsh-mermaid-doc

English | [中文](README.zh.md)

> DeepSeek Harness (DSH) plugin · version 0.1.0

In the right sidebar's Markdown document preview, renders ```mermaid code blocks into diagrams (the `mmd` language tag also works). The runtime is served by the local Host plugin, loaded lazily on the first diagram, and never fetched from a CDN.

**What it saves you:** flowcharts render right inside Markdown previews — no more switching to the Mermaid live editor and copying diagrams back.

![Mermaid flowchart and sequence diagram rendered in the DSH document preview.](docs/screenshot.jpg)

> Screenshot: real DSH UI with fictional demo data; no real account or project is shown.


## What it does

- Open any `.md` file (file browser, deliverables, workspace files) — mermaid code blocks show as SVG;
- Flowcharts, sequence diagrams, class diagrams, ER, state diagrams and the other mermaid types go through the same renderer;
- While a document streams in, the source is shown first; the diagram is drawn only after content is briefly stable (~0.9 s), so you never see half a diagram;
- Wide diagrams keep their natural width with horizontal scrolling; colours and fonts follow the DSH theme;
- On a render error you get one error line plus the full source; fix it and switch back. A runtime load failure offers **Retry**; syntax errors do not (retry would fail the same way).

**Switch back to the built-in reader**: in the document's "Open with" menu choose `Markdown` (this plugin's entry is `Markdown（Mermaid 图）`, the default; switching back shows mermaid as code).

## Boundaries

- **Not supported**: mermaid blocks in chat messages (a different rendering chain), click-to-zoom or copy-diagram, image export, zoom controls, drag; mermaid in non-`.md` documents.
- **Parsing regression**: the frontmatter reader is simplified (top-level `key: value`, `>` / `|` blocks and flow collections); nested maps, anchors and complex YAML fall back to plain text. All `.md` body rendering goes through this plugin; switch back to the built-in reader to restore.
- **Security**: mermaid is parsed with `securityLevel: 'strict'` and `htmlLabels: false`, and the resulting SVG is sanitised before display — scripts, `foreignObject`, event attributes are removed, external links are not clickable, `<style>` keeps only scoped rules. Details in `docs/DETAIL.md`.

## Cost

| Item | Amount |
|---|---|
| Injection per step | **0 characters** |
| New tools | **0** |
| Dependencies | no npm dependencies; DSH `>=0.2.2-rc.5 <0.3.0` as declared in `engines.dsh` |
| Disk | mermaid runtime single file ~3.5 MB (loaded on first diagram, then browser-cached) |
| Worst case | renderer not registered → Markdown falls back to the built-in reader; the page does not crash |

## Files

- [`docs/DETAIL.md`](docs/DETAIL.md) — full usage, behaviour details, security boundaries (Chinese)
- [`docs/DESIGN.md`](docs/DESIGN.md) — structure, bundling, upgrade notes, verification (Chinese)
- [`docs/样例.md`](docs/样例.md) — regression samples (Chinese)
- Source: `index.js` (serves the vendor runtime), `client.js` (Markdown extension renderer), `vendor/mermaid.iife.min.js` + `vendor/LICENSE.mermaid` (mermaid 11.17.2, MIT)

## Changes

- 2026-11-28 README became an introduction; structure, bundling, upgrades and verification moved into `docs/DESIGN.md`; full usage stays in `docs/DETAIL.md`.
- 2026-11-28 first version: Markdown extension renderer for document preview + local mermaid runtime (11.17.2), SVG sanitisation and external-link stripping.

## License

[MIT](LICENSE). The bundled mermaid runtime keeps its own MIT licence in `vendor/LICENSE.mermaid`.
