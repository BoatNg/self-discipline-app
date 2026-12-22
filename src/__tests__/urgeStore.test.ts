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

import { DUMP_OPTIONS } from '@/constants/dumpOptions'
import { useUrgeStore } from '@/stores/useUrgeStore'

let db: FakeDb
let auth: FakeAuth

const DAY = 24 * 60 * 60 * 1000

const taskRow = (overrides: Record<string, unknown> = {}) => ({
  id: 't1',
  owner_id: 'user-1',
  name: '每日读书',
  type: 'DO_WANT',
  is_enabled: true,
  start_date: Date.now() - 2 * DAY,
  end_date: Date.now() + 10 * DAY,
  period_type: 'DAILY',
  custom_days: null,
  target_completion: null,
  ...overrides
})

const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

beforeEach(() => {
  setActivePinia(createPinia())
  db = createFakeDb()
  auth = createFakeAuth()
  h.db = db
  h.auth = auth
})

describe('loadFromCloud 与 reset', () => {
  it('首次加载：拉取任务/记录/最近输入，倾诉选项为内置固定列表', async () => {
    const store = useUrgeStore()
    await store.loadFromCloud()

    expect(store.loaded).toBe(true)
    expect(store.loading).toBe(false)
    expect(store.loadingError).toBeNull()
    expect(store.dumpOptions).toEqual(DUMP_OPTIONS)
    expect(store.recentDumpInputs).toEqual([])
  })

  it('加载失败：记录 loadingError 并抛出', async () => {
    db.tableErrors.tasks = { code: '42501', message: 'permission denied' }
    const store = useUrgeStore()

    await expect(store.loadFromCloud()).rejects.toThrow('没有权限操作这条云端数据')
    expect(store.loaded).toBe(false)
    expect(store.loading).toBe(false)
    expect(store.loadingError).toBe('没有权限操作这条云端数据')
  })
})

describe('任务', () => {
  it('addTask 落库后写入内存，并带默认值', async () => {
    const store = useUrgeStore()
    await store.loadFromCloud()

    const task = await store.addTask('早睡', 'DO_WANT', 1000, 2000)

    expect(task).toMatchObject({ name: '早睡', type: 'DO_WANT', isEnabled: true, periodType: 'DAILY' })
    expect(store.tasks).toHaveLength(1)
    expect(store.tasks[0].id).toBe(task.id)
    expect(db.rows('tasks')).toHaveLength(1)
    expect(db.rows('tasks')[0]).toMatchObject({
      id: task.id,
      name: '早睡',
      type: 'DO_WANT',
      is_enabled: true,
      start_date: 1000,
      end_date: 2000,
      period_type: 'DAILY'
    })
  })

  it('addTask 云端失败时不污染内存状态', async () => {
    const store = useUrgeStore()
    await store.loadFromCloud()
    db.tableErrors.tasks = { code: '42501', message: 'permission denied' }

    await expect(store.addTask('早睡', 'DO_WANT')).rejects.toThrow('没有权限操作这条云端数据')
    expect(store.tasks).toHaveLength(0)
  })

  it('toggleTask 同步云端与内存；已结束任务不可切换', async () => {
    db.seed('tasks', [
      taskRow({ id: 't1' }),
      taskRow({ id: 'ended', start_date: Date.now() - 10 * DAY, end_date: Date.now() - DAY })
    ])
    const store = useUrgeStore()
    await store.loadFromCloud()

    await store.toggleTask('t1')
    expect(store.tasks.find((t) => t.id === 't1')?.isEnabled).toBe(false)
    expect(db.rows('tasks').find((r) => r.id === 't1')?.is_enabled).toBe(false)

    await store.toggleTask('t1')
    expect(store.tasks.find((t) => t.id === 't1')?.isEnabled).toBe(true)

    db.clearCalls()
    await store.toggleTask('ended')
    expect(store.tasks.find((t) => t.id === 'ended')?.isEnabled).toBe(true)
    expect(db.calls).toHaveLength(0)
  })

  it('deleteTask 级联删除关联冲动与打卡记录', async () => {
    db.seed('tasks', [taskRow({ id: 't1' }), taskRow({ id: 't2' })])
    db.seed('urge_logs', [
      { id: 'l1', owner_id: 'user-1', task_id: 't1', occurred_at: 1 },
      { id: 'l2', owner_id: 'user-1', task_id: 't2', occurred_at: 2 }
    ])
    db.seed('check_in_records', [
      { id: 'c1', owner_id: 'user-1', task_id: 't1', checked_at: 1, date_key: '2026-12-22' },
      { id: 'c2', owner_id: 'user-1', task_id: 't2', checked_at: 2, date_key: '2026-12-22' }
    ])
    const store = useUrgeStore()
    await store.loadFromCloud()

    await store.deleteTask('t1')

    expect(store.tasks.map((t) => t.id)).toEqual(['t2'])
    expect(store.urgeLogs.map((l) => l.id)).toEqual(['l2'])
    expect(store.checkInRecords.map((c) => c.id)).toEqual(['c2'])
    expect(db.rows('tasks').map((r) => r.id)).toEqual(['t2'])
  })
})

