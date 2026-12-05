import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Popup, { type PopupType } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import Slider from '@/components/common/Slider'
import ButtonPrimary from '@/components/common/ButtonPrimary'
import CheckBoxItem from '@/screens/Home/Views/Setting/components/CheckBoxItem'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { createStyle } from '@/utils/tools'
import {
  EQ_PRESET_NAMES,
  REVERB_NAMES,
  buildEqLevels,
  getSoundEffectBands,
  updateSoundEffect,
  type EffectBand,
} from '@/core/soundEffect'

export interface SoundEffectPopupType {
  show: () => void
}

const PRESET_LABELS: Record<string, string> = {
  flat: '原声',
  pop: '流行',
  rock: '摇滚',
  classical: '古典',
  vocal: '人声',
  bass: '重低音',
  electronic: '电子乐',
  soft: '柔和',
}

// 分组卡片：圆角描边容器 + 标题
const Section = ({ title, children }: { title: string, children: React.ReactNode }) => {
  const theme = useTheme()
  return (
    <View style={{ ...styles.section, borderColor: theme['c-border-background'] }}>
      <View style={styles.sectionTitle}>
        <View style={{ ...styles.sectionBar, backgroundColor: theme['c-primary'] }} />
        <Text size={13} color={theme['c-font']} style={styles.sectionTitleText}>{title}</Text>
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

const EffectSlider = ({ label, value, onChange }: { label: string, value: number, onChange: (v: number) => void }) => {
  const theme = useTheme()
  return (
    <View style={styles.sliderRow}>
      <Text size={13} color={theme['c-font']} style={styles.sliderLabel}>{label}</Text>
      <View style={styles.sliderBox}>
        <Slider minimumValue={0} maximumValue={100} step={1} value={value} onValueChange={onChange} onSlidingComplete={onChange} />
      </View>
      <Text size={12} color={theme['c-font-label']} style={styles.sliderValue}>{`${value}%`}</Text>
    </View>
  )
}

export default forwardRef<SoundEffectPopupType>((_, ref) => {
  const [visible, setVisible] = useState(false)
  const popupRef = useRef<PopupType>(null)
  const theme = useTheme()
  const enabled = useSettingValue('player.soundEffect.enabled')
  const preset = useSettingValue('player.soundEffect.preset')
  const reverb = useSettingValue('player.soundEffect.reverb')
  const bass = useSettingValue('player.soundEffect.bass')
  const virtualValue = useSettingValue('player.soundEffect.virtual')
  const loudness = useSettingValue('player.soundEffect.loudness')
  const eqLevelsRaw = useSettingValue('player.soundEffect.eqLevels')
  const [bands, setBands] = useState<EffectBand[]>([])
  const [levels, setLevels] = useState<number[]>([])

  useImperativeHandle(ref, () => ({
    show() {
      if (visible) popupRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => popupRef.current?.setVisible(true))
      }
    },
  }))

  useEffect(() => {
    if (!visible) return
    let custom: number[] = []
    try {
      const parsed = JSON.parse(eqLevelsRaw || '[]')
      if (Array.isArray(parsed)) custom = parsed.map((v: unknown) => Number(v) || 0)
    } catch {}
    void getSoundEffectBands().then(list => {
      setBands(list)
      setLevels(buildEqLevels(list.length, preset, custom).map(v => v / 100))
    })
  }, [visible])

  const setLevel = (index: number, value: number) => {
    const next = [...levels]
    next[index] = value
    setLevels(next)
    void updateSoundEffect({ eqLevels: next })
  }

  return visible
    ? (
      <Popup ref={popupRef} title="音效设置">
        <ScrollView>
          <View onStartShouldSetResponder={() => true}>
            <View style={styles.enableRow}>
              <CheckBoxItem check={enabled} onChange={(v: boolean) => { void updateSoundEffect({ enabled: v }) }} label="开启音效（均衡器 / 混响 / 环绕）" />
            </View>

            <Section title="均衡器预设">
              <View style={styles.chips}>
                {EQ_PRESET_NAMES.map(name => (
                  <Chip key={name} label={PRESET_LABELS[name] ?? name} active={preset === name} onPress={() => { void updateSoundEffect({ preset: name, eqLevels: [] }) }} />
                ))}
              </View>
            </Section>

            {
              bands.length > 0 && (
                <Section title={`自定义均衡器（${bands.length} 段）`}>
                  {bands.map((band, i) => (
                    <View key={band.index} style={styles.eqRow}>
                      <Text size={12} color={theme['c-font-label']} style={styles.eqFreq}>{`${band.freq >= 1000 ? `${band.freq / 1000}k` : band.freq}Hz`}</Text>
                      <View style={styles.sliderBox}>
                        <Slider
                          minimumValue={band.min / 100}
                          maximumValue={band.max / 100}
                          step={0.5}
                          value={levels[i] ?? 0}
                          onValueChange={(v: number) => setLevel(i, v)}
                          onSlidingComplete={(v: number) => setLevel(i, v)}
                        />
                      </View>
                      <Text size={12} color={theme['c-font-label']} style={styles.sliderValue}>{`${(levels[i] ?? 0) > 0 ? '+' : ''}${(levels[i] ?? 0).toFixed(1)}dB`}</Text>
                    </View>
                  ))}
                </Section>
              )
            }

            <Section title="环境混响">
              <View style={styles.chips}>
                {REVERB_NAMES.map((name, i) => (
                  <Chip key={name} label={name} active={reverb === i} onPress={() => { void updateSoundEffect({ reverb: i }) }} />
                ))}
              </View>
            </Section>

            <Section title="增强效果">
              <EffectSlider label="低音增强" value={bass} onChange={v => { void updateSoundEffect({ bass: v }) }} />
              <EffectSlider label="3D 立体环绕" value={virtualValue} onChange={v => { void updateSoundEffect({ virtual: v }) }} />
              <EffectSlider label="外放音量增强" value={loudness} onChange={v => { void updateSoundEffect({ loudness: v }) }} />
            </Section>

            <View style={styles.footer}>
              <ButtonPrimary size={15} style={styles.resetBtn} onPress={() => {
                void updateSoundEffect({
                  preset: 'flat', reverb: 0, bass: 0, virtual: 0, loudness: 0, eqLevels: [],
                })
              }}>重置全部音效</ButtonPrimary>
            </View>
          </View>
        </ScrollView>
      </Popup>
      )
    : null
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
  sectionBar: {
    width: 3,
    height: 12,
    borderRadius: 2,
    marginRight: 6,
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
    paddingVertical: 10,
    marginRight: 0,
  },
})
