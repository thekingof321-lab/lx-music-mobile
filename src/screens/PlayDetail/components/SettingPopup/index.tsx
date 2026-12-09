import { forwardRef, useEffect, useImperativeHandle, useRef, type ComponentType } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Popup, { type PopupType, type PopupProps } from '@/components/common/Popup'
import ViewPopup from '@/components/common/ViewPopup'
import { detailPopups } from '../../popupRegistry'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { usePullClose } from '@/utils/hooks/usePullClose'
import { createStyle } from '@/utils/tools'

import SettingLyricProgress from './settings/SettingLyricProgress'
import SettingPlaybackRate from './settings/SettingPlaybackRate'
import SettingLrcFontSize from './settings/SettingLrcFontSize'
import SettingLrcAlign from './settings/SettingLrcAlign'

export interface SettingPopupProps extends Omit<PopupProps, 'children'> {
  direction: 'vertical' | 'horizontal'
  /** 第60轮：渲染为 ViewPopup 纯 View 覆盖层（零原生窗口），需挂在屏幕根组件 */
  viewMode?: boolean
  /** 第60轮：注册到 PlayDetail 弹窗注册表 */
  registerKey?: 'setting'
  /** 嵌入统一设置面板：只渲染内容，外壳/收起条由 SettingsHub 提供 */
  embedded?: boolean
  /** embedded 时上报内容区纵向滚动位置（供 hub 判定下滑返回是否在顶部） */
  onEmbeddedScroll?: (y: number) => void
  /** embedded 时内容区下滑返回（播放列表同款原生 drag 方案） */
  embeddedPullClose?: () => void
}

export interface SettingPopupType {
  show: () => void
  hide: () => void
}

export default forwardRef<SettingPopupType, SettingPopupProps>(({ direction, viewMode = false, registerKey, embedded = false, onEmbeddedScroll, embeddedPullClose, ...props }, ref) => {
  const popupRef = useRef<PopupType>(null)
  // console.log('render import export')
  const t = useI18n()
  const theme = useTheme()

  // 第56轮：改常驻挂载（去掉 visible 条件渲染）。条件挂载会让每次打开都新建原生
  // Dialog、关闭即销毁——频繁切换 + fade 动画导致窗口栈错乱卡死；且 show() 里
  // setVisible(true) 是异步的，同一 tick 内 popupRef 还是 null，需点两次才打开。
  // 常驻挂载后 ref 一直有效，开关只走 Modal visible，原生窗口只创建一次。
  // 第61轮：注册移到 useEffect（useImperativeHandle 工厂在未传 ref 时不执行，
  // 导致 detailPopups.setting 永远是 null、面板按钮点了没反应）。
  useImperativeHandle(ref, () => ({
    show() {
      popupRef.current?.setVisible(true)
    },
    hide() {
      popupRef.current?.setVisible(false)
    },
  }))

  useEffect(() => {
    if (!registerKey) return
    const handle: SettingPopupType = {
      show() {
        popupRef.current?.setVisible(true)
      },
      hide() {
        popupRef.current?.setVisible(false)
      },
    }
    ;(detailPopups as Record<string, unknown>)[registerKey] = handle
    return () => {
      if ((detailPopups as Record<string, unknown>)[registerKey] == handle) {
        ;(detailPopups as Record<string, unknown>)[registerKey] = null
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerKey])


  // 第60轮：viewMode 时渲染 ViewPopup（零原生窗口）；否则保持 Popup（横屏等场景）
  const PopupComp = (viewMode ? ViewPopup : Popup) as ComponentType<any>
  // 内容区（三页共用）：嵌入统一面板时只返回这段，外壳/收起条由 SettingsHub 提供
  // 第112轮：embedded 时内容区下滑返回（通道1：播放列表同款原生 drag 方案）
  const onPullCloseRef = useRef<() => void>(() => {})
  onPullCloseRef.current = embeddedPullClose ?? (() => {})
  const { setScrollY: pullSetScrollY, dragHandlers: pullDragHandlers } = usePullClose(() => { if (embedded) onPullCloseRef.current() })
  const content = (
    <ScrollView
      onScroll={e => {
        pullSetScrollY(e.nativeEvent.contentOffset.y)
        if (embedded && onEmbeddedScroll) onEmbeddedScroll(e.nativeEvent.contentOffset.y)
      }}
      scrollEventThrottle={16}
      {...(embedded ? pullDragHandlers : null)}>
      <>
        <SettingLyricProgress />
        <SettingPlaybackRate />
        <SettingLrcFontSize direction={direction} />
        <SettingLrcAlign />
      </>
    </ScrollView>
  )
  if (embedded) return content

  return (
    <PopupComp ref={popupRef} title={t('play_detail_setting_title')} onPullClose={() => popupRef.current?.setVisible(false)} {...props}>
      {content}
      {/* 底部收起面板栏（第47轮） */}
      <View style={{ ...styles.footerBar, borderTopColor: 'rgba(128,128,128,0.2)' }}>
        <TouchableOpacity activeOpacity={0.7} style={styles.footerCollapse} onPress={() => popupRef.current?.setVisible(false)}>
          <Icon name="chevron-right" size={14} color={theme['c-font-label']} style={{ transform: [{ rotate: '90deg' }] }} />
          <Text size={12} color={theme['c-font-label']}>收起面板</Text>
        </TouchableOpacity>
      </View>
    </PopupComp>
  )
})

const styles = createStyle({
  footerBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 4,
  },
  footerCollapse: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
})
