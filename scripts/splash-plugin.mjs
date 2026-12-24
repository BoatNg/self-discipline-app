import { readFileSync } from 'node:fs'

const FRAGMENT = new URL('../src/splash.html', import.meta.url)

/**
 * 把开屏放进 <body> 最前面，并让主样式异步加载。
 * 外链样式默认会挡住首屏绘制：网络卡住时，内联的开屏也画不出来，仍是一片白。
 */
export function injectSplash(html, fragment) {
  return html
    .replace(/<link rel="stylesheet"([^>]*)>/g, (_, attrs) => {
      return `<link rel="stylesheet" data-app-css media="print" onload="this.media='all'"${attrs}>`
    })
    .replace(/<body>/, () => `<body>\n${fragment}`)
}

export function splashPlugin() {
  return {
    name: 'yinian-splash',
    configureServer(server) {
      server.watcher.on('change', (file) => {
        if (file.replace(/\\/g, '/').endsWith('/src/splash.html')) {
          server.ws.send({ type: 'full-reload' })
        }
      })
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html, ctx) =>
        // 效果陈列页自己不需要开屏，由里面的 iframe 展示
        ctx.path.endsWith('/loading.html')
          ? html
          : injectSplash(html, readFileSync(FRAGMENT, 'utf-8'))
    }
  }
}
