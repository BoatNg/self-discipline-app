/** 可见区域比页面矮这么多时，认为是软键盘弹起（地址栏收放通常不到 100px） */
const KEYBOARD_MIN_HEIGHT = 120

/**
 * 软键盘弹起时，iOS 和新版 Android 只缩小「可见区域」，页面高度不变，
 * 贴底的固定元素会被键盘挡住。这里把可见区域写进 CSS 变量，
 * 面板和全屏页用 --vv-top / --vv-height 定位，就始终在键盘上方。
 */
export function trackVisualViewport(): () => void {
  const viewport = window.visualViewport
  if (!viewport) return () => {}

  const root = document.documentElement
  let keyboardOpen = false

  const clear = () => {
    root.style.removeProperty('--vv-top')
    root.style.removeProperty('--vv-height')
    root.classList.remove('keyboard-open')
  }

  const update = () => {
    // 双指放大也会缩小可见区域，不能当成键盘
    const zoomed = viewport.scale > 1.01
    const open = !zoomed && window.innerHeight - viewport.height > KEYBOARD_MIN_HEIGHT

    if (open) {
      root.style.setProperty('--vv-top', `${viewport.offsetTop}px`)
      root.style.setProperty('--vv-height', `${viewport.height}px`)
      root.classList.add('keyboard-open')
      if (!keyboardOpen) {
        // 容器变矮后，确保正在输入的框仍然可见
        requestAnimationFrame(() => document.activeElement?.scrollIntoView?.({ block: 'nearest' }))
      }
    } else {
      clear()
    }
    keyboardOpen = open
  }

  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
  update()

  return () => {
    viewport.removeEventListener('resize', update)
    viewport.removeEventListener('scroll', update)
    clear()
  }
}
