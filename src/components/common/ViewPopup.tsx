import { forwardRef, useImperativeHandle, useRef, useState, useEffect, useMemo } from 'react'
import {
  Animated, BackHandler, Dimensions, TouchableOpacity, TouchableWithoutFeedback, View,
  PanResponder, type ViewStyle,
} from 'react-native'

import { AppToastHost } from './AppToast'
import { Icon } from './Icon'
import Text from './Text'
import { useTheme } from '@/store/theme/hook'
import { useKeyboard } from '@/utils/hooks'
import { useStatusbarHeight } from '@/store/common/hook'
import { createStyle } from '@/utils/tools'
import { markPopupOpen, markPopupClose } from '@/utils/popupGuard'

// ===== ViewPopup（第60轮）=====
// 与 Popup 同外观的弹窗，但**不创建任何原生 Dialog 窗口**——纯 View 覆盖层，
// 渲染在当前屏幕组件树内（absolute 铺满屏幕）。
// 背景：RN Modal 在 Android 上是独立原生窗口，本机反复出现「切后台后窗口状态与
// JS 失同步」：幽灵窗口吞触摸、弹窗叠加卡死、show() 卡住整个 UI 线程（日志实证
// 打开弹窗=1 后 JS 无声、界面冻结在定时弹窗）。View 覆盖层只有一个 Activity
// 主窗口，彻底消除这类问题；开关只翻一个布尔值，无窗口创建/销毁开销（硬直消失）。
// 前提：必须渲染在屏幕根组件的最后（成为最后兄弟节点才能盖住全部内容），
// 由 PlayDetail popupRegistry 统一调度。

export interface ViewPopupType {
  setVisible: (visible: boolean) => void
}

export interface ViewPopupProps {
  title?: string
  /** 点击背景是否关闭 */
  bgHide?: boolean
  /** 按返回键是否关闭（BackHandler 拦截） */
  keyHide?: boolean
  /** 标题栏下拉关闭回调 */
  onPullClose?: () => void
  /** 面板关闭回调（目前未使用，保留与 Popup 对齐） */
  onHide?: () => void
  /** 面板样式覆盖（如固定高度） */
  panelStyle?: ViewStyle
  /** 可见性变化回调（宿主组件维护日志/联动用） */
  onVisibleChange?: (visible: boolean) => void
  /** 开关面板时播放滑入/滑出动画（默认关闭，仅播放列表开启） */
  animated?: boolean
  children: React.ReactNode
}

const CLOSE_Y_THRESHOLD = 90
/** 面板滑入/滑出的位移（整屏高度，保证完全离开视口） */
const SLIDE_Y = Dimensions.get('window').height + 100
/** 开关动画时长 */
const OPEN_DURATION = 220
const CLOSE_DURATION = 180

