import { describe, expect, it } from 'vitest'
import type { CheckInRecord, Task, UrgeLog } from '@/types'
import { getTaskProgresses } from './streakCalculator'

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

describe('getTaskProgresses', () => {
  it('freezes an ended DONT_WANT streak at the end date instead of resetting to 0', () => {
    const task = makeTask({ id: 'quit', name: '戒烟', type: 'DONT_WANT' })
    const now = new Date(2026, 11, 15, 9)
    const logs = [urgeLog(task.id, day(12, 8, 10), 'resisted')]

    const [progress] = getTaskProgresses([task], logs, [], now)

    expect(progress.phase).toBe('ENDED')
    expect(progress.outcome).toBe('HELD')
    expect(progress.streakDays).toBe(8)
    expect(progress.targetDays).toBe(8)
  })

  it('keeps the last streak before an ended task relapse', () => {
    const task = makeTask({ id: 'quit', type: 'DONT_WANT' })
    const now = new Date(2026, 11, 15, 9)
    const logs = [urgeLog(task.id, day(12, 12, 10), 'relapsed')]

    const [progress] = getTaskProgresses([task], logs, [], now)

    expect(progress.outcome).toBe('RELAPSED')
    expect(progress.streakDays).toBe(2)
  })

  it('calculates completed DO_WANT progress and outcome', () => {
    const task = makeTask({ id: 'run', type: 'DO_WANT' })
    const now = new Date(2026, 11, 15, 9)
    const records = Array.from({ length: 8 }, (_, i) =>
      checkIn(task.id, day(12, 7 + i, 8))
    )

    const [progress] = getTaskProgresses([task], [], records, now)

    expect(progress.phase).toBe('ENDED')
    expect(progress.outcome).toBe('COMPLETED')
    expect(progress.streakDays).toBe(8)
    expect(progress.targetDays).toBe(8)
  })

  it('orders active and upcoming tasks before ended tasks', () => {
    const now = new Date(2026, 11, 10, 12)
    const active = makeTask({ id: 'active', startDate: day(12, 7), endDate: day(12, 20) })
    const upcoming = makeTask({ id: 'upcoming', startDate: day(12, 12), endDate: day(12, 20) })
    const ended = makeTask({ id: 'ended', startDate: day(11, 1), endDate: day(11, 10) })

    const progresses = getTaskProgresses([ended, upcoming, active], [], [], now)

    expect(progresses.map((p) => p.taskId)).toEqual(['active', 'upcoming', 'ended'])
    expect(progresses.map((p) => p.phase)).toEqual(['ACTIVE', 'UPCOMING', 'ENDED'])
  })
})
