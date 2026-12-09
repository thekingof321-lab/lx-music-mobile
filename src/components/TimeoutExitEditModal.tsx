import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ComponentType } from 'react'
import { ScrollView, View, TouchableOpacity, Dimensions } from 'react-native'
import Popup, { type PopupType } from '@/components/common/Popup'
import ViewPopup from '@/components/common/ViewPopup'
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
import { detailPopups } from '@/screens/PlayDetail/popupRegistry'

// Popup 的 bottom 容器 maxHeight 为 78%，还要留出标题栏高度，故面板取 70% 屏高
const PANEL_HEIGHT = Math.round(Dimensions.get('window').height * 0.70)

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

/** 数字步进器（第49轮）：彻底替换滚轮方案。
 *  历史：ScrollView 滚轮（错位+滑不动）→ 自研 PanResponder 滚轮（松手数字乱飞、
 *  无法锁定，用户明确「解决不了就换方案」）。现在用 -/+ 步进：点按 ±1，
 *  按住 400ms 后 80ms 连发，数值精确可控（对齐酷狗的确定感）。
 *  音量版块（第49轮）：复用播放设置弹窗里的总音量组件。 */
const Stepper = ({ label, value, max, onChange }: {
  label: string, value: number, max: number, onChange: (v: number) => void
}) => {
  const theme = useTheme()
  const valueRef = useRef(value)
  valueRef.current = value
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const repeatRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopRepeat = () => {
    if (delayRef.current) { clearTimeout(delayRef.current); delayRef.current = null }
    if (repeatRef.current) { clearInterval(repeatRef.current); repeatRef.current = null }
  }
  useEffect(() => stopRepeat, [])

  const bump = (delta: number) => {
    const next = Math.max(0, Math.min(max, valueRef.current + delta))
    if (next != valueRef.current) onChange(next)
  }
  const startRepeat = (delta: number) => {
    stopRepeat()
    bump(delta)
    delayRef.current = setTimeout(() => {
      repeatRef.current = setInterval(() => bump(delta), 80)
    }, 400)
  }

  return (
    <View style={{ ...styles.stepBox, borderColor: theme['c-border-background'] }}>
      <Text size={30} color={theme['c-primary']} style={styles.stepValue}>{`${value < 10 ? '0' : ''}${value}`}</Text>
      <Text size={12} color={theme['c-font-label']} style={styles.stepLabel}>{label}</Text>
      <View style={styles.stepBtns}>
        <TouchableOpacity
          activeOpacity={0.6}
          style={{ ...styles.stepBtn, borderColor: theme['c-500'] }}
          onPressIn={() => startRepeat(-1)}
          onPressOut={stopRepeat}
        >
          <Text size={18} color={theme['c-font']}>−</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.6}
          style={{ ...styles.stepBtn, borderColor: theme['c-500'] }}
          onPressIn={() => startRepeat(1)}
          onPressOut={stopRepeat}
        >
          <Text size={18} color={theme['c-font']}>+</Text>
        </TouchableOpacity>
      </View>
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
  hide: () => void
}

interface TimeoutExitEditModalProps {
  timeInfo: ReturnType<typeof useTimeInfo>
  /** 即开即关（第54轮）：Modal 动画 none，0 延迟显示/消失 */
  instant?: boolean
  /** 第60轮：渲染为 ViewPopup 纯 View 覆盖层（零原生窗口），需挂在屏幕根组件 */
  viewMode?: boolean
  /** 第60轮：注册到 PlayDetail 弹窗注册表 */
  registerKey?: 'timeout'
  /** 嵌入统一设置面板：只渲染内容，外壳/收起条由 SettingsHub 提供 */
  embedded?: boolean
  /** embedded 时内部操作（选档位）触发的关闭，转给 hub */
  onRequestClose?: () => void
}

