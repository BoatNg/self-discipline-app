import { describe, expect, it } from 'vitest'
import type { CheckInRecord, Task, UrgeLog } from '@/types'
import { calculateTaskStreak } from './streakCalculator'

const day = (month: number, date: number, hour = 0) =>
  new Date(2026, month - 1, date, hour).getTime()

const makeTask = (overrides: Partial<Task>): Task => ({
  id: 'task',
  name: '测试任务',
  type: 'DO_WANT',
  isEnabled: true,
  startDate: day(12, 7),
  endDate: day(12, 14),
  periodType: 'DAILY',
  ...overrides
})

const checkIn = (taskId: string, timestamp: number): CheckInRecord => ({
  id: `check-${taskId}-${timestamp}`,
  taskId,
  timestamp,
  isCompleted: true,
  dateKey: ''
})

const urgeLog = (taskId: string, timestamp: number, outcome: UrgeLog['outcome']): UrgeLog => ({
  id: `urge-${taskId}-${timestamp}`,
  timestamp,
  assignedIntervention: null,
  isCompleted: true,
  outcome,
  taskId
})

describe('calculateTaskStreak', () => {
  it('「修」：从参考日往回数连续打卡，遇到没打卡的那天停下', () => {
    const task = makeTask({})
    const records = [day(12, 10), day(12, 11), day(12, 12)].map((ts) => checkIn('task', ts))

    expect(calculateTaskStreak(task, new Date(day(12, 12)), [], records)).toBe(3)
  })

  it('「修」：今天还没打卡不算中断，连续天数保留到昨天', () => {
    const task = makeTask({})
    const records = [day(12, 10), day(12, 11)].map((ts) => checkIn('task', ts))

    expect(calculateTaskStreak(task, new Date(day(12, 12)), [], records)).toBe(2)
  })

  it('「克」：过去没有复发就算守住，当天还没过完不先算进去', () => {
    const task = makeTask({ type: 'DONT_WANT' })

    // 12/7 到 12/11 共 5 天；参考日 12/12 当天记作待完成
    expect(calculateTaskStreak(task, new Date(day(12, 12)), [], [])).toBe(5)
  })

  it('「克」：复发当天中断，只数到它之后', () => {
    const task = makeTask({ type: 'DONT_WANT' })
    const logs = [
      urgeLog('task', day(12, 9, 20), 'relapsed'),
      urgeLog('task', day(12, 11, 9), 'resisted')
    ]

    // 12/10、12/11 守住；12/9 复发中断
    expect(calculateTaskStreak(task, new Date(day(12, 12)), logs, [])).toBe(2)
  })

  it('参考日不在任务周期内时为 0', () => {
    const task = makeTask({})

    expect(calculateTaskStreak(task, new Date(day(12, 5)), [], [])).toBe(0)
    expect(calculateTaskStreak(task, new Date(day(12, 20)), [], [])).toBe(0)
  })
})
