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

import { useCloudStore } from '@/stores/useCloudStore'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { useItemStore } from '@/stores/useItemStore'

let db: FakeDb
let auth: FakeAuth

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  db = createFakeDb()
  auth = createFakeAuth()
  h.db = db
  h.auth = auth
})

describe('init 初始化', () => {
  it('未登录：初始化完成但不拉取业务数据', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()

    expect(cloudStore.initialized).toBe(true)
    expect(cloudStore.isSignedIn).toBe(false)
    expect(cloudStore.user).toBeNull()
    expect(db.calls).toHaveLength(0)
  })

  it('已有会话：恢复用户并加载云端业务数据', async () => {
    auth.session = { user: { id: 'user-1', phone: '13800138000' } }
    db.seed('tasks', {
      id: 't1',
      owner_id: 'user-1',
      name: '已有任务',
      type: 'DONT_WANT',
      is_enabled: true,
      start_date: 1000,
      end_date: 2000,
      period_type: 'DAILY'
    })

    const cloudStore = useCloudStore()
    const urgeStore = useUrgeStore()
    await cloudStore.init()

    expect(cloudStore.isSignedIn).toBe(true)
    expect(cloudStore.user?.id).toBe('user-1')
    expect(urgeStore.loaded).toBe(true)
    expect(urgeStore.tasks.map((t) => t.name)).toEqual(['已有任务'])
  })

  it('并发调用 init 复用同一个初始化 Promise，只读取一次会话', async () => {
    const cloudStore = useCloudStore()
    await Promise.all([cloudStore.init(), cloudStore.init(), cloudStore.init()])

    expect(auth.getSessionCalls).toBe(1)
  })

  it('ensureDataLoaded 并发调用只触发一次全量拉取', async () => {
    auth.session = { user: { id: 'user-1' } }
    const cloudStore = useCloudStore()
    const urgeStore = useUrgeStore()
    await cloudStore.init()

    urgeStore.reset()
    db.clearCalls()
    await Promise.all([cloudStore.ensureDataLoaded(), cloudStore.ensureDataLoaded()])

    expect(db.calls.filter((c) => c.table === 'tasks' && c.op === 'select')).toHaveLength(1)
    expect(urgeStore.loaded).toBe(true)
  })

  it('已有会话时同时加载事项域（projects / items），退出时一并清空', async () => {
    auth.session = { user: { id: 'user-1' } }
    db.seed('projects', {
      id: 'p1',
      owner_id: 'user-1',
      title: '换房',
      outcome: '拿证',
      next_action_id: 'i1',
      stalled_since: null,
      created_at: 1000,
      completed_at: null,
      archived: false
    })
    db.seed('items', {
      id: 'i1',
      owner_id: 'user-1',
      content: '约中介看房',
      status: 'actionable',
      project_id: 'p1',
      scheduled_at: 2000,
      is_hard_time: false,
      waiting_for: null,
      follow_up_at: null,
      created_at: 1500,
      completed_at: null
    })

    const cloudStore = useCloudStore()
    const itemStore = useItemStore()
    await cloudStore.init()

    expect(itemStore.loaded).toBe(true)
    expect(itemStore.projects.map((p) => p.title)).toEqual(['换房'])
    expect(itemStore.items.map((i) => i.content)).toEqual(['约中介看房'])

    await cloudStore.signOut()
    expect(itemStore.loaded).toBe(false)
    expect(itemStore.projects).toHaveLength(0)
    expect(itemStore.items).toHaveLength(0)
  })
})

describe('OTP 发送', () => {
  it('手机号发码只传 phone，并记录 pendingOtp', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()

    await cloudStore.sendOtpCode('phone', '13800138000')

    expect(auth.sentOtp).toEqual([{ phone: '13800138000' }])
    expect(auth.sentOtp[0]).not.toHaveProperty('email')
    expect(cloudStore.pendingOtp).toEqual({
      channel: 'phone',
      target: '13800138000',
      verificationId: 'vid-1',
      isExistingUser: false
    })
    expect(cloudStore.sending).toBe(false)
    expect(cloudStore.authError).toBeNull()
  })

  it('邮箱发码只传 email', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()

    await cloudStore.sendOtpCode('email', 'me@example.com')

    expect(auth.sentOtp).toEqual([{ email: 'me@example.com' }])
    expect(auth.sentOtp[0]).not.toHaveProperty('phone')
    expect(cloudStore.pendingOtp?.channel).toBe('email')
  })

  it('发码失败：抛出友好错误、写入 authError 并复位 sending', async () => {
    auth.sendOtpError = { kind: 'network', message: 'Failed to fetch' }
    const cloudStore = useCloudStore()
    await cloudStore.init()

    await expect(cloudStore.sendOtpCode('phone', '13800138000')).rejects.toThrow(
      '网络连接失败，请检查网络后重试'
    )
    expect(cloudStore.authError).toBe('网络连接失败，请检查网络后重试')
    expect(cloudStore.pendingOtp).toBeNull()
    expect(cloudStore.sending).toBe(false)
  })

  it('Provider 未开启时给出可读提示', async () => {
    auth.sendOtpError = { message: 'provider not enabled' }
    const cloudStore = useCloudStore()
    await cloudStore.init()

    await expect(cloudStore.sendOtpCode('email', 'me@example.com')).rejects.toThrow(
      '该登录方式当前不可用，请换一种方式登录'
    )
  })
})

