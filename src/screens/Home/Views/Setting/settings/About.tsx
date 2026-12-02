import { memo } from 'react'
import { View } from 'react-native'

import Section from '../components/Section'

import { createStyle } from '@/utils/tools'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'

export default memo(() => {
  const t = useI18n()
  return (
    <Section title={t('setting_about')}>
      <View style={styles.part}>
        <Text style={styles.text}>本软件开发初衷是为了学习和研究。</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}>By: Gavin 2026年12月</Text>
      </View>
    </Section>
  )
})

const styles = createStyle({
  part: {
    marginLeft: 15,
    marginRight: 15,
    marginBottom: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  text: {
    fontSize: 14,
    textAlignVertical: 'bottom',
  },
})
