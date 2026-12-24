import { beforeEach, describe, expect, it, vi } from 'vitest'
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

import {
  clearUserCloudData,
  deleteCheckInRow,
  deleteItemRow,
  deleteProjectRow,
  deleteTaskCascade,
  deleteUrgeLogRow,
  fetchItemCloudData,
  fetchUserCloudData,
  insertCheckInRecord,
  insertItem,
  insertProject,
  insertTask,
  insertUrgeLog,
  saveRecentDumpInputs,
  updateItemRow,
  updateProjectRow,
  updateTaskRow,
  updateUrgeLogRow
} from '@/services/cloudData'
import type { Item, Project, Task, UrgeLog } from '@/types'
import { pendingWrites } from '@/utils/netActivity'

let db: FakeDb

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  id: 't1',
  name: '不刷短视频',
  type: 'DONT_WANT',
  isEnabled: true,
  startDate: 1000,
  endDate: 2000,
  periodType: 'DAILY',
  ...overrides
})

const makeUrgeLog = (overrides: Partial<UrgeLog> = {}): UrgeLog => ({
  id: 'l1',
  timestamp: 5000,
  assignedIntervention: 'TIMER',
  isCompleted: false,
  outcome: null,
  ...overrides
})

beforeEach(() => {
  db = createFakeDb()
  h.db = db
  h.auth = createFakeAuth()
})

describe('fetchUserCloudData', () => {
  it('首次使用：初始化偏好记录（仅最近输入），不读写 dump_options 表', async () => {
    const data = await fetchUserCloudData()

    expect(data).toEqual({
      tasks: [],
      urgeLogs: [],
      checkInRecords: [],
      recentDumpInputs: []
    })

    const prefs = db.rows('user_preferences')
    expect(prefs).toHaveLength(1)
    expect(prefs[0]).toMatchObject({ owner_id: 'user-1', recent_dump_inputs: [] })
    expect(db.calls.some((c) => c.table === 'dump_options')).toBe(false)
  })

  it('已有数据：snake_case 行正确映射为业务对象，且不重复插入偏好', async () => {
    db.seed('tasks', {
      id: 't1',
      owner_id: 'user-1',
      name: '不刷短视频',
      type: 'DONT_WANT',
      is_enabled: true,
      start_date: 1000,
      end_date: 2000,
      period_type: 'DAILY',
      custom_days: null,
      target_completion: 10
    })
    db.seed('urge_logs', {
      id: 'l1',
      owner_id: 'user-1',
      occurred_at: 5000,
      assigned_intervention: 'DUMP',
      is_completed: true,
      outcome: 'resisted',
      trigger_reason: '压力大',
      cognitive_tag: '心里有点空',
      emotion_tag: '焦虑',
      emotion_intensity: 'high',
      task_id: 't1'
    })
    db.seed('check_in_records', {
      id: 'c1',
      owner_id: 'user-1',
      task_id: 't1',
      checked_at: 6000,
      is_completed: true,
      date_key: '2026-12-22'
    })
    db.seed('user_preferences', {
      owner_id: 'user-1',
      recent_dump_inputs: ['压力大', 123]
    })

    const data = await fetchUserCloudData()

    expect(data.tasks[0]).toEqual({
      id: 't1',
      name: '不刷短视频',
      type: 'DONT_WANT',
      isEnabled: true,
      startDate: 1000,
      endDate: 2000,
      periodType: 'DAILY',
      customDays: undefined,
      targetCompletion: 10
    })
    expect(data.urgeLogs[0]).toEqual({
      id: 'l1',
      timestamp: 5000,
      assignedIntervention: 'DUMP',
      isCompleted: true,
      outcome: 'resisted',
      triggerReason: '压力大',
      cognitiveTag: '心里有点空',
      emotionTag: '焦虑',
      emotionIntensity: 'high',
      taskId: 't1'
    })
    expect(data.checkInRecords[0]).toEqual({
      id: 'c1',
      taskId: 't1',
      timestamp: 6000,
      isCompleted: true,
      dateKey: '2026-12-22'
    })
    expect(data.recentDumpInputs).toEqual(['压力大'])
    expect(db.rows('user_preferences')).toHaveLength(1)
  })

  it('查询失败时抛出中文友好提示', async () => {
    db.tableErrors.tasks = { code: '42501', message: 'permission denied' }
    await expect(fetchUserCloudData()).rejects.toThrow('没有权限操作这条云端数据')

    db.tableErrors.tasks = { code: '42P01', message: 'relation does not exist' }
    await expect(fetchUserCloudData()).rejects.toThrow('云端数据表不存在，请联系开发者处理')
  })
})

