import { describe, expect, it } from 'vitest'
import type { Item, Project } from '@/types'
import { DAY_MS } from '@/utils/scheduleGroups'
import { buildProjectIndex, getStalledOverDays } from '@/utils/projectIndex'

const NOW = new Date(2026, 11, 22, 15, 0, 0).getTime()

let seq = 0
const project = (overrides: Partial<Project> = {}): Project => ({
  id: `p${++seq}`,
  title: '项目',
  outcome: '完成的样子',
  stalledSince: NOW - 2 * DAY_MS,
  createdAt: NOW - 10 * DAY_MS,
  completedAt: null,
  archived: false,
  ...overrides
})

const item = (overrides: Partial<Item> = {}): Item => ({
  id: `i${++seq}`,
  content: '动作',
  status: 'actionable',
  projectId: null,
  scheduledAt: NOW + 3600_000,
  isHardTime: false,
  waitingFor: null,
  followUpAt: null,
  createdAt: NOW - DAY_MS,
  completedAt: null,
  ...overrides
})

describe('buildProjectIndex：项目索引', () => {
  it('停滞项目置顶，停得最久的在最上；stalledDays 向下取整', () => {
    const longStalled = project({ id: 'p-long', stalledSince: NOW - 8 * DAY_MS - 5 })
    const recentStalled = project({ id: 'p-recent', stalledSince: NOW - DAY_MS })
    const next = item({ id: 'i-active', projectId: 'p-active', status: 'actionable' })
    const active = project({ id: 'p-active', stalledSince: null })

    const index = buildProjectIndex([active, recentStalled, longStalled], [next], NOW)

    expect(index.stalled.map((e) => e.project.id)).toEqual(['p-long', 'p-recent'])
    expect(index.stalled.map((e) => e.stalledDays)).toEqual([8, 1])
    expect(index.stalled.every((e) => e.isStalled && e.nextItem === null)).toBe(true)
    expect(index.active.map((e) => e.project.id)).toEqual(['p-active'])
    expect(index.active[0].nextItem?.id).toBe('i-active')
    expect(index.active[0].openCount).toBe(1)
    expect(index.archived).toHaveLength(0)
  })

  it('活跃项目按最早一条下一步的时间升序（委派按 followUpAt）', () => {
    const soon = item({ id: 'i-soon', projectId: 'p-soon', scheduledAt: NOW + 1000 })
    const later = item({ id: 'i-later', projectId: 'p-later', scheduledAt: NOW + 9000 })
    const waiting = item({
      id: 'i-wait',
      projectId: 'p-wait',
      status: 'waiting',
      waitingFor: '张三',
      scheduledAt: null,
      followUpAt: NOW + 5000
    })
    const pLater = project({ id: 'p-later', stalledSince: null })
    const pWaiting = project({ id: 'p-wait', stalledSince: null })
    const pSoon = project({ id: 'p-soon', stalledSince: null })

    const index = buildProjectIndex([pLater, pWaiting, pSoon], [later, waiting, soon], NOW)
    expect(index.active.map((e) => e.project.id)).toEqual(['p-soon', 'p-wait', 'p-later'])
  })

  it('委派的下一步（waiting）不算停滞', () => {
    const waiting = item({
      id: 'i-wait',
      projectId: 'p-wait',
      status: 'waiting',
      waitingFor: '张三',
      scheduledAt: null,
      followUpAt: NOW + 1000
    })
    const p = project({ id: 'p-wait', stalledSince: NOW - 5 * DAY_MS })

    const index = buildProjectIndex([p], [waiting], NOW)
    expect(index.stalled).toHaveLength(0)
    expect(index.active.map((e) => e.project.id)).toEqual(['p-wait'])
    expect(index.active[0].nextItem?.status).toBe('waiting')
  })

  it('项目下所有下一步都已完成时视为停滞，使用 stalledSince 或创建时间', () => {
    const done = item({
      id: 'i-done',
      projectId: 'p-a',
      status: 'done',
      completedAt: NOW - DAY_MS
    })
    const pWithSince = project({
      id: 'p-a',
      stalledSince: NOW - 3 * DAY_MS
    })
    const pWithoutSince = project({
      id: 'p-b',
      stalledSince: null,
      createdAt: NOW - 5 * DAY_MS
    })

    const index = buildProjectIndex([pWithSince, pWithoutSince], [done], NOW)
    expect(index.stalled.map((e) => e.project.id)).toEqual(['p-b', 'p-a'])
    expect(index.stalled.map((e) => e.stalledDays)).toEqual([5, 3])
  })

  it('一个项目有多条下一步时，取最早一条为 nextItem，并统计 openCount', () => {
    const p = project({ id: 'p-multi', stalledSince: null })
    const items = [
      item({ id: 'i-b', projectId: 'p-multi', scheduledAt: NOW + 8000 }),
      item({ id: 'i-a', projectId: 'p-multi', scheduledAt: NOW + 2000 }),
      item({ id: 'i-c', projectId: 'p-multi', scheduledAt: NOW + 5000 }),
      item({ id: 'i-done', projectId: 'p-multi', status: 'done', scheduledAt: NOW + 1000 })
    ]

    const index = buildProjectIndex([p], items, NOW)
    expect(index.stalled).toHaveLength(0)
    expect(index.active).toHaveLength(1)
    expect(index.active[0]).toMatchObject({ nextItem: { id: 'i-a' }, openCount: 3 })
  })

  it('已归档项目单独列出，不计入停滞与活跃；按完成时间倒序', () => {
    const oldDone = project({ id: 'p-old', archived: true, completedAt: NOW - 5 * DAY_MS })
    const newDone = project({ id: 'p-new', archived: true, completedAt: NOW - DAY_MS })
    const p = project({ id: 'p-live', stalledSince: null })
    const next = item({ id: 'i-live', projectId: 'p-live' })

    const index = buildProjectIndex([oldDone, p, newDone], [next], NOW)
    expect(index.archived.map((x) => x.id)).toEqual(['p-new', 'p-old'])
    expect(index.active.map((e) => e.project.id)).toEqual(['p-live'])
    expect(index.stalled).toHaveLength(0)
  })
})

describe('getStalledOverDays：停滞超过 7 天提醒', () => {
  it('只挑出停滞严格超过 7 天的项目', () => {
    const over = project({ id: 'p-over', stalledSince: NOW - 7 * DAY_MS - 1 })
    const exactly = project({ id: 'p-exact', stalledSince: NOW - 7 * DAY_MS })
    const within = project({ id: 'p-within', stalledSince: NOW - 2 * DAY_MS })
    const archived = project({
      id: 'p-archived',
      stalledSince: NOW - 30 * DAY_MS,
      archived: true,
      completedAt: NOW
    })

    const result = getStalledOverDays([over, exactly, within, archived], [], NOW, 7)
    expect(result.map((e) => e.project.id)).toEqual(['p-over'])
  })
})
