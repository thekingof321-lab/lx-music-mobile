import { memo, useMemo, useRef } from 'react'
import { PanResponder, View } from 'react-native'
import { useKeyboard } from '@/utils/hooks'

import Pic from './components/Pic'
import Title from './components/Title'
import PlayInfo from './components/PlayInfo'
import ControlBtn from './components/ControlBtn'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { createStyle } from '@/utils/tools'
// import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'


export default memo(({ isHome = false }: { isHome?: boolean }) => {
  // const { onLayout, ...layout } = useLayout()
  const { keyboardShown } = useKeyboard()
  const theme = useTheme()
  const autoHidePlayBar = useSettingValue('common.autoHidePlayBar')

  // 上滑手势打开播放详情页：capture 阶段判定方向，向上滑动才接管；
  // 起手在进度条上先左右滑时这里不拦截，进度条照常拖动
  const pushDetail = useRef(() => {
    navigations.pushPlayDetailScreen(commonState.componentIds.home!)
  }).current
  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => g.dy < -18 && Math.abs(g.dy) > Math.abs(g.dx) + 6,
    onPanResponderRelease: (_, g) => {
      if (g.dy < -40) pushDetail()
    },
    onPanResponderTerminate: (_, g) => {
      if (g.dy < -40) pushDetail()
    },
  })).current

  const playerComponent = useMemo(() => (
    <View style={{ ...styles.container, backgroundColor: theme['c-content-background'] }} {...panResponder.panHandlers}>
      <Pic isHome={isHome} />
      <View style={styles.center}>
        <View style={styles.topRow}>
          <Title isHome={isHome} />
          <View style={styles.right}>
            <ControlBtn />
          </View>
        </View>
        {/* 播放进度行：不再被右侧按键挤压，可向右延伸 */}
        <View style={styles.playInfoRow}>
          <PlayInfo isHome={isHome} />
        </View>
      </View>
    </View>
  ), [theme, isHome])

  // console.log('render pb')

  return autoHidePlayBar && keyboardShown ? null : playerComponent
})


const styles = createStyle({
  container: {
    width: '100%',
    // height: 100,
    // paddingTop: progressContentPadding,
    // marginTop: -progressContentPadding,
    // backgroundColor: 'rgba(0, 0, 0, .1)',
    // borderTopWidth: BorderWidths.normal2,
    paddingVertical: 5,
    paddingLeft: 5,
    paddingRight: 22, // 右侧整体左移约一个时间数字宽度，不贴屏幕右缘
    // backgroundColor: AppColors.primary,
    // backgroundColor: 'red',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 10,
  },
  left: {
    // borderRadius: 3,
    flexGrow: 0,
    flexShrink: 0,
  },
  center: {
    flexDirection: 'column',
    flexGrow: 1,
    flexShrink: 1,
    paddingLeft: 5,
    height: '100%',
    // justifyContent: 'space-evenly',
    // height: 48,
    // backgroundColor: 'rgba(0, 0, 0, .1)',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    flexShrink: 1,
  },
  playInfoRow: {
    // 进度条向右延伸，但右侧留出边距，不贴边
    paddingRight: 12,
    flexGrow: 0,
    flexShrink: 0,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 0,
    flexShrink: 0,
    paddingLeft: 5,
    paddingRight: 5,
  },
  // row: {
  //   flexDirection: 'row',
  //   flexGrow: 0,
  //   flexShrink: 0,
  // },
})