describe('OTP 校验登录', () => {
  it('未发送验证码直接校验会被拒绝，且不请求云端', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()

    await expect(cloudStore.verifyOtpCode('phone', '13800138000', '123456')).rejects.toThrow(
      '请先获取当前账号的验证码'
    )
    expect(auth.verifyOtpCalls).toHaveLength(0)
  })

  it('发码后更换手机号/邮箱或登录方式会被拒绝', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()
    await cloudStore.sendOtpCode('phone', '13800138000')

    await expect(cloudStore.verifyOtpCode('phone', '13900139000', '123456')).rejects.toThrow(
      '请先获取当前账号的验证码'
    )
    await expect(cloudStore.verifyOtpCode('email', 'me@example.com', '123456')).rejects.toThrow(
      '请先获取当前账号的验证码'
    )
    expect(auth.verifyOtpCalls).toHaveLength(0)
  })

  it('验证码为空时提示输入验证码', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()
    await cloudStore.sendOtpCode('phone', '13800138000')

    await expect(cloudStore.verifyOtpCode('phone', '13800138000', '   ')).rejects.toThrow(
      '请输入验证码'
    )
    expect(auth.verifyOtpCalls).toHaveLength(0)
  })

  it('校验成功：带上 verificationId 等参数、设置登录态并加载数据', async () => {
    db.seed('tasks', {
      id: 't1',
      owner_id: 'user-1',
      name: '云端任务',
      type: 'DONT_WANT',
      is_enabled: true,
      start_date: 1000,
      end_date: 2000,
      period_type: 'DAILY'
    })
    const cloudStore = useCloudStore()
    const urgeStore = useUrgeStore()
    await cloudStore.init()
    await cloudStore.sendOtpCode('phone', '13800138000')

    await cloudStore.verifyOtpCode('phone', '13800138000', ' 123456 ')

    expect(auth.verifyOtpCalls).toEqual([
      {
        verificationId: 'vid-1',
        isExistingUser: false,
        token: '123456',
        phone: '13800138000'
      }
    ])
    expect(cloudStore.isSignedIn).toBe(true)
    expect(cloudStore.user?.id).toBe('user-1')
    expect(cloudStore.pendingOtp).toBeNull()
    expect(cloudStore.signingIn).toBe(false)
    expect(urgeStore.loaded).toBe(true)
    expect(urgeStore.tasks.map((t) => t.name)).toEqual(['云端任务'])
    expect(urgeStore.dumpOptions.length).toBeGreaterThan(0)
  })

  it('邮箱校验成功时只传 email，不传 phone', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()
    await cloudStore.sendOtpCode('email', 'me@example.com')

    await cloudStore.verifyOtpCode('email', 'me@example.com', '654321')

    expect(auth.verifyOtpCalls[0]).toMatchObject({ email: 'me@example.com', token: '654321' })
    expect(auth.verifyOtpCalls[0]).not.toHaveProperty('phone')
    // 真实 SDK 的 session.user 不含 email，展示名来自缓存的登录标识
    expect(cloudStore.user?.email).toBeUndefined()
    expect(cloudStore.displayName).toBe('me@example.com')
  })

  it('校验失败：抛出友好错误、保持未登录、复位 signingIn', async () => {
    auth.verifyOtpError = { code: 'invalid_grant', message: 'invalid code' }
    const cloudStore = useCloudStore()
    await cloudStore.init()
    await cloudStore.sendOtpCode('phone', '13800138000')

    await expect(cloudStore.verifyOtpCode('phone', '13800138000', '000000')).rejects.toThrow(
      '登录状态已失效，请重新登录'
    )
    expect(cloudStore.isSignedIn).toBe(false)
    expect(cloudStore.authError).toBe('登录状态已失效，请重新登录')
    expect(cloudStore.signingIn).toBe(false)
    expect(cloudStore.pendingOtp?.verificationId).toBe('vid-1')
  })
})

