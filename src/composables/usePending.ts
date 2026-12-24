import { computed, reactive } from 'vue'

/**
 * 记录「点了、正在等云端」的操作。
 * - 同一个 key 还在进行时再点直接忽略（防连点），不同 key 互不阻塞：
 *   网络慢时完成第一条，第二条照样能点
 * - 界面用 isPending(key, action) 给被点的那个按钮加 aria-busy，
 *   用 isPending(key) 禁用同一条上的其他按钮
 */
export function usePending() {
  const running = reactive(new Map<string, string>())

  function isPending(key: string, action?: string): boolean {
    const current = running.get(key)
    return action === undefined ? current !== undefined : current === action
  }

  const anyPending = computed(() => running.size > 0)

  /** 已在进行时返回 undefined，不执行 work */
  async function run<T>(
    key: string,
    work: () => Promise<T>,
    action = 'default'
  ): Promise<T | undefined> {
    if (running.has(key)) return undefined
    running.set(key, action)
    try {
      return await work()
    } finally {
      running.delete(key)
    }
  }

  return { isPending, anyPending, run }
}
