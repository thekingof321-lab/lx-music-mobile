// ===== 应用内 toast 全局桥（第49轮建 / 第50轮改广播制） =====
// 独立模块避免 tools.ts <-> AppToast.tsx 循环依赖。
// 第50轮：单监听改为 Set 广播——RNN 每个屏幕各挂一份 AppToast，屏幕切换后
// 单监听会失效（最后挂载/卸载的屏幕持有它），导致 toast 完全不显示。
// 现在所有已挂载的 AppToast 都收到通知并各自渲染，只有当前可见屏幕的那个
// 被用户看见，天然覆盖所有层级。

type ToastPosition = 'top' | 'center' | 'bottom'
type ToastListener = (message: string, duration: number, position: ToastPosition) => void
const listeners = new Set<ToastListener>()

export const registerToastListener = (listener: ToastListener) => {
  listeners.add(listener)
}

export const unregisterToastListener = (listener: ToastListener) => {
  listeners.delete(listener)
}

export const showAppToast = (message: string, duration: 'long' | 'short' = 'short', position: ToastPosition = 'bottom') => {
  if (!listeners.size) return false
  for (const l of listeners) l(message, duration == 'long' ? 3400 : 2000, position)
  return true
}
