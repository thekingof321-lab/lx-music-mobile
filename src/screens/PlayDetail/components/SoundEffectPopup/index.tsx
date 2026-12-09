import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ComponentType } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Popup, { type PopupType } from '@/components/common/Popup'
import ViewPopup from '@/components/common/ViewPopup'
import { detailPopups } from '../../popupRegistry'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Slider from '@/components/common/Slider'
import ButtonPrimary from '@/components/common/ButtonPrimary'
import CheckBoxItem from '@/screens/Home/Views/Setting/components/CheckBoxItem'
import SettingVolume from '@/screens/PlayDetail/components/SettingPopup/settings/SettingVolume'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { usePullClose } from '@/utils/hooks/usePullClose'
import { createStyle } from '@/utils/tools'
import {
  EQ_PRESET_NAMES,
  EQ_PRESET_LABELS,
  REVERB_PRESETS,
  getPresetLevels,
  getSoundEffectBands,
  updateSoundEffect,
  type EffectBand,
} from '@/core/soundEffect'

export interface SoundEffectPopupProps {
  /** 即开即关（第54轮）：Modal 动画 none，0 延迟显示/消失 */
  instant?: boolean
  /** 第60轮：渲染为 ViewPopup 纯 View 覆盖层（零原生窗口），需挂在屏幕根组件 */
  viewMode?: boolean
  /** 第60轮：把 show/hide 句柄注册到 PlayDetail 弹窗注册表的键名 */
  registerKey?: 'sound'
  /** 嵌入统一设置面板：只渲染内容，外壳/收起条由 SettingsHub 提供 */
  embedded?: boolean
  /** embedded 时上报内容区纵向滚动位置（供 hub 判定下滑返回是否在顶部） */
  onEmbeddedScroll?: (y: number) => void
  /** embedded 时内容区下滑返回（播放列表同款原生 drag 方案） */
  onPullClose?: () => void
}

export interface SoundEffectPopupType {
  show: () => void
  hide: () => void
}

// 分组卡片：圆角描边容器 + 标题 + 可选右侧操作
const Section = ({ title, right, children }: { title: string, right?: React.ReactNode, children: React.ReactNode }) => {
  const theme = useTheme()
  return (
    <View style={{ ...styles.section, borderColor: theme['c-border-background'] }}>
      <View style={styles.sectionTitle}>
        <View style={{ ...styles.sectionBar, backgroundColor: theme['c-primary'] }} />
        <Text size={13} color={theme['c-font']} style={styles.sectionTitleText}>{title}</Text>
        {right ? <View style={styles.sectionRight}>{right}</View> : null}
      </View>
      {children}
    </View>
  )
}

// 选项胶囊：选中 = 主色底 + 白字（高对比），未选中 = 描边 + 正常字色
const Chip = ({ label, active, onPress }: { label: string, active: boolean, onPress: () => void }) => {
  const theme = useTheme()
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      style={{
        ...styles.chip,
        backgroundColor: active ? theme['c-primary'] : 'transparent',
        borderColor: active ? theme['c-primary'] : theme['c-500'],
      }}
      onPress={onPress}
    >
      <Text size={12} style={active ? styles.chipTextActive : null} color={active ? '#FFFFFF' : theme['c-font']}>{label}</Text>
    </TouchableOpacity>
  )
}

const SmallBtn = ({ label, onPress }: { label: string, onPress: () => void }) => {
  const theme = useTheme()
  return (
    <TouchableOpacity activeOpacity={0.7} style={{ ...styles.smallBtn, borderColor: theme['c-primary'] }} onPress={onPress}>
      <Text size={11} color={theme['c-primary']}>{label}</Text>
    </TouchableOpacity>
  )
}

/** 强度滑条：拖动中只更新本地显示，松手才提交生效。
 *  拖动过程中高频 apply 原生效果会产生沙沙摩擦音（zipper noise），且受控值异步回写会让滑条回跳。 */
