// import { createStyle } from '@/utils/tools'
import { useImperativeHandle, forwardRef, useState, useMemo, useRef, useEffect } from 'react'
import { AppState, Modal, TouchableWithoutFeedback, View, type ModalProps as _ModalProps } from 'react-native'
import { useStatusbarHeight } from '@/store/common/hook'
import { markPopupOpen, markPopupClose } from '@/utils/popupGuard'
import { log } from '@/utils/log'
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

// ===== 第57轮：卡死真因（第56轮自己引入的回归）=====
// 日志实证（2026/12/7 12:33 那次）：`[popup] 打开弹窗=1` 之后再无任何日志，
// 连 `[lifecycle] AppState=background` 和 `[panel] 后台自动收起` 都没打出来。
// 而 ControlBtn 的生命周期监听注册在 Modal 全局监听之后——说明 JS 就是在
// Modal 的 AppState 回调里卡死的。
// 第56轮 close() 里无条件 `setInstanceKey(k+1)`：AppState 一变，把「所有注册过的
// Modal」全部卸载重建。播放详情页常驻挂载着 更多面板/音效/定时/播放设置/播放列表/
// 歌曲菜单/几个添加弹窗…一帧内连续几十次原生 Dialog dismiss + show，Android 窗口栈
// 直接错乱/卡在 UI 线程 → 界面全死、音频照响（native 层）。
// 这就解释了「第一次刚装完用更多功能弹窗后，切程序/熄屏回来就卡死」——注册的
// 弹窗越多、窗口重建风暴越大，越容易卡死，且频率极高。
// 本轮修正：
//  ① close() 只在「确实可见」时关；不可见的绝不触碰（消除窗口重建风暴）。
//  ② 彻底移除 instanceKey 强制重建机制——正常 dismiss 就够，重建才是灾难源。
//  ③ AppState 只在离开 active 时清场，回前台不再动（回前台清场是第二次风暴）。
//  ④ 保留 animationType='none' 与「后台拒绝创建窗口」。
type ModalHandle = { close: () => boolean }
const modalHandles = new Set<ModalHandle>()
let appStateHookInited = false
const ensureAppStateHook = () => {
  if (appStateHookInited) return
  appStateHookInited = true
  AppState.addEventListener('change', state => {
    // 只有「离开前台」才需要清场；回前台时弹窗早已全关，再遍历一次就是多余窗口操作
    if (state == 'active') return
    let closed = 0
    for (const handle of modalHandles) {
      try {
        if (handle.close()) closed++
      } catch {}
    }
    // 数量写进日志：下次若再卡死，看一眼这行就知道是不是又出现窗口风暴
    if (closed > 0) log.info(`[popup] 后台清场 关闭=${closed}`)
  })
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
  // 第55轮：visibleRef 由 setTrackedVisible 同步维护（不再每帧从 state 覆盖），
  // 避免「rAF 延迟回调 / AppState 竞态」读到 stale 值导致重复计数或漏关。
  const onHideRef = useRef(onHide)
  onHideRef.current = onHide

  // 所有开/关路径统一走这里，向 popupGuard 汇报，供播放详情页手势让位判断
  const setTrackedVisible = (_visible: boolean) => {
    if (visibleRef.current == _visible) return
    // 后台/锁屏期间禁止创建 Modal 原生窗口——Activity 已 stop 时创建 Dialog 会把
    // UI 线程卡死。注意 initial 状态是 unknown，不能一并拒绝，否则首次点击打不开弹窗。
    if (_visible && (AppState.currentState === 'background' || AppState.currentState === 'inactive')) {
      log.info(`[popup] 后台拒绝打开 (state=${AppState.currentState})`)
      return
    }
    visibleRef.current = _visible
    if (_visible) markPopupOpen()
    else markPopupClose()
    setVisible(_visible)
    if (!_visible) onHideRef.current()
  }

  // 第57轮：注册全局句柄（只在离开前台时被调用一次）+ 卸载兜底。
  // close() 返回「这次是否真的关了一个弹窗」，便于日志统计窗口操作次数。
  const handleRef = useRef<ModalHandle | null>(null)
  if (!handleRef.current) {
    handleRef.current = {
      close: () => {
        // 关键：不可见的弹窗一个字节都不要碰。之前无条件重建原生窗口 =
        // 切后台瞬间几十个 Dialog 反复 dismiss/show = UI 线程卡死（卡死真因）。
        if (!visibleRef.current) return false
        setTrackedVisible(false)
        return true
      },
    }
  }
  useEffect(() => {
    ensureAppStateHook()
    const handle = handleRef.current!
    modalHandles.add(handle)
    return () => {
      modalHandles.delete(handle)
      if (visibleRef.current) {
        visibleRef.current = false
        markPopupClose()
      }
    }
  }, [])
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

  // 第56轮根治卡死：animationType 强制 none。放在 {...props} 之后覆盖业务传入的
  // fade——fade 原生动画在切后台/熄屏时冻结 → 弹窗卡在半透明吞触摸状态 → 全界面假死。
  // 第57轮：去掉 key 强制重建（那是卡死真因，见文件头注释）。
  return (
    <Modal
      transparent={true}
      hardwareAccelerated={true}
      statusBarTranslucent={true}
      visible={visible}
      onRequestClose={handleRequestClose}
      {...props}
      animationType="none"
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
