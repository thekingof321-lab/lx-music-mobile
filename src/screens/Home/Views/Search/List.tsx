import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import type { InitState as SearchState } from '@/store/search/state'
import type { Source as MusicSource } from '@/store/search/music/state'
import type { Source as SongListSource } from '@/store/search/songlist/state'
import MusicList, { type MusicListType } from './MusicList'
import BlankView, { type BlankViewType } from './BlankView'
import SonglistList from './SonglistList'
import AlbumList from './AlbumList'
import SingerList from './SingerList'

interface ListProps {
  onSearch: (keyword: string) => void
  onLocateIndexChanged?: (index: number) => void
}
export interface ListType {
  loadList: (text: string, source: MusicSource | SongListSource, type: SearchState['searchType']) => void
  scrollToLocate: () => void
}

export default forwardRef<ListType, ListProps>(({ onSearch, onLocateIndexChanged }, ref) => {
  const [listType, setListType] = useState<SearchState['searchType']>('music')
  const [showBlankView, setShowListView] = useState(true)
  const listRef = useRef<MusicListType>(null)
  const blankViewRef = useRef<BlankViewType>(null)

  useImperativeHandle(ref, () => ({
    scrollToLocate() {
      // 仅歌/人结果列表支持定位，歌单/歌手/专辑类型无此方法
      listRef.current?.scrollToLocate?.()
    },
    loadList(text, source, type) {
      // 歌手/专辑页无关键词时直接展示目录（歌手名录/新专辑），不显示热门搜索
      if (text || type == 'singer' || type == 'album') {
        setShowListView(false)
        setListType(type)
        // const listDetailInfo = searchMusicState.listDetailInfo
        requestAnimationFrame(() => {
          listRef.current?.loadList(text, source)
        })
      } else {
        setShowListView(true)
        requestAnimationFrame(() => {
          blankViewRef.current?.show(source)
        })
      }
    },
  }), [])

  return (
    showBlankView
      ? <BlankView ref={blankViewRef} onSearch={onSearch} />
      : listType == 'songlist'
        ? <SonglistList ref={listRef as any} />
        : listType == 'singer'
          ? <SingerList ref={listRef as any} />
          : listType == 'album'
            ? <AlbumList ref={listRef as any} />
            : <MusicList ref={listRef} onLocateIndexChanged={onLocateIndexChanged} />
  )
})
