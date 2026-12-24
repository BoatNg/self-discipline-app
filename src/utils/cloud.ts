import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk'
import { CLOUD_PUBLIC_CONFIG } from '@/config/cloud'
import type { Database } from '@/types/database'
import { createTimedFetch } from '@/utils/netActivity'

/**
 * 全应用唯一的云服务客户端。
 * Auth / Database 共用这一个实例：登录之后，数据库请求会自动带上当前会话。
 */
export const cloud = createWorkBuddyCloud<Database>({
  endpoint: CLOUD_PUBLIC_CONFIG.endpoint,
  oauthRelayBaseUrl: CLOUD_PUBLIC_CONFIG.oauthRelayBaseUrl,
  publishableKey: CLOUD_PUBLIC_CONFIG.publishableKey,
  fetch: createTimedFetch()
})

/** 认证与数据库的错误形状不完全一致，这里按结构提取可读信息 */
interface ErrorLike {
  message?: string
  code?: string
  kind?: string
  cause?: unknown
}

function networkMessage(error: ErrorLike): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    return '网络断开了，连上后再试'
  if ((error.cause as { name?: string } | undefined)?.name === 'TimeoutError') {
    return '网络太慢，一直没有回应，请稍后重试'
  }
  return '网络连接失败，请检查网络后重试'
}

/**
 * 把 SDK 的英文错误转成用户能看懂的中文提示。
 * 只输出可读信息，不打印 token 等敏感内容。
 */
export function toFriendlyMessage(error: ErrorLike | null | undefined, fallback: string): string {
  if (!error) return fallback

  const message = error.message || ''
  const code = error.code || ''

  if (code === '23505') return '云端已存在相同记录，请刷新后重试'
  if (code === '42501') return '没有权限操作这条云端数据'
  if (code === '42P01') return '云端数据表不存在，请联系开发者处理'
  if (error.kind === 'network') return networkMessage(error)
  if (error.kind === 'unauthenticated' || code === 'invalid_grant') {
    return '登录状态已失效，请重新登录'
  }
  if (message.includes('未打开') || message.includes('not enabled')) {
    return '该登录方式当前不可用，请换一种方式登录'
  }
  return message || fallback
}
