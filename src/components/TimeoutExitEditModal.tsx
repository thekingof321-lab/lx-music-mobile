import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ScrollView, View, TouchableOpacity, Dimensions } from 'react-native'
import Popup, { type PopupType, usePopupScroll } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import CheckBoxItem from '@/screens/Home/Views/Setting/components/CheckBoxItem'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import settingState from '@/store/setting/state'
import { createStyle, toast } from '@/utils/tools'
import {
  cancelTimeoutExit, getTimeoutExitTime, onTimeUpdate,
  startTimeoutExit, stopTimeoutExit, useTimeoutExitTimeInfo,
} from '@/core/player/timeoutExit'
import { useI18n } from '@/lang'

// Popup 的 bottom 容器 maxHeight 为 78%，还要留出标题栏高度，故面板取 70% 屏高
const PANEL_HEIGHT = Math.round(Dimensions.get('window').height * 0.70)
const ITEM_H = 44

const formatTime = (time: number) => {
  let h = Math.trunc(time / 3600)
  let hStr = h ? h.toString() + ':' : ''
  time = time % 3600
  const m = Math.trunc(time / 60).toString().padStart(2, '0')
  const s = Math.trunc(time % 60).toString().padStart(2, '0')
  return `${hStr}${m}:${s}`
}

const PRESETS = [
  { label: '不开启', minutes: 0 },
  { label: '10 分钟', minutes: 10 },
  { label: '20 分钟', minutes: 20 },
  { label: '30 分钟', minutes: 30 },
  { label: '1 小时', minutes: 60 },
  { label: '自定义', minutes: -1 },
] as const

/** 数字滚轮：ScrollView + snap，中间高亮框（对齐酷狗自定义时间样式）。
 *  onScrollEndDrag 兜底慢拖（不触发 momentum 的情况），onMomentumScrollEnd 权威计算。 */
