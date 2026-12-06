import { useEffect, useState } from 'react'

// 播放模式切换的即时提示：ToastAndroid 是系统队列，连点时排队显示跟不上，
// 改用页面内浮层，每次点击立即刷新文字并重置计时（不排队、无淡入延迟）。
type Listener = (text: string) => void
const listeners = new Set<Listener>()
let hideTimer: ReturnType<typeof setTimeout> | null = null

export const showPlayModeHint = (text: string) => {
  for (const l of listeners) l(text)
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    for (const l of listeners) l('')
    hideTimer = null
  }, 1400)
}

/** 在播放详情页根层挂载一次，返回一个受控的提示文字 */
export const usePlayModeHint = () => {
  const [text, setText] = useState('')
  useEffect(() => {
    const listener: Listener = (t) => setText(t)
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }, [])
  return text
}
