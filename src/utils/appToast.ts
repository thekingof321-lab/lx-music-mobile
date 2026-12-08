// ===== 全局应用内 toast 总线（第52轮重构） =====
// 背景：v1.9.35/36 的 toast 用透明 RN Modal 承载（为了盖住弹窗），但 Android 上
// Modal 是独立原生窗口，即使 pointerEvents="none" 也会整窗吞触摸——通知显示的
// 2 秒里用户无法点击它覆盖区域的任何按钮（加待播操作「硬直」）。
//
// 新方案：纯普通 View + pointerEvents="none"（绝不挡操作），双宿主解决层级：
// - screen 宿主：挂载在全局 Provider 里，覆盖普通页面；
// - popup 宿主：挂载在每个 Popup 弹窗（RN Modal）内部，弹窗打开时它天然在
//   弹窗内容之上；同时通知 screen 宿主自我隐藏（避免透过遮罩重影）。
// 两个宿主订阅同一总线，新调用立即替换旧内容并重置计时（不排队）。

export interface AppToastMsg {
  msg: string
  position: 'top' | 'center' | 'bottom'
  key: number
}

type ToastListener = (toast: AppToastMsg | null) => void

let current: AppToastMsg | null = null
let hideTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<ToastListener>()

let popupHostCount = 0
const popupCountListeners = new Set<(count: number) => void>()

/** 分发 toast；返回是否有宿主在听（无宿主时调用方可兜底系统 Toast） */
export const showToast = (
  message: string,
  duration: 'long' | 'short' = 'short',
  position: 'top' | 'center' | 'bottom' = 'bottom',
): boolean => {
  if (hideTimer) clearTimeout(hideTimer)
  current = { msg: message, position, key: (current?.key ?? 0) + 1 }
  for (const l of listeners) l(current)
  hideTimer = setTimeout(() => {
    current = null
    for (const l of listeners) l(null)
  }, duration == 'long' ? 3400 : 2000)
  return listeners.size > 0
}

export const getCurrentToast = () => current

export const subscribeToast = (l: ToastListener) => {
  listeners.add(l)
  l(current)
  return () => { listeners.delete(l) }
}

/** Popup 弹窗挂载/卸载 popup 宿主时调用：屏幕宿主据此隐藏自己 */
export const enterPopupHost = () => {
  popupHostCount++
  for (const f of popupCountListeners) f(popupHostCount)
}
export const exitPopupHost = () => {
  popupHostCount = Math.max(0, popupHostCount - 1)
  for (const f of popupCountListeners) f(popupHostCount)
}
export const subscribePopupHostCount = (f: (count: number) => void) => {
  popupCountListeners.add(f)
  f(popupHostCount)
  return () => { popupCountListeners.delete(f) }
}
