import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Popup, { type PopupType } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import ButtonPrimary from '@/components/common/ButtonPrimary'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import { recognizeSong, resolveCandidates, type RecognizedSong } from '@/core/recognition'
import { setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import { LIST_IDS } from '@/config/constant'

export interface RecognitionPopupType {
  show: () => void
}

interface Candidate extends RecognizedSong {
  musicInfo?: LX.Music.MusicInfoOnline
}

const RecognitionPopup = forwardRef<RecognitionPopupType>((_, ref) => {
  const [visible, setVisible] = useState(false)
  const popupRef = useRef<PopupType>(null)
  const theme = useTheme()
  const t = useI18n()
  const [status, setStatus] = useState<'idle' | 'recording' | 'done'>('idle')
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [message, setMessage] = useState('')

  useImperativeHandle(ref, () => ({
    show() {
      if (visible) popupRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => popupRef.current?.setVisible(true))
      }
    },
  }))

  const handleRecognize = async() => {
    setStatus('recording')
    setMessage('')
    setCandidates([])
    try {
      const songs = await recognizeSong()
      if (!songs.length) {
        setStatus('done')
        setMessage(t('recognition_no_result'))
        return
      }
      setCandidates(songs)
      setStatus('done')
    } catch (error) {
      setStatus('done')
      setMessage((error as Error).message || t('recognition_no_result'))
    }
  }

  const handlePick = async(index: number) => {
    const picked = candidates[index]
    if (!picked) return
    // 用候选歌名/歌手搜索出可播放的 MusicInfo，作为临时列表播放
    let list: LX.Music.MusicInfoOnline[] = []
    if (picked.musicInfo) {
      list = [picked.musicInfo]
    } else {
      list = await resolveCandidates([picked], 'kw', 10)
    }
    if (!list.length) {
      setMessage(`${t('recognition_no_result')}（${picked.name}）`)
      return
    }
    popupRef.current?.setVisible(false)
    await setTempList(`recognition__${Date.now()}`, list, `识歌·${picked.name}`)
    void playList(LIST_IDS.TEMP, 0)
  }

  return (
    <Popup ref={popupRef} title={t('recognition_title')} onHide={() => setStatus('idle')}>
      <View style={styles.container}>
        <Text size={13} color={theme['c-font-label']} style={styles.tip}>{t('recognition_tip')}</Text>

        <TouchableOpacity
          style={{ ...styles.recordBtn, backgroundColor: theme['c-primary'] }}
          disabled={status === 'recording'}
          onPress={() => { void handleRecognize() }}>
          <Icon name="search-2" size={26} color={theme['c-primary-font-active']} />
          <Text size={15} color={theme['c-primary-font-active']} style={styles.recordText}>
            {status === 'recording' ? t('recording') : t('recognition_title')}
          </Text>
        </TouchableOpacity>

        {message ? <Text size={13} color={theme['c-font-label']} style={styles.message}>{message}</Text> : null}

        {candidates.length > 0
          ? <View style={styles.resultBlock}>
              <Text size={12} color={theme['c-font-label']} style={styles.resultTitle}>{t('recognition_pick_song')}</Text>
              <ScrollView style={styles.list} keyboardShouldPersistTaps={'always'}>
                {candidates.map((item, index) => (
                  <TouchableOpacity style={{ ...styles.row, borderBottomColor: theme['c-border-background'] }} key={`${item.name}_${index}`} onPress={() => { void handlePick(index) }}>
                    <Text size={14} color={theme['c-font']} style={styles.rowName}>{item.name}</Text>
                    <Text size={12} color={theme['c-font-label']} style={styles.rowArtist}>{item.artist}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          : null}
      </View>
    </Popup>
  )
})

const styles = createStyle({
  container: {
    paddingLeft: 15,
    paddingRight: 15,
    paddingBottom: 20,
    minHeight: 180,
  },
  tip: {
    marginTop: 4,
    marginBottom: 14,
    textAlign: 'center',
  },
  recordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 10,
  },
  recordText: {
    marginLeft: 8,
    fontWeight: 'bold',
  },
  message: {
    marginTop: 14,
    textAlign: 'center',
  },
  resultBlock: {
    marginTop: 16,
  },
  resultTitle: {
    marginBottom: 6,
  },
  list: {
    maxHeight: 260,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  rowName: {
    flexShrink: 1,
    marginRight: 10,
  },
  rowArtist: {
    marginLeft: 'auto',
  },
})

export default RecognitionPopup
