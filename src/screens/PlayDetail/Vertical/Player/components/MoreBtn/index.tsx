import { useRef } from 'react'
import { Animated, PanResponder, TouchableOpacity, View } from 'react-native'
import { createStyle } from '@/utils/tools'
import PlayModeBtn from './PlayModeBtn'
import MusicAddBtn from './MusicAddBtn'
import DesktopLyricBtn from './DesktopLyricBtn'
import CommentBtn from './CommentBtn'
import { QueueIcon } from '@/screens/PlayDetail/components/PlayQueuePopup'
import { detailPopups } from '../../../../popupRegistry'
import { useTheme } from '@/store/theme/hook'
import { BTN_WIDTH, BTN_ICON_SIZE } from './Btn'

const QueueBtn = () => {
  const theme = useTheme()
  // 点击打开列表的 scale 反馈：按下 0.85 → 松开回弹 1，与面板滑入动画呼应。
  const scale = useRef(new Animated.Value(1)).current
  const pressIn = () => Animated.timing(scale, { toValue: 0.85, duration: 90, useNativeDriver: true }).start()
  const pressOut = () => Animated.spring(scale, { toValue: 1, speed: 22, bounciness: 6, useNativeDriver: true }).start()
  // 第81轮：上滑打开播放列表。阈值 10px（远小于常规 20-30px），
  // 外层 View 用负 margin + padding 把可滑区域向外扩一圈，视觉占位不变。
  const swipePan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy < -10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.1,
    onPanResponderRelease: (_, g) => {
      if (g.dy < -10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.1) detailPopups.queue?.show()
    },
  })).current

  return (
    /* 第60轮：播放列表弹窗迁到屏幕根组件（ViewPopup 零原生窗口），这里只留按钮 */
    <View style={styles.queueSwipeWrap} {...swipePan.panHandlers}>
      <TouchableOpacity
        style={{ ...styles.cotrolBtn, width: BTN_WIDTH, height: BTN_WIDTH }}
        activeOpacity={1}
        hitSlop={{ top: 20, bottom: 20, left: 18, right: 18 }}
        delayPressIn={0}
        onPressIn={pressIn}
        onPressOut={pressOut}
        onPress={() => detailPopups.queue?.show()}
      >
        <Animated.View style={{ transform: [{ scale }] }}>
          <QueueIcon color={theme['c-font-label']} size={BTN_ICON_SIZE} />
        </Animated.View>
      </TouchableOpacity>
    </View>
  )
}

export default () => {
  return (
    <View style={styles.container}>
      <DesktopLyricBtn />
      <MusicAddBtn />
      <QueueBtn />
      <PlayModeBtn />
      <CommentBtn />
    </View>
  )
}


const styles = createStyle({
  container: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  cotrolBtn: {
    marginLeft: 5,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOpacity: 1,
    textShadowRadius: 1,
  },
  queueSwipeWrap: {
    // 负 margin 抵消 padding：视觉尺寸不变，但可触摸/可上滑范围上下各扩 12px、左右各扩 10px
    marginVertical: -12,
    marginHorizontal: -10,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
