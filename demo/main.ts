/**
 * 演示模式：用内存数据替换云服务后再启动真实应用。
 * 不连云端、不写本地存储，刷新即还原。加 ?empty 看空状态。
 * 加载效果总览在 /demo/loading.html，它用下面的参数打开本页：
 *   ?splash=loading|slow|failed  开屏停在某个状态
 *   ?boot=8000                   数据延迟这么多毫秒才返回
 *   ?route=3000                  每次切换页面延迟这么多毫秒
 *   ?latency=3500                每次保存延迟这么多毫秒才返回（模拟慢网）
 *   ?writeFail=timeout           保存一律按「网络超时」失败
 */
import { cloud } from '@/utils/cloud'
import { createFakeAuth, createFakeDb } from '../src/__tests__/fakeCloud'
import { buildDemoRows } from './data'

// 同源下真实应用也用 localStorage，演示时只读，避免改动真实登录信息
Storage.prototype.setItem = () => {}
Storage.prototype.removeItem = () => {}
Storage.prototype.clear = () => {}

const db = createFakeDb()
const auth = createFakeAuth()
auth.session = { user: { id: 'user-1', phone: '13800138000' } }

const params = new URLSearchParams(location.search)

if (!params.has('empty')) {
  for (const [table, rows] of Object.entries(buildDemoRows())) {
    db.seed(
      table,
      rows.map((row) => ({ owner_id: 'user-1', ...row }))
    )
  }
}

Object.defineProperty(cloud, 'database', { value: db })
Object.defineProperty(cloud, 'auth', { value: auth })
if ((cloud.database as unknown) !== db || (cloud.auth as unknown) !== auth) {
  throw new Error('演示数据替换失败，已停止启动，避免连到真实云端')
}

const pinned = params.get('splash') as 'loading' | 'slow' | 'failed' | null
const bootDelay = Number(params.get('boot')) || 0
if (pinned || bootDelay) {
  const getSession = auth.getSession
  auth.getSession = async () => {
    // 固定状态时永不返回，开屏就一直停着
    await new Promise((resolve) => pinned || setTimeout(resolve, bootDelay))
    return getSession()
  }
}

await import('../src/main')

if (pinned === 'loading') {
  // 到点会自动变慢、变失败；陈列时在那之前重新计时
  setInterval(() => window.__splash?.show('loading'), 4000)
} else if (pinned) {
  window.__splash?.show(pinned)
}

// 慢网只作用在启动之后的保存上，开屏和首屏数据照常
const latency = Number(params.get('latency')) || 0
const writeFail = params.get('writeFail')
if (latency || writeFail) {
  const { default: router } = await import('../src/router')
  await router.isReady()
  db.latency = latency
  if (writeFail === 'timeout') {
    db.writeError = {
      kind: 'network',
      message: 'request failed before a response was received',
      cause: { name: 'TimeoutError' }
    } as typeof db.writeError
  }
}

const routeDelay = Number(params.get('route')) || 0
if (routeDelay) {
  const { default: router } = await import('../src/router')
  await router.isReady()
  router.beforeResolve(() => new Promise((resolve) => setTimeout(resolve, routeDelay)))
  void router.push('/items')
}