describe('登录态联动与退出', () => {
  it('外部会话失效（SIGNED_OUT）时清空登录态和业务数据', async () => {
    auth.session = { user: { id: 'user-1' } }
    db.seed('tasks', {
      id: 't1',
      owner_id: 'user-1',
      name: '云端任务',
      type: 'DONT_WANT',
      is_enabled: true,
      start_date: 1000,
      end_date: 2000,
      period_type: 'DAILY'
    })
    const cloudStore = useCloudStore()
    const urgeStore = useUrgeStore()
    await cloudStore.init()
    expect(urgeStore.loaded).toBe(true)

    await auth.signOut()

    expect(cloudStore.isSignedIn).toBe(false)
    expect(urgeStore.loaded).toBe(false)
    expect(urgeStore.tasks).toHaveLength(0)
  })

  it('signOut 调用云端登出并清空状态', async () => {
    auth.session = { user: { id: 'user-1' } }
    const cloudStore = useCloudStore()
    const urgeStore = useUrgeStore()
    await cloudStore.init()
    await cloudStore.sendOtpCode('phone', '13800138000')

    await cloudStore.signOut()

    expect(auth.signOutCalls).toBe(1)
    expect(cloudStore.isSignedIn).toBe(false)
    expect(cloudStore.pendingOtp).toBeNull()
    expect(urgeStore.loaded).toBe(false)
  })

  it('displayName 优先昵称，其次脱敏手机号、邮箱与兜底文案', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()

    auth.session = { user: { id: 'u', name: '小明', phone: '13800138000' } }
    auth.emit('SIGNED_IN')
    expect(cloudStore.displayName).toBe('小明')

    auth.session = { user: { id: 'u', phone: '13800138000' } }
    auth.emit('SIGNED_IN')
    expect(cloudStore.displayName).toBe('138****8000')

    auth.session = { user: { id: 'u', email: 'me@example.com' } }
    auth.emit('SIGNED_IN')
    expect(cloudStore.displayName).toBe('me@example.com')

    auth.session = { user: { id: 'u' } }
    auth.emit('SIGNED_IN')
    expect(cloudStore.displayName).toBe('已登录用户')
  })
})

describe('登录标识缓存（仅用于展示，不是业务数据）', () => {
  const LOGIN_TARGET_KEY = 'yinian:login-target'

  it('邮箱登录成功后缓存目标，退出登录时清除', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()
    await cloudStore.sendOtpCode('email', 'me@example.com')
    await cloudStore.verifyOtpCode('email', 'me@example.com', '123456')

    expect(cloudStore.displayName).toBe('me@example.com')
    expect(JSON.parse(localStorage.getItem(LOGIN_TARGET_KEY) || 'null')).toEqual({
      userId: 'user-1',
      channel: 'email',
      target: 'me@example.com'
    })

    await cloudStore.signOut()
    expect(localStorage.getItem(LOGIN_TARGET_KEY)).toBeNull()
  })

  it('手机号登录成功后展示脱敏手机号', async () => {
    const cloudStore = useCloudStore()
    await cloudStore.init()
    await cloudStore.sendOtpCode('phone', '13800138000')
    await cloudStore.verifyOtpCode('phone', '13800138000', '123456')

    expect(cloudStore.displayName).toBe('138****8000')
  })

  it('刷新后（新 Pinia 实例）仍能根据缓存的登录标识展示账号', async () => {
    localStorage.setItem(
      LOGIN_TARGET_KEY,
      JSON.stringify({ userId: 'user-1', channel: 'email', target: 'me@example.com' })
    )
    auth.session = { user: { id: 'user-1' } }
    const cloudStore = useCloudStore()
    await cloudStore.init()

    expect(cloudStore.displayName).toBe('me@example.com')
  })

  it('缓存的账号与当前会话用户不一致时不会串号展示', async () => {
    localStorage.setItem(
      LOGIN_TARGET_KEY,
      JSON.stringify({ userId: 'other-user', channel: 'email', target: 'me@example.com' })
    )
    auth.session = { user: { id: 'user-1' } }
    const cloudStore = useCloudStore()
    await cloudStore.init()

    expect(cloudStore.displayName).toBe('已登录用户')
  })
})
