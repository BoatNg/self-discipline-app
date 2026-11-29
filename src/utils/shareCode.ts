/**
 * sharecode 维护
 *
 * 发布用的静态托管要求 URL 带 sharecode（否则只能靠它下发的 __wb_rsc cookie 兜底）。
 * 一旦 URL 丢了 sharecode、而 cookie 又不可用（iOS 主屏应用、部分应用内浏览器会隔离
 * cookie），就会直接看到托管方的「链接不完整」拦页。所以这里把首次访问拿到的
 * sharecode 记下来，后续 URL 缺失时补回去。
 */

const SHARE_CODE_KEY = 'yinian:sharecode'
const SHARE_HOST_SUFFIX = '.workbuddy.host'

/** 是否运行在发布域名下（本地开发不需要 sharecode） */
export function isShareHosted(): boolean {
  const host = location.hostname
  return host.endsWith(SHARE_HOST_SUFFIX) || host === SHARE_HOST_SUFFIX.slice(1)
}

/** 读取 sharecode：优先当前 URL，其次沿用上次记住的 */
export function currentShareCode(): string | null {
  const fromUrl = new URL(location.href).searchParams.get('sharecode')
  if (fromUrl) return fromUrl
  try {
    return localStorage.getItem(SHARE_CODE_KEY)
  } catch {
    return null
  }
}

/**
 * 同步 sharecode：URL 上有就记住；URL 上没有就把它补回去，
 * 让刷新、分享、回填地址栏都不会再触发「链接不完整」。
 */
export function rememberShareCode(): void {
  if (!isShareHosted()) return

  const url = new URL(location.href)
  const fromUrl = url.searchParams.get('sharecode')

  if (fromUrl) {
    try {
      localStorage.setItem(SHARE_CODE_KEY, fromUrl)
    } catch {
      // 隐私模式下写入失败，忽略即可
    }
    return
  }

  const saved = currentShareCode()
  if (!saved) return

  url.searchParams.set('sharecode', saved)
  history.replaceState(null, '', url.toString())
}
