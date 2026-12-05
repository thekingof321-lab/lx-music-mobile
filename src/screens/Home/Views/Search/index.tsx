import { useRef, useEffect, useCallback, useState } from 'react'
import { type LayoutChangeEvent, View } from 'react-native'

// import music from '@/utils/musicSdk'
// import InsetShadow from 'react-native-inset-shadow'
// import TipList from './components/TipList'
// import MusicList from './components/MusicList'
import HeaderBar, { type HeaderBarProps, type HeaderBarType } from './HeaderBar'
import searchState, { type SearchType } from '@/store/search/state'
import searchMusicState from '@/store/search/music/state'
import searchSonglistState from '@/store/search/songlist/state'
import { getSearchSetting, saveSearchSetting } from '@/utils/data'
import { createStyle } from '@/utils/tools'
import TipList, { type TipListType } from './TipList'
import List, { type ListType } from './List'
import { addHistoryWord } from '@/core/search/search'
import SearchTypeSelector from './SearchTypeSelector'
import RecognitionView from './RecognitionView'


interface SearchInfo {
  temp_source: LX.OnlineSource
  source: LX.OnlineSource | 'all'
  searchType: SearchType
}

export default () => {
  const headerBarRef = useRef<HeaderBarType>(null)
  const searchTipListRef = useRef<TipListType>(null)
  const listRef = useRef<ListType>(null)
  const layoutHeightRef = useRef<number>(0)
  const searchInfo = useRef<SearchInfo>({ temp_source: 'kw', source: 'kw', searchType: 'music' })
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)
  // 当前内容视图类型：recognition 是独立页面，其余类型共用搜索结果列表
  const [viewType, setViewType] = useState<SearchType>('music')

  useEffect(() => {
    void getSearchSetting().then(info => {
      // info.type = 'music'
      searchInfo.current.temp_source = info.temp_source
      searchInfo.current.source = info.source
      searchInfo.current.searchType = info.type
      setViewType(info.type)
      if (info.type == 'recognition') return
      switch (info.type) {
        case 'music':
          headerBarRef.current?.setSourceList(searchMusicState.sources, info.source)
          break
        case 'songlist':
          headerBarRef.current?.setSourceList(searchSonglistState.sources, info.source)
          break
        case 'singer':
        case 'album':
          // 歌手/专辑目前仅支持酷狗源
          headerBarRef.current?.setSourceList(['kg'], 'kg')
          break
      }
      headerBarRef.current?.setText(searchState.searchText)
      listRef.current?.loadList(searchState.searchText, searchInfo.current.source, searchInfo.current.searchType)
    })

    const handleTypeChange = (type: SearchType) => {
      searchInfo.current.searchType = type
      setViewType(type)
      void saveSearchSetting({ type })
      if (type == 'recognition') return
      // 切换类型时同步更新源下拉列表（修复：使用歌手/专辑后源列表只剩酷狗的问题）
      switch (type) {
        case 'music':
          headerBarRef.current?.setSourceList(searchMusicState.sources, searchInfo.current.source as never)
          break
        case 'songlist':
          headerBarRef.current?.setSourceList(searchSonglistState.sources, searchInfo.current.source as never)
          break
        case 'singer':
        case 'album':
          // 歌手/专辑目前仅支持酷狗源
          searchInfo.current.source = 'kg'
          void saveSearchSetting({ source: 'kg' })
          headerBarRef.current?.setSourceList(['kg'], 'kg')
          break
      }
      listRef.current?.loadList(searchState.searchText, searchInfo.current.source, type)
    }
    const handleSearchQuery = (text: string) => {
      // 外部跳转搜索：固定为歌/人类型
      searchInfo.current.searchType = 'music'
      setViewType('music')
      void saveSearchSetting({ type: 'music' })
      headerBarRef.current?.setSourceList(searchMusicState.sources, searchInfo.current.source as never)
      headerBarRef.current?.setText(text)
      headerBarRef.current?.blur()
      void addHistoryWord(text)
      listRef.current?.loadList(text, searchInfo.current.source, 'music')
    }
    global.app_event.on('searchQueryText', handleSearchQuery)
    global.app_event.on('searchTypeChanged', handleTypeChange)

    return () => {
      global.app_event.off('searchQueryText', handleSearchQuery)
      global.app_event.off('searchTypeChanged', handleTypeChange)
    }
  }, [])


  const handleLayout = (e: LayoutChangeEvent) => {
    layoutHeightRef.current = e.nativeEvent.layout.height
  }

  const handleSourceChange: HeaderBarProps['onSourceChange'] = (source) => {
    searchInfo.current.source = source
    void saveSearchSetting({ source })
    listRef.current?.loadList(searchState.searchText, source, searchInfo.current.searchType)
  }
  const handleLocate = useCallback(() => {
    listRef.current?.scrollToLocate()
  }, [])
  const handleLocateIndexChanged = useCallback((index: number) => {
    headerBarRef.current?.setLocateActive(index >= 0)
  }, [])
  const handleTipSearch: HeaderBarProps['onTipSearch'] = (text) => {
    setTimeout(() => {
      searchTipListRef.current?.search(text, layoutHeightRef.current)
    }, 500)
  }
  const handleHideTipList = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    searchTipListRef.current?.hide()
  }
  const handleSearch: HeaderBarProps['onSearch'] = (text) => {
    handleHideTipList()
    searchTipListRef.current?.search(text, layoutHeightRef.current)
    headerBarRef.current?.setText(text)
    headerBarRef.current?.blur()
    void addHistoryWord(text)
    listRef.current?.loadList(text, searchInfo.current.source, searchInfo.current.searchType)
  }
  const handleShowTipList: HeaderBarProps['onShowTipList'] = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      searchTipListRef.current?.show(layoutHeightRef.current)
    }, 500)
  }

  return (
    <View style={styles.container}>
      <View style={styles.typeSelectorWrap}>
        <SearchTypeSelector />
      </View>
      <HeaderBar
        ref={headerBarRef}
        onSourceChange={handleSourceChange}
        onTipSearch={handleTipSearch}
        onSearch={handleSearch}
        onHideTipList={handleHideTipList}
        onShowTipList={handleShowTipList}
        onLocate={handleLocate}
      />
      <View style={styles.content} onLayout={handleLayout}>
        {
          viewType == 'recognition'
            ? <RecognitionView />
            : (
                <>
                  <TipList ref={searchTipListRef} onSearch={handleSearch} />
                  <List ref={listRef} onSearch={handleSearch} onLocateIndexChanged={handleLocateIndexChanged} />
                </>
              )
        }
      </View>
    </View>
  )
}

const styles = createStyle({
  container: {
    width: '100%',
    flex: 1,
  },
  typeSelectorWrap: {
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
})
