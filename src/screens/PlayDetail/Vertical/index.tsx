import { memo, useState, useRef, useMemo, useEffect } from 'react'
import { View, AppState, PanResponder, Animated } from 'react-native'

import Header from './components/Header'
// import { Aside } from './components/Aside'
// import Main from './components/Main'
import Player from './Player'
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view'
import Pic from './Pic'
import Lyric from './Lyric'
import { screenkeepAwake, screenUnkeepAwake } from '@/utils/nativeModules/utils'
import { popDownInstant } from '@/navigation'
import PlayModeHintOverlay from '../components/PlayModeHintOverlay'
import { isAnyPopupOpen } from '@/utils/popupGuard'
import commonState, { type InitState as CommonState } from '@/store/common/state'
import { createStyle } from '@/utils/tools'
import { windowSizeTools } from '@/utils/windowSizeTools'
// import { useTheme } from '@/store/theme/hook'

const LyricPage = ({ activeIndex }: { activeIndex: number }) => {
  const initedRef = useRef(false)
  const lyric = useMemo(() => <Lyric />, [])
  switch (activeIndex) {
    // case 3:
    case 1:
      if (!initedRef.current) initedRef.current = true
      return lyric
    default:
      return initedRef.current ? lyric : null
  }
  // return activeIndex == 0 || activeIndex == 1 ? setting : null
}

// global.iskeep = false
export default memo(({ componentId }: { componentId: string }) => {
  // const theme = useTheme()
  const [pageIndex, setPageIndex] = useState(0)
  const pageIndexRef = useRef(0)
  const showLyricRef = useRef(false)
  const componentIdRef = useRef(componentId)
  componentIdRef.current = componentId

  // 下滑返回（第47轮再分区）：用户明确要求「进度条这一区域向下滑就返回」。
  // 允许区域扩大到屏幕下 42%（约 58% 高度以下），完整覆盖进度条+控制键；
  // 封面/歌词内容区（58% 以上）仍彻底取消，避免内容区误触。
  const translateY = useRef(new Animated.Value(0)).current
  const popDownRef = useRef(() => {
    void popDownInstant(componentIdRef.current)
  }).current
  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => {
      // 有弹窗打开时（如音效/定时/播放器设置）绝不抢，避免弹窗内滚动手势被吃掉
      if (isAnyPopupOpen()) return false
      const winHeight = windowSizeTools.getSize().height
      const inBottomBar = g.y0 > winHeight * 0.58
      if (!inBottomBar) return false
      return g.dy > 3 && g.dy > Math.abs(g.dx)
    },
    onPanResponderGrant: () => {
      translateY.setValue(0)
    },
    onPanResponderMove: (_, g) => {
      if (g.dy > 0) translateY.setValue(g.dy)
    },
    onPanResponderRelease: (_, g) => {
      const winHeight = windowSizeTools.getSize().height
      const fast = g.vy > 0.5
      if (fast || g.dy > winHeight * 0.12) {
        // 滑出剩余距离后 pop（页面自身动画滑出，pop 用瞬时移除避免二次动画）
        const duration = fast ? 120 : 200
        Animated.timing(translateY, { toValue: winHeight + 100, duration, useNativeDriver: true }).start(({ finished }) => {
          if (finished) popDownRef()
          else translateY.setValue(0)
        })
      } else {
        Animated.spring(translateY, { toValue: 0, speed: 20, bounciness: 4, useNativeDriver: true }).start()
      }
    },
    onPanResponderTerminate: () => {
      Animated.spring(translateY, { toValue: 0, speed: 20, bounciness: 4, useNativeDriver: true }).start()
    },
  })).current

  const onPageSelected = ({ nativeEvent }: PagerViewOnPageSelectedEvent) => {
    pageIndexRef.current = nativeEvent.position
    setPageIndex(nativeEvent.position)
    showLyricRef.current = nativeEvent.position == 1
    // 切页时强制复位位移（第48轮：偶发手势位移残留导致底部功能键被挡出屏幕）
    translateY.setValue(0)
    if (showLyricRef.current) {
      screenkeepAwake()
    } else {
      screenUnkeepAwake()
    }
  }

  useEffect(() => {
    let appstateListener = AppState.addEventListener('change', (state) => {
      switch (state) {
        case 'active':
          if (showLyricRef.current && !commonState.componentIds.comment) screenkeepAwake()
          break
        case 'background':
          screenUnkeepAwake()
          break
      }
    })

    const handleComponentIdsChange = (ids: CommonState['componentIds']) => {
      if (ids.comment) screenUnkeepAwake()
      else if (AppState.currentState == 'active') screenkeepAwake()
    }

    global.state_event.on('componentIdsUpdated', handleComponentIdsChange)

    return () => {
      global.state_event.off('componentIdsUpdated', handleComponentIdsChange)
      appstateListener.remove()
      screenUnkeepAwake()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Animated.View
      style={{ ...styles.gestureContainer, transform: [{ translateY }] }}
      {...panResponder.panHandlers}
    >
      <Header componentId={componentId} />
      <View style={styles.container}>
        <PagerView
          onPageSelected={onPageSelected}
          // onPageScrollStateChanged={onPageScrollStateChanged}
          style={styles.pagerView}
        >
          <View collapsable={false}>
            <Pic componentId={componentId} />
          </View>
          <View collapsable={false}>
            <LyricPage activeIndex={pageIndex} />
          </View>
        </PagerView>
        {/* <View style={styles.pageIndicator} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pageIndicator}>
          <View style={{ ...styles.pageIndicatorItem, backgroundColor: pageIndex == 0 ? theme['c-primary-light-100-alpha-700'] : theme['c-primary-alpha-900'] }}></View>
          <View style={{ ...styles.pageIndicatorItem, backgroundColor: pageIndex == 1 ? theme['c-primary-light-100-alpha-700'] : theme['c-primary-alpha-900'] }}></View>
        </View> */}
        <Player onSwipeDown={popDownRef} />
      </View>
      <PlayModeHintOverlay />
    </Animated.View>
  )
})

const styles = createStyle({
  gestureContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
    flexDirection: 'column',
  },
  pagerView: {
    flex: 1,
  },
  // pageIndicator: {
  //   flex: 0,
  //   flexDirection: 'row',
  //   justifyContent: 'center',
  //   paddingTop: 10,
  //   // backgroundColor: 'rgba(0,0,0,0.1)',
  // },
  // pageIndicatorItem: {
  //   height: 3,
  //   width: '5%',
  //   marginLeft: 2,
  //   marginRight: 2,
  //   borderRadius: 2,
  // },
})
