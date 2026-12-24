import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(resolve(path), 'utf-8')

describe('应用标题', () => {
  it('浏览器标签、PWA 清单与发布应用名都统一为「一念」', () => {
    const html = read('index.html')
    expect(html).toContain('<title>一念</title>')
    expect(html).not.toContain('冲动管理')

    for (const path of ['public/manifest.json', 'public/manifest.webmanifest']) {
      const manifest = JSON.parse(read(path)) as { name: string; short_name: string }
      expect(manifest.name).toBe('一念')
      expect(manifest.short_name).toBe('一念')
    }

    expect(read('vite.config.ts')).toContain("name: '一念'")
    expect(read('.workbuddy/applications.yaml')).toContain('name: 一念')
  })

  it('门面文案不再以「冲动管理」定位', () => {
    for (const path of ['index.html', 'public/manifest.json', 'public/manifest.webmanifest']) {
      expect(read(path)).not.toContain('冲动管理')
      expect(read(path)).not.toContain('冲动干预')
    }
    expect(read('src/router/index.ts')).not.toContain("title: '冲动干预'")
  })
})
