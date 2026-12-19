/**
 * Mermaid 图（Client 侧）—— 文档预览里的 Markdown 扩展渲染器。
 *
 * 做法：注册一个 priority=extension 的 Markdown 实现（id 自己的），在
 * `sidebar.right.tab.document` 的 keyed 槽里挂自己的 body。body 与内置
 * MarkdownBody 同构：拆 frontmatter + MarkdownText，只是外面包一层
 * MarkdownDelegateProvider，把 ```mermaid / ```mmd 的 fence 交给 MermaidDiagram。
 *
 * 边界：
 *   - 只在文档里第一次出现 mermaid fence 时才去 Host 拉运行时（不预载）；
 *   - 文档还在流式到达时先显示源码，内容短暂稳定后才画图；
 *   - 出图前做 SVG 消毒：去 script/foreignObject/on* 事件、非 # 的
 *     href/src、带 url() 的 style；`<style>` 只保留以本次图 id 为前缀的规则，
 *     并拒绝 @import 与 url()；图里的 `<a>` 拆成纯文本（外链一律不可点）。
 *
 * 跟随 DSH 升级的维护点集中在三处：
 *   1) 从 @deepseek-ai/dsh-client-ui-primitives 取的四个导出
 *      （MarkdownText / MarkdownDelegateProvider / FenceCodeBlock / FenceMathBlock）；
 *   2) ctx.documentPreviews.register 的元数据形状与
 *      `sidebar.right.tab.document` 的 body props；
 *   3) 复刻自内置 MarkdownBody 的部分：frontmatter 切分、图片路径解析、
 *      样式与 locale 键。
 * 升级后若 1) 缺导出，apply 会跳过注册并保留内置 Markdown；若 2)/3) 变形，
 * 停用本插件即完全回到内置阅读器。
 */
