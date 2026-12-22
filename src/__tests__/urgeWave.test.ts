import { describe, expect, it } from 'vitest'
import { WAVE_HEIGHT, buildWavePath, getTodayPeaks } from '@/utils/urgeWave'
import type { UrgeLog } from '@/types'

const log = (date: Date): UrgeLog => ({
  id: String(date.getTime()),
  timestamp: date.getTime(),
  assignedIntervention: null,
  isCompleted: true,
  outcome: null
})

const layer = { base: 20, amplitude: 60, shift: 0 }
const heights = (path: string) =>
  path
    .slice(1, path.indexOf('V'))
    .split('L')
    .map((point) => WAVE_HEIGHT - Number(point.split(' ')[1]))

describe('getTodayPeaks', () => {
  it('只取今天的冲动，并按发生时刻定位', () => {
    const now = new Date(2026, 11, 22, 20)
    const peaks = getTodayPeaks(
      [
        log(new Date(2026, 11, 22, 12)),
        log(new Date(2026, 11, 21, 23, 59)),
        log(new Date(2026, 11, 23, 0))
      ],
      now
    )
    expect(peaks.map((p) => p.x)).toEqual([0.5])
  })
})

describe('buildWavePath', () => {
  it('没有冲动时水面基本平静', () => {
    expect(Math.max(...heights(buildWavePath([], layer, 0.07)))).toBeLessThanOrEqual(24)
  })

  it('冲动处隆起浪峰，再多叠加也不超出上限', () => {
    const one = heights(buildWavePath([{ x: 0.5, height: 0.8 }], layer, 0.07))
    expect(one.indexOf(Math.max(...one))).toBeCloseTo(48, -1)

    const many = Array.from({ length: 30 }, () => ({ x: 0.5, height: 0.8 }))
    expect(Math.max(...heights(buildWavePath(many, layer, 0.07)))).toBeLessThanOrEqual(84)
  })
})
