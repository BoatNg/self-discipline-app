// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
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

import App from '@/App.vue'
import router from '@/router'
import { useCloudStore } from '@/stores/useCloudStore'
import { useUrgeStore } from '@/stores/useUrgeStore'

let db: FakeDb
let auth: FakeAuth
let pinia: Pinia
let wrapper: VueWrapper | null = null

const WAIT = { timeout: 4000 }

const waitText = (text: string) =>
  vi.waitFor(() => {
    expect(wrapper?.text() ?? '').toContain(text)
  }, WAIT)

const waitPath = (path: string) =>
  vi.waitFor(() => {
    expect(router.currentRoute.value.path).toBe(path)
  }, WAIT)

const findButton = (matcher: string | RegExp) => {
  const buttons = wrapper?.findAll('button') ?? []
  const found = buttons.find((btn) => {
    const text = btn.text().trim()
    return typeof matcher === 'string' ? text.includes(matcher) : matcher.test(text)
  })
  if (!found) {
    throw new Error(
      `找不到按钮 ${String(matcher)}；当前按钮：${buttons.map((b) => b.text().trim()).join(' | ')}`
    )
  }
  return found
}

const mountApp = async () => {
  wrapper = mount(App, {
    global: { plugins: [pinia, router] },
    attachTo: document.body
  })
  await flushPromises()
  await nextTick()
  return wrapper
}

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  db = createFakeDb()
  auth = createFakeAuth()
  h.db = db
  h.auth = auth
  window.scrollTo = vi.fn()
  document.body.innerHTML = ''
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('冒烟测试：新用户完整主流程（未登录 → 登录 → 首页 → 建任务 → 干预 → 结果 → 设置 → 退出）', () => {
  it('全链路可用，且每一步都正确写入云端数据表', async () => {
    await mountApp()
    await waitPath('/login')

    // 1. 未登录落地登录页，不显示 App 顶栏与底部导航
    await waitText('用邮箱登录')
    expect(wrapper!.find('[data-app-header]').exists()).toBe(false)
    expect(wrapper!.find('nav').exists()).toBe(false)

    // 2. 手机号验证码登录
    await wrapper!.find('#login-phone').setValue('13800138000')
    await findButton('获取验证码').trigger('click')
    await vi.waitFor(() => expect(auth.sentOtp).toEqual([{ phone: '13800138000' }]), WAIT)
    await waitText('验证码已发送')

    await wrapper!.find('#login-code').setValue('123456')
    await wrapper!.find('form').trigger('submit')
    await waitPath('/')
    await waitText('我的任务')
    await waitText('今天')

    expect(useCloudStore().isSignedIn).toBe(true)
    expect(auth.verifyOtpCalls[0]).toMatchObject({ phone: '13800138000', token: '123456' })

    // 底部导航只有首页 / 记录 / 设置，不再有「念」
    const nav = wrapper!.find('nav')
    expect(nav.exists()).toBe(true)
    expect(nav.text()).toContain('首页')
    expect(nav.text()).toContain('记录')
    expect(nav.text()).toContain('设置')
    expect(nav.text()).not.toContain('念')

    // 3. 创建任务
    await findButton('新建').trigger('click')
    await waitPath('/task/create')
    await waitText('任务名称')

    await wrapper!.find('#task-name').setValue('每天读书')
    await findButton(/^创建任务$/).trigger('click')
    await waitPath('/')
    await waitText('每天读书')
    expect(db.rows('tasks')).toHaveLength(1)
    expect(db.rows('tasks')[0]).toMatchObject({
      owner_id: 'user-1',
      name: '每天读书',
      type: 'DO_WANT',
      is_enabled: true
    })

    // 4. 干预流程：首页 → 选择「倾诉」→ 填写 → 结果页记录「我扛住了」
    await findButton('先停 60 秒').trigger('click')
    await waitPath('/intervention')
    await waitText('选一个方式停下来')

    await findButton('倾诉').trigger('click')
    await waitText('此刻，心里是什么感觉？')

    // 选项抽屉（Teleport 到 body）：内置固定选项，没有「管理/新增」入口
    await findButton('从选项选择').trigger('click')
    await vi.waitFor(() => {
      expect(document.body.textContent ?? '').toContain('选择描述')
    }, WAIT)
    expect(document.body.textContent).toContain('深夜')
    expect(document.body.textContent).toContain('压力大')
    const pickerButtons = Array.from(document.body.querySelectorAll('button'))
    expect(pickerButtons.some((b) => b.textContent?.trim() === '管理')).toBe(false)
    const closePicker = pickerButtons.find((b) => b.getAttribute('aria-label') === '关闭')
    expect(closePicker).toBeTruthy()
    closePicker!.click()
    await nextTick()
    await flushPromises()

    await wrapper!.find('textarea').setValue('心里有点空')
    await findButton(/^完成$/).trigger('click')
    await waitPath('/result')
    await waitText('这次怎么样？')

    expect(db.rows('urge_logs')).toHaveLength(1)
    expect(db.rows('urge_logs')[0]).toMatchObject({
      owner_id: 'user-1',
      assigned_intervention: 'DUMP',
      cognitive_tag: '心里有点空',
      is_completed: true,
      outcome: null
    })

    await findButton('我扛住了').trigger('click')
    await nextTick()
    await flushPromises()
    await findButton('完成记录').trigger('click')
    await waitPath('/')
    await waitText('抗住 1 / 共 1 次')

    expect(db.rows('urge_logs')[0]).toMatchObject({
      outcome: 'resisted',
      is_completed: true
    })

    // 记录页：月历下方列出当天的任务，并能看到当天冲动
    await wrapper!.findAll('nav a').find((a) => a.text().includes('记录'))!.trigger('click')
    await waitPath('/history')
    await waitText('冲动 1，抗住 1')
    await waitText('每天读书')

    // 5. 设置页：账号信息、云端数据统计、退出登录
    const settingsLink = wrapper!.findAll('nav a').find((a) => a.text().includes('设置'))
    expect(settingsLink).toBeTruthy()
    await settingsLink!.trigger('click')
    await waitPath('/settings')
    await waitText('当前登录')
    await waitText('138****8000')
    await waitText('1 个任务')
    await waitText('1 条冲动记录')
    expect(wrapper!.text()).not.toContain('倾诉选项管理')
    expect(wrapper!.text()).not.toContain('管理选项')

    await findButton('退出登录').trigger('click')
    await waitPath('/login')
    await waitText('用邮箱登录')

    expect(auth.signOutCalls).toBe(1)
    expect(useCloudStore().isSignedIn).toBe(false)
    expect(useUrgeStore().loaded).toBe(false)
    expect(useUrgeStore().tasks).toHaveLength(0)
  }, 15000)
})

