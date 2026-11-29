import { cloud, toFriendlyMessage } from './cloud'

const CALLBACK_KEYS = ['code', 'state', 'provider']

/**
 * 处理第三方登录回调（WorkBuddy 账号登录）。
 *
 * 必须在任何路由守卫之前调用：回调落地的一刻还没有会话，
 * 守卫先跑会丢掉 URL 上一次性使用的 code。
 *
 * @returns 失败时的中文提示；非回调或成功时返回 null
 */
export async function handleAuthRedirect(): Promise<string | null> {
  const url = new URL(location.href)
  const hasCallback = url.searchParams.has('code') || url.searchParams.has('error')
  if (!hasCallback) return null

  const provider = url.searchParams.get('provider')
  if (provider !== 'workbuddy' && provider !== 'wechat') {
    return '授权回调缺少有效的登录方式，请重新登录。'
  }

  const handler =
    provider === 'workbuddy'
      ? cloud.auth.handleWorkBuddyCallback
      : cloud.auth.handleWechatWebCallback

  if (typeof handler !== 'function') {
    return '暂时无法使用该方式登录，请稍后重试。'
  }

  const { data: session, error } = await handler.call(cloud.auth)
  if (error) return toFriendlyMessage(error, '登录失败，请重新登录')

  if (session) {
    for (const key of CALLBACK_KEYS) url.searchParams.delete(key)
    history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }

  return null
}
