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
import { DEFAULT_SETTING } from '@/config/constant'
import { createStyle } from '@/utils/tools'
import TipList, { type TipListType } from './TipList'
import List, { type ListType } from './List'
import { addHistoryWord } from '@/core/search/search'
import SearchTypeSelector from './SearchTypeSelector'
import RecognitionView from './RecognitionView'
import MVView, { type MVViewType } from './MVView'


interface SearchInfo {
  temp_source: LX.OnlineSource
  source: LX.OnlineSource | 'all'
  searchType: SearchType
  // 会话内各类型最后一次选择的音源（持久化在 search 设置里）
  typeSources: {
    music: LX.OnlineSource | 'all' | null
    songlist: LX.OnlineSource | 'all' | null
    recognition: LX.OnlineSource | 'all' | null
  }
}

export default () => {
  const headerBarRef = useRef<HeaderBarType>(null)
  const searchTipListRef = useRef<TipListType>(null)
  const listRef = useRef<ListType>(null)
  const mvViewRef = useRef<MVViewType>(null)
  const layoutHeightRef = useRef<number>(0)
  const searchInfo = useRef<SearchInfo>({ temp_source: 'kw', source: 'kw', searchType: 'music', typeSources: { music: null, songlist: null, recognition: null } })
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)
  // 当前内容视图类型：recognition 是独立页面，其余类型共用搜索结果列表
  const [viewType, setViewType] = useState<SearchType>('music')
  // MV 全屏（第49轮）：全屏时隐藏类型选择条+搜索框，画面铺满整个搜索页
  const [mvFullscreen, setMvFullscreen] = useState(false)
  const handleMvFullscreen = useCallback((fs: boolean) => {
    setMvFullscreen(fs)
  }, [])

  useEffect(() => {
    void getSearchSetting().then(info => {
      // info.type = 'music'
      searchInfo.current.temp_source = info.temp_source
      searchInfo.current.searchType = info.type
      // 各搜索类型独立记忆音源：歌/人、歌单默认聚合；专辑/歌手仅酷狗
      searchInfo.current.typeSources.music = info.musicSource ?? null
      searchInfo.current.typeSources.songlist = info.songlistSource ?? null
      searchInfo.current.typeSources.recognition = info.recognitionSource ?? null
      searchInfo.current.source = info.type == 'music'
        ? info.musicSource
        : info.type == 'songlist'
          ? info.songlistSource
          : info.type == 'recognition'
            ? info.recognitionSource ?? 'all'
            : 'kg'
      setViewType(info.type)
      if (info.type == 'recognition') {
        headerBarRef.current?.setSourceList(searchMusicState.sources, searchInfo.current.source as never)
        return
      }
      switch (info.type) {
        case 'music':
          headerBarRef.current?.setSourceList(searchMusicState.sources, searchInfo.current.source as never)
          break
        case 'songlist':
          headerBarRef.current?.setSourceList(searchSonglistState.sources, searchInfo.current.source as never)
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
      // 识歌：独立记忆音源，默认聚合，不受歌手/专辑影响；无结果列表需要加载
      if (type == 'recognition') {
        const source = searchInfo.current.typeSources.recognition ?? 'all'
        searchInfo.current.source = source
        headerBarRef.current?.setSourceList(searchMusicState.sources, source as never)
        return
      }
      // MV：B站单一源，无音源选择
      if (type == 'mv') {
        searchInfo.current.source = 'kw'
        headerBarRef.current?.setSourceList(searchMusicState.sources, 'kw')
        return
      }
      // 切换类型时恢复该类型自己记忆的音源（未选过则用默认值）
      switch (type) {
        case 'music':
        case 'songlist': {
          const source = (type == 'music'
            ? searchInfo.current.typeSources.music
            : searchInfo.current.typeSources.songlist) ?? 'all'
          searchInfo.current.source = source
          headerBarRef.current?.setSourceList(type == 'music' ? searchMusicState.sources : searchSonglistState.sources, source as never)
          break
        }
        case 'singer':
        case 'album':
          // 歌手/专辑目前仅支持酷狗源
          searchInfo.current.source = 'kg'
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
    // 音源按搜索类型分别记忆：在歌手/专辑下选了酷狗，不影响歌/人、歌单记住的聚合源
    const patch: Partial<typeof DEFAULT_SETTING['search']> = { source }
    switch (searchInfo.current.searchType) {
      case 'music':
        searchInfo.current.typeSources.music = source
        patch.musicSource = source as never
        break
      case 'songlist':
        searchInfo.current.typeSources.songlist = source
        patch.songlistSource = source as never
        break
      case 'singer':
        patch.singerSource = source as never
        break
      case 'album':
        patch.albumSource = source as never
        break
      case 'recognition':
        searchInfo.current.typeSources.recognition = source
        patch.recognitionSource = source as never
        break
      case 'mv':
        break
    }
    void saveSearchSetting(patch)
    if (searchInfo.current.searchType == 'recognition') return // 识歌页无结果列表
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
    if (searchInfo.current.searchType == 'mv') {
      mvViewRef.current?.search(text)
      return
    }
    listRef.current?.loadList(text, searchInfo.current.source, searchInfo.current.searchType)
  }
  const handleShowTipList: HeaderBarProps['onShowTipList'] = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      searchTipListRef.current?.show(layoutHeightRef.current)
    }, 500)
  }

  const showMvFullscreen = viewType == 'mv' && mvFullscreen

  return (
    <View style={styles.container}>
      {!showMvFullscreen
        ? (
          <View style={styles.typeSelectorWrap}>
            <SearchTypeSelector />
          </View>
        )
        : null}
      {!showMvFullscreen
        ? (
          <HeaderBar
            ref={headerBarRef}
            onSourceChange={handleSourceChange}
            onTipSearch={handleTipSearch}
            onSearch={handleSearch}
            onHideTipList={handleHideTipList}
            onShowTipList={handleShowTipList}
            onLocate={handleLocate}
          />
        )
        : null}
      <View style={styles.content} onLayout={handleLayout}>
        {
          viewType == 'recognition'
            ? <RecognitionView getSource={() => searchInfo.current.source} />
            : viewType == 'mv'
              ? <MVView ref={mvViewRef} onFullscreenChange={handleMvFullscreen} />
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
