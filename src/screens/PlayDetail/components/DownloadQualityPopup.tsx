import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'

import ViewPopup, { type ViewPopupType } from '@/components/common/ViewPopup'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import playerState from '@/store/player/state'
import { downloadMusic } from '@/core/download'
import { detailPopups } from '../popupRegistry'

// ===== 下载歌曲 · 音质选择（第60轮）=====
// 更多功能面板「下载歌曲」按钮的目标弹窗。功能链路与「我的列表」右键菜单的
// 下载一致（MusicQualityModal mode='download'）：选音质 → downloadMusic。
// 改为 ViewPopup 常驻挂载（零原生窗口、零延迟），歌名等信息用 ref 保存 + tick 重渲染。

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

// 音源未返回 meta.qualitys 时仍给出三档可选
const FALLBACK_DOWNLOAD_QUALITYS = [
  { type: '128k', size: '' },
  { type: '320k', size: '' },
  { type: 'flac', size: '' },
]

export interface DownloadQualityPopupType {
  show: (musicInfo: LX.Music.MusicInfo) => void
  hide: () => void
}

export default forwardRef<DownloadQualityPopupType, {}>((_, ref) => {
  const theme = useTheme()
  const popupRef = useRef<ViewPopupType>(null)
  const infoRef = useRef<LX.Music.MusicInfo | null>(null)
  const [, setTick] = useState(0)

  useImperativeHandle(ref, () => ({
    show(musicInfo) {
      infoRef.current = musicInfo
      setTick(t => t + 1)
      popupRef.current?.setVisible(true)
    },
    hide() {
      popupRef.current?.setVisible(false)
    },
  }))

  // 第61轮：注册移到 useEffect（useImperativeHandle 工厂在未传 ref 时不执行，
  // 导致 detailPopups.quality 永远是 null、面板「下载歌曲」按钮点了没反应）。
  useEffect(() => {
    const handle: DownloadQualityPopupType = {
      show(musicInfo) {
        infoRef.current = musicInfo
        setTick(t => t + 1)
        popupRef.current?.setVisible(true)
      },
      hide() {
        popupRef.current?.setVisible(false)
      },
    }
    detailPopups.quality = handle
    return () => {
      if (detailPopups.quality == handle) detailPopups.quality = null
    }
  }, [])

  const handleClose = () => popupRef.current?.setVisible(false)

  const info = infoRef.current
  const isOnline = info != null && info.source != 'local'
  const rawQualitys = (isOnline && info ? (info.meta.qualitys as Array<{ type: string, size?: string }> | undefined) ?? [] : [])
  const qualitys = rawQualitys.length ? rawQualitys : FALLBACK_DOWNLOAD_QUALITYS
  const sourceName = info ? (SOURCE_NAMES[info.source] ?? info.source) : ''

  const handlePick = (quality: string) => {
    const mi = infoRef.current
    if (!mi) return
    handleClose()
    void downloadMusic(mi, quality as LX.Quality)
  }

  return (
    <ViewPopup ref={popupRef} title="选择下载音质" onPullClose={handleClose}>
      <View style={styles.content}>
        {info ? (
          <>
            <Text style={styles.songName} numberOfLines={1}>{info.name}</Text>
            <Text style={styles.songSinger} numberOfLines={1}>{[info.singer, sourceName].filter(Boolean).join(' · ')}</Text>
            <Text style={styles.statusTip}>点击音质即可下载；若某音质解析失败，请换其它音质重试</Text>
            <View style={styles.list}>
              {qualitys.map(q => (
                <TouchableOpacity
                  key={q.type}
                  activeOpacity={0.6}
                  style={{ ...styles.row, borderColor: theme['c-500'] }}
                  onPress={() => handlePick(q.type)}
                >
                  <Text style={{ ...styles.rowLabel, color: theme['c-font'] }}>{QUALITY_LABELS[q.type] ?? q.type}</Text>
                  {q.size ? <Text style={{ ...styles.rowSize, color: theme['c-font-label'] }}>{q.size}</Text> : null}
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : null}
        <View style={styles.footerBar}>
          <TouchableOpacity activeOpacity={0.7} style={styles.footerCollapse} onPress={handleClose}>
            <Text size={12} color={theme['c-font-label']}>关闭</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ViewPopup>
  )
})

const styles = createStyle({
  content: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 14,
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
  statusTip: {
    fontSize: 11,
    opacity: 0.6,
    marginTop: 8,
  },
  list: {
    marginTop: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 8,
  },
  rowLabel: {
    fontSize: 14,
  },
  rowSize: {
    fontSize: 12,
  },
  footerBar: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(128,128,128,0.2)',
    paddingTop: 10,
    marginTop: 4,
  },
  footerCollapse: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    width: '100%',
  },
})
