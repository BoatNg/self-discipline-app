// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createFakeAuth, createFakeDb, type FakeDb } from './fakeCloud'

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
import BreatheStep from '@/components/BreatheStep.vue'
import EmotionStep from '@/components/EmotionStep.vue'
import TimerStep from '@/components/TimerStep.vue'
import CheckInView from '@/views/CheckInView.vue'
import HistoryDetailView from '@/views/HistoryDetailView.vue'
import ResultView from '@/views/ResultView.vue'
import SettingsView from '@/views/SettingsView.vue'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { Task, UrgeLog } from '@/types'

let db: FakeDb
let pinia: Pinia
let wrapper: VueWrapper | null = null

const Stub = { template: '<div />' }

const mountAt = async (component: any, path = '/', name = 'page') => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/checkin/:taskId', name: 'checkin', component: Stub, meta: { title: '打卡' } },
      { path: '/items/project/create', name: 'items-project-create', component: Stub },
      { path: '/items', name: 'items', component: Stub },
      { path: '/:all(.*)*', name, component: Stub }
    ]
  })
  await router.push(path)
  wrapper = mount(component, { global: { plugins: [pinia, router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

const midnight = (offset: number) => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset).getTime()
}

const task = (patch: Partial<Task> = {}): Task => ({
  id: '1',
  name: '读书',
  type: 'DO_WANT',
  isEnabled: true,
  startDate: midnight(-3),
  endDate: midnight(6),
  periodType: 'DAILY',
  ...patch
})

const urge = (patch: Partial<UrgeLog>): UrgeLog => ({
  id: 'u',
  timestamp: Date.now(),
  assignedIntervention: 'BREATHE',
  isCompleted: true,
  outcome: 'resisted',
  ...patch
})

const button = (text: string) => wrapper!.findAll('button').find((b) => b.text().includes(text))!
const waterLevel = () =>
  100 - Number(/translateY\(([\d.]+)%\)/.exec(wrapper!.find('.water').attributes('style')!)![1])

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  db = createFakeDb()
  h.db = db
  h.auth = createFakeAuth()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('顶栏返回', () => {
  it('子页面有返回，一级页面没有', async () => {
    await mountAt(App, '/checkin/1')
    expect(wrapper!.find('[aria-label="返回"]').attributes('href')).toBe('/')
    wrapper!.unmount()
    await mountAt(App, '/items')
    expect(wrapper!.find('[aria-label="返回"]').exists()).toBe(false)
  })

  it('新建项目按来源返回', async () => {
    await mountAt(App, '/items/project/create?from=inbox')
    expect(wrapper!.find('[aria-label="返回"]').attributes('href')).toBe('/items/inbox')
  })
})

describe('干预步骤的水面', () => {
  it('等待：水位随时间下降，结束后给出完成按钮', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    await mountAt(TimerStep)
    const start = waterLevel()
    vi.advanceTimersByTime(90_000)
    await flushPromises()
    expect(wrapper!.text()).toContain('01:30')
    expect(waterLevel()).toBeLessThan(start)
    vi.advanceTimersByTime(91_000)
    await flushPromises()
    expect(wrapper!.text()).toContain('00:00')
    expect(button('完成')).toBeTruthy()
  })

  it('呼吸：吸气涨、屏息不变、呼气落', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame'] })
    await mountAt(BreatheStep)
    const low = waterLevel()
    vi.advanceTimersByTime(50)
    await flushPromises()
    const high = waterLevel()
    expect(high).toBeGreaterThan(low)
    vi.advanceTimersByTime(4000)
    await flushPromises()
    expect(waterLevel()).toBe(high)
    vi.advanceTimersByTime(7000)
    await flushPromises()
    expect(waterLevel()).toBe(low)
  })
})

describe('说出情绪', () => {
  it('可跨分类多选，并解释最近选中的一个', async () => {
    await mountAt(EmotionStep)
    await button('生气').trigger('click')
    expect(wrapper!.text()).toContain('对抗性情绪反应')
    await button('悲伤').trigger('click')
    await button('失望').trigger('click')
    expect(wrapper!.text()).toContain('期待与现实不符')
    expect(wrapper!.text()).toContain('生气、失望')
  })
})

