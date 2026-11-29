/**
 * 云服务公开配置
 *
 * 这三个值来自 WorkBuddy 云服务的 publicConfig：
 * - endpoint：本应用发布域名的数据面基址（服务端按 Origin 精确匹配）
 * - oauthRelayBaseUrl：OAuth Relay 中心地址，网页端账号登录依赖它
 * - publishableKey：只标识「哪个应用」，本身不携带任何权限
 *
 * 它们都可以随前端产物一起发布，不包含任何服务端密钥。
 */
export const CLOUD_PUBLIC_CONFIG = {
  endpoint: 'https://yinian-impulse-pwa.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_VRBtkfoUO8CxI2wPfOrkdI_r3hjJzM2UugHXWLOycGE6jEn8Kh0Lryh'
} as const
