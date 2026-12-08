import { useEffect, useState } from 'react'

import { View } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import Slider, { type SliderProps } from '@/components/common/Slider'
import { useI18n } from '@/lang'
import styles from './style'
import { getSystemVolume, setSystemVolume } from '@/plugins/volumeControl'


const Volume = () => {
  const theme = useTheme()
  // 第53轮：改为控制系统媒体音量（STREAM_MUSIC）。此前走 RNTP 的应用内相对
  // 音量（player.volume），系统音量不满时拉满条也只有一半响度，等于没控制。
  const [sliderSize, setSliderSize] = useState(100)
  const [isSliding, setSliding] = useState(false)
  const t = useI18n()

  useEffect(() => {
    void getSystemVolume().then(v => { setSliderSize(Math.round(v)) })
  }, [])

  const handleSlidingStart: SliderProps['onSlidingStart'] = value => {
    setSliding(true)
  }
  const handleValueChange: SliderProps['onValueChange'] = value => {
    value = Math.round(value)
    setSliderSize(value)
    setSystemVolume(value)
  }
  const handleSlidingComplete: SliderProps['onSlidingComplete'] = value => {
    setSliding(false)
    value = Math.round(value)
    setSliderSize(value)
    setSystemVolume(value)
  }

  return (
    <View style={styles.container}>
      <Text>{t('play_detail_setting_volume')}</Text>
      <View style={styles.content}>
        <Text style={styles.label} color={theme['c-font-label']}>{isSliding ? sliderSize : sliderSize}</Text>
        <Slider
          minimumValue={0}
          maximumValue={100}
          onSlidingComplete={handleSlidingComplete}
          onValueChange={handleValueChange}
          onSlidingStart={handleSlidingStart}
          step={1}
          value={sliderSize}
        />
      </View>
    </View>
  )
}

export default Volume