describe('tasks 数据访问', () => {
  it('insertTask 只发送业务字段（不含 owner_id）并映射到列名', async () => {
    await insertTask(makeTask({ customDays: 5, targetCompletion: 20 }))

    const call = db.calls.find((c) => c.table === 'tasks' && c.op === 'insert')
    expect(call?.payload).toEqual({
      id: 't1',
      name: '不刷短视频',
      type: 'DONT_WANT',
      is_enabled: true,
      start_date: 1000,
      end_date: 2000,
      period_type: 'DAILY',
      custom_days: 5,
      target_completion: 20
    })
    expect(call?.payload).not.toHaveProperty('owner_id')
    expect(db.rows('tasks')[0]).toMatchObject({ owner_id: 'user-1', id: 't1' })
  })

  it('updateTaskRow 更新存在的任务；空补丁不发请求', async () => {
    db.seed('tasks', { id: 't1', owner_id: 'user-1', name: '旧名', is_enabled: true })

    await updateTaskRow('t1', { isEnabled: false })
    expect(db.rows('tasks')[0].is_enabled).toBe(false)

    const before = db.calls.length
    await updateTaskRow('t1', {})
    expect(db.calls.length).toBe(before)
  })

  it('updateTaskRow 被 RLS 过滤（空数组）时抛出不存在或无权限', async () => {
    db.seed('tasks', { id: 't2', owner_id: 'other-user', name: '别人的任务', is_enabled: true })

    await expect(updateTaskRow('t2', { isEnabled: false })).rejects.toThrow(
      '任务不存在或无权修改，请刷新后重试'
    )
    expect(db.rows('tasks')[0].is_enabled).toBe(true)
  })

  it('deleteTaskCascade 一并删除关联的冲动记录与打卡记录', async () => {
    db.seed('tasks', [
      { id: 't1', owner_id: 'user-1', name: 'A' },
      { id: 't2', owner_id: 'user-1', name: 'B' }
    ])
    db.seed('urge_logs', [
      { id: 'l1', owner_id: 'user-1', task_id: 't1' },
      { id: 'l2', owner_id: 'user-1', task_id: 't2' }
    ])
    db.seed('check_in_records', [
      { id: 'c1', owner_id: 'user-1', task_id: 't1' },
      { id: 'c2', owner_id: 'user-1', task_id: 't2' }
    ])

    await deleteTaskCascade('t1')

    expect(db.rows('tasks').map((r) => r.id)).toEqual(['t2'])
    expect(db.rows('urge_logs').map((r) => r.id)).toEqual(['l2'])
    expect(db.rows('check_in_records').map((r) => r.id)).toEqual(['c2'])
  })
})

describe('urge_logs 数据访问', () => {
  it('insertUrgeLog 写入并映射字段', async () => {
    await insertUrgeLog(makeUrgeLog({ taskId: 't1', triggerReason: '压力大' }))

    expect(db.rows('urge_logs')[0]).toMatchObject({
      id: 'l1',
      owner_id: 'user-1',
      occurred_at: 5000,
      assigned_intervention: 'TIMER',
      is_completed: false,
      outcome: null,
      trigger_reason: '压力大',
      task_id: 't1'
    })
  })

  it('updateUrgeLogRow 支持把 taskId 清空为 null 并刷新 updated_at', async () => {
    db.seed('urge_logs', { id: 'l1', owner_id: 'user-1', task_id: 't1', updated_at: null })

    await updateUrgeLogRow('l1', { outcome: 'resisted', taskId: null, isCompleted: true })

    const row = db.rows('urge_logs')[0]
    expect(row).toMatchObject({ outcome: 'resisted', task_id: null, is_completed: true })
    expect(typeof row.updated_at).toBe('string')
  })

  it('updateUrgeLogRow 无法修改他人记录', async () => {
    db.seed('urge_logs', { id: 'l2', owner_id: 'other-user', outcome: null })
    await expect(updateUrgeLogRow('l2', { outcome: 'resisted' })).rejects.toThrow(
      '冲动记录不存在或无权修改，请刷新后重试'
    )
  })

  it('deleteUrgeLogRow 只删除当前用户的记录', async () => {
    db.seed('urge_logs', [
      { id: 'l1', owner_id: 'user-1' },
      { id: 'l2', owner_id: 'other-user' }
    ])

    await deleteUrgeLogRow('l1')
    await deleteUrgeLogRow('l2')

    expect(db.rows('urge_logs').map((r) => r.id)).toEqual(['l2'])
  })
})

