import type { CheckInRecord, Task, TaskOutcome, TaskPhase, UrgeLog } from '@/types'

const DAY_MS = 24 * 60 * 60 * 1000

const startOfDay = (timestamp: number): number => {
  const date = new Date(timestamp)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

const endOfDay = (timestamp: number): number => {
  const date = new Date(timestamp)
  date.setHours(23, 59, 59, 999)
  return date.getTime()
}

/**
 * 按自然日判断任务所处阶段。
 * 结束日当天仍然算进行中，过了结束日才算是已结束。
 */
export function getTaskPhase(task: Task, now: number = Date.now()): TaskPhase {
  const today = startOfDay(now)
  const start = startOfDay(task.startDate)
  const end = startOfDay(task.endDate)

  if (today < start) return 'UPCOMING'
  if (today > end) return 'ENDED'
  return 'ACTIVE'
}

export function getTaskPhaseLabel(phase: TaskPhase): string {
  switch (phase) {
    case 'UPCOMING':
      return '未开始'
    case 'ACTIVE':
      return '进行中'
    case 'ENDED':
      return '已结束'
  }
}

/**
 * 任务计划天数：起止日期都算在内。
 * 例如 12-07 到 12-14 是 8 天。
 */
export function getTaskPlanDays(task: Task): number {
  const start = startOfDay(task.startDate)
  const end = startOfDay(task.endDate)
  if (end < start) return 1
  return Math.round((end - start) / DAY_MS) + 1
}

export function getTaskTargetDays(task: Task): number {
  return task.targetCompletion && task.targetCompletion > 0
    ? task.targetCompletion
    : getTaskPlanDays(task)
}

/**
 * 「修」任务在周期内完成打卡的天数（同一天多条记录只算一天）。
 */
export function getTaskCompletedDays(task: Task, checkInRecords: CheckInRecord[]): number {
  const from = startOfDay(task.startDate)
  const to = endOfDay(task.endDate)
  const days = new Set<number>()

  for (const record of checkInRecords) {
    if (record.taskId !== task.id || !record.isCompleted) continue
    if (record.timestamp < from || record.timestamp > to) continue
    days.add(startOfDay(record.timestamp))
  }

  return days.size
}

/**
 * 任务结束后的结果；尚未结束返回 null。
 * - 修：按目标打卡天数判断已完成 / 未完成
 * - 克：周期内出现过已完成的复吸记录 -> 有复发，否则 -> 已守住
 */
export function getTaskOutcome(
  task: Task,
  urgeLogs: UrgeLog[],
  checkInRecords: CheckInRecord[],
  now: number = Date.now()
): TaskOutcome | null {
  if (getTaskPhase(task, now) !== 'ENDED') return null

  if (task.type === 'DO_WANT') {
    const completed = getTaskCompletedDays(task, checkInRecords)
    return completed >= getTaskTargetDays(task) ? 'COMPLETED' : 'FAILED'
  }

  const from = startOfDay(task.startDate)
  const to = endOfDay(task.endDate)
  const hasRelapse = urgeLogs.some(
    (log) =>
      log.taskId === task.id &&
      log.isCompleted &&
      log.outcome === 'relapsed' &&
      log.timestamp >= from &&
      log.timestamp <= to
  )

  return hasRelapse ? 'RELAPSED' : 'HELD'
}

export function isMilestoneOutcome(outcome: TaskOutcome | null): boolean {
  return outcome === 'COMPLETED' || outcome === 'HELD'
}

export function isComfortOutcome(outcome: TaskOutcome | null): boolean {
  return outcome === 'FAILED' || outcome === 'RELAPSED'
}

export function getComfortKicker(outcome: TaskOutcome | null): string {
  return outcome === 'RELAPSED' ? '这轮先停一停' : '这次先到这里'
}

export function getComfortLine(outcome: TaskOutcome | null): string {
  return outcome === 'RELAPSED'
    ? '一次反复不代表前功尽弃，缓一缓，想继续时再出发。'
    : '没走完也没关系，走过的每一天都算数。'
}

export function getTaskOutcomeLabel(outcome: TaskOutcome | null): string {
  switch (outcome) {
    case 'COMPLETED':
      return '已完成'
    case 'FAILED':
      return '未完成'
    case 'HELD':
      return '已守住'
    case 'RELAPSED':
      return '有复发'
    default:
      return ''
  }
}
