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

  // 下滑返回（卡片式跟手）：按住页面向下滑，页面跟着手位移；
  // 快滑/拖过 30% 高度松手 → 页面滑出屏幕返回上一页；慢滑小位移 → 弹回原位。
  // 用 capture 抢占 PagerView 的原生手势：封面页(第0页)整块蓝+红区域都允许下滑；
  // 歌词页(第1页)只有底部红色控制区(y0 在屏幕下 28%)允许，歌词区上下滑仍归歌词滚动；
  // 横向滑动(|dx|>|dy|)一律放行给 PagerView 切页。
  const translateY = useRef(new Animated.Value(0)).current
  const popDownRef = useRef(() => {
    void popDownInstant(componentIdRef.current)
  }).current
  // 方向锁定（第44轮）：一次触摸只判定一次方向——先出现上下位移就锁定纵向（整段手势不再放给
  // PagerView），先出现左右位移就锁定横向。锁定纵向后临时关闭 PagerView 的 scrollEnabled，
  // 否则 PagerView 的原生拦截会把 JS responder terminate 掉（表现为页面颤抖一下就拉不动，
  // 且下滑中手指左右移动还能切歌词页）。
  const axisLockedRef = useRef<'none' | 'v' | 'h'>('none')
  const verticalClaimRef = useRef(false)
  const [pagerEnabled, setPagerEnabled] = useState(true)

  const canPullHere = (g: { dy: number, dx: number, y0: number }) => {
    const winHeight = windowSizeTools.getSize().height
    const inBottomBar = g.y0 > winHeight * 0.72
    return pageIndexRef.current == 0 || inBottomBar
  }

  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => {
      if (isAnyPopupOpen()) return false
      const absY = Math.abs(g.dy)
      const absX = Math.abs(g.dx)
      if (absY < 4 && absX < 4) return false
      if (axisLockedRef.current == 'v') return verticalClaimRef.current
      if (axisLockedRef.current == 'h') return false
      // 起手方向判定：阈值 4，先到 4px 的轴锁定整个手势周期
      if (absY > absX) {
        axisLockedRef.current = 'v'
        // 只处理向下；向上（歌词滚动等）放行
        if (g.dy > 0 && canPullHere(g)) {
          verticalClaimRef.current = true
          setPagerEnabled(false)
          return true
        }
        verticalClaimRef.current = false
        return false
      }
      axisLockedRef.current = 'h'
      return false
    },
    onPanResponderGrant: () => {
      translateY.setValue(0)
    },
    onPanResponderMove: (_, g) => {
      // 已锁定纵向：手势期间无论手指怎么左右晃动，都只跟手向下
      if (g.dy > 0) translateY.setValue(g.dy)
    },
    onPanResponderRelease: (_, g) => {
      axisLockedRef.current = 'none'
      verticalClaimRef.current = false
      setPagerEnabled(true)
      const winHeight = windowSizeTools.getSize().height
      const fast = g.vy > 0.9
      if (fast || g.dy > winHeight * 0.3) {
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
      axisLockedRef.current = 'none'
      verticalClaimRef.current = false
      setPagerEnabled(true)
      Animated.spring(translateY, { toValue: 0, speed: 20, bounciness: 4, useNativeDriver: true }).start()
    },
  })).current

  const onPageSelected = ({ nativeEvent }: PagerViewOnPageSelectedEvent) => {
    pageIndexRef.current = nativeEvent.position
    setPageIndex(nativeEvent.position)
    showLyricRef.current = nativeEvent.position == 1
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
          scrollEnabled={pagerEnabled}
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
        <Player />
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
