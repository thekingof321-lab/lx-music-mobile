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
// 第60轮：播放详情页全部弹窗改为 ViewPopup（纯 View 覆盖层，零原生窗口），
// 统一渲染在屏幕根组件末尾（最后兄弟节点保证盖住全部内容），由 popupRegistry 调度
import MorePanel from '../components/MorePanel'
// 第101轮：音效/定时/播放三页合并为统一面板 SettingsHub（可左右滑切换），
// 竖屏只挂这一个；原三个独立 ViewPopup 不再在竖屏挂载（横屏各自在 Header 直连）。
import SettingsHub from '../components/SettingsHub'
import { useTimeInfo } from '@/components/TimeoutExitEditModal'
import PlayQueuePopup from '../components/PlayQueuePopup'
import DownloadQualityPopup from '../components/DownloadQualityPopup'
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
  // 第60轮：定时弹窗迁到本组件渲染，其 timeInfo 在此获取
  const timeInfo = useTimeInfo()
  const [pageIndex, setPageIndex] = useState(0)
  const pageIndexRef = useRef(0)
  const showLyricRef = useRef(false)
  const componentIdRef = useRef(componentId)
  componentIdRef.current = componentId

  // 下滑返回（第47轮再分区）：用户明确要求「进度条这一区域向下滑就返回」。
  // 允许区域扩大到屏幕下 42%（约 58% 高度以下），完整覆盖进度条+控制键；
  // 第85轮：应用户要求封面页（页0）整页恢复下滑返回（含封面图区），
  // 歌词页（页1）因歌词可滚动、左滑切页，仍仅底部区域。
  // 第49轮：进度条触摸区自己抢占了手势（PreassBar capture），页面手势轮不到，
  // 由 PreassBar 检测竖向意图后把拖动过程原样转发回来（onVerticalDrag/onVerticalEnd），
  // 与页面自身的下滑手势走同一套「跟手位移 + 松手判定」逻辑。
  const translateY = useRef(new Animated.Value(0)).current
  // 封面区快拽被 PagerView 抢断时走 terminate（拿不到 release），且 terminate 回调拿不到
  // gestureState。所以在 move 阶段持续缓存：最后位移 + 「是否出现过快速下滑」+ 是否正在滑出。
  // terminate 时用这些缓存补判定——否则 200ms 快拽位移不够 8% 屏高就被误判回弹。
  const swipeDyRef = useRef(0)
  const swipeFastRef = useRef(false)
  const swipingOutRef = useRef(false)
  const popDownRef = useRef(() => {
    void popDownInstant(componentIdRef.current)
  }).current
  const animateOut = (fast: boolean) => {
    const winHeight = windowSizeTools.getSize().height
    swipingOutRef.current = true
    // 滑出剩余距离后 pop（页面自身动画滑出，pop 用瞬时移除避免二次动画）
    const duration = fast ? 120 : 200
    Animated.timing(translateY, { toValue: winHeight + 100, duration, useNativeDriver: true }).start(({ finished }) => {
      swipingOutRef.current = false
      if (finished) popDownRef()
      else translateY.setValue(0)
    })
  }
  const animateBack = () => {
    Animated.spring(translateY, { toValue: 0, speed: 20, bounciness: 4, useNativeDriver: true }).start()
  }
  const runSwipeRelease = (dy: number, vy: number) => {
    const winHeight = windowSizeTools.getSize().height
    const fast = vy > 0.5
    if (fast || dy > winHeight * 0.12) animateOut(fast)
    else animateBack()
  }
  // 进度条区转发来的跟手下滑（dy 为相对起点位移）
  const handleProgressVDrag = (dy: number) => {
    if (dy > 0) translateY.setValue(dy)
  }
  const handleProgressVEnd = (dy: number, vy: number) => {
    runSwipeRelease(dy, vy)
  }
  // 第88轮：应用户要求整体回退到 v1.9.68 的封面区下滑行为（不再继续优化）。
  // 第87轮「触摸开始即锁」虽改善快滑跟手，但会把 PagerView 锁住 200ms，
  // 导致底部左右滑切歌词页失灵、按钮点击被触摸开始的重渲染干扰——得不偿失，撤回。
  // 第85轮：拖动期间临时锁住 PagerView 滑动（陷阱27同款修法）——
  // 封面区在 PagerView 内，下滑时手轻微左右晃会被 PagerView 原生拦截并 terminate JS 手势
  // 第86轮修断触：grant 后锁还没渲染落地就被 PagerView terminate，terminate 里立即
  // 解锁又把没落地的锁抵消掉 → claim/terminate 死循环，表现为「滑一点就断触回弹」。
  // 现在 terminate 不立即解锁（300ms 无新 grant 才兜底解锁），并拒绝终止请求，
  // 让第一次 claim 就能稳定跟手。
  const [pagerScrollLocked, setPagerScrollLocked] = useState(false)
  const pagerLockGrantedRef = useRef(false)
  const pagerLockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const setPagerLock = (v: boolean) => {
    pagerLockGrantedRef.current = v
    if (v && pagerLockTimerRef.current) {
      clearTimeout(pagerLockTimerRef.current)
      pagerLockTimerRef.current = null
    }
    setPagerScrollLocked(v)
  }
  const schedulePagerUnlock = () => {
    if (pagerLockTimerRef.current) clearTimeout(pagerLockTimerRef.current)
    pagerLockTimerRef.current = setTimeout(() => {
      if (!pagerLockGrantedRef.current) setPagerScrollLocked(false)
      pagerLockTimerRef.current = null
    }, 300)
  }
  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => {
      // 有弹窗打开时（如音效/定时/播放器设置）绝不抢，避免弹窗内滚动手势被吃掉
      if (isAnyPopupOpen()) return false
      const winHeight = windowSizeTools.getSize().height
      const inBottomBar = g.y0 > winHeight * 0.58
      // 第85轮：封面页（页0）整页可下滑返回（含封面图区，用户要求）；
      // 歌词页（页1）因歌词可滚动且左滑切页，仍仅限底部控制区
      const isCoverPage = pageIndexRef.current == 0
      if (!inBottomBar && !isCoverPage) return false
      return g.dy > 3 && g.dy > Math.abs(g.dx)
    },
    onPanResponderGrant: () => {
      swipeDyRef.current = 0
      swipeFastRef.current = false
      translateY.setValue(0)
      setPagerLock(true)
    },
    onPanResponderMove: (_, g) => {
      if (g.dy > 0) {
        swipeDyRef.current = g.dy
        // 速度口径与按钮区/进度条统一：乘 1000（px/ms → px/s），阈值 0.5。
        // 任一帧出现过快滑就记住，供被 PagerView 抢断走 terminate 时判定。
        if (g.vy * 1000 > 0.5) swipeFastRef.current = true
        translateY.setValue(g.dy)
      }
    },
    onPanResponderRelease: (_, g) => {
      setPagerLock(false)
      runSwipeRelease(g.dy, g.vy * 1000)
    },
    // 拒绝被夺走 responder：正在跟手的下滑返回不能被 PagerView 抢断
    onPanResponderTerminationRequest: () => false,
    onPanResponderTerminate: () => {
      // 关键：不立即解锁！锁可能还没渲染落地，保留它让下一次 claim 稳定跟手
      schedulePagerUnlock()
      // 快拽时 PagerView 原生可能直接 terminate（terminationRequest 拦不住），release 不会触发。
      // 用 move 阶段缓存的速度/位移判定：出现过快滑（vy>0.5）或拖够 8% 屏高就继续滑出。
      // 原逻辑只看位移，200ms 快拽位移不够就无条件回弹——这是快拽仍回弹的根因。
      const winHeight = windowSizeTools.getSize().height
      if (swipeFastRef.current || swipeDyRef.current > winHeight * 0.08) animateOut(true)
      else animateBack()
    },
  })).current

  const onPageSelected = ({ nativeEvent }: PagerViewOnPageSelectedEvent) => {
    pageIndexRef.current = nativeEvent.position
    setPageIndex(nativeEvent.position)
    showLyricRef.current = nativeEvent.position == 1
    // 切页时强制复位位移（第48轮：偶发手势位移残留导致底部功能键被挡出屏幕）。
    // 但快拽下滑正在滑出时，PagerView 误报的切页回调不能把动画中的位移清零（会回弹）。
    if (!swipingOutRef.current) translateY.setValue(0)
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
          scrollEnabled={!pagerScrollLocked}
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
        <Player onVerticalDrag={handleProgressVDrag} onVerticalEnd={handleProgressVEnd} />
      </View>
      <PlayModeHintOverlay />
      {/* ===== 第60轮：全屏弹窗层（ViewPopup 纯 View 覆盖层，零原生窗口） =====
          必须保持在最后，成为最后一个兄弟节点才能盖住屏幕全部内容 */}
      <MorePanel />
      <SettingsHub timeInfo={timeInfo} />
      <PlayQueuePopup viewMode />
      <DownloadQualityPopup />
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
