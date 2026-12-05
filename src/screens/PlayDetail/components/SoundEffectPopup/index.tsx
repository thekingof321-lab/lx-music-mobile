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
            <View style={styles.row}>
              <Text>启用音效（均衡器 / 混响 / 环绕）</Text>
            </View>
            <CheckBoxItem check={enabled} onChange={(v: boolean) => { void updateSoundEffect({ enabled: v }) }} label="开启音效" />

            <View style={styles.section}>
              <Text size={13} color={theme['c-primary']}>均衡器预设</Text>
              <View style={styles.chips}>
                {EQ_PRESET_NAMES.map(name => (
                  <TouchableOpacity
                    key={name}
                    style={{ ...styles.chip, backgroundColor: preset === name ? theme['c-primary'] : theme['c-300'], borderColor: theme['c-primary'] }}
                    onPress={() => { void updateSoundEffect({ preset: name, eqLevels: [] }) }}
                  >
                    <Text size={12} color={preset === name ? theme['c-primary-font-active'] : theme['c-font']}>{PRESET_LABELS[name] ?? name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {bands.length > 0
              ? (
                <View style={styles.section}>
                  <Text size={13} color={theme['c-primary']}>{`自定义均衡器（${bands.length} 段）`}</Text>
                  {bands.map((band, i) => (
                    <View key={band.index} style={styles.sliderRow}>
                      <Text size={12} color={theme['c-font-label']}>{`${band.freq >= 1000 ? `${band.freq / 1000}k` : band.freq}Hz`}</Text>
                      <Slider
                        minimumValue={band.min / 100}
                        maximumValue={band.max / 100}
                        step={0.5}
                        value={levels[i] ?? 0}
                        onValueChange={(v: number) => setLevel(i, v)}
                        onSlidingComplete={(v: number) => setLevel(i, v)}
                      />
                      <Text size={12} color={theme['c-font-label']}>{`${(levels[i] ?? 0) > 0 ? '+' : ''}${(levels[i] ?? 0).toFixed(1)}dB`}</Text>
                    </View>
                  ))}
                </View>
                )
              : null}

            <View style={styles.section}>
              <Text size={13} color={theme['c-primary']}>环境混响</Text>
              <View style={styles.chips}>
                {REVERB_NAMES.map((name, i) => (
                  <TouchableOpacity
                    key={name}
                    style={{ ...styles.chip, backgroundColor: reverb === i ? theme['c-primary'] : theme['c-300'], borderColor: theme['c-primary'] }}
                    onPress={() => { void updateSoundEffect({ reverb: i }) }}
                  >
                    <Text size={12} color={reverb === i ? theme['c-primary-font-active'] : theme['c-font']}>{name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <EffectSlider label="低音增强" value={bass} onChange={v => { void updateSoundEffect({ bass: v }) }} />
            <EffectSlider label="3D 立体环绕" value={virtualValue} onChange={v => { void updateSoundEffect({ virtual: v }) }} />
            <EffectSlider label="外放音量增强" value={loudness} onChange={v => { void updateSoundEffect({ loudness: v }) }} />

            <View style={styles.footer}>
              <ButtonPrimary onPress={() => {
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

const EffectSlider = ({ label, value, onChange }: { label: string, value: number, onChange: (v: number) => void }) => {
  const theme = useTheme()
  return (
    <View style={styles.sliderRow}>
      <Text size={13} color={theme['c-font']}>{label}</Text>
      <Slider minimumValue={0} maximumValue={100} step={1} value={value} onValueChange={onChange} onSlidingComplete={onChange} />
      <Text size={12} color={theme['c-font-label']}>{`${value}%`}</Text>
    </View>
  )
}

const styles = createStyle({
  row: { marginBottom: 5 },
  section: { marginTop: 12, marginBottom: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  chip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, marginRight: 6, marginBottom: 6 },
  sliderRow: { flexDirection: 'row', alignItems: 'center', minHeight: 36 },
  footer: { marginTop: 14, marginBottom: 10 },
})
