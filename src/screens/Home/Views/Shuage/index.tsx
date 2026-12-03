import { memo, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'

import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Loading from '@/components/common/Loading'
import { SHUAGE_SCENES, SHUAGE_GROUPS, startShuage } from '@/core/shuage'

export default memo(() => {
  const theme = useTheme()
  const t = useI18n()
  const [sceneId, setSceneId] = useState(SHUAGE_SCENES[0].id)
  const [loading, setLoading] = useState(false)

  const currentScene = SHUAGE_SCENES.find(s => s.id == sceneId) ?? SHUAGE_SCENES[0]

  const handleStart = () => {
    if (loading) return
    setLoading(true)
    void startShuage(sceneId).finally(() => {
      setLoading(false)
    })
  }

  return (
    <View style={{ ...styles.container, backgroundColor: theme['c-content-background'] }}>
      {/* 场景分组区 */}
      <ScrollView
        style={styles.scenesArea}
        contentContainerStyle={styles.scenesContent}
        showsVerticalScrollIndicator={false}
      >
        {
          SHUAGE_GROUPS.map(group => (
            <View key={group.name} style={styles.group}>
              <Text size={11} color={theme['c-500']} style={styles.groupName}>{group.name}</Text>
              <View style={styles.chipsRow}>
                {
                  group.ids.map(id => {
                    const scene = SHUAGE_SCENES.find(s => s.id == id)
                    if (!scene) return null
                    const active = scene.id == sceneId
                    return (
                      <TouchableOpacity
                        key={scene.id}
                        style={{
                          ...styles.chip,
                          backgroundColor: active ? theme['c-primary-background-active'] : 'transparent',
                          borderColor: active ? theme['c-primary'] : theme['c-300'],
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
            </View>
          ))
        }
      </ScrollView>

      {/* 中央大圆获取按钮（页面唯一视觉焦点） */}
      <View style={styles.centerArea}>
        <TouchableOpacity
          style={{
            ...styles.circleBtn,
            borderColor: theme['c-primary'],
            backgroundColor: theme['c-primary-background-active'],
          }}
          activeOpacity={0.85}
          onPress={handleStart}
        >
          {
            loading
              ? <Loading size={26} color={theme['c-primary']} />
              : <>
                  <Icon name="play-outline" size={24} color={theme['c-primary']} style={styles.circleIcon} />
                  <Text size={17} color={theme['c-primary-font-active']} style={styles.circleTitle}>获取歌曲</Text>
                  <Text size={12} color={theme['c-500']}>{currentScene.name}</Text>
                </>
          }
        </TouchableOpacity>
        <Text size={11} color={theme['c-500']} style={styles.hint}>聚合各平台歌单 · 随机洗牌 · 存入临时列表播放</Text>
      </View>
    </View>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
  },
  scenesArea: {
    flexGrow: 0,
    flexShrink: 0,
  },
  scenesContent: {
    padding: 15,
    paddingBottom: 5,
  },
  group: {
    marginBottom: 10,
  },
  groupName: {
    marginBottom: 6,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 6,
    marginRight: 8,
    marginBottom: 8,
  },
  chipTextActive: {
    fontWeight: '700',
  },
  centerArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 40,
  },
  circleBtn: {
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleIcon: {
    marginBottom: 10,
  },
  circleTitle: {
    fontWeight: '700',
    marginBottom: 4,
  },
  hint: {
    marginTop: 18,
  },
})
