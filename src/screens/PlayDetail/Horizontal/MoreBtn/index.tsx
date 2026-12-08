import { createStyle } from '@/utils/tools'
import { PanResponder, TouchableOpacity, View } from 'react-native'
import { useRef } from 'react'
import PlayModeBtn from './PlayModeBtn'
import MusicAddBtn from './MusicAddBtn'
import TimeoutExitBtn from './TimeoutExitBtn'
import PlayQueuePopup, { QueueIcon, type PlayQueuePopupType } from '@/screens/PlayDetail/components/PlayQueuePopup'
import { useTheme } from '@/store/theme/hook'
import { scaleSizeW } from '@/utils/pixelRatio'

const QueueBtn = () => {
  const theme = useTheme()
  const popupRef = useRef<PlayQueuePopupType>(null)
  // 第81轮：与竖屏一致——上滑 10px 即可打开播放列表，外层 View 扩大可滑区域
  const swipePan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy < -10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.1,
    onPanResponderRelease: (_, g) => {
      if (g.dy < -10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.1) popupRef.current?.show()
    },
  })).current
  return (
    <>
      <View style={styles.queueSwipeWrap} {...swipePan.panHandlers}>
        <TouchableOpacity style={styles.queueBtn} activeOpacity={0.5} hitSlop={{ top: 18, bottom: 18, left: 18, right: 18 }} delayPressIn={0} onPress={() => popupRef.current?.show()}>
          <QueueIcon color={theme['c-font-label']} size={scaleSizeW(22)} />
        </TouchableOpacity>
      </View>
      <PlayQueuePopup ref={popupRef} />
    </>
  )
}

export default () => {
  return (
    <View style={styles.container}>
      <TimeoutExitBtn />
      <MusicAddBtn />
      <QueueBtn />
      <PlayModeBtn />
    </View>
  )
}


const styles = createStyle({
  container: {
    flexShrink: 0,
    flexGrow: 0,
    flexDirection: 'column',
    alignItems: 'center',
    // backgroundColor: 'rgba(0,0,0,0.1)',
    justifyContent: 'center',
    position: 'absolute',
    height: '100%',
    left: 0,
    gap: 16,
    zIndex: 1,
  },
  queueBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  queueSwipeWrap: {
    marginVertical: -10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