window.__ModuleLoader__.load({
  id: 'dsh-mermaid-doc',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useState } = React

    // —— 跟随 DSH 升级的 API 面（第 1 处）；缺一个就整体降级 ——
    /** @type {Record<string, unknown> | undefined} */
    let primitives
    try {
      primitives = require('@deepseek-ai/dsh-client-ui-primitives')
    } catch (error) {
      console.warn('[mermaid-doc] 读不到客户端 primitives，插件保持停用', error)
    }
    const REQUIRED_EXPORTS = ['MarkdownText', 'MarkdownDelegateProvider', 'FenceCodeBlock', 'FenceMathBlock']
    // 注意：MarkdownText 是 React.memo 包装，typeof 为 object；这里只判 undefined。
    const missingExports = primitives === undefined
      ? REQUIRED_EXPORTS
      : REQUIRED_EXPORTS.filter(name => primitives[name] === undefined)
    const {
      MarkdownText,
      MarkdownDelegateProvider,
      FenceCodeBlock,
      FenceMathBlock,
    } = primitives ?? {}

    const NS = 'mermaidDoc'
    /** 与 Host 侧 index.js 的 RUNTIME_PATH 一致（带 mermaid 版本）。 */
    const RUNTIME_PATH = '/mermaid-doc/runtime-11.17.2.js'
    /** 本插件注册的 Markdown 实现 id（也是文档 body 的槽 key）。 */
    const BODY_ID = 'dsh-mermaid-doc/markdown'
    /** 图内容短暂稳定后才渲染，避免流式文档里反复画半张图。 */
    const SETTLE_DELAY_MS = 900
    /** 运行时首次加载的超时；超时后保留重试入口。 */
    const RUNTIME_TIMEOUT_MS = 15000

    const zh = {
      'viewer.label': 'Markdown（Mermaid 图）',
      'code.copy': '复制',
      'code.copied': '已复制',
      'codeBlock.title': '代码块',
      'codeBlock.wrap': '自动换行',
      'codeBlock.unwrap': '取消换行',
      footnotes: '脚注',
      'diagram.loading': '正在画图…',
      'diagram.renderFailed': '这个 mermaid 图没画出来，下面是源码',
      'diagram.runtimeFailed': 'mermaid 运行时没加载出来',
      'diagram.retry': '重试',
    }

    const en = {
      'viewer.label': 'Mermaid',
      'code.copy': 'Copy',
      'code.copied': 'Copied',
      'codeBlock.title': 'Code block',
      'codeBlock.wrap': 'Wrap',
      'codeBlock.unwrap': 'No wrap',
      footnotes: 'Footnotes',
      'diagram.loading': 'Drawing diagram…',
      'diagram.renderFailed': 'This mermaid diagram could not be drawn; its source is below',
      'diagram.runtimeFailed': 'The mermaid runtime could not be loaded',
      'diagram.retry': 'Retry',
    }

    /** 文档预览样式：与内置 MarkdownBody / frontmatter 字段表保持一致。 */
    const STYLE = `
[data-mermaid-doc] {
  min-width: 0;
  padding: 10px 12px;
  font-family: var(--dsw-font, inherit);
  white-space: normal;
}
[data-mermaid-doc] [data-mermaid-frontmatter] {
  margin: 0 0 16px;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  font: var(--dsw-font-markdown-small);
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
[data-mermaid-doc] [data-mermaid-frontmatter]:empty { display: none; }
[data-mermaid-doc] [data-mermaid-frontmatter] dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 16px;
  margin: 0;
}
[data-mermaid-doc] [data-mermaid-frontmatter] .fm-field { display: contents; }
[data-mermaid-doc] [data-mermaid-frontmatter] dt {
  color: var(--dsw-alias-label-secondary);
  font-family: var(--ds-font-family-code);
}
[data-mermaid-doc] [data-mermaid-frontmatter] dd { margin: 0; }
[data-mermaid-doc] [data-mermaid-frontmatter] dd.fm-block { font-family: var(--ds-font-family-code); }
[data-mermaid-doc] [data-mermaid-frontmatter] pre { margin: 0; font-family: var(--ds-font-family-code); white-space: inherit; }

[data-mermaid-doc] [data-mermaid-diagram] { overflow-x: auto; overflow-y: hidden; }
/* 图保持自然宽度：宽图横向滚动，不缩成看不清的小字。 */
[data-mermaid-doc] [data-mermaid-diagram] > svg {
  display: block;
  margin: 0 auto;
  max-width: none !important;
  height: auto;
}
[data-mermaid-doc] [data-mermaid-status] {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 10px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-markdown-small);
}
[data-mermaid-doc] [data-mermaid-status][data-kind='error'] { color: var(--dsw-alias-state-error-primary); }
[data-mermaid-doc] [data-mermaid-status] button {
  font: inherit;
  color: var(--dsw-alias-label-primary);
  background: transparent;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm, 4px);
  padding: 2px 10px;
  cursor: pointer;
}
[data-mermaid-doc] [data-mermaid-status] button:hover { background: var(--dsw-alias-bg-layer-2); }
[data-mermaid-doc] [data-mermaid-status] button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
`

    /* ------------------------------------------------------------ frontmatter */

    const FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)??(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/u

    /** 与内置 MarkdownBody 相同的切分规则；不解析 YAML。 */
    function splitFrontmatter(text) {
      const match = FRONTMATTER.exec(text)
      if (match === null) return undefined
      return { source: match[1] ?? '', body: text.slice(match[0].length) }
    }

    /**
     * 顶层 key/value 解析；只处理常见 frontmatter（标量、> / | 块、流式集合），
     * 遇到不认识的形状返回 undefined，退回原文显示。
     */
    function parseFields(source) {
      /** @type {Array<{key: string, value: string, block: boolean}>} */
      const fields = []
      let current
      for (const line of source.split(/\r?\n/)) {
        if (line.trim() === '') continue
        if (/^\s*#/u.test(line)) continue
        const match = /^([^\s#][^:]*?):(?:[ \t]+(.*))?$/u.exec(line)
        if (match !== null) {
          const key = match[1].trim()
          let value = (match[2] ?? '').trim()
          let block = false
          if (value === '>' || value === '|' || value === '>-' || value === '|-') {
            value = ''
            block = true
          } else if (/^[\[{]/u.test(value)) {
            block = true
          } else if (/^(['"]).*\1$/u.test(value)) {
            value = value.slice(1, -1)
          }
          current = { key, value, block }
          fields.push(current)
          continue
        }
        if (current === undefined) return undefined
        current.block = true
        current.value = current.value === '' ? line.trimStart() : `${current.value}\n${line.trimStart()}`
      }
      return fields
    }

    function Frontmatter({ source }) {
      const fields = useMemo(() => parseFields(source), [source])
      if (fields === undefined) {
        return h('div', { 'data-mermaid-frontmatter': '' },
          h('pre', null, source))
      }
      if (fields.length === 0) return null
      return h('div', { 'data-mermaid-frontmatter': '' },
        h('dl', null, fields.map((field, index) => h('div', { key: index, className: 'fm-field' },
          h('dt', null, field.key),
          h('dd', { className: field.block ? 'fm-block' : undefined }, field.value)))))
    }

    /* ------------------------------------------------------------ 主题 */

    function isDarkTheme() {
      const source = document.documentElement.dataset.dsThemeSource
      if (source === 'dark') return true
      if (source === 'light') return false
      return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
    }

    /** 主题切换时让图重画：图色来自 CSS token，不读旧值就会停在上一套配色。 */
    function useDarkTheme() {
      const [dark, setDark] = useState(isDarkTheme)
      useEffect(() => {
        const observer = new MutationObserver(() => setDark(isDarkTheme()))
        // token 覆盖写在 body 上；只观察 html 会漏掉同明暗主题之间的切换。
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-ds-theme-source', 'class', 'style'],
        })
        if (document.body !== null) {
          observer.observe(document.body, {
            attributes: true,
            attributeFilter: ['class', 'style'],
          })
        }
        return () => observer.disconnect()
      }, [])
      return dark
    }

    function readToken(name, fallback) {
      try {
        const value = getComputedStyle(document.body).getPropertyValue(name).trim()
        return value === '' ? fallback : value
      } catch {
        return fallback
      }
    }

    function readFontFamily() {
      try {
        return getComputedStyle(document.body).fontFamily || 'inherit'
      } catch {
        return 'inherit'
      }
    }

    /** 把 mermaid 的 base 主题接到 DSH 的颜色 token 上。 */
    function themeVariables() {
      return {
        background: readToken('--dsw-alias-bg-base', '#ffffff'),
        mainBkg: readToken('--dsw-alias-bg-layer-2', '#f3f4f6'),
        primaryColor: readToken('--dsw-alias-bg-layer-2', '#f3f4f6'),
        primaryBorderColor: readToken('--dsw-alias-border-l2', '#d0d7de'),
        primaryTextColor: readToken('--dsw-alias-label-primary', '#1f2328'),
        secondaryColor: readToken('--dsw-alias-bg-base', '#f6f8fa'),
        tertiaryColor: readToken('--dsw-alias-bg-base', '#f6f8fa'),
        lineColor: readToken('--dsw-alias-label-secondary', '#57606a'),
        textColor: readToken('--dsw-alias-label-primary', '#1f2328'),
        titleColor: readToken('--dsw-alias-label-primary', '#1f2328'),
        nodeBorder: readToken('--dsw-alias-border-l2', '#d0d7de'),
        clusterBkg: readToken('--dsw-alias-bg-layer-2', '#f3f4f6'),
        clusterBorder: readToken('--dsw-alias-border-l1', '#d8dee4'),
        edgeLabelBackground: readToken('--dsw-alias-bg-layer-1', '#ffffff'),
        fontFamily: readFontFamily(),
        fontSize: '13px',
      }
    }

    /* ------------------------------------------------------------ 本地图片地址 */

    /* 与内置 MarkdownBody 的 markdownImageUrl 同规则（只走认证的 api/file 路由）。 */
    function isWindowsStylePath(value) {
      return /^[A-Za-z]:[/\\]/u.test(value) || value.startsWith('\\\\')
    }

    function isAbsoluteWorkspacePath(path) {
      return path.startsWith('/') || isWindowsStylePath(path)
    }

    function pathPartsOf(path) {
      const trimmed = path.replace(/[/\\]+$/u, '')
      if (trimmed === '') return { directory: '', name: path }
      const cut = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\')) + 1
      return { directory: trimmed.slice(0, cut), name: trimmed.slice(cut) }
    }

    function fileMediaUrl(base, path) {
      if (!/^https?:/u.test(base) && !base.startsWith('dsh-app://app/')) return undefined
      if (!isAbsoluteWorkspacePath(path) || /^[/\\]{2}/u.test(path) || /[\u0000-\u001f\u007f]/u.test(path)) return undefined
      return new URL(`api/file?path=${encodeURIComponent(path)}`, base).href
    }

    function markdownImageUrl(base, documentPath, destination) {
      const suffix = destination.search(/[?#]/u)
      let path
      try {
        path = decodeURIComponent(suffix === -1 ? destination : destination.slice(0, suffix))
      } catch {
        return undefined
      }
      if (path.length === 0) return undefined
      const windowsDrive = /^[a-z]:[/\\]/iu.test(path)
      if (!windowsDrive && /^[a-z][a-z\d+.-]*:/iu.test(path)) return undefined
      if (!isAbsoluteWorkspacePath(path)) {
        if (documentPath === undefined) return undefined
        path = pathPartsOf(documentPath).directory + path
      }
      return fileMediaUrl(base, path)
    }

    /* ------------------------------------------------------------ mermaid 运行时 */

    /** @type {Promise<unknown> | undefined} */
    let runtimePromise
    /** 渲染串行队列：mermaid.render 会往 body 插临时节点，不能并发。 */
    let renderChain = Promise.resolve()
    let renderSeq = 0

    function runtimeUrl() {
      try {
        return new URL(RUNTIME_PATH, document.baseURI).href
      } catch {
        return RUNTIME_PATH
      }
    }

    function runtimeError(message) {
      const error = new Error(message)
      error.code = 'runtime'
      return error
    }

    /** 第一次遇到图时才注入 <script>；失败或超时后允许下一次重试。 */
    function loadMermaidRuntime() {
      if (window.mermaid !== undefined) return Promise.resolve(window.mermaid)
      if (runtimePromise !== undefined) return runtimePromise
      runtimePromise = new Promise((resolve, reject) => {
        const element = document.createElement('script')
        element.src = runtimeUrl()
        element.async = true
        element.dataset.mermaidDocRuntime = ''
        const timer = setTimeout(() => {
          element.remove()
          reject(runtimeError('mermaid runtime load timed out'))
        }, RUNTIME_TIMEOUT_MS)
        const finish = (callback) => {
          clearTimeout(timer)
          callback()
        }
        element.onload = () => finish(() => {
          if (window.mermaid !== undefined) resolve(window.mermaid)
          else reject(runtimeError('mermaid runtime registered no global'))
        })
        element.onerror = () => finish(() => {
          element.remove()
          reject(runtimeError('mermaid runtime request failed'))
        })
        document.head.appendChild(element)
      })
      runtimePromise.catch(() => {
        runtimePromise = undefined
      })
      return runtimePromise
    }

    /* ------------------------------------------------------------ SVG 消毒 */

    /** 解掉 CSS 转义（`u\\72l` -> `url`），避免用转义绕过字符串检查。 */
    function decodeCssEscapes(text) {
      return text
        .replace(/\\([0-9a-fA-F]{1,6})\s?/gu, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/\\(.)/gu, '$1')
    }

    /**
     * 一段 CSS/属性值里有没有外部资源引用。内部 `url(#id)` 是图内渐变/标记，
     * 放行；`@import`、`image-set()` 与其余 `url()` 一律视作外部。
     * 这是按字符串加固的启发式检查，不是完整的 CSS 解析器。
     */
    function hasExternalResource(text) {
      const decoded = decodeCssEscapes(text)
      if (/@import/iu.test(decoded)) return true
      if (/image-set\s*\(/iu.test(decoded)) return true
      const withoutInternal = decoded.replace(/url\s*\(\s*(['"]?)#[^)]*\)/giu, '')
      return /url\s*\(/iu.test(withoutInternal)
    }

    /**
     * 留下以本次图 id 作用域的 CSS 规则，丢弃外部资源与全局选择器，
     * 避免 `%%{init: themeCSS}%%` 把规则注入整个 DSH 页面。
     * @param {string} css
     * @param {string} scopeId
     * @returns {string}
     */
    function scopeCss(css, scopeId) {
      const kept = []
      // 先去掉不带块的 @import 语句，否则它会和后面一条规则粘在一起被整条丢弃。
      const source = css.replace(/@import[^;]*;/giu, '')
      const rulePattern = /([^{}]+)\{([^{}]*)\}/gu
      let match
      while ((match = rulePattern.exec(source)) !== null) {
        const selectorText = match[1].trim()
        const declaration = match[2].trim()
        // @keyframes/@font-face 等 at-rule 一并丢弃（当前不依赖它们）。
        if (selectorText.startsWith('@')) continue
        if (hasExternalResource(declaration)) continue
        const selectors = selectorText.split(',').map(part => part.trim()).filter(Boolean)
        // 前缀后面必须是分隔符，避免 #mermaid-doc-1 误放 #mermaid-doc-10 的规则。
        if (selectors.length === 0 || !selectors.every(selector => isScopedSelector(selector, scopeId))) continue
        kept.push(`${selectorText}{${declaration}}`)
      }
      return kept.join('\n')
    }

    function isScopedSelector(selector, scopeId) {
      const prefix = `#${scopeId}`
      if (!selector.startsWith(prefix)) return false
      const next = selector.slice(prefix.length, prefix.length + 1)
      return next === '' || /^[\s>+~,.:#[\]]/u.test(next)
    }

    /**
     * 消毒 mermaid 产出的 SVG：拿走脚本、HTML 标签、事件属性、外部引用与
     * 作用域外的 CSS；图里的链接拆成纯文本——图里的外链一律不可点。
     * @param {string} svg
     * @param {string} scopeId
     * @returns {string}
     */
    function sanitizeSvg(svg, scopeId) {
      const template = document.createElement('template')
      template.innerHTML = svg
      const root = template.content
      for (const element of [...root.querySelectorAll('script, foreignObject')]) element.remove()
      for (const anchor of [...root.querySelectorAll('a')]) {
        anchor.replaceWith(...anchor.childNodes)
      }
      for (const style of [...root.querySelectorAll('style')]) {
        const scoped = scopeCss(style.textContent || '', scopeId)
        if (scoped.trim() === '') style.remove()
        else style.textContent = scoped
      }
      for (const element of [...root.querySelectorAll('*')]) {
        for (const attribute of [...element.attributes]) {
          const name = attribute.name
          if (/^on/iu.test(name)) {
            element.removeAttribute(name)
            continue
          }
          if (/^(href|xlink:href|src)$/iu.test(name)) {
            if (!attribute.value.trim().startsWith('#')) element.removeAttribute(name)
            continue
          }
          if (name === 'style' && hasExternalResource(attribute.value)) {
            element.removeAttribute(name)
            continue
          }
          // fill/filter/mask 等呈现属性也可能拉外部资源；url(#id) 内部引用保留。
          if (/^(fill|stroke|filter|mask|clip-path|marker-start|marker-mid|marker-end)$/iu.test(name)
            && hasExternalResource(attribute.value)) {
            element.removeAttribute(name)
          }
        }
      }
      return template.innerHTML
    }

    /**
     * 串行渲染一段 mermaid 源码；返回消毒后的 SVG 字符串。
     * @param {string} code
     * @returns {Promise<string>}
     */
    function renderDiagram(code) {
      const task = renderChain.then(async () => {
        const mermaid = await loadMermaidRuntime()
        mermaid.initialize({
          startOnLoad: false,
          suppressErrorRendering: true,
          securityLevel: 'strict',
          htmlLabels: false,
          theme: 'base',
          themeVariables: themeVariables(),
          flowchart: { htmlLabels: false, useMaxWidth: false },
          sequence: { useMaxWidth: false },
          gantt: { useMaxWidth: false },
          class: { useMaxWidth: false },
          state: { useMaxWidth: false },
          mindmap: { useMaxWidth: false },
        })
        const id = `mermaid-doc-${renderSeq + 1}`
        renderSeq += 1
        const { svg } = await mermaid.render(id, code)
        return sanitizeSvg(svg, id)
      })
      renderChain = task.catch(() => {})
      return task
    }

    /* ------------------------------------------------------------ 图组件 */

    function MermaidDiagram({ code, streaming, labels, codeLabels }) {
      const dark = useDarkTheme()
      // settle 后的源码才进渲染：渲染 effect 只依赖它，流式期间不会排队画半张图。
      const [settledCode, setSettledCode] = useState(streaming ? undefined : code)
      const [attempt, setAttempt] = useState(0)
      const [state, setState] = useState({ status: 'loading' })

      useEffect(() => {
        if (!streaming) {
          setSettledCode(code)
          return undefined
        }
        setSettledCode(undefined)
        const timer = setTimeout(() => setSettledCode(code), SETTLE_DELAY_MS)
        return () => clearTimeout(timer)
      }, [code, streaming])

      useEffect(() => {
        if (settledCode === undefined) return undefined
        let cancelled = false
        setState({ status: 'loading' })
        renderDiagram(settledCode).then(
          (svg) => {
            if (!cancelled) setState({ status: 'ok', svg })
          },
          (error) => {
            if (cancelled) return
            if (error && error.code === 'runtime') {
              setState({ status: 'error', kind: 'runtime', message: String(error.message || error) })
            } else {
              setState({ status: 'error', kind: 'render', message: String((error && error.message) || error) })
            }
          },
        )
        return () => {
          cancelled = true
        }
      }, [settledCode, attempt, dark])

      const retry = () => {
        setAttempt(value => value + 1)
      }

      if (settledCode === undefined) {
        return h(FenceCodeBlock, { lang: 'mermaid', code, streaming: true, labels: codeLabels })
      }
      if (state.status === 'ok') {
        return h('div', { 'data-mermaid-diagram': '', dangerouslySetInnerHTML: { __html: state.svg } })
      }
      if (state.status === 'error') {
        const runtimeFailure = state.kind === 'runtime'
        return h('div', null,
          h('div', { 'data-mermaid-status': '', 'data-kind': 'error', role: 'alert' },
            h('span', null, runtimeFailure
              ? `${labels.runtimeFailed} (${state.message})`
              : `${labels.renderFailed} (${state.message})`),
            // 语法/数据错误重试必然同样失败，只有运行时加载失败才给重试。
            runtimeFailure ? h('button', { type: 'button', onClick: retry }, labels.retry) : null),
          h(FenceCodeBlock, { lang: 'mermaid', code, streaming: false, labels: codeLabels }))
      }
      return h('div', { 'data-mermaid-status': '', role: 'status' }, h('span', null, labels.loading))
    }

    /* ------------------------------------------------------------ 文档 body */

    function MarkdownMermaidBody(props) {
      const { content, resourceAddress, useResource, t } = props

      const absolutePath = useResource(resourceAddress)?.value?.absolutePath
      const pathImages = useMemo(() => ({
        resolve: (value) => markdownImageUrl(document.baseURI, absolutePath, value),
      }), [absolutePath])

      const copyLabel = t('code.copy')
      const copiedLabel = t('code.copied')
      const codeLabel = t('codeBlock.title')
      const wrapLabel = t('codeBlock.wrap')
      const unwrapLabel = t('codeBlock.unwrap')
      const footnotes = t('footnotes')
      const labels = useMemo(() => ({
        code: {
          copyLabel,
          copiedLabel,
          toolbarLabels: { codeLabel, wrapLabel, unwrapLabel },
        },
        footnotes,
      }), [copyLabel, copiedLabel, codeLabel, wrapLabel, unwrapLabel, footnotes])

      const diagramLabels = useMemo(() => ({
        loading: t('diagram.loading'),
        renderFailed: t('diagram.renderFailed'),
        runtimeFailed: t('diagram.runtimeFailed'),
        retry: t('diagram.retry'),
      }), [t])

      const renderCode = useCallback((fence) => {
        if (fence.lang === 'mermaid' || fence.lang === 'mmd') {
          return h(MermaidDiagram, {
            code: fence.code,
            streaming: fence.streaming,
            labels: diagramLabels,
            codeLabels: labels.code,
          })
        }
        if (!fence.streaming && fence.lang === 'math') {
          return h(FenceMathBlock, { code: fence.code })
        }
        return h(FenceCodeBlock, {
          lang: fence.lang,
          code: fence.code,
          streaming: fence.streaming,
          labels: labels.code,
        })
      }, [labels, diagramLabels])

      const text = content.kind === 'text' ? content.text : ''
      const split = useMemo(() => splitFrontmatter(text), [text])
      if (content.kind !== 'text') return null

      return h('div', { 'data-mermaid-doc': '', 'data-document-markdown': '' },
        split === undefined ? null : h(Frontmatter, { source: split.source }),
        h(MarkdownDelegateProvider, { renderCode },
          h(MarkdownText, {
            text: split === undefined ? text : split.body,
            streaming: !content.eof,
            labels,
            pathImages,
          })))
    }

    /* ------------------------------------------------------------ 注册 */

    function apply(ctx) {
      if (missingExports.length > 0) {
        console.warn(`[mermaid-doc] primitives 缺导出 ${missingExports.join(', ')}；保留内置 Markdown 阅读器`)
        return
      }

      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.locale.register(NS, { zh, en }))
      ctx.effect(() => {
        const element = document.createElement('style')
        element.dataset.mermaidDoc = ''
        element.textContent = STYLE
        document.head.appendChild(element)
        return () => {
          element.remove()
        }
      })

      // 跟随 DSH 升级的 API 面（第 2 处）：documentPreviews 的元数据与槽 key。
      ctx.effect(() => ctx.documentPreviews.register({
        id: BODY_ID,
        extensions: ['md', 'markdown'],
        priority: 'extension',
        title: () => t('viewer.label'),
        loading: 'text-pages',
        wrap: false,
      }), 'mermaid-doc: markdown implementation')

      ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
        name: 'sidebar.right.tab.document',
        key: BODY_ID,
        locale: NS,
      }, MarkdownMermaidBody)), 'mermaid-doc: markdown body')
    }

    return {
      inject: ['slots', 'locale', 'documentPreviews'],
      apply,
    }
  },
})