describe('冒烟测试：已登录用户（刷新后恢复）', () => {
  it('已有会话时直接进入业务页，云端数据自动恢复', async () => {
    const DAY = 24 * 60 * 60 * 1000
    auth.session = { user: { id: 'user-1', phone: '13800138000' } }
    db.seed('tasks', {
      id: 't1',
      owner_id: 'user-1',
      name: '已有任务',
      type: 'DONT_WANT',
      is_enabled: true,
      start_date: Date.now() - 2 * DAY,
      end_date: Date.now() + 10 * DAY,
      period_type: 'DAILY'
    })
    db.seed('user_preferences', {
      owner_id: 'user-1',
      recent_dump_inputs: []
    })

    await mountApp()
    await router.replace('/settings')
    await waitPath('/settings')

    await waitText('当前登录')
    await waitText('138****8000')
    await waitText('已有任务')
    await waitText('1 个任务')

    expect(useUrgeStore().loaded).toBe(true)
    expect(useUrgeStore().tasks.map((t) => t.name)).toEqual(['已有任务'])
  })

  it('云端写失败时页面给出全局错误提示，不崩溃', async () => {
    auth.session = { user: { id: 'user-1', phone: '13800138000' } }

    await mountApp()
    await router.replace('/')
    await waitPath('/')
    await waitText('我的任务')

    db.tableErrors.tasks = { code: '42501', message: 'permission denied' }

    await findButton('新建').trigger('click')
    await waitPath('/task/create')
    await waitText('任务名称')

    await wrapper!.find('#task-name').setValue('会被拒绝的任务')
    await findButton(/^创建任务$/).trigger('click')

    await waitText('没有权限操作这条云端数据')
    expect(useUrgeStore().tasks).toHaveLength(0)
    expect(db.rows('tasks')).toHaveLength(0)
    // 仍停留在创建页，用户可重试
    expect(router.currentRoute.value.path).toBe('/task/create')
  })
})
