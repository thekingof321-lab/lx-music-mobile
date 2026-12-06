import { memo, useRef } from 'react'
import { PanResponder, View } from 'react-native'

// import Title from './components/Title'
import MoreBtn from './components/MoreBtn'
import PlayInfo from './components/PlayInfo'
import ControlBtn from './components/ControlBtn'
import { createStyle } from '@/utils/tools'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'


export default memo(({ onVerticalDrag, onVerticalEnd }: {
  onVerticalDrag?: (dy: number) => void
  onVerticalEnd?: (dy: number, vy: number) => void
}) => {
  // 第50轮：详情页下半区（进度条上方空白 + 时间行 + 三键区 + 底部功能行）
  // 的下滑手势层。之前只有进度条细条能转发下滑，用户在其上方的空白区下滑
  // 完全无反应。此手势层只在竖向意图明确后才接管（位移 >12px 且大于横向×1.2），
  // 因此按钮的点按完全不受影响；进度条本身由 PreassBar 在触摸开始时抢先捕获，
  // 仍走它自己的竖滑转发逻辑，互不冲突。
  const dragRef = useRef(onVerticalDrag)
  dragRef.current = onVerticalDrag
  const endRef = useRef(onVerticalEnd)
  endRef.current = onVerticalEnd
  const claimedRef = useRef(false)
  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => {
      if (g.dy > 12 && g.dy > Math.abs(g.dx) * 1.2) {
        claimedRef.current = true
        return true
      }
      return false
    },
    onPanResponderMove: (_, g) => {
      if (claimedRef.current && g.dy > 0) dragRef.current?.(g.dy)
    },
    onPanResponderRelease: (_, g) => {
      if (!claimedRef.current) return
      claimedRef.current = false
      endRef.current?.(g.dy, g.vy * 1000)
    },
    onPanResponderTerminate: () => {
      if (!claimedRef.current) return
      claimedRef.current = false
      endRef.current?.(0, 0)
    },
  })).current

  return (
    <View style={styles.container} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_player} {...panResponder.panHandlers}>
      {/* 进度条自身仍走 PreassBar 的竖滑转发（触摸开始即捕获，优先级高于本层） */}
      <PlayInfo onVerticalDrag={onVerticalDrag} onVerticalEnd={onVerticalEnd} />
      <ControlBtn />
      <MoreBtn />
    </View>
  )
})

const styles = createStyle({
  container: {
    flex: 0,
    width: '100%',
    // paddingTop: progressContentPadding,
    // marginTop: -progressContentPadding,
    // backgroundColor: 'rgba(0, 0, 0, .1)',
    paddingHorizontal: 15,
    paddingBottom: 15,
    paddingTop: 5,
    // backgroundColor: AppColors.primary,
    // backgroundColor: 'red',
    flexDirection: 'column',
  },
  status: {
    marginTop: 10,
    flexDirection: 'column',
    flex: 0,
    paddingLeft: 5,
    justifyContent: 'space-evenly',
    // backgroundColor: 'rgba(0, 0, 0, .1)',
  },
})