describe('结果页', () => {
  it('默认关联第一个克制类任务，可在面板里改为不关联', async () => {
    const store = useUrgeStore()
    store.tasks = [task({ id: '2', name: '不刷短视频', type: 'DONT_WANT' })]
    store.isInIntervention = true
    await mountAt(ResultView)
    await flushPromises()
    expect(button('关联任务').text()).toContain('不刷短视频')

    await button('关联任务').trigger('click')
    const none = Array.from(document.querySelectorAll('[role="dialog"] button')).find(
      (b) => b.textContent?.trim() === '不关联'
    ) as HTMLButtonElement
    none.click()
    await flushPromises()
    expect(button('关联任务').text()).toContain('不关联')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})

describe('打卡页', () => {
  it('点圆形按钮打卡并写入云端', async () => {
    useUrgeStore().tasks = [task()]
    await mountAt(CheckInView, '/checkin/1')
    await flushPromises()
    expect(wrapper!.text()).toContain('0 / 10 天')
    await wrapper!.find('.check-in').trigger('click')
    await flushPromises()
    expect(db.rows('check_in_records')).toHaveLength(1)
    expect(wrapper!.find('.check-in').text()).toBe('已打卡')
    expect(wrapper!.text()).toContain('连续 1 天')
    expect(wrapper!.text()).toContain('1 / 10 天')
  })

  it('打卡后可通过确认弹窗取消今日打卡', async () => {
    useUrgeStore().tasks = [task()]
    await mountAt(CheckInView, '/checkin/1')
    await flushPromises()
    await wrapper!.find('.check-in').trigger('click')
    await flushPromises()
    expect(db.rows('check_in_records')).toHaveLength(1)

    const bodyButton = (text: string) =>
      Array.from(document.body.querySelectorAll('button')).find((b) =>
        b.textContent?.includes(text)
      ) as HTMLButtonElement

    await wrapper!
      .findAll('button')
      .find((b) => b.text().includes('取消今日打卡'))!
      .trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('取消今天的打卡？')
    // 点「再想想」保留记录
    bodyButton('再想想').click()
    await flushPromises()
    expect(db.rows('check_in_records')).toHaveLength(1)

    await wrapper!
      .findAll('button')
      .find((b) => b.text().includes('取消今日打卡'))!
      .trigger('click')
    await flushPromises()
    bodyButton('确认取消').click()
    await flushPromises()
    expect(db.rows('check_in_records')).toHaveLength(0)
    expect(wrapper!.find('.check-in').text()).toBe('打卡')
  })

  it('未开始的任务显示开始日期，不能打卡', async () => {
    useUrgeStore().tasks = [task({ startDate: midnight(2) })]
    await mountAt(CheckInView, '/checkin/1')
    await flushPromises()
    expect(wrapper!.text()).toMatch(/\d+月\d+日开始/)
    expect(wrapper!.find('.check-in').exists()).toBe(false)
  })
})

describe('全部记录', () => {
  it('按天分组、新的在前，并显示备注', async () => {
    const store = useUrgeStore()
    store.tasks = [task({ id: '2', name: '不刷短视频', type: 'DONT_WANT' })]
    store.urgeLogs = [
      urge({ id: 'old', timestamp: midnight(-1) + 1000, outcome: 'relapsed' }),
      urge({ id: 'new', taskId: '2', emotionTag: '生气|失望', timestamp: midnight(0) + 1000 })
    ]
    await mountAt(HistoryDetailView)
    expect(wrapper!.findAll('h2').map((el) => el.text())).toEqual(['今天', '昨天'])
    expect(wrapper!.text()).toContain('不刷短视频，生气、失望')
    expect(wrapper!.text()).toContain('没扛住')
  })
})

describe('首页快速捕捉按钮', () => {
  const fab = () => wrapper!.find('[aria-label="快速捕捉"]')
  const scrollTo = async (y: number) => {
    Object.defineProperty(window, 'scrollY', { value: y, writable: true, configurable: true })
    window.dispatchEvent(new Event('scroll'))
    await flushPromises()
  }

  it('往下看列表时收起，往回滚又出现，回到顶部一定可见', async () => {
    // 兜底路由取名 home，让 App 认出这是首页
    await mountAt(App, '/', 'home')
    expect(fab().classes()).not.toContain('opacity-0')

    await scrollTo(300)
    expect(fab().classes()).toContain('opacity-0')
    expect(fab().classes()).toContain('pointer-events-none')

    await scrollTo(200)
    expect(fab().classes()).not.toContain('opacity-0')

    await scrollTo(400)
    expect(fab().classes()).toContain('opacity-0')
    await scrollTo(0)
    expect(fab().classes()).not.toContain('opacity-0')
  })
})

describe('设置页任务', () => {
  it('开关写入云端；已结束的任务没有开关', async () => {
    db.seed('tasks', { id: '1', owner_id: 'user-1', name: '读书', is_enabled: true })
    useUrgeStore().tasks = [
      task(),
      task({ id: '3', name: '早睡', startDate: midnight(-9), endDate: midnight(-2) })
    ]
    await mountAt(SettingsView)
    const switches = wrapper!.findAll('[role="switch"]')
    expect(switches).toHaveLength(1)
    await switches[0].trigger('click')
    await flushPromises()
    expect(switches[0].attributes('aria-checked')).toBe('false')
    expect(db.rows('tasks')[0].is_enabled).toBe(false)
  })
  it('按进行中 / 未开始 / 已结束分组，组内启用的在前', async () => {
    useUrgeStore().tasks = [
      task({ id: '1', name: '已结束', startDate: midnight(-9), endDate: midnight(-2) }),
      task({ id: '2', name: '未开始', startDate: midnight(3), endDate: midnight(9) }),
      task({ id: '3', name: '进行中旧', isEnabled: false }),
      task({ id: '4', name: '进行中新' })
    ]
    await mountAt(SettingsView)

    expect(wrapper!.findAll('h3').map((el) => el.text())).toEqual(['进行中', '未开始', '已结束'])
    expect(wrapper!.findAll('li p:first-child').map((el) => el.text())).toEqual([
      '进行中新',
      '进行中旧',
      '未开始',
      '已结束'
    ])
  })
})