describe('check_in_records 数据访问', () => {
  it('insertCheckInRecord / deleteCheckInRow', async () => {
    await insertCheckInRecord({
      id: 'c1',
      taskId: 't1',
      timestamp: 6000,
      isCompleted: true,
      dateKey: '2026-12-22'
    })

    expect(db.rows('check_in_records')[0]).toMatchObject({
      id: 'c1',
      owner_id: 'user-1',
      task_id: 't1',
      checked_at: 6000,
      is_completed: true,
      date_key: '2026-12-22'
    })

    await deleteCheckInRow('c1')
    expect(db.rows('check_in_records')).toHaveLength(0)
  })
})

describe('user_preferences 与清空数据', () => {
  it('saveRecentDumpInputs 首次写入并在之后更新同一行（不再带 dump_options_initialized）', async () => {
    await saveRecentDumpInputs(['压力大'])
    await saveRecentDumpInputs(['压力大', '睡前'])

    const prefs = db.rows('user_preferences')
    expect(prefs).toHaveLength(1)
    expect(prefs[0]).toMatchObject({
      owner_id: 'user-1',
      recent_dump_inputs: ['压力大', '睡前']
    })
    expect(prefs[0]).not.toHaveProperty('dump_options_initialized')

    const upsertCall = db.calls.find((c) => c.table === 'user_preferences' && c.op === 'upsert')
    expect(upsertCall?.payload).not.toHaveProperty('dump_options_initialized')
  })

  it('clearUserCloudData 清空当前用户 6 张表数据，保留其他用户数据', async () => {
    for (const table of ['tasks', 'urge_logs', 'check_in_records', 'projects', 'items']) {
      db.seed(table, [
        { id: 'mine', owner_id: 'user-1' },
        { id: 'other', owner_id: 'other-user' }
      ])
    }
    db.seed('user_preferences', [
      { owner_id: 'user-1', recent_dump_inputs: ['x'] },
      { owner_id: 'other-user', recent_dump_inputs: ['y'] }
    ])

    await clearUserCloudData()

    for (const table of [
      'tasks',
      'urge_logs',
      'check_in_records',
      'user_preferences',
      'projects',
      'items'
    ]) {
      const remaining = db.rows(table)
      expect(remaining).toHaveLength(1)
      expect(remaining[0].owner_id).toBe('other-user')
    }
    expect(db.calls.some((c) => c.table === 'dump_options')).toBe(false)
  })
})

