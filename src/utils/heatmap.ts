import type { Task, UrgeLog, CheckInRecord } from '@/types'
import { generateDateKey, calculateTaskDayStatus } from './streakCalculator'

export type HeatLevel = 0 | 1 | 2 | 3 | 4

export interface HeatmapDay {
  dateKey: string
  date: Date
  /** 未来日期不着色 */
  isFuture: boolean
  isToday: boolean
  successCount: number
  failureCount: number
  /** 当天处于有效期内的任务数 */
  activeCount: number
  level: HeatLevel
}

export interface HeatmapMonthLabel {
  weekIndex: number
  text: string
}

export interface HeatmapData {
  /** 每列一周（周日 → 周六） */
  weeks: HeatmapDay[][]
  monthLabels: HeatmapMonthLabel[]
  /** 区间内有成功记录的天数 */
  successDays: number
}

/**
 * 成功占比 → 颜色等级。只统计已有结论的任务（成功 / 失败），
 * 今天还没做的任务不拉低今天的颜色。
 */
export function getHeatLevel(successCount: number, failureCount: number): HeatLevel {
  const decided = successCount + failureCount
  if (decided === 0 || successCount === 0) return 0
  const ratio = successCount / decided
  if (ratio <= 0.25) return 1
  if (ratio <= 0.5) return 2
  if (ratio < 1) return 3
  return 4
}

/**
 * 生成 GitHub 提交记录风格的热力图数据：最近 weekCount 周，最后一列是本周。
 */
export function generateHeatmapData(
  tasks: Task[],
  urgeLogs: UrgeLog[],
  checkInRecords: CheckInRecord[],
  weekCount = 53,
  referenceDate: Date = new Date()
): HeatmapData {
  const today = new Date(referenceDate)
  today.setHours(0, 0, 0, 0)
  const todayKey = generateDateKey(today)

  const start = new Date(today)
  start.setDate(start.getDate() - today.getDay() - (weekCount - 1) * 7)

  const weeks: HeatmapDay[][] = []
  const monthLabels: HeatmapMonthLabel[] = []
  let successDays = 0
  let lastMonth = -1

  const cursor = new Date(start)
  for (let w = 0; w < weekCount; w++) {
    const week: HeatmapDay[] = []
    for (let d = 0; d < 7; d++) {
      const date = new Date(cursor)
      const isFuture = date.getTime() > today.getTime()
      let successCount = 0
      let failureCount = 0
      let activeCount = 0

      if (!isFuture) {
        for (const task of tasks) {
          const status = calculateTaskDayStatus(task, date, urgeLogs, checkInRecords, referenceDate)
          if (status === null) continue
          activeCount++
          if (status === 'SUCCESS') successCount++
          else if (status === 'FAILURE') failureCount++
        }
      }
      if (successCount > 0) successDays++

      week.push({
        dateKey: generateDateKey(date),
        date,
        isFuture,
        isToday: generateDateKey(date) === todayKey,
        successCount,
        failureCount,
        activeCount,
        level: isFuture ? 0 : getHeatLevel(successCount, failureCount)
      })
      cursor.setDate(cursor.getDate() + 1)
    }

    // 月份标签打在该月第一次出现的那一列；首列若只剩月末几天就跳过，避免与下个标签挤在一起
    const firstOfWeek = week[0].date
    const month = firstOfWeek.getMonth()
    if (month !== lastMonth) {
      if (!(w === 0 && firstOfWeek.getDate() > 21)) {
        monthLabels.push({ weekIndex: w, text: `${month + 1}月` })
      }
      lastMonth = month
    }
    weeks.push(week)
  }

  return { weeks, monthLabels, successDays }
}
