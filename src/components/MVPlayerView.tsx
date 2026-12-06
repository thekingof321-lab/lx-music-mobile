import { requireNativeComponent } from 'react-native'

interface MVPlayerProps {
  /** 视频直链（为空字符串时停止播放） */
  url: string
  /** 暂停/恢复（第46轮：原生静态单例播放器，切页面进度保留） */
  paused?: boolean
  /** 跳转进度（毫秒）。值变化时原生执行 seekTo */
  seekMs?: number
  /** 原生每 500ms 上报进度 */
  onMVProgress?: (e: { nativeEvent: { position: number, duration: number } }) => void
  /** 视频 prepared 后上报真实宽高（第49轮，JS 据此调整容器比例） */
  onMVVideoSize?: (e: { nativeEvent: { width: number, height: number } }) => void
  style?: any
}

/** 原生 MV 播放组件（MediaPlayer+SurfaceView，见 android/.../mvplayer/MVPlayerViewManager.java） */
const NativeMVPlayer = requireNativeComponent('MVPlayerView')

export default (props: MVPlayerProps) => <NativeMVPlayer {...props} />