describe('projects / items 数据访问（事项管理域）', () => {
  const makeProject = (overrides: Partial<Project> = {}): Project => ({
    id: 'p1',
    title: '换房',
    outcome: '拿到房产证',
    stalledSince: null,
    createdAt: 1000,
    completedAt: null,
    archived: false,
    ...overrides
  })

  const makeItem = (overrides: Partial<Item> = {}): Item => ({
    id: 'i1',
    content: '约中介看房',
    status: 'actionable',
    projectId: 'p1',
    scheduledAt: 2000,
    isHardTime: true,
    waitingFor: null,
    followUpAt: null,
    createdAt: 1500,
    completedAt: null,
    ...overrides
  })

  it('fetchItemCloudData 映射两张表的行，空表返回空数组', async () => {
    expect(await fetchItemCloudData()).toEqual({ projects: [], items: [] })

    db.seed('projects', {
      id: 'p1',
      owner_id: 'user-1',
      title: '换房',
      outcome: '拿到房产证',
      stalled_since: null,
      created_at: 1000,
      completed_at: null,
      archived: false
    })
    db.seed('items', {
      id: 'i1',
      owner_id: 'user-1',
      content: '约中介看房',
      status: 'waiting',
      project_id: 'p1',
      scheduled_at: null,
      is_hard_time: false,
      waiting_for: '张三',
      follow_up_at: 3000,
      created_at: 1500,
      completed_at: null
    })
    db.seed('projects', {
      id: 'p-other',
      owner_id: 'other-user',
      title: '别人',
      outcome: 'x',
      stalled_since: null,
      created_at: 1000,
      completed_at: null,
      archived: false
    })

    const data = await fetchItemCloudData()
    expect(data.projects).toEqual([
      {
        id: 'p1',
        title: '换房',
        outcome: '拿到房产证',
        stalledSince: null,
        createdAt: 1000,
        completedAt: null,
        archived: false,
        endedReason: null
      }
    ])
    expect(data.items[0]).toEqual({
      id: 'i1',
      content: '约中介看房',
      status: 'waiting',
      projectId: 'p1',
      scheduledAt: null,
      isHardTime: false,
      waitingFor: '张三',
      followUpAt: 3000,
      createdAt: 1500,
      completedAt: null
    })
  })

  it('fetchItemCloudData 查询失败给出中文友好提示', async () => {
    db.tableErrors.projects = { code: '42P01', message: 'relation does not exist' }
    await expect(fetchItemCloudData()).rejects.toThrow('云端数据表不存在，请联系开发者处理')

    delete db.tableErrors.projects
    db.tableErrors.items = { code: '42501', message: 'permission denied' }
    await expect(fetchItemCloudData()).rejects.toThrow('没有权限操作这条云端数据')
  })

  it('insertProject / insertItem 不发送 owner_id，字段映射为 snake_case', async () => {
    await insertProject(makeProject())
    await insertItem(makeItem())

    const projectCall = db.calls.find((c) => c.table === 'projects' && c.op === 'insert')
    expect(projectCall?.payload).toEqual({
      id: 'p1',
      title: '换房',
      outcome: '拿到房产证',
      stalled_since: null,
      created_at: 1000,
      completed_at: null,
      archived: false
    })
    expect(projectCall?.payload).not.toHaveProperty('owner_id')

    const itemCall = db.calls.find((c) => c.table === 'items' && c.op === 'insert')
    expect(itemCall?.payload).toEqual({
      id: 'i1',
      content: '约中介看房',
      status: 'actionable',
      project_id: 'p1',
      scheduled_at: 2000,
      is_hard_time: true,
      waiting_for: null,
      follow_up_at: null,
      created_at: 1500,
      completed_at: null
    })
    expect(itemCall?.payload).not.toHaveProperty('owner_id')

    expect(db.rows('projects')[0]).toMatchObject({ owner_id: 'user-1' })
    expect(db.rows('items')[0]).toMatchObject({ owner_id: 'user-1', is_hard_time: true })
  })

  it('updateProjectRow / updateItemRow 支持置空字段；空补丁不发请求', async () => {
    db.seed('projects', {
      id: 'p1',
      owner_id: 'user-1',
      title: '换房',
      outcome: '拿证',
      stalled_since: 100,
      archived: false
    })
    db.seed('items', {
      id: 'i1',
      owner_id: 'user-1',
      content: '看房',
      status: 'actionable',
      project_id: 'p1',
      scheduled_at: 2000,
      is_hard_time: false,
      waiting_for: null,
      follow_up_at: null
    })

    await updateProjectRow('p1', {
      stalledSince: 500,
      archived: true,
      completedAt: 600
    })
    expect(db.rows('projects')[0]).toMatchObject({
      stalled_since: 500,
      archived: true,
      completed_at: 600
    })

    await updateItemRow('i1', {
      status: 'waiting',
      projectId: null,
      scheduledAt: null,
      isHardTime: false,
      waitingFor: '张三',
      followUpAt: 9000,
      completedAt: 8000
    })
    expect(db.rows('items')[0]).toMatchObject({
      status: 'waiting',
      project_id: null,
      scheduled_at: null,
      waiting_for: '张三',
      follow_up_at: 9000,
      completed_at: 8000
    })

    const before = db.calls.length
    await updateProjectRow('p1', {})
    await updateItemRow('i1', {})
    expect(db.calls.length).toBe(before)
  })

  it('updateProjectRow / updateItemRow 被 RLS 过滤（空数组）时抛出不存在或无权限', async () => {
    db.seed('projects', { id: 'p2', owner_id: 'other-user', title: '别人的' })
    db.seed('items', { id: 'i2', owner_id: 'other-user', content: '别人的' })

    await expect(updateProjectRow('p2', { title: '改' })).rejects.toThrow(
      '项目不存在或无权修改，请刷新后重试'
    )
    await expect(updateItemRow('i2', { content: '改' })).rejects.toThrow(
      '事项不存在或无权修改，请刷新后重试'
    )
    expect(db.rows('projects')[0].title).toBe('别人的')
    expect(db.rows('items')[0].content).toBe('别人的')
  })

  it('deleteProjectRow / deleteItemRow 只删除当前用户的记录', async () => {
    db.seed('projects', [
      { id: 'p1', owner_id: 'user-1' },
      { id: 'p2', owner_id: 'other-user' }
    ])
    db.seed('items', [
      { id: 'i1', owner_id: 'user-1' },
      { id: 'i2', owner_id: 'other-user' }
    ])

    await deleteProjectRow('p1')
    await deleteItemRow('i1')

    expect(db.rows('projects').map((r) => r.id)).toEqual(['p2'])
    expect(db.rows('items').map((r) => r.id)).toEqual(['i2'])
  })
})

