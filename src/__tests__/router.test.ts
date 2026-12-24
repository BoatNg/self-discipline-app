// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createFakeAuth, createFakeDb, type FakeAuth, type FakeDb } from './fakeCloud'

const h = vi.hoisted(() => ({ db: null as any, auth: null as any }))

vi.mock('@/utils/cloud', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/cloud')>()
  return {
    ...actual,
    cloud: {
      get database() {
        return h.db
      },
      get auth() {
        return h.auth
      }
    }
  }
})

import router from '@/router'
import { useUrgeStore } from '@/stores/useUrgeStore'

let db: FakeDb
let auth: FakeAuth

async function navigate(path: string) {
  try {
    await router.replace(path)
  } catch {
    // 忽略重复导航等非致命错误
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  db = createFakeDb()
  auth = createFakeAuth()
  h.db = db
  h.auth = auth
  window.scrollTo = vi.fn()
})

describe('路由守卫：登录拦截', () => {
  it('未登录访问受保护页面：跳转 /login 并带上 redirect', async () => {
    await navigate('/history')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/history')
  })

  it('未登录访问首页也会被拦截到登录页', async () => {
    await navigate('/')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/')
  })

  it('未登录可以停留在登录页', async () => {
    await navigate('/login')

    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('登录页与首页的标题正确切换', async () => {
    await navigate('/login')
    expect(document.title).toBe('登录 - 一念')

    auth.session = { user: { id: 'user-1', phone: '13800138000' } }
    await navigate('/')
    expect(document.title).toBe('一念')

    await navigate('/history')
    expect(document.title).toBe('记录 - 一念')
  })
})

describe('路由守卫：已登录放行与数据加载', () => {
  beforeEach(() => {
    auth.session = { user: { id: 'user-1', phone: '13800138000' } }
  })

  it('已登录访问 /login 会被送回首页', async () => {
    await navigate('/login')

    expect(router.currentRoute.value.path).toBe('/')
  })

  it('已登录进入业务页时自动补齐云端数据', async () => {
    db.seed('tasks', {
      id: 't1',
      owner_id: 'user-1',
      name: '路由测试任务',
      type: 'DONT_WANT',
      is_enabled: true,
      start_date: 1000,
      end_date: 2000,
      period_type: 'DAILY'
    })

    await navigate('/history')

    expect(router.currentRoute.value.path).toBe('/history')
    const store = useUrgeStore()
    expect(store.loaded).toBe(true)
    expect(store.tasks.map((t) => t.name)).toEqual(['路由测试任务'])
  })

  it('未处于干预流程时直接访问 /result 会被拦截回首页', async () => {
    await navigate('/result')

    expect(router.currentRoute.value.path).toBe('/')
  })

  it('处于干预流程时允许进入 /result', async () => {
    await navigate('/history')
    const store = useUrgeStore()
    expect(store.loaded).toBe(true)

    await store.startIntervention('TIMER')
    await navigate('/result')

    expect(router.currentRoute.value.path).toBe('/result')
  })

  it('未知路径回到首页', async () => {
    await navigate('/not-exist')

    expect(router.currentRoute.value.path).toBe('/')
  })
})
