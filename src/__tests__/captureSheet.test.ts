// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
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

import CaptureSheet from '@/components/CaptureSheet.vue'
import { useItemStore } from '@/stores/useItemStore'

let db: FakeDb
let auth: FakeAuth
let pinia: Pinia
let wrapper: VueWrapper | null = null

const WAIT = { timeout: 3000 }

const inputEl = () => document.body.querySelector('#capture-input') as HTMLInputElement
const dialogEl = () => document.body.querySelector('[role="dialog"][aria-label="快速捕捉"]')
const bodyText = () => document.body.textContent ?? ''

async function mountSheet() {
  // 与 App.vue 一致：浮层由关闭态切到打开态，随后自动聚焦输入框
  wrapper = mount(CaptureSheet, { props: { open: false } })
  await flushPromises()
  await wrapper.setProps({ open: true })
  await vi.waitFor(() => {
    expect(dialogEl()).toBeTruthy()
    expect(document.activeElement).toBe(inputEl())
  }, WAIT)
  return wrapper
}

async function typeText(text: string) {
  const input = inputEl()
  input.value = text
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}

function pressEnter(init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    bubbles: true,
    cancelable: true,
    ...init
  })
  inputEl().dispatchEvent(event)
  return event
}

beforeEach(() => {
  setActivePinia(createPinia())
  pinia = createPinia()
  setActivePinia(pinia)
  db = createFakeDb()
  auth = createFakeAuth()
  auth.signInAs({ id: 'user-1' })
  h.db = db
  h.auth = auth
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('CaptureSheet 连续录入', () => {
  it('回车保存后输入框保持焦点、全程不被禁用，可以直接打下一条', async () => {
    await mountSheet()
    const input = inputEl()
    const disabledSnapshots: boolean[] = []

    await typeText('买猫粮')
    const enter = pressEnter()
    expect(enter.defaultPrevented).toBe(true)
    // keydown 同步阶段就标记 saving，这里 input 不能变成 disabled（否则移动端失焦并收起输入法）
    disabledSnapshots.push(input.disabled)
    expect(document.activeElement).toBe(input)

    await vi.waitFor(() => {
      expect(bodyText()).toContain('已记下，收件箱 1 条')
    }, WAIT)
    expect(input.disabled).toBe(false)
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe('')
    expect(disabledSnapshots).toEqual([false])

    // 紧接着录入第二条
    await typeText('约牙医')
    pressEnter()
    await vi.waitFor(() => {
      expect(bodyText()).toContain('已记下，收件箱 2 条')
    }, WAIT)
    expect(document.activeElement).toBe(input)
    expect(db.rows('items').map((r) => r.content)).toEqual(['买猫粮', '约牙医'])
  })

  it('输入法组词时按回车只确认候选词，不提交', async () => {
    await mountSheet()
    await typeText('mao')

    // isComposing 为真
    const composing = pressEnter({ isComposing: true })
    expect(composing.defaultPrevented).toBe(false)
    // 部分输入法/浏览器只给 keyCode 229
    const legacy = new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      bubbles: true,
      cancelable: true,
      keyCode: 229
    } as KeyboardEventInit)
    inputEl().dispatchEvent(legacy)

    await flushPromises()
    expect(db.rows('items')).toHaveLength(0)
    expect(inputEl().value).toBe('mao')
    expect(bodyText()).not.toContain('已记下')
  })

  it('保存期间继续输入，新内容不会被清空；重复回车不会重复入库', async () => {
    await mountSheet()
    const store = useItemStore()
    const original = store.captureToInbox.bind(store)
    let release: (() => void) | null = null
    const spy = vi.spyOn(store, 'captureToInbox').mockImplementation((text: string) => {
      return new Promise((resolve) => {
        release = () => resolve(original(text))
      })
    })

    await typeText('第一条')
    pressEnter()
    // 提交时输入框立刻清空，等保存完成前就能继续录入
    await flushPromises()
    expect(inputEl().value).toBe('')

    await typeText('第二条')
    pressEnter()
    expect(spy).toHaveBeenCalledTimes(1)

    release!()
    await vi.waitFor(() => {
      expect(bodyText()).toContain('已记下，收件箱 1 条')
    }, WAIT)
    // 新输入保留，焦点还在
    expect(inputEl().value).toBe('第二条')
    expect(document.activeElement).toBe(inputEl())
    expect(db.rows('items').map((r) => r.content)).toEqual(['第一条'])

    release = null
    pressEnter()
    await vi.waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(2)
    }, WAIT)
    expect(inputEl().disabled).toBe(false)
    release!()
    await vi.waitFor(() => {
      expect(bodyText()).toContain('已记下，收件箱 2 条')
    }, WAIT)
    expect(db.rows('items').map((r) => r.content)).toEqual(['第一条', '第二条'])
  })

  it('保存失败时提示错误、还原原文并保持焦点', async () => {
    await mountSheet()
    db.tableErrors.items = { message: '网络开小差了' }

    await typeText('买猫粮')
    pressEnter()
    await vi.waitFor(() => {
      expect(bodyText()).toContain('网络开小差了')
    }, WAIT)

    const input = inputEl()
    expect(input.value).toBe('买猫粮')
    expect(input.disabled).toBe(false)
    expect(document.activeElement).toBe(input)
    expect(db.rows('items')).toHaveLength(0)
  })

  it('空白内容回车不提交，也不阻止默认行为以外的副作用', async () => {
    await mountSheet()
    await typeText('   ')
    pressEnter()
    await flushPromises()
    expect(db.rows('items')).toHaveLength(0)
    expect(bodyText()).not.toContain('已记下')
  })
})
