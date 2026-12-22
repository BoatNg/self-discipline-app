import type { UrgeLog } from '@/types'

/** 一个浪峰：x 为横向位置（0~1），height 为相对高度（0~1） */
export interface WavePeak {
  x: number
  height: number
}

export interface WaveLayer {
  /** 水面到底边的距离 */
  base: number
  /** 浪峰高出水面的最大距离 */
  amplitude: number
  /** 横向偏移（0~1），让几层浪错开 */
  shift: number
}

export const WAVE_WIDTH = 390
export const WAVE_HEIGHT = 120

const DAY_MS = 24 * 60 * 60 * 1000
const SAMPLES = 96

function dayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** 今天的每次冲动是一个浪峰，横向位置就是发生的时刻（左边 0 点，右边 24 点） */
export function getTodayPeaks(logs: UrgeLog[], now: Date = new Date()): WavePeak[] {
  const start = dayStart(now).getTime()
  return logs
    .filter((log) => log.timestamp >= start && log.timestamp < start + DAY_MS)
    .map((log) => ({ x: (log.timestamp - start) / DAY_MS, height: 0.8 }))
}

/** 把浪峰画成一条闭合的 SVG 路径；没有浪峰时只剩轻微起伏的水面 */
export function buildWavePath(peaks: WavePeak[], layer: WaveLayer, spread: number): string {
  const points: string[] = []
  for (let i = 0; i <= SAMPLES; i++) {
    const x = i / SAMPLES
    // 相邻浪峰叠加后仍不超过 1，不会冲出画布
    let calm = 1
    for (const peak of peaks) {
      const distance = (x - peak.x - layer.shift) / spread
      calm *= 1 - peak.height * Math.exp(-(distance * distance) / 2)
    }
    const swell = 4 * Math.sin((x + layer.shift * 4) * Math.PI * 2)
    const y = WAVE_HEIGHT - layer.base - swell - layer.amplitude * (1 - calm)
    points.push(`${(x * WAVE_WIDTH).toFixed(1)} ${y.toFixed(1)}`)
  }
  return `M${points.join('L')}V${WAVE_HEIGHT}H0Z`
}
