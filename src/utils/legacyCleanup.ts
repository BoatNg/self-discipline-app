/**
 * 旧版本（local-first）把任务/记录持久化在 localStorage 里。
 * 改成云端存储后老数据按约定直接作废，启动时清掉旧键，避免残留本地业务数据。
 */
export const LEGACY_LOCAL_STORAGE_KEYS = ['self-discipline-app-store', 'self-discipline-app-auth']

export function clearLegacyLocalStorage(): void {
  try {
    if (typeof localStorage === 'undefined') return
    for (const key of LEGACY_LOCAL_STORAGE_KEYS) {
      localStorage.removeItem(key)
    }
  } catch {
    // 隐私模式等场景读写失败时忽略
  }
}
