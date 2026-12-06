import { requireNativeComponent } from 'react-native'

interface MVPlayerProps {
  /** 视频直链（为空字符串时停止播放） */
  url: string
  style?: any
}

/** 原生 MV 播放组件（media3 PlayerView，见 android/.../mvplayer/MVPlayerViewManager.java） */
const NativeMVPlayer = requireNativeComponent('MVPlayerView')

export default (props: MVPlayerProps) => <NativeMVPlayer {...props} />
