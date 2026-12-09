import { describe, it, expect } from 'vitest'
import { generateHeatmapData, getHeatLevel } from './heatmap'
import type { Task } from '@/types'

describe('getHeatLevel', () => {
  it('maps success ratio to levels', () => {
    expect(getHeatLevel(0, 0)).toBe(0)
    expect(getHeatLevel(0, 3)).toBe(0)
    expect(getHeatLevel(1, 3)).toBe(1)
    expect(getHeatLevel(1, 1)).toBe(2)
    expect(getHeatLevel(2, 1)).toBe(3)
    expect(getHeatLevel(2, 0)).toBe(4)
  })
})

describe('generateHeatmapData', () => {
  const ref = new Date(2026, 11, 9, 15) // 周三

  it('ends with the current week and hides future days', () => {
    const data = generateHeatmapData([], [], [], 53, ref)
    expect(data.weeks).toHaveLength(53)
    const last = data.weeks[52]
    expect(last[0].date.getDay()).toBe(0)
    expect(last[3].isToday).toBe(true)
    expect(last[4].isFuture).toBe(true)
    expect(last[2].isFuture).toBe(false)
  })

  it('counts DO_WANT check-ins as success', () => {
    const start = new Date(2026, 11, 1).getTime()
    const task = {
      id: 't1',
      name: '读书',
      type: 'DO_WANT',
      startDate: start,
      endDate: new Date(2026, 11, 31).getTime(),
      isEnabled: true,
      createdAt: start
    } as unknown as Task
    const record = {
      id: 'r1',
      taskId: 't1',
      isCompleted: true,
      timestamp: new Date(2026, 11, 8, 10).getTime()
    }
    const data = generateHeatmapData([task], [], [record as never], 4, ref)
    const day = data.weeks.flat().find((d) => d.dateKey === '2026-12-08')!
    expect(day.successCount).toBe(1)
    expect(day.level).toBe(4)
    expect(data.successDays).toBeGreaterThanOrEqual(1)
  })
})