export default forwardRef<TimeoutExitEditModalType, TimeoutExitEditModalProps>(({ timeInfo, instant = false, viewMode = false, registerKey, embedded = false, onRequestClose }, ref) => {
  const theme = useTheme()
  const t = useI18n()
  const popupRef = useRef<PopupType>(null)
  const [visible, setVisible] = useState(false)
  const [mode, setMode] = useState<'presets' | 'custom'>('presets')
  const [selected, setSelected] = useState(0)
  const [hour, setHour] = useState(0)
  const [minute, setMinute] = useState(1)

  const closeApp = useSettingValue('player.timeoutExitCloseApp')
  const playedStop = useSettingValue('player.timeoutExitPlayed')
  const exitTimeInfo = useTimeoutExitTimeInfo()

  // 档位/滚轮页切换时重置状态
  useEffect(() => {
    if (mode == 'presets') setMinute(1)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  // embedded 时由 hub 挂载（show() 不会被调用），挂载即按已保存设置初始化档位
  useEffect(() => {
    if (!embedded) return
    setMode('presets')
    const saved = Number(settingState.setting['player.timeoutExit'])
    const idx = PRESETS.findIndex(p => p.minutes == saved)
    setSelected(idx >= 0 ? idx : 0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded])

  // 第56轮：Popup 改常驻挂载，show/hide 同步开关（ref 一直有效，无 rAF 后台竞态）。
  // visible state 保留供其它逻辑使用。
  // 第61轮：注册移到 useEffect（useImperativeHandle 工厂在未传 ref 时不执行，
  // 导致 detailPopups.timeout 永远是 null、面板按钮点了没反应）。
  useImperativeHandle(ref, () => ({
    show() {
      setMode('presets')
      const saved = Number(settingState.setting['player.timeoutExit'])
      const idx = PRESETS.findIndex(p => p.minutes == saved)
      setSelected(idx >= 0 ? idx : 0)
      setVisible(true)
      popupRef.current?.setVisible(true)
    },
    hide() {
      popupRef.current?.setVisible(false)
      setVisible(false)
    },
  }))

  useEffect(() => {
    if (!registerKey) return
    const handle: TimeoutExitEditModalType = {
      show() {
        setMode('presets')
        const saved = Number(settingState.setting['player.timeoutExit'])
        const idx = PRESETS.findIndex(p => p.minutes == saved)
        setSelected(idx >= 0 ? idx : 0)
        setVisible(true)
        popupRef.current?.setVisible(true)
      },
      hide() {
        popupRef.current?.setVisible(false)
        setVisible(false)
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

  const handleClose = () => {
    if (embedded) onRequestClose?.()
    else popupRef.current?.setVisible(false)
  }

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

  // 第60轮：viewMode 时渲染 ViewPopup（零原生窗口）；否则保持 Popup
  const PopupComp = (viewMode ? ViewPopup : Popup) as ComponentType<any>
  // 内容面板（三页共用）：embedded 时用 flex 撑满 hub 分配的高度，去掉固定高度与收起条
  const panelContent = (
        <View style={{
          ...styles.panel,
          ...(embedded ? styles.panelEmbedded : null),
          backgroundColor: theme['c-content-background'],
        }}>
          {/* 状态条 */}
          <View style={styles.statusRow}>
            <View style={{ ...styles.statusDot, backgroundColor: exitTimeInfo.time >= 0 ? theme['c-primary'] : theme['c-600'] }} />
            <Text size={12} color={theme['c-font-label']}>
              {exitTimeInfo.time >= 0
                ? `${formatTime(exitTimeInfo.time)} 后停止播放`
                : '定时关闭功能未开启'}
            </Text>
          </View>

          {/* 内容区：档位 / 自定义步进器 */}
          <View style={styles.content}>
            {mode == 'presets'
              ? (
                <ScrollView
                  style={styles.presetList}
                  showsVerticalScrollIndicator={false}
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
                    <Stepper label="小时" value={hour} max={23} onChange={setHour} />
                    <Stepper label="分钟" value={minute} max={59} onChange={setMinute} />
                  </View>
                  <Text size={11} color={theme['c-font-label']} style={styles.stepHint}>点按 ±1，按住连加连减</Text>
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

          {/* 底部收起面板栏（第47轮）：embedded 时由 hub 统一提供，这里不渲染 */}
          {embedded
            ? null
            : (
              <View style={styles.footerBar}>
                <TouchableOpacity activeOpacity={0.7} style={styles.footerCollapse} onPress={handleClose}>
                  <Icon name="chevron-right" size={14} color={theme['c-font-label']} style={{ transform: [{ rotate: '90deg' }] }} />
                  <Text size={12} color={theme['c-font-label']}>收起面板</Text>
                </TouchableOpacity>
              </View>
            )}
        </View>
  )
  if (embedded) return panelContent

  return (
      <PopupComp ref={popupRef} title={t('timeout_exit_title')} position="bottom" instant={instant} onPullClose={handleClose}>
        {panelContent}
      </PopupComp>
  )
})

const styles = createStyle({
  panel: {
    height: PANEL_HEIGHT,
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 18,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  panelEmbedded: {
    height: '100%',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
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
    gap: 20,
  },
  stepBox: {
    width: 110,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  stepValue: {
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  stepLabel: {
    marginTop: 2,
    marginBottom: 10,
  },
  stepBtns: {
    flexDirection: 'row',
    gap: 12,
  },
  stepBtn: {
    width: 40,
    height: 36,
    borderWidth: 1,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepHint: {
    textAlign: 'center',
    marginTop: 10,
  },
  footerBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: 'rgba(128,128,128,0.2)',
    paddingTop: 10,
    marginTop: 10,
  },
  footerCollapse: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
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
