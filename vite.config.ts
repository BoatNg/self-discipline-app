import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { VitePWA } from 'vite-plugin-pwa'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { VueMcp } from 'vite-plugin-vue-mcp'
// import vueDevTools from 'vite-plugin-vue-devtools'
import basicSsl from '@vitejs/plugin-basic-ssl'
// @ts-expect-error 纯 JS 构建脚本，没有类型声明
import { splashPlugin } from './scripts/splash-plugin.mjs'

/**
 * 只有发布沙箱才会注入 VITE_DEPLOY=1（见 AGENTS.md 的发布命令）。
 * 不能直接用 PORT 判断：本地预览启动器也会注入随机 PORT，那会把端口和 HTTPS 一起改坏。
 */
const isDeployEnv = process.env.VITE_DEPLOY === '1'

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf-8')
) as { version: string }

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version)
  },
  server: {
    // 本地开发固定 13348（预览面板也按这个端口访问）
    port: isDeployEnv ? Number(process.env.PORT) || 3000 : 13348,
    strictPort: true, // 如果端口被占用，直接报错（不自动换端口）
    host: '0.0.0.0', // 可选，默认是 localhost
    allowedHosts: true, // 允许发布环境的反向代理域名访问
    cors: true, // 开启 CORS，允许跨域请求
    // 本地和发布都用 HTTP；localhost 仍算安全上下文，PWA 不受影响
    https: false
  },
  plugins: [
    basicSsl(),
    vue(),
    splashPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      // 默认的同步脚本会挡住页面解析，网络卡住时开屏出不来
      injectRegister: 'script-defer',
      // 线上托管按分享码校验访问，manifest 请求默认不带 cookie 会 403
      useCredentials: true,
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.png',
        'browserconfig.xml',
        'README-icons.txt'
      ],
      manifest: {
        name: '这一刻本身，就值得被记录',
        short_name: '一念',
        description: '不是成功才值得被记录。在「一念」，每一次停下来，都是有效的',
        lang: 'zh-CN',
        dir: 'ltr',
        theme_color: '#4ade80',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        categories: ['health', 'productivity', 'lifestyle'],
        prefer_related_applications: false,
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any'
          },
          {
            src: 'pwa-64x64.png',
            sizes: '64x64',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,json}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/, /^\/admin/],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /\.(?:js|css|json)$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'static-resources',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24 * 7 // 1周
              }
            }
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'images',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 30 // 30天
              }
            }
          }
        ]
      }
    })
    // vueDevTools(),
    // VueMcp()
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  }
})
