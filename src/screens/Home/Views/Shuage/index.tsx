import { memo, useState } from 'react'
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'

import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Loading from '@/components/common/Loading'
import { SHUAGE_SCENES, SHUAGE_GROUPS, startShuage } from '@/core/shuage'
import { useSwipeToHome } from '@/core/swipeHome'

export default memo(() => {
  const theme = useTheme()
  const t = useI18n()
  const [sceneId, setSceneId] = useState(SHUAGE_SCENES[0].id)
  const [loading, setLoading] = useState(false)
  // 第130轮：下滑返回主页——整页单滚动容器 + 底部隐藏横线把页面做长（用户方案）：
  // 内容超一屏 → 置顶下拉必有 overscroll 反弹 → 原生 drag 必触发 → 秒达。
  const { panHandlers, setScrollY, dragHandlers } = useSwipeToHome()

  const currentScene = SHUAGE_SCENES.find(s => s.id == sceneId) ?? SHUAGE_SCENES[0]

  const handleStart = () => {
    if (loading) return
    setLoading(true)
    void startShuage(sceneId).finally(() => {
      setLoading(false)
    })
  }

  return (
    <View style={styles.container} {...panHandlers}>
      {/* 第130轮：整页单滚动容器铺满（回滚 129 轮悬浮层方案，按钮恢复原位视觉）。
          内容 = 场景区 + 按钮 + 底部「播放音量」模块——音量模块在屏幕外（需下拉
          才能发现），把页面长度做长 → 置顶下拉必有 overscroll 反弹 → drag 秒达 */}
      <ScrollView
        style={styles.scenesArea}
        contentContainerStyle={{ minHeight: '101%' }}
        showsVerticalScrollIndicator={false}
        onScroll={e => setScrollY(e.nativeEvent.contentOffset.y)}
        {...dragHandlers}
      >
        <View style={styles.scenesContent}>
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
        </View>

        {/* 中央大圆获取按钮（正常流式布局，视觉与原版一致） */}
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
          <Text size={11} color={theme['c-500']} style={styles.hint}>聚合各平台榜单与歌单 · 随机洗牌 · 存入临时列表播放</Text>
        </View>

        {/* 第131轮：底部隐藏加长区（横线，与识歌页同款）——内容推过一屏，
            置顶下拉必有 overscroll 反弹 → drag 秒达（音量模块按用户要求移除） */}
        <View style={styles.longTail}>
          <View style={{ ...styles.longTailLine, backgroundColor: theme['c-border-background'] }} />
        </View>
      </ScrollView>
    </View>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
  },
  scenesArea: {
    flex: 1,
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
    // 第130轮：恢复正常流式布局（回滚 129 轮 absolute 悬浮层——那导致按钮
    // 相对整页居中、与场景 chips 重叠）；上下留白让按钮视觉位置接近原版
    alignItems: 'center',
    paddingTop: 56,
    paddingBottom: 20,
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
  // 第130轮：播放音量模块——离按钮远、多在一屏之外（下拉才能发现），兼做页面加长
  // 第131轮：底部隐藏加长区（横线）——把内容推过一屏，产生反弹秒达
  longTail: {
    // 第131轮：场景 chips 本身已接近一屏，320 的加长区让尾部空白过长（用户反馈）。
    // 反弹不依赖横线（minHeight 101% 兜底），第136轮按用户反馈再缩短一半到 21。
    height: 21,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  longTailLine: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    opacity: 0.35,
  },
})
