import { rmSync, cpSync } from 'node:fs'

// 把构建产物同步到 release/，部署时由静态服务直接托管
rmSync('release', { recursive: true, force: true })
cpSync('dist', 'release', { recursive: true })
console.log('release/ 已同步')