describe('干预流程', () => {
  it('完整流程：创建 → 指定方式 → 关联任务 → 填写 → 完成记录，每一步都落库', async () => {
    db.seed('tasks', [taskRow({ id: 't1', type: 'DONT_WANT', name: '戒烟' })])
    const store = useUrgeStore()
    await store.loadFromCloud()

    const log = await store.startIntervention('TIMER')
    expect(store.isInIntervention).toBe(true)
    expect(store.currentInterventionType).toBe('TIMER')
    expect(store.urgeLogs).toHaveLength(1)
    expect(db.rows('urge_logs')[0]).toMatchObject({
      id: log.id,
      owner_id: 'user-1',
      assigned_intervention: 'TIMER',
      is_completed: false,
      outcome: null
    })
    expect(typeof db.rows('urge_logs')[0].occurred_at).toBe('number')

    await store.assignIntervention(log.id, 'DUMP')
    expect(store.currentInterventionType).toBe('DUMP')
    expect(db.rows('urge_logs')[0].assigned_intervention).toBe('DUMP')

    await store.associateTask(log.id, 't1')
    expect(db.rows('urge_logs')[0].task_id).toBe('t1')

    await store.setTriggerReason('压力大')
    await store.setCognitiveTag('心里有点空')
    await store.setEmotionTag('焦虑|烦躁')
    await store.setEmotionIntensity('high')
    expect(db.rows('urge_logs')[0]).toMatchObject({
      trigger_reason: '压力大',
      cognitive_tag: '心里有点空',
      emotion_tag: '焦虑|烦躁',
      emotion_intensity: 'high'
    })

    await store.markInterventionCompleted()
    expect(store.urgeLogs[0].isCompleted).toBe(true)
    expect(db.rows('urge_logs')[0].is_completed).toBe(true)

    await store.completeIntervention('resisted', 't1')
    expect(store.isInIntervention).toBe(false)
    expect(store.urgeLogs[0]).toMatchObject({ outcome: 'resisted', taskId: 't1' })
    expect(db.rows('urge_logs')[0]).toMatchObject({
      outcome: 'resisted',
      task_id: 't1',
      is_completed: true
    })
  })

  it('传入已有 urgeId 时复用并重置该条记录，不重复插入', async () => {
    const store = useUrgeStore()
    await store.loadFromCloud()
    const log = await store.startIntervention('TIMER')
    await store.completeIntervention('relapsed')

    const reused = await store.startIntervention('BREATHE', log.id)

    expect(reused.id).toBe(log.id)
    expect(store.urgeLogs).toHaveLength(1)
    expect(db.rows('urge_logs')).toHaveLength(1)
    expect(db.rows('urge_logs')[0]).toMatchObject({
      assigned_intervention: 'BREATHE',
      is_completed: false,
      outcome: null
    })
  })

  it('创建冲动记录失败时不进入干预态', async () => {
    const store = useUrgeStore()
    await store.loadFromCloud()
    db.tableErrors.urge_logs = { code: '42501', message: 'permission denied' }

    await expect(store.startIntervention('TIMER')).rejects.toThrow('没有权限操作这条云端数据')
    expect(store.isInIntervention).toBe(false)
    expect(store.urgeLogs).toHaveLength(0)
  })

  it('cancelIntervention 把已完成的记录改回未完成并复位状态', async () => {
    const store = useUrgeStore()
    await store.loadFromCloud()
    await store.startIntervention('TIMER')
    await store.markInterventionCompleted()

    await store.cancelIntervention()

    expect(store.isInIntervention).toBe(false)
    expect(db.rows('urge_logs')[0].is_completed).toBe(false)
  })

  it('deleteUrgeLog 从云端和内存移除记录', async () => {
    const store = useUrgeStore()
    await store.loadFromCloud()
    const log = await store.startIntervention('TIMER')
    await store.completeIntervention('resisted')

    await store.deleteUrgeLog(log.id)

    expect(store.urgeLogs).toHaveLength(0)
    expect(db.rows('urge_logs')).toHaveLength(0)
  })
})

