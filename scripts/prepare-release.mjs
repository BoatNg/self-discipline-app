import { cpSync, existsSync, readdirSync, rmdirSync, statSync, unlinkSync } from 'node:fs'
import { join, relative } from 'node:path'

// 把构建产物同步到 release/，部署时由静态服务直接托管。
// 同步后清理 release/ 中不在最新 dist 里的旧哈希产物（只删文件，不整目录 rm）。
const SOURCE = 'dist'
const TARGET = 'release'

function listFiles(root, dir = root) {
  if (!existsSync(dir)) return []
  const files = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) files.push(...listFiles(root, full))
    else files.push(relative(root, full).replace(/\\/g, '/'))
  }
  return files
}

function removeEmptyDirs(root, dir = root) {
  if (!existsSync(dir)) return
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      removeEmptyDirs(root, full)
      if (readdirSync(full).length === 0) rmdirSync(full)
    }
  }
}

cpSync(SOURCE, TARGET, { recursive: true, force: true })

const distFiles = new Set(listFiles(SOURCE))
let removed = 0
for (const file of listFiles(TARGET)) {
  if (!distFiles.has(file)) {
    unlinkSync(join(TARGET, file))
    removed += 1
  }
}
removeEmptyDirs(TARGET)

console.log(`release/ 已同步（清理旧产物 ${removed} 个）`)
