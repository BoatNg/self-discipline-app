import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

/** 下滑超过这个距离就关闭面板 */
const DISMISS_DISTANCE = 96

/**
 * 面板进场 / 退场时长（与 main.css 中 .sheet-enter-active / .sheet-leave-active 对齐）。
 * 子元素（遮罩与面板）分别做过渡，Vue 自动探测只看根节点，所以这里显式指定毫秒数；
 * 系统开启「减少动态效果」时压缩到 1ms。
 */
export function getSheetTransitionDuration(): { enter: number; leave: number } {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return { enter: 1, leave: 1 }
  }
  return { enter: 260, leave: 200 }
}

let lockCount = 0
let savedScrollY = 0

/**
 * 锁住背景滚动。移动端浏览器里，面板打开时手指划到面板外会把底下的页面带着滚，
 * iOS 上单靠 overflow:hidden 不够，还要把 body 固定住并记下滚动位置。
 * 面板可以套娃（编辑事项里再开时间选择），所以用计数。
 */
export function lockBodyScroll(): void {
  if (lockCount++ > 0) return
  savedScrollY = window.scrollY
  const { style } = document.body
  style.position = 'fixed'
  style.top = `-${savedScrollY}px`
  style.left = '0'
  style.right = '0'
  style.overflow = 'hidden'
}

export function unlockBodyScroll(): void {
  lockCount = Math.max(0, lockCount - 1)
  if (lockCount > 0) return
  const { style } = document.body
  style.position = ''
  style.top = ''
  style.left = ''
  style.right = ''
  style.overflow = ''
  if (savedScrollY > 0) window.scrollTo(0, savedScrollY)
}

/**
 * 底部面板的移动端手势：锁背景滚动 + 向下拖拽关闭。
 * 面板内容已经往下滚过时不接管手势，免得抢走正常的滚动。
 *
 * 组件挂载即代表面板打开时不用传 isOpen；像 DateTimePicker 这样常驻页面、
 * 点了才弹面板的组件必须传，否则一挂载就会把整页锁死。
 */
export function useBottomSheet(onClose: () => void, isOpen?: Ref<boolean>) {
  const panelRef = ref<HTMLElement | null>(null)
  const dragY = ref(0)
  let startY = 0
  let tracking = false

  let locked = false

  function setLocked(next: boolean) {
    if (locked === next) return
    locked = next
    if (next) lockBodyScroll()
    else unlockBodyScroll()
  }

  onMounted(() => setLocked(isOpen?.value ?? true))
  if (isOpen) {
    watch(isOpen, (open) => {
      if (!open) {
        // 关闭瞬间先还原拖拽位移、解锁背景，退场动画从原位滑下
        tracking = false
        dragY.value = 0
      }
      setLocked(open)
    })
  }
  onBeforeUnmount(() => setLocked(false))

  /**
   * 内部自己吃纵向滚动的区域（时间滚轮、嵌套滚动列表等）不触发面板下拉关闭，
   * 否则在滚轮上往下划会变成整个面板跟着往下走，还会 preventDefault 掉滚轮滚动。
   */
  function isInnerScrollTarget(target: EventTarget | null): boolean {
    const panel = panelRef.value
    if (!panel || !(target instanceof Element)) return false
    let el: Element | null = target
    while (el && el !== panel) {
      if (el.hasAttribute('data-sheet-drag-ignore')) return true
      if (el instanceof HTMLElement) {
        const { overflowY } = window.getComputedStyle(el)
        if (/(auto|scroll)/.test(overflowY) && el.scrollHeight > el.clientHeight) return true
      }
      el = el.parentElement
    }
    return false
  }

  function onTouchStart(event: TouchEvent) {
    tracking = false
    dragY.value = 0
    if (event.touches.length !== 1) return
    if (isInnerScrollTarget(event.target)) return
    if ((panelRef.value?.scrollTop ?? 0) > 0) return
    startY = event.touches[0].clientY
    tracking = true
  }

  function onTouchMove(event: TouchEvent) {
    if (!tracking) return
    const offset = event.touches[0].clientY - startY
    if (offset <= 0) {
      dragY.value = 0
      return
    }
    dragY.value = offset
    // 拖拽时不要同时滚动页面
    if (event.cancelable) event.preventDefault()
  }

  function onTouchEnd() {
    if (!tracking) return
    tracking = false
    const shouldClose = dragY.value > DISMISS_DISTANCE
    dragY.value = 0
    if (shouldClose) onClose()
  }

  const sheetStyle = computed(() =>
    dragY.value > 0
      ? { transform: `translateY(${dragY.value}px)`, transition: 'none', animation: 'none' }
      : undefined
  )

  return { panelRef, dragY, sheetStyle, onTouchStart, onTouchMove, onTouchEnd }
}
