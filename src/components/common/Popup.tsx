import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import { Animated, View, TouchableOpacity, PanResponder } from 'react-native'

import Modal, { type ModalType } from './Modal'
import { AppToastHost } from './AppToast'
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
  /** 即开即关（第54轮）：Modal 动画直接置 none，收到命令立即显示/消失。
   *  「更多」面板与其四个功能弹窗使用——用户要求 0 延迟无动画。 */
  instant?: boolean
  /** 标题栏下拉关闭：在标题栏区域向下拖动（超过阈值/快滑）即关闭弹窗。
   *  第45轮回撤说明：内容区下拉关闭会让「内容在顶部时的小幅滚动/点击」误关弹窗，
   *  且面板内抢手势会吞掉按钮点击——已整体移除，仅保留标题栏区域的跟手下拉。 */
  onPullClose?: () => void
  children: React.ReactNode
}

export interface PopupType {
  setVisible: (visible: boolean) => void
}

const CLOSE_Y_THRESHOLD = 90

export default forwardRef<PopupType, PopupProps>(({
  onHide = () => {},
  keyHide = true,
  bgHide = true,
  closeBtn = true,
  position = 'bottom',
  title = '',
  instant = false,
  onPullClose,
  children,
}: PopupProps, ref) => {
  const theme = useTheme()
  const { keyboardShown, keyboardHeight } = useKeyboard()
  const statusBarHeight = useStatusbarHeight()

  const modalRef = useRef<ModalType>(null)

  // ===== 标题栏下拉关闭：只挂在 header 视图上，内容区完全不参与手势 =====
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
          if (finished) onPullClose?.()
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

  useImperativeHandle(ref, () => ({
    setVisible(visible: boolean) {
      if (!visible) translateY.setValue(0)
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
    <Modal onHide={onHide} keyHide={keyHide} bgHide={bgHide} bgColor="rgba(50,50,50,.2)" animationType={instant ? 'none' : 'fade'} ref={modalRef}>
      <View style={{ ...styles.centeredView, ...centeredViewStyle, paddingBottom: keyboardShown ? keyboardHeight : 0 }}>
        {/* 第48轮：TWBF 换成「触摸盾」——面板内空白点击由盾层（absoluteFill）消费，
            不会穿透到 Modal 背景层误关；盾层不再包裹 children，
            ScrollView / PanResponder 的滚动与滚动手势完全不受影响。
            面板外遮罩点击关闭、右上角 X、标题栏下拉关闭均保留。 */}
        <Animated.View
          style={{ ...styles.modalView, ...modalViewStyle, backgroundColor: theme['c-content-background'], transform: [{ translateY }] }}
        >
          <View style={styles.touchShield} onStartShouldSetResponder={() => true} />
          <View style={styles.header} {...headerPanResponder.panHandlers}>
            <Text size={13} style={styles.title} numberOfLines={1}>{title}</Text>
            {closeBtnComponent}
          </View>
          {children}
        </Animated.View>
      </View>
      {/* 第52轮：toast 弹窗宿主——普通 View（pointerEvents none 不挡操作），
          挂载在弹窗 Modal 内部，天然盖在弹窗内容之上；挂载期间 screen 宿主自动隐藏 */}
      <AppToastHost level="popup" />
    </Modal>
  )
})
