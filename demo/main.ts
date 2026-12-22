/**
 * 演示模式：用内存数据替换云服务后再启动真实应用。
 * 不连云端、不写本地存储，刷新即还原。加 ?empty 看空状态。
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

if (!new URLSearchParams(location.search).has('empty')) {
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

await import('../src/main')
