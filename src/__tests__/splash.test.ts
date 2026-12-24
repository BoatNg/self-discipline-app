// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Router } from 'vue-router'

vi.mock('@/utils/cloud', () => ({ cloud: {}, toFriendlyMessage: () => '' }))

import { finishBoot } from '@/utils/boot'
import { useCloudStore } from '@/stores/useCloudStore'
import { useItemStore } from '@/stores/useItemStore'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { injectSplash } from '../../scripts/splash-plugin.mjs'

const fragment = readFileSync(resolve('src/splash.html'), 'utf-8')
const script = /<script>([\s\S]*)<\/script>/.exec(fragment)![1]

const root = () => document.getElementById('splash')
const state = () => root()?.getAttribute('data-state')
const text = () => root()!.querySelector('p')!.textContent
const retry = () => root()!.querySelector('button')!

beforeEach(() => {
  vi.useFakeTimers()
  document.head.innerHTML = ''
  document.body.innerHTML = fragment
  new Function(script)()
})

afterEach(() => {
  window.__splash?.hide()
  vi.runAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete window.__splash
  document.head.innerHTML = ''
  document.body.innerHTML = ''
})

describe('开屏状态', () => {
  it('一开始就有提示，久等依次变慢、变失败并给出重试', () => {
    expect(state()).toBe('loading')
    expect(text()).toBe('正在打开')
    expect(retry().hidden).toBe(true)

    vi.advanceTimersByTime(5000)
    expect(state()).toBe('slow')
    expect(retry().hidden).toBe(true)

    vi.advanceTimersByTime(10000)
    expect(state()).toBe('failed')
    expect(retry().hidden).toBe(false)

    const reload = vi.fn()
    window.__splash!.reload = reload
    retry().click()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('断网时直说网络断开', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    window.__splash!.show('failed')
    expect(text()).toContain('网络断开了')
  })

  it('主程序下载失败立即提示，图片等其他资源失败不算', () => {
    const img = document.body.appendChild(document.createElement('img'))
    img.dispatchEvent(new Event('error'))
    expect(state()).toBe('loading')

    const entry = document.createElement('script')
    entry.type = 'module'
    document.body.appendChild(entry)
    entry.dispatchEvent(new Event('error'))
    expect(state()).toBe('failed')
  })

  it('失败后数据又到了，照样能进入页面', () => {
    vi.advanceTimersByTime(15000)
    window.__splash!.hide()
    vi.advanceTimersByTime(700)
    expect(root()).toBeNull()
  })

  it('主样式没到位时先不撤', () => {
    const link = document.createElement('link')
    link.setAttribute('data-app-css', '')
    link.media = 'print'
    document.head.appendChild(link)
    window.__splash!.hide()
    expect(root()!.classList.contains('is-done')).toBe(false)

    link.media = 'all'
    link.dispatchEvent(new Event('load'))
    expect(root()!.classList.contains('is-done')).toBe(true)
  })
})

describe('注入 HTML', () => {
  it('开屏在应用之前，主样式不再挡住绘制', () => {
    const html = injectSplash(
      '<head><link rel="stylesheet" crossorigin href="/a.css"></head><body>\n<div id="app"></div></body>',
      fragment
    )
    expect(html.indexOf('id="splash"')).toBeLessThan(html.indexOf('id="app"'))
    expect(html).toContain('media="print"')
    expect(html).toContain('href="/a.css"')
  })
})

describe('finishBoot', () => {
  const ready = { isReady: async () => {} } as unknown as Router
  beforeEach(() => setActivePinia(createPinia()))

  it('未登录或数据齐了就撤掉开屏', async () => {
    await finishBoot(ready)
    expect(root()!.classList.contains('is-done')).toBe(true)
  })

  it('已登录且数据齐了也撤掉', async () => {
    useCloudStore().user = { id: 'u' }
    useUrgeStore().loaded = true
    useItemStore().loaded = true
    await finishBoot(ready)
    expect(root()!.classList.contains('is-done')).toBe(true)
  })

  it('已登录但数据没拉到：停在失败，不露出空首页', async () => {
    useCloudStore().user = { id: 'u' }
    useUrgeStore().loaded = true
    await finishBoot(ready)
    expect(state()).toBe('failed')
    expect(text()).toContain('数据没加载出来')
  })

  it('首个页面的代码下载失败：显示失败', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await finishBoot({
      isReady: () => Promise.reject(new Error('chunk'))
    } as unknown as Router)
    expect(state()).toBe('failed')
  })
})
