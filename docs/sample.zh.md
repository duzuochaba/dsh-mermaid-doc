---
title: Mermaid 渲染测试
tags: [测试, 图]
status: 验证
---

# Mermaid 渲染测试

中文 | [English](sample.md)

下面四种图应该都直接出图；第五段是故意写错的语法，应显示错误行 + 完整源码（语法错误没有「重试」，重试只给运行时加载失败）。

## 流程图

```mermaid
flowchart LR
  A[打开 md 文件] --> B{有 mermaid 代码块?}
  B -- 有 --> C[画成 SVG]
  B -- 没有 --> D[照常显示 Markdown]
  C --> E[主题变了就重画]
```

## 时序图

```mermaid
sequenceDiagram
  participant U as 用户
  participant D as 文档预览
  participant M as mermaid
  U->>D: 打开 .md
  D->>D: 拆 frontmatter
  D->>M: render(源码)
  M-->>D: SVG
  D-->>U: 图
```

## 类图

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

## 带外链的图（链接应不可点）

```mermaid
flowchart TD
  X[这一段里的链接] --> Y[不应可点]
  click X "https://example.com" "示例"
```

## 故意写错

```mermaid
flowchart
  A --> 
```

## 普通代码块应保持原样

```js
const x = 1
console.log(x)
```

## 公式应保持原样

```math
E = mc^2
```

## 宽图应横向滚动

```mermaid
flowchart LR
  A0[需求] --> A1[方案] --> A2[拆解] --> A3[排期] --> A4[开发] --> A5[联调] --> A6[验收] --> A7[上线] --> A8[复盘] --> A9[沉淀] --> A10[下一轮]
```

## themeCSS 注入应被作用域挡住

```mermaid
%%{init: {'themeCSS': 'body{outline:4px solid red}'}}%%
flowchart LR
  X[这一段] --> Y[不应让整页出现红框]
```
