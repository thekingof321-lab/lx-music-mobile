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
        <Text style={styles.text}>Linda Music制作初衷是为了个人研究学习和测试，仅供自己玩乐，其他人请勿下载，如有下载请于马上删除。</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}>By: Gavin，2026年12月。</Text>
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
