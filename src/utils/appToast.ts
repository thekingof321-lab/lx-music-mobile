// ===== 应用内 toast 全局桥（第49轮） =====
// 独立模块避免 tools.ts <-> AppToast.tsx 循环依赖。
// AppToast 组件挂载时注册监听；tools.toast() 优先调用，未注册时兜底系统 Toast。

type ToastPosition = 'top' | 'center' | 'bottom'
type ToastListener = (message: string, duration: number, position: ToastPosition) => void
let toastListener: ToastListener | null = null

export const registerToastListener = (listener: ToastListener | null) => {
  toastListener = listener
}

export const showAppToast = (message: string, duration: 'long' | 'short' = 'short', position: ToastPosition = 'bottom') => {
  if (!toastListener) return false
  toastListener(message, duration == 'long' ? 3400 : 2000, position)
  return true
}
