#!/usr/bin/env node
/**
 * Mermaid 图插件自检（不启动 DSH）。
 *
 * 查四件事，任何一条不成立就退出 1：
 *   1) vendor 里的 mermaid 运行时存在，且嵌着它的版本号；
 *   2) Host（index.js）与 Client（client.js）的 RUNTIME_PATH 指向同一个地址；
 *   3) 该地址里的版本号与 vendor 里的 mermaid 版本一致；
 *   4) package.json 有不低于当前测试版本的 engines.dsh 门禁。
 *
 * 用法：node 自检/check.mjs
 */
import { readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = dirname(HERE)

const failures = []
const passes = []

function check(name, run) {
  try {
    const detail = run()
    passes.push(`${name}${detail ? `：${detail}` : ''}`)
  } catch (error) {
    failures.push(`${name}：${error instanceof Error ? error.message : String(error)}`)
  }
}

function read(path) {
  return readFileSync(join(ROOT, path), 'utf8')
}

function runtimePathOf(file) {
  const match = /RUNTIME_PATH\s*=\s*'([^']+)'/u.exec(read(file))
  if (match === null) throw new Error('找不到 RUNTIME_PATH')
  return match[1]
}

function vendorVersion() {
  const bundle = read('vendor/mermaid.iife.min.js')
  // mermaid 产物里同时有内部包的 version:"0.0.0"；取 11.x 那一个。
  const match = /version:"(11\.\d+\.\d+)"/u.exec(bundle)
  if (match === null) throw new Error('mermaid 产物里找不到 version:"x.y.z"')
  return match[1]
}

check('vendor 运行时', () => {
  const size = statSync(join(ROOT, 'vendor/mermaid.iife.min.js')).size
  if (size < 1_000_000) throw new Error(`文件过小（${size} 字节），可能不是完整产物`)
  return `${(size / 1024 / 1024).toFixed(1)} MiB`
})

check('mermaid 版本', () => vendorVersion())

const hostPath = runtimePathOf('index.js')
const clientPath = runtimePathOf('client.js')
check('Host/Client 的 RUNTIME_PATH 一致', () => {
  if (hostPath !== clientPath) throw new Error(`Host=${hostPath}，Client=${clientPath}`)
  return hostPath
})

check('运行时路径里的版本与 vendor 一致', () => {
  const version = vendorVersion()
  if (!hostPath.includes(version)) throw new Error(`路径 ${hostPath} 不含 vendor 版本 ${version}`)
  return version
})

check('engines.dsh 门禁', () => {
  const pkg = JSON.parse(read('package.json'))
  const range = pkg.engines?.dsh
  if (typeof range !== 'string' || range === '') throw new Error('package.json 缺 engines.dsh')
  const lower = />=?\s*(\d+\.\d+\.\d+(?:-[\w.]+)?)/u.exec(range)
  const upper = /<\s*(\d+\.\d+\.\d+(?:-[\w.]+)?)/u.exec(range)
  if (lower === null || upper === null) throw new Error(`engines.dsh 需要上下界（当前 ${range}）`)
  const installDir = process.env.DSH_INSTALL_DIR
  if (installDir === undefined || installDir === '') return `${range}（未设 DSH_INSTALL_DIR，跳过当前版本比较）`
  let current
  try {
    // Desktop 的安装目录在 app.asar 里，普通 node 读不到；读不到就只验上下界格式。
    current = JSON.parse(readFileSync(join(installDir, 'package.json'), 'utf8')).version
  } catch {
    return `${range}（读不到安装包版本，跳过当前版本比较）`
  }
  const main = version => version.split('-')[0].split('.').map(Number)
  const cmp = (a, b) => {
    const left = main(a)
    const right = main(b)
    for (let i = 0; i < 3; i += 1) {
      const diff = (left[i] ?? 0) - (right[i] ?? 0)
      if (diff !== 0) return diff
    }
    return 0
  }
  if (cmp(current, lower[1]) < 0) throw new Error(`当前 DSH ${current} 低于下界 ${lower[1]}`)
  if (cmp(current, upper[1]) >= 0) throw new Error(`当前 DSH ${current} 达到/超过上界 ${upper[1]}`)
  return `${range}（当前 ${current}）`
})

for (const line of passes) console.log(`PASS ${line}`)
for (const line of failures) console.error(`FAIL ${line}`)
process.exit(failures.length === 0 ? 0 : 1)
