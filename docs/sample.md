---
title: Mermaid rendering test
tags: [test, diagram]
status: verified
---

# Mermaid rendering test

English | [中文](sample.zh.md)

The four diagrams below should all render directly; the fifth block is deliberately broken syntax and should show an error line plus the full source (syntax errors have no "Retry"; retry is offered only for runtime load failures).

## Flowchart

```mermaid
flowchart LR
  A[Open an .md file] --> B{Has a mermaid code block?}
  B -- Yes --> C[Render as SVG]
  B -- No --> D[Show Markdown as usual]
  C --> E[Redraw when the theme changes]
```

## Sequence diagram

```mermaid
sequenceDiagram
  participant U as User
  participant D as Document preview
  participant M as mermaid
  U->>D: Open .md
  D->>D: Split frontmatter
  D->>M: render(source)
  M-->>D: SVG
  D-->>U: Diagram
```

## Class diagram

```mermaid
classDiagram
  class Renderer {
    +id: string
    +extensions: string[]
    +render(body)
  }
  class MarkdownBody {
    +content
    +resourceAddress
  }
  Renderer <|-- MarkdownBody
```

## Diagram with an external link (links must not be clickable)

```mermaid
flowchart TD
  X[The link in this section] --> Y[Should not be clickable]
  click X "https://example.com" "Example"
```

## Deliberately broken

```mermaid
flowchart
  A --> 
```

## Plain code blocks stay as-is

```js
const x = 1
console.log(x)
```

## Math stays as-is

```math
E = mc^2
```

## Wide diagrams scroll horizontally

```mermaid
flowchart LR
  A0[Requirements] --> A1[Proposal] --> A2[Breakdown] --> A3[Schedule] --> A4[Development] --> A5[Integration] --> A6[Acceptance] --> A7[Launch] --> A8[Retrospective] --> A9[Learnings] --> A10[Next round]
```

## themeCSS injection must be blocked by scoping

```mermaid
%%{init: {'themeCSS': 'body{outline:4px solid red}'}}%%
flowchart LR
  X[This section] --> Y[Should not put a red outline around the whole page]
```
