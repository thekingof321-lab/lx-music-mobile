import { useEffect, useMemo, useState } from 'react'
import { DeviceEventEmitter, FlatList, TouchableOpacity, View } from 'react-native'

import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import LocatePlayingBtn from '@/components/common/LocatePlayingBtn'
import { useTheme } from '@/store/theme/hook'
import { useMyList } from '@/store/list/hook'
import { usePlayMusicInfo } from '@/store/player/hook'
import { getListMusics } from '@/utils/listManage'
import { LIST_IDS } from '@/config/constant'
import { createStyle } from '@/utils/tools'
import { handlePlay, handlePlayLater } from '@/screens/Home/Views/Mylist/MusicList/listAction'

// ===== 我的列表页全局搜索（第49轮） =====
// 在「我的列表」抽屉顶部加搜索框，搜索范围 = 所有列表（已试听/我的收藏/
// 待播/临时 + 用户自建列表）里的歌曲，结果点按即播放。

export interface SearchItem {
  musicInfo: LX.Music.MusicInfo
  listId: string
  listName: string
  index: number
}

const getListName = (id: string, userLists: LX.List.MyListInfo[]) => {
  switch (id) {
    case LIST_IDS.DEFAULT: return '已试听列表'
    case LIST_IDS.LOVE: return '我的收藏'
    case LIST_IDS.PLAY_LATER: return '待播列表'
    case LIST_IDS.TEMP: return '临时列表'
    default: return userLists.find(l => l.id == id)?.name ?? ''
  }
}

export default ({ onQueryChange, onLocate }: {
  onQueryChange: (q: string) => void
  /** 定位（第53轮）：跳到该歌所在列表并居中定位到该歌（由宿主组件实现） */
  onLocate: (item: SearchItem) => void
}) => {
  const theme = useTheme()
  const myList = useMyList()
  const playMusicInfo = usePlayMusicInfo()
  const [text, setText] = useState('')
  const [allSongs, setAllSongs] = useState<SearchItem[]>([])
  const [loaded, setLoaded] = useState(false)

  // 打开抽屉后把所有列表的歌曲拉一遍建立搜索索引（含列表归属信息）
  useEffect(() => {
    let cancelled = false
    const ids = [LIST_IDS.PLAY_LATER, LIST_IDS.DEFAULT, LIST_IDS.LOVE, LIST_IDS.TEMP, ...myList.map(l => l.id)]
    void Promise.all(ids.map(async id => ({ id, list: await getListMusics(id) }))).then(groups => {
      if (cancelled) return
      const items: SearchItem[] = []
      for (const g of groups) {
        const listName = getListName(g.id, myList)
        g.list.forEach((m, i) => {
          items.push({ musicInfo: m, listId: g.id, listName, index: i })
        })
      }
      setAllSongs(items)
      setLoaded(true)
    })
    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const results = useMemo(() => {
    const q = text.trim().toLowerCase()
    if (!q) return []
    return allSongs.filter(m =>
      m.musicInfo.name?.toLowerCase().includes(q) ||
      m.musicInfo.singer?.toLowerCase().includes(q) ||
      m.musicInfo.meta.albumName?.toLowerCase().includes(q))
  }, [text, allSongs])

  const handleChangeText = (t: string) => {
    setText(t)
    onQueryChange(t.trim())
  }

  const handlePlayItem = (item: SearchItem) => {
    global.app_event.changeLoveListVisible(false)
    handlePlay(item.listId, item.index)
  }

  const hasQuery = text.trim().length > 0

  const handleClear = () => {
    setText('')
    onQueryChange('')
  }

  return (
    <View style={{ ...styles.container, ...(hasQuery ? styles.containerFilled : null) }}>
      {/* 一行搜索框（第50轮）：高度对齐搜索导航页聚合搜索框；右侧「清除」胶囊边框按钮 */}
      <View style={styles.searchRow}>
        <View style={{ ...styles.searchInputWrap, borderColor: theme['c-border-background'], backgroundColor: theme['c-primary-background-active'] }}>
          <Input
            onChangeText={handleChangeText}
            placeholder="搜索所有列表中的歌曲"
            value={text}
            style={styles.input}
          />
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          style={{ ...styles.clearBtn, borderColor: hasQuery ? theme['c-primary'] : theme['c-border-background'] }}
          onPress={handleClear}
        >
          <Text size={12} color={hasQuery ? theme['c-primary'] : theme['c-font-label']}>清除</Text>
        </TouchableOpacity>
      </View>
      {hasQuery
        ? (
          <View style={styles.results}>
            {!loaded
              ? <Text size={12} color={theme['c-font-label']} style={styles.tip}>正在加载列表索引…</Text>
              : results.length
                ? (
                  <FlatList
                    data={results}
                    keyExtractor={(item, i) => `${item.listId}_${item.musicInfo.id}_${i}`}
                    renderItem={({ item }) => {
                      const active = playMusicInfo?.musicInfo?.id == item.musicInfo.id
                      return (
                        <View
                          style={{ ...styles.row, borderBottomColor: theme['c-border-background'] }}
                        >
                          <TouchableOpacity
                            style={styles.rowInfo}
                            activeOpacity={0.7}
                            onPress={() => handlePlayItem(item)}
                          >
                            <Text size={14} numberOfLines={1} color={active ? theme['c-primary'] : theme['c-font']}>{item.musicInfo.name}</Text>
                            <Text size={11} numberOfLines={1} color={theme['c-font-label']}>{`${item.musicInfo.singer} · ${item.listName}`}</Text>
                          </TouchableOpacity>
                          {/* 行尾按钮（第53轮）：待播 + 定位（原播放按钮移除，点行本身仍是播放） */}
                          <TouchableOpacity
                            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                            onPress={() => { handlePlayLater(item.listId, item.musicInfo, [], () => {}) }}
                          >
                            <Icon name="music_time" size={16} color={theme['c-font-label']} />
                          </TouchableOpacity>
                          <LocatePlayingBtn active onPress={() => onLocate(item)} size={18} />
                        </View>
                      )
                    }}
                  />
                )
                : <Text size={12} color={theme['c-font-label']} style={styles.tip}>没有找到匹配的歌曲</Text>}
          </View>
        )
        : null}
    </View>
  )
}

const styles = createStyle({
  container: {
    flexGrow: 0,
    flexShrink: 1,
  },
  // 第52轮：有搜索词时结果区撑满整个抽屉（此前 maxHeight 340 封顶，列表下方
  // 留下大片空白）；结果多时在满屏高度内滚动
  containerFilled: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 8,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  input: {
    height: 32,
  },
  clearBtn: {
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  results: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },  tip: {
    textAlign: 'center',
    marginTop: 30,
  },
})
