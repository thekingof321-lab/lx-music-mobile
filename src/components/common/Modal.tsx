// import { createStyle } from '@/utils/tools'
import { useImperativeHandle, forwardRef, useState, useMemo, useRef, useEffect } from 'react'
import { Modal, TouchableWithoutFeedback, View, type ModalProps as _ModalProps } from 'react-native'
import { useStatusbarHeight } from '@/store/common/hook'
import { markPopupOpen, markPopupClose } from '@/utils/popupGuard'
// import { useWindowSize } from '@/utils/hooks'

// const styles = createStyle({
//   container: {
//     flex: 1,
//   },
//   // mask: {
//   //   position: 'absolute',
//   //   top: 0,
//   //   left: 0,
//   //   bottom: 0,
//   //   right: 0,
//   //   // width: '100%',
//   //   // height: '100%',
//   // },
// })

export interface ModalProps extends Omit<_ModalProps, 'visible'> {
  onHide?: () => void
  /**
   * 按返回键是否隐藏
   */
  keyHide?: boolean
  /**
   * 点击背景是否隐藏
   */
  bgHide?: boolean
  /**
   * 背景颜色
   */
  bgColor?: string
  /**
   * 是否填充状态栏
   */
  statusBarPadding?: boolean
}


export interface ModalType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<ModalType, ModalProps>(({
  onHide = () => {},
  keyHide = true,
  bgHide = true,
  bgColor = 'rgba(0,0,0,0)',
  statusBarPadding = true,
  children,
  ...props
}: ModalProps, ref) => {
  const [visible, setVisible] = useState(false)
  // const { window: windowSize } = useWindowSize()
  const statusBarHeight = useStatusbarHeight()
  const visibleRef = useRef(false)
  visibleRef.current = visible
  // 卸载兜底：防止异常卸载路径漏掉计数导致详情页手势永久让位
  useEffect(() => () => {
    if (visibleRef.current) markPopupClose()
  }, [])
  // 所有开/关路径统一走这里，向 popupGuard 汇报，供播放详情页手势让位判断
  const setTrackedVisible = (_visible: boolean) => {
    if (visible == _visible) return
    if (_visible) markPopupOpen()
    else markPopupClose()
    setVisible(_visible)
    if (!_visible) onHide()
  }
  const handleRequestClose = () => {
    if (keyHide) {
      setTrackedVisible(false)
    }
  }
  const handleBgClose = () => {
    if (bgHide) {
      setTrackedVisible(false)
    }
  }

  useImperativeHandle(ref, () => ({
    setVisible(_visible: boolean) {
      setTrackedVisible(_visible)
    },
  }))

  const memoChildren = useMemo(() => children, [children])

  return (
    <Modal
      animationType="fade"
      transparent={true}
      hardwareAccelerated={true}
      statusBarTranslucent={true}
      visible={visible}
      onRequestClose={handleRequestClose}
      {...props}
    >
      {/* <StatusBar /> */}
      {/* <View style={{ flex: 1, paddingTop: statusBarPadding ? StatusBar.currentHeight : 0 }}> */}
      {/* 第47轮重构：遮罩与内容分离。此前 TouchableWithoutFeedback 包住全部 children，
          RN Android 上普通 View 不消费触摸，面板内空白点击会穿透到背景层触发 bgHide——
          被迫给面板加 onStartShouldSetResponder 拦截，副作用是干扰面板内 ScrollView 滚动。
          现在背景触摸层独立（children 之外），面板内点击根本到不了背景层；
          面板空白穿透（不消费触摸的 View）落在背景层上会触发 bgHide，
          由 Popup 给面板包消费触摸的 TouchableWithoutFeedback 解决。 */}
      <View style={{ flex: 1, paddingTop: statusBarPadding ? statusBarHeight : 0, backgroundColor: bgColor }}>
        <TouchableWithoutFeedback onPress={handleBgClose}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        </TouchableWithoutFeedback>
        {memoChildren}
      </View>
      {/* </View> */}
    </Modal>
  )
})