export default forwardRef<ViewPopupType, ViewPopupProps>(({
  title = '',
  bgHide = true,
  keyHide = true,
  onPullClose,
  panelStyle,
  onVisibleChange,
  animated = false,
  children,
}: ViewPopupProps, ref) => {
  const theme = useTheme()
  const { keyboardShown, keyboardHeight } = useKeyboard()
  const statusBarHeight = useStatusbarHeight()
  const [visible, setVisible] = useState(false)
  const visibleRef = useRef(false)
  const onPullCloseRef = useRef(onPullClose)
  onPullCloseRef.current = onPullClose

  const onVisibleChangeRef = useRef(onVisibleChange)
  onVisibleChangeRef.current = onVisibleChange

  // 面板开关动画：仅 animated=true 的弹窗（播放列表）启用，其它弹窗行为完全不变
  const translateY = useRef(new Animated.Value(animated ? SLIDE_Y : 0)).current
  // 第112轮：关闭时遮罩与面板同步淡出。灰色遮罩（rgba(50,50,50,.2)）在面板滑出的
  // 180ms 里还挂在屏上，用户看到「底部一条灰色长条 0.2-1s 才消失」。同步淡出后
  // 灰色随动画渐进消失，不再有滞留灰条。非 animated 弹窗遮罩恒为 1（原行为）。
  const maskOpacity = useRef(new Animated.Value(animated ? 0 : 1)).current
  const closingRef = useRef(false)
  const animatedRef = useRef(animated)
  animatedRef.current = animated

  const setTrackedVisible = (_visible: boolean) => {
    if (visibleRef.current == _visible) return
    visibleRef.current = _visible
    if (_visible) markPopupOpen()
    else markPopupClose()
    setVisible(_visible)
    onVisibleChangeRef.current?.(_visible)
  }

  // 第113轮：卸载兜底（与 Modal.tsx 同款）。弹窗在打开状态被宿主卸载时
  // （如播放详情页被 pop、宿主条件渲染翻转），setTrackedVisible(false) 永远
  // 不会再执行 → popupGuard 计数永久泄漏 → isAnyPopupOpen() 恒 true →
  // 封面区下滑返回失效（按钮区不检查守卫所以正常），重启 App 才恢复。
  // 卸载时若仍标记为打开，必须归还计数。
  useEffect(() => {
    return () => {
      if (visibleRef.current) {
        visibleRef.current = false
        markPopupClose()
      }
    }
  }, [])

  // 统一关闭入口：animated 时先滑出屏幕、动画结束才真正卸载内容；否则瞬间关闭（原行为）。
  // 所有关闭路径（返回键 / 背景 / 关闭键 / 顶部下拉 / 外部 setVisible(false)）都走这里，
  // 避免顶部下拉自身动画与外部 setVisible(false) 双重播放。
  const requestClose = () => {
    if (closingRef.current || !visibleRef.current) return
    if (!animatedRef.current) {
      setTrackedVisible(false)
      onPullCloseRef.current?.()
      return
    }
    closingRef.current = true
    translateY.stopAnimation()
    Animated.parallel([
      Animated.timing(translateY, { toValue: SLIDE_Y, duration: CLOSE_DURATION, useNativeDriver: true }),
      Animated.timing(maskOpacity, { toValue: 0, duration: CLOSE_DURATION, useNativeDriver: true }),
    ]).start(({ finished }) => {
      closingRef.current = false
      translateY.setValue(0)
      maskOpacity.setValue(1)
      if (finished) {
        setTrackedVisible(false)
        onPullCloseRef.current?.()
      }
    })
  }
  const requestCloseRef = useRef(requestClose)
  requestCloseRef.current = requestClose

  // 打开动画统一由 imperative setVisible(true) 负责（先置屏幕外再 timing 滑入），
  // 这里不再用 effect 重复跑一遍，避免把进行中的滑入动画重置回起点造成顿挫。

  // 返回键：弹窗打开时拦截（后注册的监听先触发 → 上层子弹窗先关，符合层级直觉）
  useEffect(() => {
    if (!visible || !keyHide) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      requestCloseRef.current()
      return true
    })
    return () => sub.remove()
  }, [visible, keyHide])

  useImperativeHandle(ref, () => ({
    setVisible(_visible: boolean) {
      if (_visible) {
        closingRef.current = false
        if (animatedRef.current) {
          translateY.stopAnimation()
          translateY.setValue(SLIDE_Y)
          maskOpacity.setValue(0)
          setTrackedVisible(true)
          Animated.parallel([
            Animated.timing(translateY, { toValue: 0, duration: OPEN_DURATION, useNativeDriver: true }),
            Animated.timing(maskOpacity, { toValue: 1, duration: OPEN_DURATION, useNativeDriver: true }),
          ]).start()
        } else {
          setTrackedVisible(true)
        }
      } else {
        requestCloseRef.current()
      }
    },
  }))

  // 标题栏下拉关闭（与 Popup 相同）
  const pullingRef = useRef(false)
  const headerPanResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => {
      if (onPullClose == null) return false
      return g.dy > 12 && Math.abs(g.dy) > Math.abs(g.dx)
    },
    onPanResponderGrant: () => {
      pullingRef.current = true
      translateY.setValue(0)
    },
    onPanResponderMove: (_, g) => {
      if (!pullingRef.current) return
      if (g.dy > 0) translateY.setValue(g.dy)
    },
    onPanResponderRelease: (_, g) => {
      if (!pullingRef.current) return
      pullingRef.current = false
      if (g.dy > CLOSE_Y_THRESHOLD || (g.dy > 40 && g.vy > 1.2)) {
        if (animatedRef.current) {
          // animated 面板：从当前跟手位移继续滑出，走统一关闭入口（不重复动画）
          requestCloseRef.current()
        } else {
          Animated.timing(translateY, { toValue: 900, duration: 170, useNativeDriver: true }).start(({ finished }) => {
            translateY.setValue(0)
            if (finished) onPullCloseRef.current?.()
          })
        }
      } else {
        Animated.spring(translateY, { toValue: 0, speed: 24, bounciness: 4, useNativeDriver: true }).start()
      }
    },
    onPanResponderTerminate: () => {
      pullingRef.current = false
      Animated.spring(translateY, { toValue: 0, speed: 24, bounciness: 4, useNativeDriver: true }).start()
    },
  })).current

  // 常驻挂载改为「隐藏时整体卸载」（第61轮）：
  // 原因①：多份带 elevation 的隐藏覆盖层在部分机型上留下渲染残留（用户实测：
  // 开关一次「更多功能」后屏幕左上角多出一横）；原因②：popup 级 toast 宿主
  // 常驻挂载导致 popupHostCount 永不归零，screen 宿主永远自我隐藏，
  // 播放详情页上所有 toast（拉黑/收藏/下载提示等）全部不可见。
  // 卸载后这两类问题同时消失；面板状态本就每次 show() 重新初始化，无损失。
  const containerStyle = useMemo<ViewStyle>(() => ({
    ...styles.container,
    paddingBottom: keyboardShown ? keyboardHeight : 0,
  }), [keyboardShown, keyboardHeight])

  if (!visible) return null

  return (
    <View style={containerStyle}>
      <TouchableWithoutFeedback onPress={bgHide ? () => requestClose() : undefined}>
        <Animated.View style={{ ...styles.mask, top: statusBarHeight, opacity: maskOpacity }} />
      </TouchableWithoutFeedback>
      <Animated.View
        style={{
          ...styles.panel,
          backgroundColor: theme['c-content-background'],
          transform: [{ translateY }],
          ...panelStyle,
        }}
      >
        <View style={styles.touchShield} onStartShouldSetResponder={() => true} />
        <View style={styles.header} {...headerPanResponder.panHandlers}>
          <Text size={13} style={styles.title} numberOfLines={1}>{title}</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={() => requestClose()}>
            <Icon name="close" style={{ color: theme['c-font-label'] }} size={12} />
          </TouchableOpacity>
        </View>
        {children}
      </Animated.View>
      <AppToastHost level="popup" />
    </View>
  )
})

const styles = createStyle({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'flex-end',
    zIndex: 100,
  },
  mask: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    backgroundColor: 'rgba(50,50,50,.2)',
  },
  panel: {
    width: '100%',
    maxHeight: '78%',
    minHeight: '20%',
    flexGrow: 0,
    flexShrink: 1,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    elevation: 8,
  },
  touchShield: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  header: {
    flex: 0,
    flexDirection: 'row',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  title: {
    paddingLeft: 10,
    paddingRight: 25,
    paddingTop: 10,
    paddingBottom: 10,
  },
  closeBtn: {
    position: 'absolute',
    right: 0,
    height: 30,
    width: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