const Wheel = ({ data, value, onChange }: {
  data: number[], value: number, onChange: (v: number) => void
}) => {
  const theme = useTheme()
  const sc = usePopupScroll()
  const ref = useRef<ScrollView>(null)
  // 滚轮自身要响应上下拖动：向 Popup 声明本区域禁止激活「下拉关闭」，
  // 否则拖动滚轮会被面板的下拉关闭手势劫持（表现为滚不动、一拉就返回）
  useEffect(() => {
    sc.setLock(true)
    return () => sc.setLock(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // 初始滚动到当前值
  useEffect(() => {
    const idx = Math.max(0, data.indexOf(value))
    const timer = setTimeout(() => ref.current?.scrollTo({ y: idx * ITEM_H, animated: false }), 30)
    return () => clearTimeout(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const handleOffset = (offsetY: number) => {
    const idx = Math.round(offsetY / ITEM_H)
    const v = data[Math.max(0, Math.min(data.length - 1, idx))]
    if (v != null) onChange(v)
  }
  return (
    <View style={styles.wheel}>
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_H}
        decelerationRate="fast"
        nestedScrollEnabled
        contentContainerStyle={{ paddingVertical: ITEM_H * 2 }}
        onScrollEndDrag={e => handleOffset(e.nativeEvent.contentOffset.y)}
        onMomentumScrollEnd={e => handleOffset(e.nativeEvent.contentOffset.y)}
      >
        {data.map(v => (
          <View key={v} style={styles.wheelItem}>
            <Text size={v == value ? 20 : 15} color={v == value ? theme['c-primary'] : theme['c-font-label']}>
              {`${v < 10 ? '0' : ''}${v}`}
            </Text>
          </View>
        ))}
      </ScrollView>
      <View pointerEvents="none" style={{ ...styles.wheelHighlight, borderColor: theme['c-primary-alpha-500'] }} />
    </View>
  )
}

export const useTimeInfo = () => {
  const [exitTimeInfo, setExitTimeInfo] = useState({
    cancelText: '',
    confirmText: '',
    isPlayedStop: false,
    active: false,
  })
  const t = useI18n()

  useEffect(() => {
    let active: boolean | null = null
    const remove = onTimeUpdate((time, isPlayedStop) => {
      if (time < 0) {
        if (active) {
          setExitTimeInfo({ cancelText: isPlayedStop ? t('timeout_exit_btn_wait_cancel') : '', confirmText: '', isPlayedStop, active: false })
          active = false
        }
      } else {
        if (active !== true) {
          setExitTimeInfo({ cancelText: t('timeout_exit_btn_cancel'), confirmText: t('timeout_exit_btn_update'), isPlayedStop, active: true })
          active = true
        }
      }
    })
    return () => { remove() }
  }, [t])

  return exitTimeInfo
}

export interface TimeoutExitEditModalType {
  show: () => void
}

interface TimeoutExitEditModalProps {
  timeInfo: ReturnType<typeof useTimeInfo>
}

export default forwardRef<TimeoutExitEditModalType, TimeoutExitEditModalProps>(({ timeInfo }, ref) => {
  const theme = useTheme()
  const t = useI18n()
  const popupRef = useRef<PopupType>(null)
  const sc = usePopupScroll()
  const [visible, setVisible] = useState(false)
  const [mode, setMode] = useState<'presets' | 'custom'>('presets')
  const [selected, setSelected] = useState(0)
  const [hour, setHour] = useState(0)
  const [minute, setMinute] = useState(1)

  const closeApp = useSettingValue('player.timeoutExitCloseApp')
  const playedStop = useSettingValue('player.timeoutExitPlayed')
  const exitTimeInfo = useTimeoutExitTimeInfo()

  // 档位/滚轮页切换时重置滚动状态：滚轮页无主滚动容器，面板可直接下拉关闭
  useEffect(() => {
    sc.reset()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, visible])

  useImperativeHandle(ref, () => ({
    show() {
      setMode('presets')
      const saved = Number(settingState.setting['player.timeoutExit'])
      const idx = PRESETS.findIndex(p => p.minutes == saved)
      setSelected(idx >= 0 ? idx : 0)
      if (visible) popupRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => popupRef.current?.setVisible(true))
      }
    },
  }))

  const handleClose = () => popupRef.current?.setVisible(false)

  const applyTimer = (minutes: number) => {
    if (minutes <= 0) {
      if (timeInfo.isPlayedStop) cancelTimeoutExit()
      else if (timeInfo.active) { stopTimeoutExit(); toast(t('timeout_exit_tip_cancel')) }
      updateSetting({ 'player.timeoutExit': '' })
      handleClose()
      return
    }
    cancelTimeoutExit()
    startTimeoutExit(minutes * 60)
    toast(t('timeout_exit_tip_on', { time: formatTime(getTimeoutExitTime()) }))
    updateSetting({ 'player.timeoutExit': String(minutes) })
    handleClose()
  }

  const handlePreset = (index: number, minutes: number) => {
    setSelected(index)
    if (minutes < 0) { setMode('custom'); return }
    applyTimer(minutes)
  }

  const handleCustomConfirm = () => {
    const total = hour * 60 + minute
    if (total <= 0) {
      toast('自定义时间不能为 0，请先滚动选择')
      return
    }
    applyTimer(total)
  }

  return visible
    ? (
      <Popup ref={popupRef} title={t('timeout_exit_title')} position="bottom" onPullClose={handleClose}>
        <View style={{ ...styles.panel, backgroundColor: theme['c-content-background'] }}>
          {/* 状态条 */}
          <View style={styles.statusRow}>
            <View style={{ ...styles.statusDot, backgroundColor: exitTimeInfo.time >= 0 ? theme['c-primary'] : theme['c-600'] }} />
            <Text size={12} color={theme['c-font-label']}>
              {exitTimeInfo.time >= 0
                ? `${formatTime(exitTimeInfo.time)} 后停止播放`
                : '定时关闭功能未开启'}
            </Text>
          </View>

          {/* 内容区：档位 / 自定义滚轮 */}
          <View style={styles.content}>
            {mode == 'presets'
              ? (
                <ScrollView
                  style={styles.presetList}
                  showsVerticalScrollIndicator={false}
                  onScroll={sc.onScroll}
                  onMomentumScrollEnd={sc.onScroll}
                >
                  {PRESETS.map((p, i) => (
                    <TouchableOpacity
                      key={p.label}
                      activeOpacity={0.7}
                      style={{
                        ...styles.presetItem,
                        backgroundColor: selected == i ? theme['c-primary-alpha-900'] : 'transparent',
                        borderBottomColor: theme['c-border-background'],
                      }}
                      onPress={() => handlePreset(i, p.minutes)}
                    >
                      <Text size={15} color={selected == i ? theme['c-primary'] : theme['c-font']} style={selected == i ? styles.presetTextActive : null}>{p.label}</Text>
                      {selected == i ? <Icon name="chevron-right" size={14} color={theme['c-primary']} /> : null}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )
              : (
                <View style={styles.customBlock}>
                  <Text size={13} color={theme['c-font']} style={styles.customTitle}>自定义时间</Text>
                  <View style={styles.wheelRow}>
                    <Wheel data={HOURS} value={hour} onChange={setHour} />
                    <Text size={12} color={theme['c-font-label']} style={styles.wheelUnit}>小时</Text>
                    <Wheel data={MINUTES} value={minute} onChange={setMinute} />
                    <Text size={12} color={theme['c-font-label']} style={styles.wheelUnit}>分钟</Text>
                  </View>
                  <View style={styles.customActions}>
                    <TouchableOpacity activeOpacity={0.7} style={{ ...styles.ghostBtn, borderColor: theme['c-500'] }} onPress={() => setMode('presets')}>
                      <Text size={14} color={theme['c-font']}>返回</Text>
                    </TouchableOpacity>
                    <TouchableOpacity activeOpacity={0.7} style={{ ...styles.primaryBtn, backgroundColor: theme['c-primary'] }} onPress={handleCustomConfirm}>
                      <Text size={14} color="#FFFFFF" style={styles.primaryBtnText}>确定</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
          </View>

          {/* 开关区 */}
          <View style={styles.switchBlock}>
            <CheckBoxItem check={closeApp} label="定时结束后关闭软件" onChange={(v: boolean) => updateSetting({ 'player.timeoutExitCloseApp': v })} />
            <CheckBoxItem check={playedStop} label="播完整首歌再停止" onChange={(v: boolean) => updateSetting({ 'player.timeoutExitPlayed': v })} />
          </View>

          {/* 底部操作 */}
          {exitTimeInfo.time >= 0
            ? (
              <TouchableOpacity activeOpacity={0.7} style={{ ...styles.cancelBtn, borderColor: theme['c-primary'] }} onPress={() => applyTimer(0)}>
                <Text size={15} color={theme['c-primary']} style={styles.cancelBtnText}>取消定时</Text>
              </TouchableOpacity>
            )
            : null}
        </View>
      </Popup>
      )
    : null
})

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 60 }, (_, i) => i)

const styles = createStyle({
  panel: {
    height: PANEL_HEIGHT,
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 18,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    marginBottom: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 8,
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
  presetList: {
    flex: 1,
  },
  presetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 52,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderRadius: 10,
    marginBottom: 4,
  },
  presetTextActive: {
    fontWeight: '600',
    fontSize: 16,
  },
  customBlock: {
    flex: 1,
    justifyContent: 'center',
  },
  customTitle: {
    textAlign: 'center',
    fontWeight: '600',
    marginBottom: 12,
  },
  wheelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  wheel: {
    width: 72,
    height: ITEM_H * 5,
  },
  wheelItem: {
    height: ITEM_H,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wheelHighlight: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: ITEM_H * 2,
    height: ITEM_H,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  wheelUnit: {
    width: 32,
    textAlign: 'left',
  },
  customActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
    paddingHorizontal: 16,
  },
  ghostBtn: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontWeight: '600',
  },
  switchBlock: {
    paddingTop: 10,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(128,128,128,0.2)',
  },
  cancelBtn: {
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  cancelBtnText: {
    fontWeight: '600',
  },
})
