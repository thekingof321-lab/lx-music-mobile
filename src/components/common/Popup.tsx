import { forwardRef, useImperativeHandle, useMemo, useRef, useState, useEffect, createContext, useContext, useCallback } from 'react'
import { Animated, View, TouchableOpacity } from 'react-native'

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

/** 弹窗内部滚动容器专用：把主 ScrollView/FlatList 的滚动状态汇报给下拉关闭逻辑。
 *  用法：const sc = usePopupScroll()
 *  <ScrollView scrollEnabled={sc.enabled} onScroll={sc.onScroll} onMomentumScrollEnd={sc.onScroll} /> */
export const PopupScrollCtx = createContext<{
  enabled: boolean
  onScroll: (e: { nativeEvent: { contentOffset: { y: number } } }) => void
  reset: () => void
}>({ enabled: true, onScroll: () => {}, reset: () => {} })

export const usePopupScroll = () => useContext(PopupScrollCtx)

const CLOSE_Y_THRESHOLD = 150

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

  // ===== 下拉关闭 =====
  const [scrollOn, setScrollOn] = useState(true)
  const scrollOnRef = useRef(true)
  const neverScrolledRef = useRef(true)
  const startPageYRef = useRef(0)
  const dyRef = useRef(0)
  const moveCountRef = useRef(0)
  const pullingRef = useRef(false)
  const translateY = useRef(new Animated.Value(0)).current

  const handleScroll = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    const y = e?.nativeEvent?.contentOffset?.y ?? 0
    neverScrolledRef.current = false
    const on = y > 2
    scrollOnRef.current = on
    setScrollOn(on)
  }, [])

  const resetScroll = useCallback(() => {
    neverScrolledRef.current = true
    scrollOnRef.current = true
    setScrollOn(true)
  }, [])

  const scrollCtx = useMemo(() => ({ enabled: scrollOn, onScroll: handleScroll, reset: resetScroll }), [scrollOn, handleScroll, resetScroll])

  // 内容允许关闭：在顶部（或从未滚动过）→ 下拉手势由面板本身处理。
  // modalView 是 start responder：空白区的 move、以及滚到顶被禁用的 ScrollView 区域的 move 都会到这里。
  const canPullDown = () => onPullClose != null && !pullingRef.current && (!scrollOnRef.current || neverScrolledRef.current)

  const handleGrant = (e: { nativeEvent: { pageY: number } }) => {
    pullingRef.current = canPullDown()
    startPageYRef.current = e?.nativeEvent?.pageY ?? 0
    dyRef.current = 0
    moveCountRef.current = 0
  }

  const handleMove = (e: { nativeEvent: { pageY: number } }) => {
    if (!onPullClose || !pullingRef.current) return
    const dy = (e?.nativeEvent?.pageY ?? 0) - startPageYRef.current
    moveCountRef.current++
    // 面板上滑（想滚内容）且此前未滚动：恢复内部滚动并放弃本次下拉
    if (dy < -24 && dyRef.current < 1) {
      pullingRef.current = false
      translateY.setValue(0)
      return
    }
    dyRef.current = Math.max(0, dy)
    if (dy > 0) translateY.setValue(dy)
  }

  const handleRelease = () => {
    if (!onPullClose || !pullingRef.current) return
    pullingRef.current = false
    const dy = dyRef.current
    if (dy > CLOSE_Y_THRESHOLD || (dy > 70 && moveCountRef.current < 8)) {
      Animated.timing(translateY, { toValue: 900, duration: 170, useNativeDriver: true }).start(({ finished }) => {
        translateY.setValue(0)
        if (finished) onPullClose()
      })
    } else {
      Animated.spring(translateY, { toValue: 0, speed: 24, bounciness: 4, useNativeDriver: true }).start()
    }
  }

  const handleTerminate = () => {
    pullingRef.current = false
    dyRef.current = 0
    Animated.spring(translateY, { toValue: 0, speed: 24, bounciness: 4, useNativeDriver: true }).start()
  }

  useImperativeHandle(ref, () => ({
    setVisible(visible: boolean) {
      if (visible) {
        neverScrolledRef.current = true
        scrollOnRef.current = true
        setScrollOn(true)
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
            onStartShouldSetResponder={() => true}
            onResponderGrant={handleGrant}
            onResponderMove={handleMove}
            onResponderRelease={handleRelease}
            onResponderTerminate={handleTerminate}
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
