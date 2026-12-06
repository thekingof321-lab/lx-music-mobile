import { forwardRef, useImperativeHandle, useMemo, useRef, useEffect, createContext, useContext, useCallback } from 'react'
import { Animated, View, TouchableOpacity, PanResponder } from 'react-native'

import Modal, { type ModalType } from './Modal'
import { Icon } from '@/components/common/Icon'
import { useKeyboard } from '@/utils/hooks'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import Text from './Text'
import { useStatusbarHeight } from '@/store/common/hook'

const styles = createStyle({
  centeredView: {
    flex: 1,
    // justifyContent: 'flex-end',
    // alignItems: 'center',
  },
  modalView: {
    elevation: 6,
    flexGrow: 0,
    flexShrink: 1,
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
    // lineHeight: 20,
  },
  closeBtn: {
    position: 'absolute',
    right: 0,
    // borderTopRightRadius: 8,
    flexGrow: 0,
    flexShrink: 0,
    height: 30,
    width: 30,
    justifyContent: 'center',
    alignItems: 'center',
    // backgroundColor: '#eee',
  },
})

export interface PopupProps {
  onHide?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  position?: 'top' | 'left' | 'right' | 'bottom'
  title?: string
  /** 下拉关闭：传入后，内容滚到顶部再继续下拉（超过阈值/快滑）即关闭弹窗 */
  onPullClose?: () => void
  children: React.ReactNode
}

export interface PopupType {
  setVisible: (visible: boolean) => void
}

/** 弹窗内部滚动容器专用：把主 ScrollView/FlatList 的滚动偏移汇报给下拉关闭逻辑，
 *  并允许特殊区域（如定时滚轮）声明「不要在这里激活下拉关闭」。
 *  用法：
 *  <ScrollView onScroll={sc.onScroll} onMomentumScrollEnd={sc.onScroll} />
 *  滚轮等区域：useEffect(() => { sc.setLock(true); return () => sc.setLock(false) }, []) */
export const PopupScrollCtx = createContext<{
  onScroll: (e: { nativeEvent: { contentOffset: { y: number } } }) => void
  setLock: (locked: boolean) => void
  reset: () => void
}>({ onScroll: () => {}, setLock: () => {}, reset: () => {} })

export const usePopupScroll = () => useContext(PopupScrollCtx)

const CLOSE_Y_THRESHOLD = 130
const SCROLL_IDLE_MS = 260

