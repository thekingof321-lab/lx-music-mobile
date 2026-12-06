import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Image, ScrollView, TouchableOpacity, View, Dimensions } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { createStyle, toast } from '@/utils/tools'
import { searchMv, getMvPlayUrl, type MVItem } from '@/core/mv'
import MVPlayerView from '@/components/MVPlayerView'

export interface MVViewType {
  search: (text: string) => void
}

const WIN_W = Dimensions.get('window').width

export default forwardRef<MVViewType, { initialKeyword?: string }>((props, ref) => {
  const theme = useTheme()
  const [searchText, setSearchText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [list, setList] = useState<MVItem[]>([])
  const [playing, setPlaying] = useState<{ item: MVItem, url: string } | null>(null)
  const [resolving, setResolving] = useState(false)
  const searchSeqRef = useRef(0)

  const doSearch = useCallback(async(text: string) => {
    const keyword = text.trim()
    if (!keyword) return
    const seq = ++searchSeqRef.current
    setSearchText(keyword)
    setLoading(true)
    setError('')
    try {
      const result = await searchMv(keyword)
      if (searchSeqRef.current != seq) return
      setList(result)
      if (!result.length) setError('没有找到相关视频')
    } catch (err) {
      if (searchSeqRef.current != seq) return
      setList([])
      setError(`搜索失败：${(err as Error).message ?? err}`)
    } finally {
      if (searchSeqRef.current == seq) setLoading(false)
    }
  }, [])

  useImperativeHandle(ref, () => ({
    search: (text: string) => { void doSearch(text) },
  }), [doSearch])

  const handlePlay = useCallback(async(item: MVItem) => {
    if (resolving) return
    setResolving(true)
    try {
      const url = await getMvPlayUrl(item.bvid)
      setPlaying({ item, url })
    } catch (err) {
      toast(`MV 播放失败：${(err as Error).message ?? err}`)
    } finally {
      setResolving(false)
    }
  }, [resolving])

  useEffect(() => () => { searchSeqRef.current++ }, [])

  // 详情页入口：带关键词进入时自动搜索
  useEffect(() => {
    if (props.initialKeyword) void doSearch(props.initialKeyword)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.initialKeyword])

  return (
    <View style={styles.container}>
      {/* 播放器区域（16:9） */}
      {
        playing
          ? (
              <View>
                <MVPlayerView url={playing.url} style={{ ...styles.player, backgroundColor: '#000' }} />
                <View style={{ ...styles.playingInfo, backgroundColor: theme['c-primary-background-active'] }}>
                  <Text size={12} numberOfLines={1} color={theme['c-font']}>{playing.item.title}</Text>
                  <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{`${playing.item.author} · ${playing.item.duration}`}</Text>
                </View>
              </View>
            )
          : null
      }
      {/* 搜索结果列表 */}
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {
          loading
            ? <Text size={13} color={theme['c-font-label']} style={styles.tip}>搜索中…</Text>
            : error
              ? <Text size={13} color={theme['c-font-label']} style={styles.tip}>{error}</Text>
              : !list.length
                ? <Text size={13} color={theme['c-font-label']} style={styles.tip}>{searchText ? '没有找到相关视频' : '输入歌名或歌名 歌手，搜索 B站 MV'}</Text>
                : list.map((item, index) => (
                  <TouchableOpacity
                    key={`${item.bvid}_${index}`}
                    style={{ ...styles.row, borderBottomColor: theme['c-border-background'], backgroundColor: playing?.item.bvid == item.bvid ? theme['c-primary-background-active'] : 'transparent' }}
                    activeOpacity={0.7}
                    onPress={() => { void handlePlay(item) }}
                  >
                    <Image source={{ uri: item.pic }} style={styles.thumb} />
                    <View style={styles.rowInfo}>
                      <Text size={13} numberOfLines={2} color={theme['c-font']}>{item.title}</Text>
                      <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{`${item.author} · ${item.duration}`}</Text>
                    </View>
                    <Icon name="play-outline" size={16} color={theme['c-primary']} />
                  </TouchableOpacity>
                ))
        }
        {resolving ? <Text size={12} color={theme['c-font-label']} style={styles.tip}>正在获取播放地址…</Text> : null}
      </ScrollView>
    </View>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
  },
  player: {
    width: '100%',
    aspectRatio: 16 / 9,
  },
  playingInfo: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 2,
  },
  list: {
    flex: 1,
  },
  tip: {
    textAlign: 'center',
    marginTop: 40,
    paddingHorizontal: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  thumb: {
    width: WIN_W * 0.3 > 160 ? 160 : WIN_W * 0.3,
    height: WIN_W * 0.3 > 160 ? 100 : WIN_W * 0.3 * 0.625,
    borderRadius: 6,
    backgroundColor: 'rgba(128,128,128,0.15)',
  },
  rowInfo: {
    flex: 1,
    gap: 4,
  },
})
