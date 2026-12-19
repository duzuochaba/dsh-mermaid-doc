/**
 * Mermaid 图（Host 侧）
 *
 * 只做一件 Host 事：把打包好的 mermaid 运行时（vendor/mermaid.iife.min.js）
 * 从 /mermaid-doc/runtime-11.17.2.js 发给页面。客户端插件在文档里第一次遇到
 * ```mermaid 时懒加载它，再渲染成 SVG。
 *
 * 边界：只发这一个固定文件；没有工具、没有每步注入、没有写接口。
 * 文件名里带 mermaid 版本，换版本时同步改这里与 client.js 的 RUNTIME_PATH
 * （两处都在本插件内）；有版本名的地址可以长缓存。
 */
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const RUNTIME_FILE = join(HERE, 'vendor', 'mermaid.iife.min.js')

/** 页面要拉取的运行时地址（与客户端插件里的常量一致）。 */
export const RUNTIME_PATH = '/mermaid-doc/runtime-11.17.2.js'

/**
 * 注册运行时路由；宿主没有 webServer 时只留一条告警，不影响其他插件。
 * @param {import('@deepseek-ai/cordis').Context} ctx 宿主插件上下文。
 */
export function apply(ctx) {
  /** @type {Array<() => void>} */
  const disposers = []
  try {
    const dispose = ctx.inject(['webServer'], (child) => {
      try {
        return child.webServer.register({
          kind: 'exact',
          path: RUNTIME_PATH,
          handler: serveRuntime,
        })
      } catch (error) {
        warn(`注册 ${RUNTIME_PATH} 失败`, error)
        return () => {}
      }
    })
    if (typeof dispose === 'function') disposers.push(dispose)
  } catch (error) {
    warn('无法订阅 webServer，mermaid 运行时不会被发出', error)
  }
  return () => {
    for (const dispose of disposers.splice(0)) {
      try {
        dispose()
      } catch {
        /* 卸载时忽略清理错误 */
      }
    }
  }
}

/**
 * 发出 vendor 里的 mermaid 运行时；只认 GET/HEAD。
 * @param {import('node:http').IncomingMessage} request
 * @param {import('node:http').ServerResponse} response
 */
async function serveRuntime(request, response) {
  const method = (request.method || 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') {
    response.writeHead(405, { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' })
    response.end('method not allowed')
    return
  }
  let info
  try {
    info = await stat(RUNTIME_FILE)
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    response.end('mermaid runtime is missing from this plugin build')
    return
  }
  response.writeHead(200, {
    'content-type': 'text/javascript; charset=utf-8',
    'content-length': String(info.size),
    // 文件名里带版本，换版本就换名字；有版本名的地址可以长缓存。
    'cache-control': 'public, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'same-origin',
  })
  if (method === 'HEAD') {
    response.end()
    return
  }
  createReadStream(RUNTIME_FILE)
    .on('error', () => {
      try {
        response.destroy()
      } catch {
        /* 客户端断开时忽略 */
      }
    })
    .pipe(response)
}

/**
 * @param {string} message
 * @param {unknown} error
 */
function warn(message, error) {
  console.warn(`[mermaid-doc] ${message}`, error)
}