const EffectSlider = ({ label, value, min = 0, max = 100, display, onChange }: {
  label: string, value: number, min?: number, max?: number, display?: string, onChange: (v: number) => void
}) => {
  const theme = useTheme()
  const [inner, setInner] = useState(value)
  useEffect(() => { setInner(value) }, [value])
  return (
    <View style={styles.sliderRow}>
      <Text size={13} color={theme['c-font']} style={styles.sliderLabel}>{label}</Text>
      <View style={styles.sliderBox}>
        <Slider
          minimumValue={min} maximumValue={max} step={1} value={inner}
          onValueChange={(v: number) => setInner(v)}
          onSlidingComplete={(v: number) => { setInner(v); onChange(v) }}
        />
      </View>
      <Text size={12} color={theme['c-font-label']} style={styles.sliderValue}>{display ?? `${value}%`}</Text>
    </View>
  )
}

export default forwardRef<SoundEffectPopupType, SoundEffectPopupProps>(({ instant = false, viewMode = false, registerKey, embedded = false, onEmbeddedScroll, onPullClose }, ref) => {
  const [visible, setVisible] = useState(false)
  // embedded 时由 hub 挂载即视为可见，触发数据加载 effect（show() 不会被调用）
  const effectiveVisible = embedded ? true : visible
  const popupRef = useRef<PopupType>(null)
  // 第112轮：embedded 时内容区下滑返回（通道1：播放列表同款原生 drag 方案）
  const onPullCloseRef = useRef<() => void>(() => {})
  onPullCloseRef.current = onPullClose ?? (() => {})
  const { setScrollY: pullSetScrollY, dragHandlers: pullDragHandlers } = usePullClose(() => { if (embedded) onPullCloseRef.current() })
  const theme = useTheme()
  const enabled = useSettingValue('player.soundEffect.enabled')
  const preset = useSettingValue('player.soundEffect.preset')
  const reverb = useSettingValue('player.soundEffect.reverb')
  const reverbWet = useSettingValue('player.soundEffect.reverbWet')
  const virtual = useSettingValue('player.soundEffect.virtual')
  const virtualSpeed = useSettingValue('player.soundEffect.virtualSpeed')
  const loudness = useSettingValue('player.soundEffect.loudness')
  const pitch = useSettingValue('player.soundEffect.pitch')
  const eqLevelsRaw = useSettingValue('player.soundEffect.eqLevels')
  const [bands, setBands] = useState<EffectBand[]>([])
  const [levels, setLevels] = useState<number[]>([])
  const levelsRef = useRef<number[]>([])
  levelsRef.current = levels
  const bandsRef = useRef<EffectBand[]>([])

  // 第56轮：Popup 改常驻挂载，show/hide 同步开关（ref 一直有效，无 rAF 后台竞态）。
  // visible state 保留，仅用于「打开时读取频段」的数据加载 useEffect。
  // 第61轮：注册移到 useEffect——useImperativeHandle 的工厂函数在未传 ref 时
  // 根本不会执行（React 仅在 ref 非空时调用 create()），导致 detailPopups.sound
  // 永远是 null、面板按钮点了没反应。句柄闭包只用 ref 与 setState，无 stale 问题。
  useImperativeHandle(ref, () => ({
    show() {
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
    const handle: SoundEffectPopupType = {
      show() {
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

  // 打开面板时读取设备频段 + 当前自定义曲线
  useEffect(() => {
    if (!effectiveVisible) return
    void getSoundEffectBands().then(list => {
      bandsRef.current = list
      setBands(list)
      let custom: number[] = []
      try {
        const parsed = JSON.parse(eqLevelsRaw || '[]')
        if (Array.isArray(parsed)) custom = parsed.map((v: unknown) => Number(v) || 0)
      } catch {}
      // 有自定义曲线优先显示；否则按当前预设生成（选预设后 eqLevels 被清空）
      setLevels(custom.length ? custom : getPresetLevels(list.length, preset))
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveVisible])

  // 预设或 eqLevels 设置变化 → 同步自定义均衡器拖条（修复选预设/重置拖条不动）
  useEffect(() => {
    if (!effectiveVisible || !bandsRef.current.length) return
    let custom: number[] = []
    try {
      const parsed = JSON.parse(eqLevelsRaw || '[]')
      if (Array.isArray(parsed)) custom = parsed.map((v: unknown) => Number(v) || 0)
    } catch {}
    setLevels(custom.length ? custom : getPresetLevels(bandsRef.current.length, preset))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveVisible, preset, eqLevelsRaw])

  /** 拖动中：只更新本地拖条（无噪声）；松手 onSlidingComplete 后 commitLevel 才提交生效 */
  const setLevelLocal = (index: number, value: number) => {
    const next = [...levelsRef.current]
    next[index] = value
    setLevels(next)
  }
  const commitLevel = (index: number, value: number) => {
    const next = [...levelsRef.current]
    next[index] = value
    setLevels(next)
    void updateSoundEffect({ eqLevels: next })
  }

  const handleResetEq = () => {
    setLevels(getPresetLevels(bandsRef.current.length, 'flat'))
    void updateSoundEffect({ preset: 'flat', eqLevels: [] })
  }

  const handleResetPitch = () => {
    void updateSoundEffect({ pitch: 100 })
  }

  const handleResetAll = () => {
    setLevels(getPresetLevels(bandsRef.current.length, 'flat'))
    void updateSoundEffect({
      preset: 'flat', reverb: 0, reverbWet: 0, bass: 0, virtual: 0,
      virtualSpeed: 0, loudness: 100, pitch: 100, eqLevels: [],
    })
  }

  const surroundEnabled = virtual > 0 || virtualSpeed > 0
  const toggleSurround = (on: boolean) => {
    if (on) {
      void updateSoundEffect({ virtual: virtual || 14, virtualSpeed: virtualSpeed || 24 })
    } else {
      void updateSoundEffect({ virtual: 0, virtualSpeed: 0 })
    }
  }

  // 第60轮：viewMode 时渲染 ViewPopup（零原生窗口）；否则保持 Popup（横屏等场景）
  const PopupComp = (viewMode ? ViewPopup : Popup) as ComponentType<any>
  const popupExtraProps = viewMode ? {} : { instant }
  // 内容区（三页共用）：embedded 时只返回 ScrollView，外壳/浮层收起条由 hub 提供
  const content = (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={embedded ? undefined : { paddingBottom: 56 }}
          onScroll={e => {
            pullSetScrollY(e.nativeEvent.contentOffset.y)
            if (embedded && onEmbeddedScroll) onEmbeddedScroll(e.nativeEvent.contentOffset.y)
          }}
          scrollEventThrottle={16}
          {...(embedded ? pullDragHandlers : null)}>
          <>
            <View style={styles.enableRow}>
              <CheckBoxItem check={enabled} onChange={(v: boolean) => { void updateSoundEffect({ enabled: v }) }} label="开启音效（均衡器 / 混响 / 音调 / 环绕）" />
            </View>

            {/* 总音量控制（第49轮）：与播放设置弹窗同款，放在最顶部 */}
            <Section title="总音量">
              <SettingVolume />
            </Section>

            <Section title="均衡器" right={<SmallBtn label="重置" onPress={handleResetEq} />}>
              <View style={styles.chips}>
                {EQ_PRESET_NAMES.map(name => (
                  <Chip key={name} label={EQ_PRESET_LABELS[name] ?? name} active={preset === name}
                    onPress={() => {
                      // 选预设：把自定义拖条同步到该预设曲线，并清空自定义值
                      setLevels(getPresetLevels(bandsRef.current.length, name))
                      void updateSoundEffect({ preset: name, eqLevels: [] })
                    }} />
                ))}
              </View>
              {
                bands.length > 0 && (
                  <View style={styles.eqBlock}>
                    <Text size={11} color={theme['c-font-label']} style={styles.eqBlockTitle}>{`自定义均衡器（${bands.length} 段）`}</Text>
                    {bands.map((band, i) => (
                      <View key={band.index} style={styles.eqRow}>
                        <Text size={12} color={theme['c-font-label']} style={styles.eqFreq}>{`${band.freq >= 1000 ? `${band.freq / 1000}k` : band.freq}Hz`}</Text>
                        <View style={styles.sliderBox}>
                          <Slider
                            minimumValue={band.min / 100}
                            maximumValue={band.max / 100}
                            step={0.5}
                            value={levels[i] ?? 0}
                            onValueChange={(v: number) => setLevelLocal(i, v)}
                            onSlidingComplete={(v: number) => commitLevel(i, v)}
                          />
                        </View>
                        <Text size={12} color={theme['c-font-label']} style={styles.sliderValue}>{`${(levels[i] ?? 0) > 0 ? '+' : ''}${(levels[i] ?? 0).toFixed(1)}dB`}</Text>
                      </View>
                    ))}
                  </View>
                )
              }
            </Section>

            <Section title="环境混响音效">
              <View style={styles.chips}>
                {REVERB_PRESETS.map((p, i) => (
                  <Chip key={p.label} label={p.label} active={reverb === i}
                    onPress={() => {
                      // 选环境：环境音效增益/原始音频增益滑条按预设自动同步（对齐桌面版）
                      void updateSoundEffect({ reverb: i, reverbWet: p.wet, loudness: p.loud })
                    }} />
                ))}
              </View>
              <EffectSlider label="原始音频增益" value={loudness} min={50} display={`${loudness}%`}
                onChange={v => { void updateSoundEffect({ loudness: v }) }} />
              <EffectSlider label="环境音效增益" value={reverbWet}
                onChange={v => { void updateSoundEffect({ reverbWet: v }) }} />
            </Section>

            <Section title="音调升降调节" right={<SmallBtn label="重置" onPress={handleResetPitch} />}>
              <EffectSlider label="音调" value={pitch} min={50} max={200} display={`${(pitch / 100).toFixed(2)}x`}
                onChange={v => { void updateSoundEffect({ pitch: v }) }} />
              <Text size={11} color={theme['c-font-label']} style={styles.hint}>升降调会改变音高但不改变播放速度</Text>
            </Section>

            <Section title="3D 立体环绕（需使用耳机）">
              <View style={styles.surroundCheck}>
                <CheckBoxItem check={surroundEnabled} onChange={toggleSurround} label="启用" />
              </View>
              <EffectSlider label="环绕速度" value={virtualSpeed}
                onChange={v => { void updateSoundEffect({ virtualSpeed: v }) }} />
              <EffectSlider label="声音距离" value={virtual}
                onChange={v => { void updateSoundEffect({ virtual: v }) }} />
              <Text size={11} color={theme['c-font-label']} style={styles.hint}>系统不支持左右声道摆动，此处为环绕强度缓变模拟</Text>
            </Section>

            <View style={styles.footer}>
              <ButtonPrimary size={16} style={styles.resetBtn} onPress={handleResetAll}>重置全部音效</ButtonPrimary>
            </View>
          </>
        </ScrollView>
  )
  if (embedded) return content

  return (
      <PopupComp
        {...popupExtraProps}
        ref={popupRef}
        title="音效设置"
        onPullClose={() => popupRef.current?.setVisible(false)}
      >
        {content}
        {/* 底部收起面板栏（第47轮）：浮在面板顶层固定不随内容滚动（内容长需滚动时也在可点范围内） */}
        <View style={{ ...styles.collapseBar, borderTopColor: 'rgba(128,128,128,0.2)', backgroundColor: theme['c-content-background'] }}>
          <TouchableOpacity activeOpacity={0.7} style={styles.collapseBtn} onPress={() => popupRef.current?.setVisible(false)}>
            <Icon name="chevron-right" size={14} color={theme['c-font-label']} style={{ transform: [{ rotate: '90deg' }] }} />
            <Text size={12} color={theme['c-font-label']}>收起面板</Text>
          </TouchableOpacity>
        </View>
      </PopupComp>
  )
})

const styles = createStyle({
  enableRow: { marginTop: 2 },
  section: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 6,
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitleText: {
    fontWeight: '600',
  },
  sectionRight: {
    marginLeft: 'auto',
  },
  sectionBar: {
    width: 3,
    height: 12,
    borderRadius: 2,
    marginRight: 6,
  },
  smallBtn: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 4 },
  chip: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipTextActive: {
    fontWeight: '600',
  },
  eqBlock: {
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(128,128,128,0.25)',
  },
  eqBlockTitle: { marginBottom: 4 },
  hint: { marginTop: 2, marginBottom: 4 },
  surroundCheck: { marginBottom: 2 },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
  },
  eqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
  },
  eqFreq: { width: 44 },
  sliderLabel: { width: 92 },
  sliderBox: { flex: 1, paddingHorizontal: 6 },
  sliderValue: { width: 52, textAlign: 'right' },
  footer: { marginTop: 14, marginBottom: 10 },
  resetBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginRight: 0,
  },
  // 第47轮：浮层收起面板（固定在弹窗底部，不随内容滚动）
  collapseBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 4,
    elevation: 8,
  },
  collapseBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
})
