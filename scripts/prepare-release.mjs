import { cpSync } from 'node:fs'

// 把构建产物同步到 release/，部署时由静态服务直接托管。
// 不在这里删除目录：沙箱的 safe-delete 会拦截 rm，清理交由发布流程的 shell 处理。
cpSync('dist', 'release', { recursive: true, force: true })
console.log('release/ 已同步')
