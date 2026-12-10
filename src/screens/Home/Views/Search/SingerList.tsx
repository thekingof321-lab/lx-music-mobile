import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { FlatList, TouchableOpacity, View } from 'react-native'

import musicSdk from '@/utils/musicSdk'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import Image from '@/components/common/Image'
import { useSwipeToHome } from '@/core/swipeHome'

interface SingerItem {
  id: string
  singerid: number | string
  name: string
  img?: string | null
  source: string
}

export interface MusicListType {
  loadList: (text: string, source: string) => void
}

const LIMIT = 30

export default forwardRef<MusicListType, unknown>((props, ref) => {
  const theme = useTheme()
  const t = useI18n()
  const [list, setList] = useState<SingerItem[]>([])
  const [status, setStatus] = useState<'loading' | 'refreshing' | 'idle' | 'error' | 'end'>('idle')
  const searchInfoRef = useRef<{ text: string, page: number }>({ text: '', page: 1 })
  const listRef = useRef<SingerItem[]>([])
  const { setScrollY, dragHandlers } = useSwipeToHome()
  const isUnmountedRef = useRef(false)

  const maxPage = (total: number) => Math.max(1, Math.ceil(total / LIMIT))
  const totalRef = useRef(0)

  const searchPage = async(text: string, page: number): Promise<SingerItem[]> => {
    const result = text
      ? await musicSdk.kg.singer.search(text, page, LIMIT)
      : await musicSdk.kg.singer.getList(0, page, LIMIT)
    totalRef.current = result.total
    const mergeList = page == 1 ? result.list : [...listRef.current, ...result.list]
    listRef.current = mergeList
    return mergeList
  }

  useImperativeHandle(ref, () => ({
    async loadList(text, _source) {
      if (searchInfoRef.current.text == text && listRef.current.length) {
        requestAnimationFrame(() => {
          setList(listRef.current)
        })
        return
      }
      listRef.current = []
      setList([])
      setStatus('loading')
      searchInfoRef.current.text = text
      searchInfoRef.current.page = 1
      return searchPage(text, 1).then((resultList) => {
        if (isUnmountedRef.current) return
        requestAnimationFrame(() => {
          setList(resultList)
          setStatus(1 >= maxPage(totalRef.current) ? 'end' : 'idle')
        })
      }).catch(() => {
        if (isUnmountedRef.current) return
        setStatus('error')
      })
    },
  }), [])

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  const handleRefresh = () => {
    setStatus('refreshing')
    searchPage(searchInfoRef.current.text, 1).then((resultList) => {
      if (isUnmountedRef.current) return
      searchInfoRef.current.page = 1
      setList(resultList)
      setStatus('idle')
    }).catch(() => {
      if (isUnmountedRef.current) return
      setStatus('error')
    })
  }

  const handleLoadMore = () => {
    if (status != 'idle') return
    if (listRef.current.length >= totalRef.current) {
      setStatus('end')
      return
    }
    setStatus('loading')
    const page = searchInfoRef.current.page + 1
    searchPage(searchInfoRef.current.text, page).then((resultList) => {
      if (isUnmountedRef.current) return
      searchInfoRef.current.page = page
      setList(resultList)
      setStatus(resultList.length >= totalRef.current ? 'end' : 'idle')
    }).catch(() => {
      if (isUnmountedRef.current) return
      setStatus('error')
    })
  }

  const handleOpen = (item: SingerItem) => {
    void navigations.pushSingerDetailScreen(commonState.componentIds.home!, {
      singerid: item.singerid,
      name: item.name,
    })
  }

  const footerLabel = status == 'loading'
    ? t('list_loading')
    : status == 'end'
      ? (list.length ? t('list_end') : null)
      : status == 'error'
        ? t('list_error')
        : null

  return (
    <View style={styles.container}>
      <FlatList
        style={styles.list}
        data={list}
        // 第124轮：空列表禁用滚动，放行外层下滑手势
        scrollEnabled={list.length > 0}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={{ ...styles.item, borderBottomColor: theme['c-border-background'] }} onPress={() => { handleOpen(item) }}>
            {
              item.img
                ? <Image url={item.img} style={{ ...styles.avatar, backgroundColor: theme['c-border-background'] }} />
                : (
                  <View style={{ ...styles.avatar, backgroundColor: theme['c-border-background'] }}>
                    <Text style={{ ...styles.avatarText, color: theme['c-font-label'] }}>{item.name.slice(0, 1)}</Text>
                  </View>
                )
            }
            <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
          </TouchableOpacity>
        )}
        onScroll={e => setScrollY(e.nativeEvent.contentOffset.y)}
        {...dragHandlers}
        // 第130轮：歌手页回归秒达（用户指定）；minHeight 101% 保证不足一屏也可滚有反弹
        contentContainerStyle={{ minHeight: '101%' }}
        onEndReachedThreshold={0.2}
        onEndReached={handleLoadMore}
        ListFooterComponent={
          footerLabel
            ? (
              <View style={styles.footer}>
                <Text style={{ ...styles.footerText, color: theme['c-500'] }}>{footerLabel}</Text>
              </View>
            )
            : null
        }
      />
    </View>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
    width: '100%',
  },
  list: {
    flex: 1,
    width: '100%',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 10,
  },
  avatarText: {
    fontSize: 16,
  },
  itemName: {
    flexShrink: 1,
    fontSize: 15,
  },
  footer: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
  },
})
