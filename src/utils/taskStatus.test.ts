import { describe, expect, it } from 'vitest'
import type { CheckInRecord, Task, UrgeLog } from '@/types'
import {
  getTaskCompletedDays,
  getTaskOutcome,
  getTaskPhase,
  getComfortKicker,
  getComfortLine,
  getTaskPlanDays,
  getTaskTargetDays,
  isComfortOutcome,
  isMilestoneOutcome
} from './taskStatus'

const day = (month: number, date: number, hour = 0, minute = 0) =>
  new Date(2026, month - 1, date, hour, minute).getTime()

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  id: 'task-1',
  name: '测试任务',
  type: 'DONT_WANT',
  isEnabled: true,
  startDate: day(12, 7),
  endDate: day(12, 14),
  periodType: 'DAILY',
  ...overrides
})

const checkIn = (taskId: string, timestamp: number, isCompleted = true): CheckInRecord => ({
  id: `check-${taskId}-${timestamp}-${Math.random()}`,
  taskId,
  timestamp,
  isCompleted,
  dateKey: ''
})

const urgeLog = (
  taskId: string,
  timestamp: number,
  outcome: UrgeLog['outcome'],
  isCompleted = true
): UrgeLog => ({
  id: `urge-${taskId}-${timestamp}-${Math.random()}`,
  timestamp,
  assignedIntervention: null,
  isCompleted,
  outcome,
  taskId
})

describe('task status helpers', () => {
  it('counts both start and end dates as task days', () => {
    expect(getTaskPlanDays(makeTask())).toBe(8)
    expect(
      getTaskPlanDays(makeTask({ startDate: day(12, 7), endDate: day(12, 7) }))
    ).toBe(1)
  })

  it('treats the whole end date as active and ends the next day', () => {
    const task = makeTask()
    expect(getTaskPhase(task, day(12, 6, 23, 59))).toBe('UPCOMING')
    expect(getTaskPhase(task, day(12, 7, 0, 0))).toBe('ACTIVE')
    expect(getTaskPhase(task, day(12, 14, 23, 59))).toBe('ACTIVE')
    expect(getTaskPhase(task, day(12, 15, 0, 0))).toBe('ENDED')
  })

  it('has no result while the task is still active', () => {
    const task = makeTask({ type: 'DO_WANT' })
    expect(getTaskOutcome(task, [], [], day(12, 14, 12))).toBeNull()
  })

  it('counts unique completed check-in days inside the task range', () => {
    const task = makeTask({ type: 'DO_WANT' })
    const records = [
      checkIn(task.id, day(12, 7, 8)),
      checkIn(task.id, day(12, 7, 21)), // 同一天重复打卡只算一天
      checkIn(task.id, day(12, 8, 9)),
      checkIn(task.id, day(12, 9, 9), false), // 失败记录不算
      checkIn(task.id, day(12, 6, 9)), // 周期外不算
      checkIn(task.id, day(12, 15, 9)) // 周期外不算
    ]

    expect(getTaskCompletedDays(task, records)).toBe(2)
  })

  it('decides DO_WANT completion by target days', () => {
    const task = makeTask({ type: 'DO_WANT', targetCompletion: 3 })
    expect(getTaskTargetDays(task)).toBe(3)

    const enough = [day(12, 7), day(12, 8), day(12, 9)].map((ts) =>
      checkIn(task.id, ts + 8 * 3600 * 1000)
    )
    const notEnough = enough.slice(0, 2)

    expect(getTaskOutcome(task, [], enough, day(12, 15, 9))).toBe('COMPLETED')
    expect(getTaskOutcome(task, [], notEnough, day(12, 15, 9))).toBe('FAILED')
  })

  it('recognizes positive milestone outcomes', () => {
    expect(isMilestoneOutcome('COMPLETED')).toBe(true)
    expect(isMilestoneOutcome('HELD')).toBe(true)
    expect(isMilestoneOutcome('FAILED')).toBe(false)
    expect(isMilestoneOutcome('RELAPSED')).toBe(false)
    expect(isMilestoneOutcome(null)).toBe(false)
  })

  it('recognizes caring outcomes and their copy', () => {
    expect(isComfortOutcome('FAILED')).toBe(true)
    expect(isComfortOutcome('RELAPSED')).toBe(true)
    expect(isComfortOutcome('COMPLETED')).toBe(false)
    expect(isComfortOutcome(null)).toBe(false)
    expect(getComfortKicker('RELAPSED')).toBe('这轮先停一停')
    expect(getComfortKicker('FAILED')).toBe('这次先到这里')
    expect(getComfortLine('FAILED')).toContain('算数')
    expect(getComfortLine('RELAPSED')).toContain('不代表前功尽弃')
  })

  it('decides DONT_WANT outcome by relapses inside the task period', () => {
    const task = makeTask({ type: 'DONT_WANT' })
    const now = day(12, 15, 9)

    expect(
      getTaskOutcome(task, [urgeLog(task.id, day(12, 8, 10), 'resisted')], [], now)
    ).toBe('HELD')

    expect(
      getTaskOutcome(task, [urgeLog(task.id, day(12, 8, 10), 'resisted'), urgeLog(task.id, day(12, 9, 10), 'relapsed')], [], now)
    ).toBe('RELAPSED')

    // 周期外的复发不算到这次任务里
    expect(
      getTaskOutcome(task, [urgeLog(task.id, day(12, 15, 10), 'relapsed')], [], now)
    ).toBe('HELD')
  })
})
