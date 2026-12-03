import { memo, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'

import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { SHUAGE_SCENES, startShuage } from '@/core/shuage'

export default memo(() => {
  const theme = useTheme()
  const t = useI18n()
  const [sceneId, setSceneId] = useState(SHUAGE_SCENES[0].id)
  const [loading, setLoading] = useState(false)

  const handleStart = () => {
    if (loading) return
    setLoading(true)
    void startShuage(sceneId).finally(() => {
      setLoading(false)
    })
  }

  return (
    <ScrollView contentContainerStyle={styles.container} style={{ backgroundColor: theme['c-content-background'] }}>
      <Text style={styles.title} size={16}>{t('nav_shuage')}</Text>
      <Text style={styles.tip} size={12} color={theme['c-500']}>聚合各平台歌单，随机洗牌生成电台式播放列表，存入临时列表</Text>
      <View style={styles.scenes}>
        {
          SHUAGE_SCENES.map(scene => {
            const active = scene.id == sceneId
            return (
              <TouchableOpacity
                key={scene.id}
                style={{
                  ...styles.chip,
                  backgroundColor: active ? theme['c-primary-background-active'] : 'transparent',
                  borderColor: active ? theme['c-primary'] : theme['c-500'],
                }}
                onPress={() => { if (!loading) setSceneId(scene.id) }}
              >
                <Text
                  size={active ? 14 : 13}
                  color={active ? theme['c-primary-font-active'] : theme['c-500']}
                  style={active ? styles.chipTextActive : null}
                >{scene.name}</Text>
              </TouchableOpacity>
            )
          })
        }
      </View>
      <TouchableOpacity
        style={{ ...styles.startBtn, backgroundColor: theme['c-primary'] }}
        activeOpacity={0.7}
        onPress={handleStart}
      >
        <Text size={15} color={theme['c-primary-font']}>{loading ? '正在抓取歌单...' : '▶ 开始刷歌'}</Text>
      </TouchableOpacity>
      <Text style={styles.tip2} size={12} color={theme['c-500']}>
        {`将从多个平台抓取约 ${6} 个同类歌单，合并去重并随机洗牌，最多 ${120} 首`}
      </Text>
    </ScrollView>
  )
})

const styles = createStyle({
  container: {
    padding: 15,
    paddingBottom: 30,
  },
  title: {
    fontWeight: '700',
    marginBottom: 6,
  },
  tip: {
    marginBottom: 15,
  },
  scenes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 6,
    marginRight: 8,
    marginBottom: 10,
  },
  chipTextActive: {
    fontWeight: '700',
  },
  startBtn: {
    marginTop: 15,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tip2: {
    marginTop: 12,
    textAlign: 'center',
  },
})
