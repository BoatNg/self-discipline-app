import { describe, expect, it } from 'vitest'
import { buildMonthRecords, getDayRatio, type RecordSource } from '@/utils/dayRecords'
import type { Item, Task } from '@/types'

const now = new Date(2026, 11, 22, 15)
const at = (day: number, hour = 0) => new Date(2026, 11, day, hour).getTime()

const task = (patch: Partial<Task>): Task => ({
  id: 't1',
  name: '读书',
  type: 'DO_WANT',
  isEnabled: true,
  startDate: at(20),
  endDate: at(31),
  periodType: 'DAILY',
  ...patch
})

const item = (patch: Partial<Item>): Item => ({
  id: 'i1',
  content: '交报告',
  status: 'actionable',
  projectId: null,
  scheduledAt: null,
  isHardTime: false,
  waitingFor: null,
  followUpAt: null,
  createdAt: at(1),
  completedAt: null,
  ...patch
})

const build = (source: Partial<RecordSource>, month = now) =>
  buildMonthRecords(
    month,
    { tasks: [], urgeLogs: [], checkInRecords: [], items: [], ...source },
    now
  )

describe('buildMonthRecords', () => {
  it('覆盖整月，并标出今天', () => {
    const days = build({})
    expect(days).toHaveLength(31)
    expect(days.filter((d) => d.isToday).map((d) => d.dateKey)).toEqual(['2026-12-22'])
    expect(build({}, new Date(2027, 1, 1))).toHaveLength(28)
  })

  it('任务与事项合并：任务在前，事项按时刻排序', () => {
    const day = build({
      tasks: [task({})],
      items: [
        item({ id: 'late', content: '晚', scheduledAt: at(22, 20) }),
        item({ id: 'early', content: '早', scheduledAt: at(22, 9) })
      ]
    })[21]
    expect(day.entries.map((e) => e.title)).toEqual(['读书', '早', '晚'])
  })

  it('任务状态：打卡为完成，过去没打卡为未完成，今天没打卡为待完成', () => {
    const days = build({
      tasks: [task({})],
      checkInRecords: [
        { id: 'c1', taskId: 't1', timestamp: at(20, 8), isCompleted: true, dateKey: '2026-12-20' }
      ]
    })
    expect([19, 20, 21].map((i) => days[i].entries[0].state)).toEqual(['done', 'missed', 'open'])
    expect(days[18].entries).toHaveLength(0)
  })

  it('克类任务：今天无记录为待完成，过去无记录才算完成，今天复发算未完成', () => {
    const dontWant = task({ id: 'd1', type: 'DONT_WANT', startDate: at(20), endDate: at(31) })
    const noLogs = build({ tasks: [dontWant] })
    expect([19, 20, 21, 22].map((i) => noLogs[i].entries[0].state)).toEqual([
      'done',
      'done',
      'open',
      'open'
    ])

    const relapsed = build({
      tasks: [dontWant],
      urgeLogs: [
        {
          id: 'u1',
          timestamp: at(22, 10),
          taskId: 'd1',
          assignedIntervention: 'BREATHE',
          isCompleted: true,
          outcome: 'relapsed'
        }
      ]
    })
    expect(relapsed[21].entries[0].state).toBe('missed')

    const resisted = build({
      tasks: [dontWant],
      urgeLogs: [
        {
          id: 'u2',
          timestamp: at(22, 11),
          taskId: 'd1',
          assignedIntervention: 'BREATHE',
          isCompleted: true,
          outcome: 'resisted'
        }
      ]
    })
    expect(resisted[21].entries[0].state).toBe('done')
  })

  it('停用的任务不计入记录', () => {
    const days = build({ tasks: [task({}), task({ id: 't2', name: '早睡', isEnabled: false })] })
    expect(days[21].entries.map((e) => e.title)).toEqual(['读书'])
  })

  it('事项归日：完成看完成时间，委派看跟进时间，过期未做算未完成', () => {
    const days = build({
      items: [
        item({ id: 'a', status: 'done', scheduledAt: at(10), completedAt: at(12, 9) }),
        item({ id: 'b', status: 'waiting', followUpAt: at(25, 9) }),
        item({ id: 'c', scheduledAt: at(21, 23) }),
        item({ id: 'd', status: 'inbox' }),
        item({ id: 'e', status: 'dropped', scheduledAt: at(21) })
      ]
    })
    const found = days.flatMap((d) => d.entries.map((e) => [d.date.getDate(), e.id, e.state]))
    expect(found).toEqual([
      [12, 'a', 'done'],
      [21, 'c', 'missed'],
      [25, 'b', 'open']
    ])
  })

  it('统计当天冲动与完成比例', () => {
    const days = build({
      items: [
        item({ id: 'a', status: 'done', completedAt: at(12, 9) }),
        item({ id: 'b', scheduledAt: at(12, 10) })
      ],
      urgeLogs: (['resisted', 'relapsed'] as const).map((outcome, i) => ({
        id: `u${i}`,
        timestamp: at(12, 10 + i),
        assignedIntervention: null,
        isCompleted: true,
        outcome
      }))
    })
    expect(days[11]).toMatchObject({ urgeCount: 2, resistedCount: 1 })
    expect(getDayRatio(days[11])).toBe(0.5)
    expect(getDayRatio(days[12])).toBeNull()
  })
})