export default forwardRef<PopupType, PopupProps>(({
  onHide = () => {},
  keyHide = true,
  bgHide = true,
  closeBtn = true,
  position = 'bottom',
  title = '',
  onPullClose,
  children,
}: PopupProps, ref) => {
  const theme = useTheme()
  const { keyboardShown, keyboardHeight } = useKeyboard()
  const statusBarHeight = useStatusbarHeight()

  const modalRef = useRef<ModalType>(null)

  // ===== 下拉关闭（第44轮重做）=====
  // 内容区滚动偏移：主滚动容器通过 ctx.onScroll 汇报。偏移 <= 2（即滚动到顶/无滚动内容）时，
  // 向下的手势才会激活「跟手下拉关闭」；列表在中间位置滑动时完全不参与，正常滚动。
  // 滚轮等自身需要滚动的区域通过 ctx.setLock 声明排除。
  const offsetRef = useRef(0)
  const lastScrollAtRef = useRef(0)
  const lockCountRef = useRef(0)
  const pullingRef = useRef(false)
  const startPageYRef = useRef(0)
  const dyRef = useRef(0)
  const moveCountRef = useRef(0)
  const translateY = useRef(new Animated.Value(0)).current

  const handleScroll = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    const y = e?.nativeEvent?.contentOffset?.y
    if (typeof y == 'number') offsetRef.current = y
    lastScrollAtRef.current = Date.now()
  }, [])

  const setLock = useCallback((locked: boolean) => {
    lockCountRef.current = Math.max(0, lockCountRef.current + (locked ? 1 : -1))
  }, [])

  const resetScroll = useCallback(() => {
    offsetRef.current = 0
    lastScrollAtRef.current = 0
  }, [])

  const scrollCtx = useMemo(() => ({ onScroll: handleScroll, setLock, reset: resetScroll }), [handleScroll, setLock, resetScroll])

  const canPullDown = () => {
    if (onPullClose == null || pullingRef.current) return false
    if (lockCountRef.current > 0) return false
    if (Date.now() - lastScrollAtRef.current < SCROLL_IDLE_MS) return false
    return offsetRef.current <= 2
  }

  // 注意：不要用 onStartShouldSetResponder={() => true}——它会在 grant 阶段抢占整个面板，
  // 导致面板内的按钮点击被吞、滚轮/滑条无法操作（第43轮弹窗按钮不灵的根因）。
  // 这里只在「内容处于顶部且出现向下位移」的 move 阶段竞争 responder。
  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => {
      return canPullDown() && g.dy > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2
    },
    onPanResponderGrant: (e, _g) => {
      pullingRef.current = true
      startPageYRef.current = e.nativeEvent.pageY
      dyRef.current = 0
      moveCountRef.current = 0
    },
    onPanResponderMove: (_, g) => {
      if (!pullingRef.current) return
      const dy = g.dy
      moveCountRef.current++
      // 拉低后改为上滑（想滚内容）：放弃本次下拉并复位，让 ScrollView 接管
      if (dy < -20 && dyRef.current < 1) {
        pullingRef.current = false
        translateY.setValue(0)
        return
      }
      dyRef.current = Math.max(0, dy)
      if (dy > 0) translateY.setValue(dy)
    },
    onPanResponderRelease: () => {
      if (!pullingRef.current) return
      pullingRef.current = false
      const dy = dyRef.current
      if (dy > CLOSE_Y_THRESHOLD || (dy > 60 && moveCountRef.current < 8)) {
        Animated.timing(translateY, { toValue: 900, duration: 170, useNativeDriver: true }).start(({ finished }) => {
          translateY.setValue(0)
          if (finished) onPullClose?.()
        })
      } else {
        Animated.spring(translateY, { toValue: 0, speed: 24, bounciness: 4, useNativeDriver: true }).start()
      }
    },
    onPanResponderTerminate: () => {
      pullingRef.current = false
      dyRef.current = 0
      Animated.spring(translateY, { toValue: 0, speed: 24, bounciness: 4, useNativeDriver: true }).start()
    },
  })).current

  useImperativeHandle(ref, () => ({
    setVisible(visible: boolean) {
      if (visible) {
        offsetRef.current = 0
        lastScrollAtRef.current = 0
        translateY.setValue(0)
        pullingRef.current = false
      }
      modalRef.current?.setVisible(visible)
    },
  }))

  const closeBtnComponent = useMemo(() => closeBtn
    ? <TouchableOpacity style={styles.closeBtn} onPress={() => modalRef.current?.setVisible(false)}>
        <Icon name="close" style={{ color: theme['c-font-label'] }} size={12} />
      </TouchableOpacity>
    : null, [closeBtn, theme])

  const [centeredViewStyle, modalViewStyle] = useMemo(() => {
    switch (position) {
      case 'top':
        return [
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            top: 0,
            justifyContent: 'flex-start',
          },
          {
            width: '100%',
            maxHeight: '78%',
            minHeight: '20%',
            // backgroundColor: 'white',
          },
        ] as const
      case 'left':
        return [
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            top: 0,
            flexDirection: 'row',
            justifyContent: 'flex-start',
          },
          {
            minWidth: '45%',
            maxWidth: '78%',
            height: '100%',
            paddingTop: statusBarHeight,
            // backgroundColor: 'white',
          },
        ] as const
      case 'right':
        return [
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            top: 0,
            flexDirection: 'row',
            justifyContent: 'flex-end',
          },
          {
            minWidth: '45%',
            maxWidth: '78%',
            height: '100%',
            paddingTop: statusBarHeight,
            // backgroundColor: 'white',
          },
        ] as const
      case 'bottom':
      default:
        return [
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            top: 0,
            justifyContent: 'flex-end',
          },
          {
            width: '100%',
            maxHeight: '78%',
            minHeight: '20%',
            // backgroundColor: 'white',
            borderTopLeftRadius: 8,
            borderTopRightRadius: 8,
          },
        ] as const
    }
  }, [position, statusBarHeight])

  return (
    <PopupScrollCtx.Provider value={scrollCtx}>
      <Modal onHide={onHide} keyHide={keyHide} bgHide={bgHide} bgColor="rgba(50,50,50,.2)" ref={modalRef}>
        <View style={{ ...styles.centeredView, ...centeredViewStyle, paddingBottom: keyboardShown ? keyboardHeight : 0 }}>
          <Animated.View
            style={{ ...styles.modalView, ...modalViewStyle, backgroundColor: theme['c-content-background'], transform: [{ translateY }] }}
            {...panResponder.panHandlers}
          >
            <View style={styles.header}>
              <Text size={13} style={styles.title} numberOfLines={1}>{title}</Text>
              {closeBtnComponent}
            </View>
            {children}
          </Animated.View>
        </View>
      </Modal>
    </PopupScrollCtx.Provider>
  )
})
