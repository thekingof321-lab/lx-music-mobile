import { useRef, useImperativeHandle, forwardRef, useState } from 'react'
import { View } from 'react-native'

import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import { getPlayQuality } from '@/core/music/utils'
import settingState from '@/store/setting/state'
import playerState from '@/store/player/state'

const SOURCE_NAMES: Record<string, string> = {
  kg: '酷狗音乐',
  kw: '酷我音乐',
  tx: 'QQ音乐',
  mg: '咪咕音乐',
  wy: '网易云音乐',
}

const QUALITY_LABELS: Record<string, string> = {
  '128k': '标准 128K',
  '320k': '高品质 320K',
  'flac': '无损 FLAC',
  'flac24bit': '超清无损 24bit',
}

export interface MusicQualitySelectInfo {
  musicInfo: LX.Music.MusicInfo
}

export interface MusicQualityModalType {
  show: (selectInfo: MusicQualitySelectInfo) => void
}

const QualityRow = ({ label, size, tag, highlight, theme }: {
  label: string
  size?: string
  tag?: string
  highlight: boolean
  theme: ReturnType<typeof useTheme>
}) => {
  return (
    <View style={{ ...styles.row, backgroundColor: highlight ? theme['c-primary-background-active'] : 'transparent' }}>
      <Text style={{ ...styles.rowLabel, color: highlight ? theme['c-primary-font-active'] : theme['c-font'] }}>{label}</Text>
      <View style={styles.rowRight}>
        {tag ? <Text style={{ ...styles.rowTag, color: theme['c-primary-font-active'] }}>{tag}</Text> : null}
        {size ? <Text style={{ ...styles.rowSize, color: highlight ? theme['c-primary-font-active'] : theme['c-font-label'] }}>{size}</Text> : null}
      </View>
    </View>
  )
}

export default forwardRef<MusicQualityModalType, {}>((props, ref) => {
  const theme = useTheme()
  const alertRef = useRef<ConfirmAlertType>(null)
  const selectedInfo = useRef<MusicQualitySelectInfo | null>(null)
  const [visible, setVisible] = useState(false)
  const [, setRenderTick] = useState(0)

  useImperativeHandle(ref, () => ({
    show(selectInfo) {
      selectedInfo.current = selectInfo

      if (visible) {
        setRenderTick(t => t + 1)
        alertRef.current?.setVisible(true)
      } else {
        setVisible(true)
        requestAnimationFrame(() => {
          alertRef.current?.setVisible(true)
        })
      }
    },
  }))

  const info = selectedInfo.current?.musicInfo
  const isOnline = info != null && info.source != 'local'
  // 是否正在播放这首歌
  const isPlaying = info != null && playerState.playMusicInfo.musicInfo?.id == info.id
  // 预判播放音质（按优先播放设置与可用音质逐级降档）
  let targetQuality: string | null = null
  if (isOnline && info) {
    try {
      targetQuality = getPlayQuality(settingState.setting['player.playQuality'], info as LX.Music.MusicInfoOnline)
    } catch {
      targetQuality = null
    }
  }
  const qualitys = (isOnline && info ? (info.meta.qualitys as Array<{ type: string, size?: string }> | undefined) ?? [] : [])
  const sourceName = info ? (SOURCE_NAMES[info.source] ?? info.source) : ''

  return (
    visible
      ? <ConfirmAlert
          ref={alertRef}
          title="歌曲音质"
          showConfirm={false}
          cancelText="关闭"
          bgHide
        >
        <View style={styles.content}>
          {info ? (
            <>
              <Text style={styles.songName} numberOfLines={1}>{info.name}</Text>
              <Text style={styles.songSinger} numberOfLines={1}>{[info.singer, sourceName].filter(Boolean).join(' · ')}</Text>
              <View style={styles.section}>
                <Text style={styles.statusLine} numberOfLines={1}>
                  {isPlaying ? '● 当前正在播放' : '优先播放设置'}
                  {targetQuality ? `：${QUALITY_LABELS[targetQuality] ?? targetQuality}` : ''}
                </Text>
                {!isPlaying ? <Text style={styles.statusTip}>未播放的歌曲按当前设置预判（播放时无此音质会自动逐级降档）</Text> : null}
              </View>
              <View style={styles.list}>
                {
                  qualitys.length
                    ? qualitys.map(q => (
                        <QualityRow
                          key={q.type}
                          label={QUALITY_LABELS[q.type] ?? q.type}
                          size={q.size}
                          tag={isPlaying && targetQuality == q.type ? '正在播放' : (!isPlaying && targetQuality == q.type ? '将优先播放' : undefined)}
                          highlight={targetQuality == q.type}
                          theme={theme}
                        />
                      ))
                    : <Text style={styles.noQuality}>该歌曲暂无音质信息</Text>
                }
              </View>
            </>
          ) : null}
        </View>
        </ConfirmAlert>
      : null
  )
})

const styles = createStyle({
  content: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'column',
    minWidth: 260,
  },
  songName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  songSinger: {
    fontSize: 12,
    opacity: 0.7,
  },
  section: {
    marginTop: 12,
  },
  statusLine: {
    fontSize: 13,
  },
  statusTip: {
    fontSize: 11,
    opacity: 0.6,
    marginTop: 2,
  },
  list: {
    marginTop: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 4,
    marginBottom: 4,
  },
  rowLabel: {
    fontSize: 13,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowTag: {
    fontSize: 11,
    marginRight: 8,
  },
  rowSize: {
    fontSize: 12,
  },
  noQuality: {
    fontSize: 12,
    opacity: 0.6,
    paddingVertical: 8,
  },
})
