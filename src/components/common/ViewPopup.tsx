import { forwardRef, useImperativeHandle, useRef, useState, useEffect, useMemo } from 'react'
import {
  Animated, BackHandler, TouchableOpacity, TouchableWithoutFeedback, View,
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
  children: React.ReactNode
}

const CLOSE_Y_THRESHOLD = 90

export default forwardRef<ViewPopupType, ViewPopupProps>(({
  title = '',
  bgHide = true,
  keyHide = true,
  onPullClose,
  panelStyle,
  onVisibleChange,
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

  const setTrackedVisible = (_visible: boolean) => {
    if (visibleRef.current == _visible) return
    visibleRef.current = _visible
    if (_visible) markPopupOpen()
    else markPopupClose()
    setVisible(_visible)
    onVisibleChangeRef.current?.(_visible)
  }

  // 返回键：弹窗打开时拦截（后注册的监听先触发 → 上层子弹窗先关，符合层级直觉）
  useEffect(() => {
    if (!visible || !keyHide) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setTrackedVisible(false)
      onPullCloseRef.current?.()
      return true
    })
    return () => sub.remove()
  }, [visible, keyHide])

  useImperativeHandle(ref, () => ({
    setVisible(_visible: boolean) {
      setTrackedVisible(_visible)
    },
  }))

  // 标题栏下拉关闭（与 Popup 相同）
  const translateY = useRef(new Animated.Value(0)).current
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
        Animated.timing(translateY, { toValue: 900, duration: 170, useNativeDriver: true }).start(({ finished }) => {
          translateY.setValue(0)
          if (finished) onPullCloseRef.current?.()
        })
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
      <TouchableWithoutFeedback onPress={bgHide ? () => { setTrackedVisible(false); onPullCloseRef.current?.() } : undefined}>
        <View style={{ ...styles.mask, top: statusBarHeight }} />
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
          <TouchableOpacity style={styles.closeBtn} onPress={() => { setTrackedVisible(false); onPullCloseRef.current?.() }}>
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
