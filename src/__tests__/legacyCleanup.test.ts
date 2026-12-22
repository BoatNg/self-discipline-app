// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { clearLegacyLocalStorage, LEGACY_LOCAL_STORAGE_KEYS } from '@/utils/legacyCleanup'

beforeEach(() => {
  localStorage.clear()
})

describe('clearLegacyLocalStorage', () => {
  it('清理旧版本本地业务数据的 localStorage 键，保留其他键', () => {
    for (const key of LEGACY_LOCAL_STORAGE_KEYS) {
      localStorage.setItem(key, '{"tasks":[]}')
    }
    localStorage.setItem('yinian:sharecode', 'abc')
    localStorage.setItem('yinian:login-target', '{}')

    clearLegacyLocalStorage()

    for (const key of LEGACY_LOCAL_STORAGE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull()
    }
    expect(localStorage.getItem('yinian:sharecode')).toBe('abc')
    expect(localStorage.getItem('yinian:login-target')).toBe('{}')
  })

  it('没有旧键时调用不报错', () => {
    expect(() => clearLegacyLocalStorage()).not.toThrow()
    expect(localStorage.length).toBe(0)
  })
})
