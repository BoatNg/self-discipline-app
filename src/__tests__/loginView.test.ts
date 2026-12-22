// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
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

import LoginView from '@/views/LoginView.vue'
import { useCloudStore } from '@/stores/useCloudStore'

let db: FakeDb
let auth: FakeAuth
let pinia: Pinia

const Stub = { template: '<div />' }

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Stub },
      { path: '/history', name: 'history', component: Stub },
      { path: '/login', name: 'login', component: LoginView }
    ]
  })
}

async function mountLogin(query = '', router?: Router) {
  const testRouter =
    router ??
    createTestRouter()
  await testRouter.push(`/login${query}`)
  await testRouter.isReady()
  const wrapper = mount(LoginView, { global: { plugins: [pinia, testRouter] } })
  return { wrapper, router: testRouter }
}

const clickButton = async (wrapper: VueWrapper, text: string) => {
  const btn = wrapper.findAll('button').find((b) => b.text().includes(text))
  if (!btn) throw new Error(`找不到按钮：${text}`)
  await btn.trigger('click')
  await flushPromises()
  return btn
}

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  db = createFakeDb()
  auth = createFakeAuth()
  h.db = db
  h.auth = auth
})

describe('LoginView 手机号登录', () => {
  it('非法手机号提示错误且不发送验证码', async () => {
    const { wrapper } = await mountLogin()
    await wrapper.find('#login-phone').setValue('12345')
    await clickButton(wrapper, '获取验证码')

    expect(wrapper.text()).toContain('请输入正确的 11 位手机号')
    expect(auth.sentOtp).toHaveLength(0)
    wrapper.unmount()
  })

  it('合法手机号发送验证码并进入倒计时', async () => {
    const { wrapper } = await mountLogin()
    await wrapper.find('#login-phone').setValue('13800138000')
    await clickButton(wrapper, '获取验证码')

    expect(auth.sentOtp).toEqual([{ phone: '13800138000' }])
    expect(wrapper.text()).toContain('验证码已发送')
    expect(wrapper.text()).toContain('后重发')
    wrapper.unmount()
  })

  it('未获取验证码直接提交会提示先获取验证码', async () => {
    const { wrapper } = await mountLogin()
    await wrapper.find('#login-phone').setValue('13800138000')
    await wrapper.find('#login-code').setValue('123456')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('请先获取当前账号的验证码')
    expect(auth.verifyOtpCalls).toHaveLength(0)
    wrapper.unmount()
  })

  it('验证码为空时提示输入验证码', async () => {
    const { wrapper } = await mountLogin()
    await wrapper.find('#login-phone').setValue('13800138000')
    await clickButton(wrapper, '获取验证码')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('请输入验证码')
    expect(auth.verifyOtpCalls).toHaveLength(0)
    wrapper.unmount()
  })

  it('验证通过后登录并按 redirect 回到原页面', async () => {
    const { wrapper, router } = await mountLogin('?redirect=/history')
    await wrapper.find('#login-phone').setValue('13800138000')
    await clickButton(wrapper, '获取验证码')
    await wrapper.find('#login-code').setValue('123456')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(auth.verifyOtpCalls).toEqual([
      { verificationId: 'vid-1', isExistingUser: false, token: '123456', phone: '13800138000' }
    ])
    expect(useCloudStore().isSignedIn).toBe(true)
    expect(router.currentRoute.value.fullPath).toBe('/history')
    wrapper.unmount()
  })

  it('redirect 为站外地址时回退到首页', async () => {
    const { wrapper, router } = await mountLogin('?redirect=//evil.example.com')
    await wrapper.find('#login-phone').setValue('13800138000')
    await clickButton(wrapper, '获取验证码')
    await wrapper.find('#login-code').setValue('123456')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/')
    wrapper.unmount()
  })
})

describe('LoginView 邮箱登录', () => {
  it('非法邮箱提示错误', async () => {
    const { wrapper } = await mountLogin()
    await clickButton(wrapper, '邮箱登录')
    await wrapper.find('#login-email').setValue('not-an-email')
    await clickButton(wrapper, '获取验证码')

    expect(wrapper.text()).toContain('请输入正确的邮箱地址')
    expect(auth.sentOtp).toHaveLength(0)
    wrapper.unmount()
  })

  it('合法邮箱发送验证码（只传 email）并完成登录', async () => {
    const { wrapper, router } = await mountLogin()
    await clickButton(wrapper, '邮箱登录')
    await wrapper.find('#login-email').setValue('me@example.com')
    await clickButton(wrapper, '获取验证码')

    expect(auth.sentOtp).toEqual([{ email: 'me@example.com' }])

    await wrapper.find('#login-code').setValue('654321')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(auth.verifyOtpCalls[0]).toMatchObject({ email: 'me@example.com', token: '654321' })
    expect(auth.verifyOtpCalls[0]).not.toHaveProperty('phone')
    expect(useCloudStore().isSignedIn).toBe(true)
    expect(router.currentRoute.value.fullPath).toBe('/')
    wrapper.unmount()
  })

  it('切换登录方式会清空验证码并重置倒计时', async () => {
    const { wrapper } = await mountLogin()
    await wrapper.find('#login-phone').setValue('13800138000')
    await clickButton(wrapper, '获取验证码')
    await wrapper.find('#login-code').setValue('123456')

    await clickButton(wrapper, '邮箱登录')

    expect((wrapper.find('#login-code').element as HTMLInputElement).value).toBe('')
    expect(wrapper.text()).toContain('获取验证码')
    expect(wrapper.text()).not.toContain('后重发')
    wrapper.unmount()
  })
})

describe('LoginView 视觉与可访问性', () => {
  it('渲染主视觉标题，装饰波形对辅助技术隐藏', async () => {
    const { wrapper } = await mountLogin()

    expect(wrapper.find('.login-hero h1').text()).toBe('一念')
    expect(wrapper.find('.login-hero svg').attributes('aria-hidden')).toBe('true')
    wrapper.unmount()
  })

  it('可在手机号与邮箱之间来回切换', async () => {
    const { wrapper } = await mountLogin()

    await clickButton(wrapper, '用邮箱登录')
    expect(wrapper.find('#login-email').exists()).toBe(true)
    expect(wrapper.find('#login-phone').exists()).toBe(false)

    await clickButton(wrapper, '用手机号登录')
    expect(wrapper.find('#login-phone').exists()).toBe(true)
    wrapper.unmount()
  })

  it('校验失败时输入框关联错误说明，重新输入后清除', async () => {
    const { wrapper } = await mountLogin()
    const input = wrapper.find('#login-phone')
    await input.setValue('123')
    await clickButton(wrapper, '获取验证码')

    expect(input.attributes('aria-invalid')).toBe('true')
    expect(wrapper.find(`#${input.attributes('aria-describedby')}`).text()).toBe(
      '请输入正确的 11 位手机号'
    )

    await input.setValue('1380')
    expect(input.attributes('aria-invalid')).toBe('false')
    expect(input.attributes('aria-describedby')).toBeUndefined()
    wrapper.unmount()
  })
})

describe('LoginView 初始化', () => {
  it('已登录用户打开登录页会直接回到首页', async () => {
    auth.session = { user: { id: 'user-1', phone: '13800138000' } }
    const cloudStore = useCloudStore()
    await cloudStore.init()
    const router = createTestRouter()
    const { wrapper } = await mountLogin('', router)
    await flushPromises()

    expect(cloudStore.isSignedIn).toBe(true)
    expect(router.currentRoute.value.fullPath).toBe('/')
    wrapper.unmount()
  })
})
