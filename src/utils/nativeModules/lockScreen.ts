import { NativeEventEmitter, NativeModules } from 'react-native'

const { LockScreenModule } = NativeModules

export interface LockScreenState {
  title: string
  artist: string
  artwork: string
  lyric: string
  position: number
  duration: number
  isPlaying: boolean
  hasTrack: boolean
  isLoved: boolean
}

export const updateLockScreenState = (state: Partial<LockScreenState>): void => {
  if (!LockScreenModule) return
  LockScreenModule.updateState(state)
}

export const setLockScreenEnabled = (enabled: boolean): void => {
  if (!LockScreenModule) return
  LockScreenModule.setEnabled(enabled)
}

export const showLockScreen = (): void => {
  if (!LockScreenModule) return
  LockScreenModule.show()
}

export const canDrawOverlays = async(): Promise<boolean> => {
  if (!LockScreenModule?.canDrawOverlays) return false
  return LockScreenModule.canDrawOverlays()
}

/** 原生侧收藏按钮点击 */
export const onLockScreenLove = (handler: () => void): (() => void) => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const emitter = new NativeEventEmitter(LockScreenModule)
  const listener = emitter.addListener('lockscreen-action', () => handler())
  return () => listener.remove()
}

/** 原生侧进度条拖动 */
export const onLockScreenSeek = (handler: (position: number) => void): (() => void) => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const emitter = new NativeEventEmitter(LockScreenModule)
  const listener = emitter.addListener('lockscreen-seek', (event: { position: number }) => {
    handler(event.position)
  })
  return () => listener.remove()
}
