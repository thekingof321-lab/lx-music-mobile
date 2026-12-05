import { memo, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'

import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Loading from '@/components/common/Loading'
import { recognizeSong, resolveCandidates, type RecognizedSong } from '@/core/recognition'
import { setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import { LIST_IDS } from '@/config/constant'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'

type Status = 'idle' | 'recording' | 'done'

interface Candidate extends RecognizedSong {
  picking?: boolean
}

// 识歌页：搜索页的第 5 个同级视图。中央大圆录音按钮为唯一视觉焦点（参考刷歌页布局）
export default memo(({ getSource }: { getSource: () => LX.OnlineSource | 'all' }) => {
  const theme = useTheme()
  const t = useI18n()
  const [status, setStatus] = useState<Status>('idle')
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [message, setMessage] = useState('')
  const [pickingIndex, setPickingIndex] = useState(-1)
  const [addingIndex, setAddingIndex] = useState(-1)
  const musicAddModalRef = useRef<MusicAddModalType>(null)

  const handleRecognize = async() => {
    if (status == 'recording') return
    setStatus('recording')
    setMessage('')
    setCandidates([])
    try {
      const songs = await recognizeSong()
      if (!songs.length) {
        setMessage(t('recognition_no_result'))
      } else {
        setCandidates(songs)
      }
    } catch (error) {
      setMessage((error as Error).message || t('recognition_no_result'))
    } finally {
      setStatus('done')
    }
  }

  const handlePick = async(index: number) => {
    if (pickingIndex >= 0) return
    const picked = candidates[index]
    if (!picked) return
    setPickingIndex(index)
    try {
      // 用候选歌名/歌手按当前所选音源搜索出可播放的 MusicInfo，作为临时列表播放
      const list = await resolveCandidates([picked], getSource(), 10)
      if (!list.length) {
        setMessage(`${t('recognition_no_result')}（${picked.name}）`)
        return
      }
      await setTempList(`recognition__${Date.now()}`, list, `识歌·${picked.name}`)
      void playList(LIST_IDS.TEMP, 0)
    } catch (error) {
      setMessage((error as Error).message || t('recognition_no_result'))
    } finally {
      setPickingIndex(-1)
    }
  }

  // 添加到列表：先把候选解析成 MusicInfo，再弹出「添加到列表」选择框（与歌曲详情页的添加按钮一致）
  const handleAdd = async(index: number) => {
    if (addingIndex >= 0) return
    const picked = candidates[index]
    if (!picked) return
    setAddingIndex(index)
    try {
      const list = await resolveCandidates([picked], getSource(), 1)
      if (!list.length) {
        setMessage(`${t('recognition_no_result')}（${picked.name}）`)
        return
      }
      musicAddModalRef.current?.show({ musicInfo: list[0], isMove: false, listId: LIST_IDS.TEMP })
    } catch (error) {
      setMessage((error as Error).message || t('recognition_no_result'))
    } finally {
      setAddingIndex(-1)
    }
  }

  const recording = status == 'recording'

  return (
    <View style={styles.container}>
      <Text size={13} color={theme['c-500']} style={styles.tip}>{t('recognition_tip')}</Text>
      <MusicAddModal ref={musicAddModalRef} />

      {/* 中央大圆录音按钮（页面唯一视觉焦点，与刷歌页同风格） */}
      <View style={styles.centerArea}>
        <TouchableOpacity
          style={{
            ...styles.circleBtn,
            borderColor: theme['c-primary'],
            backgroundColor: theme['c-primary-background-active'],
            opacity: recording ? 0.6 : 1,
          }}
          activeOpacity={0.85}
          disabled={recording}
          onPress={() => { void handleRecognize() }}
        >
          {
            recording
              ? <Loading size={26} color={theme['c-primary']} />
              : <Icon name="search-2" size={30} color={theme['c-primary']} />
          }
        </TouchableOpacity>
        <Text size={14} color={theme['c-font']} style={styles.btnText}>
          {recording ? t('recording') : t('recognition_title')}
        </Text>
        <Text size={12} color={theme['c-500']}>
          {recording ? '' : t('recognition_tip_sub')}
        </Text>
      </View>

      {
        message ? (
          <Text size={13} color={theme['c-font-label']} style={styles.message}>{message}</Text>
        ) : null
      }

      {
        candidates.length > 0 && (
          <View style={styles.resultBlock}>
            <Text size={12} color={theme['c-500']} style={styles.resultTitle}>{t('recognition_pick_song')}</Text>
            <ScrollView style={styles.list} keyboardShouldPersistTaps={'always'} showsVerticalScrollIndicator={false}>
              {
                candidates.map((item, index) => (
                  <TouchableOpacity
                    key={`${item.name}_${index}`}
                    style={{ ...styles.row, borderBottomColor: theme['c-border-background'], opacity: pickingIndex == index || addingIndex == index ? 0.5 : 1 }}
                    activeOpacity={0.7}
                    onPress={() => { void handlePick(index) }}
                  >
                    <View style={styles.rowIndex}>
                      <Text size={12} color={theme['c-500']}>{index + 1}</Text>
                    </View>
                    <View style={styles.rowInfo}>
                      <Text size={14} color={theme['c-font']} numberOfLines={1}>{item.name}</Text>
                      {
                        item.artist || item.album ? (
                          <Text size={12} color={theme['c-500']} numberOfLines={1}>
                            {item.artist}{item.album ? `${item.artist ? '  ' : ''}${item.album}` : ''}
                          </Text>
                        ) : null
                      }
                    </View>
                    <TouchableOpacity
                      style={styles.rowBtn}
                      activeOpacity={0.7}
                      onPress={() => { void handleAdd(index) }}
                    >
                      <Icon name="add-music" size={16} color={theme['c-500']} />
                    </TouchableOpacity>
                    <Icon name="play" size={14} color={theme['c-500']} />
                  </TouchableOpacity>
                ))
              }
            </ScrollView>
          </View>
        )
      }
    </View>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
    width: '100%',
  },
  tip: {
    textAlign: 'center',
    marginTop: 6,
  },
  centerArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 22,
  },
  circleBtn: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    marginTop: 12,
    fontWeight: '600',
  },
  message: {
    textAlign: 'center',
    marginBottom: 6,
    paddingHorizontal: 20,
  },
  resultBlock: {
    flex: 1,
    paddingHorizontal: 15,
  },
  resultTitle: {
    marginBottom: 4,
  },
  list: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  rowIndex: {
    width: 26,
    alignItems: 'center',
  },
  rowInfo: {
    flex: 1,
    flexShrink: 1,
    marginRight: 8,
    gap: 2,
  },
  rowBtn: {
    width: 34,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
})