describe('打卡', () => {
  it('checkIn 写入记录并阻止同一天重复打卡', async () => {
    db.seed('tasks', [taskRow({ id: 't1', type: 'DO_WANT' })])
    const store = useUrgeStore()
    await store.loadFromCloud()

    const record = await store.checkIn('t1')
    expect(record).toMatchObject({ taskId: 't1', isCompleted: true, dateKey: todayKey() })
    expect(store.checkInRecords).toHaveLength(1)
    expect(store.hasCheckedInToday('t1')).toBe(true)
    expect(store.todayCheckInCount).toBe(1)
    expect(db.rows('check_in_records')).toHaveLength(1)

    await expect(store.checkIn('t1')).rejects.toThrow('今日已打卡')
    expect(db.rows('check_in_records')).toHaveLength(1)
  })

  it('任务不存在或不在有效期内时拒绝打卡', async () => {
    db.seed('tasks', [
      taskRow({ id: 'future', start_date: Date.now() + DAY, end_date: Date.now() + 5 * DAY })
    ])
    const store = useUrgeStore()
    await store.loadFromCloud()

    await expect(store.checkIn('missing')).rejects.toThrow('任务不存在')
    await expect(store.checkIn('future')).rejects.toThrow('任务不在有效期内')
    expect(db.rows('check_in_records')).toHaveLength(0)
  })

  it('deleteCheckInRecord 同步删除云端与内存记录', async () => {
    db.seed('tasks', [taskRow({ id: 't1' })])
    const store = useUrgeStore()
    await store.loadFromCloud()
    const record = await store.checkIn('t1')

    await store.deleteCheckInRecord(record.id)

    expect(store.checkInRecords).toHaveLength(0)
    expect(db.rows('check_in_records')).toHaveLength(0)
  })
})

describe('倾诉选项与最近输入', () => {
  it('倾诉选项为内置固定列表，不再提供新增/编辑/删除/恢复默认，也不访问云端 dump_options', async () => {
    const store = useUrgeStore()
    await store.loadFromCloud()

    expect(store.dumpOptions).toEqual(DUMP_OPTIONS)
    expect(db.calls.some((c) => c.table === 'dump_options')).toBe(false)
    expect((store as any).addDumpOption).toBeUndefined()
    expect((store as any).editDumpOption).toBeUndefined()
    expect((store as any).deleteDumpOption).toBeUndefined()
    expect((store as any).resetDumpOptions).toBeUndefined()
  })

  it('rememberDumpInput 去重、最新在前、最多保留 5 条并写入偏好', async () => {
    const store = useUrgeStore()
    await store.loadFromCloud()

    for (const value of ['a', 'b', 'c', 'd', 'e', 'f']) {
      await store.rememberDumpInput(value)
    }
    await store.rememberDumpInput('   ')

    expect(store.recentDumpInputs).toEqual(['f', 'e', 'd', 'c', 'b'])

    await store.rememberDumpInput('d')
    expect(store.recentDumpInputs).toEqual(['d', 'f', 'e', 'c', 'b'])
    expect(db.rows('user_preferences')[0].recent_dump_inputs).toEqual(['d', 'f', 'e', 'c', 'b'])
  })
})

describe('clearAllData', () => {
  it('清空云端业务数据并重新加载（倾诉选项仍为内置固定列表）', async () => {
    db.seed('tasks', [taskRow({ id: 't1' })])
    db.seed('urge_logs', [{ id: 'l1', owner_id: 'user-1', occurred_at: 1 }])
    db.seed('check_in_records', [
      { id: 'c1', owner_id: 'user-1', task_id: 't1', checked_at: 1, date_key: todayKey() }
    ])
    const store = useUrgeStore()
    await store.loadFromCloud()
    await store.rememberDumpInput('压力大')
    await store.startIntervention('TIMER')

    await store.clearAllData()

    expect(store.tasks).toHaveLength(0)
    expect(store.urgeLogs).toHaveLength(0)
    expect(store.checkInRecords).toHaveLength(0)
    expect(store.recentDumpInputs).toEqual([])
    expect(store.dumpOptions).toEqual(DUMP_OPTIONS)
    expect(store.loaded).toBe(true)
    expect(store.isInIntervention).toBe(false)
    expect(db.rows('tasks')).toHaveLength(0)
    expect(db.rows('urge_logs')).toHaveLength(0)
    expect(db.rows('check_in_records')).toHaveLength(0)
    expect(db.rows('user_preferences')).toHaveLength(1)
    expect(db.rows('user_preferences')[0].recent_dump_inputs).toEqual([])
  })
})