describe('慢网与回应丢失', () => {
  const item = (): Item => ({
    id: 'i1',
    content: '约中介看房',
    status: 'actionable',
    projectId: null,
    scheduledAt: 2000,
    isHardTime: false,
    waitingFor: null,
    followUpAt: null,
    createdAt: 1500,
    completedAt: null
  })
  const network = { kind: 'network', message: 'request failed before a response was received' }

  it('插入已经落库但回应丢了：回查到这行就算成功，不会让人重试出两条', async () => {
    db.nextLostResponse = true
    await expect(insertItem(item())).resolves.toBeUndefined()
    expect(db.rows('items')).toHaveLength(1)
    // 回查用的是按 id 的读
    expect(db.calls.at(-1)).toMatchObject({ table: 'items', op: 'select' })
  })

  it('插入真的没到服务器：照实报失败', async () => {
    db.nextError = network
    await expect(insertTask(makeTask())).rejects.toThrow('网络连接失败，请检查网络后重试')
    expect(db.rows('tasks')).toHaveLength(0)
  })

  it('非网络错误不回查，直接报错', async () => {
    db.nextError = { code: '42501', message: 'rls' }
    await expect(insertUrgeLog(makeUrgeLog())).rejects.toThrow('没有权限操作这条云端数据')
    expect(db.calls.filter((c) => c.op === 'select')).toHaveLength(0)
  })

  it('写请求进行中计入「保存中」，读请求不算', async () => {
    await insertItem(item())
    db.hold()
    const reading = fetchItemCloudData()
    const writing = updateItemRow('i1', { status: 'done' })
    await Promise.resolve()
    expect(pendingWrites.value).toBe(1)
    db.release()
    await Promise.all([reading, writing])
    expect(pendingWrites.value).toBe(0)
  })
})

describe('项目的结束方式（ended_reason）', () => {
  it('只有 dropped 映射为放弃；老表没有这一列时视为没有', async () => {
    const base = {
      owner_id: 'user-1',
      outcome: 'x',
      stalled_since: null,
      created_at: 1,
      completed_at: 2,
      archived: true
    }
    db.seed('projects', [
      { ...base, id: 'a', title: '放弃的', ended_reason: 'dropped' },
      { ...base, id: 'b', title: '完成的', ended_reason: null },
      { ...base, id: 'c', title: '老数据' }
    ])
    const { projects } = await fetchItemCloudData()
    expect(projects.map((p) => [p.id, p.endedReason])).toEqual([
      ['a', 'dropped'],
      ['b', null],
      ['c', null]
    ])
  })
})
