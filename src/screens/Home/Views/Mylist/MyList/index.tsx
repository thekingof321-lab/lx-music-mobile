import { useEffect, useRef, useState } from 'react'
import { DeviceEventEmitter } from 'react-native'

import ListMenu, { type ListMenuType } from './ListMenu'
import ListNameEdit, { type ListNameEditType } from './ListNameEdit'
import List from './List'
import ListImportExport, { type ListImportExportType } from './ListImportExport'
import MyListSearch, { type SearchItem } from './MyListSearch'
import { handleRemove, handleSync } from './listAction'
import ListMusicSort, { type ListMusicSortType } from './ListMusicSort'
import DuplicateMusic, { type DuplicateMusicType } from './DuplicateMusic'


export default () => {
  const [visible, setVisible] = useState(false)
  // 全局搜索（第49轮）：有搜索词时用搜索结果替换列表抽屉内容
  const [searchText, setSearchText] = useState('')
  const listMenuRef = useRef<ListMenuType>(null)
  const listNameEditRef = useRef<ListNameEditType>(null)
  const listMusicSortRef = useRef<ListMusicSortType>(null)
  const duplicateMusicRef = useRef<DuplicateMusicType>(null)
  const listImportExportRef = useRef<ListImportExportType>(null)

  // 搜索结果「定位」（第53轮）：切到该歌所在列表并居中定位——
  // 通过 DeviceEventEmitter 通知 MusicList（宿主页持有列表视图 ref），
  // 同时关闭抽屉让用户看到定位结果
  const handleLocateSong = (item: SearchItem) => {
    global.app_event.changeLoveListVisible(false)
    DeviceEventEmitter.emit('mylist_locate_song', { listId: item.listId, musicId: item.musicInfo.id })
  }

  useEffect(() => {
    let isInited = false
    const changeVisible = (visibleList: boolean) => {
      if (visibleList && !isInited) {
        requestAnimationFrame(() => {
          setVisible(true)
        })
        isInited = true
      }
    }
    global.app_event.on('changeLoveListVisible', changeVisible)

    return () => {
      global.app_event.off('changeLoveListVisible', changeVisible)
    }
  }, [])

  return (
    visible
      ? <>
          {/* 全局搜索框（第49轮）：搜索所有列表中的歌曲；输入后抽屉内容切换为搜索结果 */}
          <MyListSearch onQueryChange={setSearchText} onLocate={handleLocateSong} />
          {searchText
            ? null
            : <List onShowMenu={(info, position) => listMenuRef.current?.show(info, position)} />}
          <ListNameEdit ref={listNameEditRef} />
          <ListMusicSort ref={listMusicSortRef} />
          <DuplicateMusic ref={duplicateMusicRef} />
          <ListImportExport ref={listImportExportRef} />
          <ListMenu
            ref={listMenuRef}
            onNew={index => listNameEditRef.current?.showCreate(index)}
            onRename={info => listNameEditRef.current?.show(info)}
            onSort={info => listMusicSortRef.current?.show(info)}
            onDuplicateMusic={info => duplicateMusicRef.current?.show(info)}
            onImport={(info, position) => listImportExportRef.current?.import(info, position)}
            onExport={(info, position) => listImportExportRef.current?.export(info, position)}
            onRemove={info => { handleRemove(info) }}
            onSync={info => { handleSync(info) }}
            onSelectLocalFile={(info, position) => listImportExportRef.current?.selectFile(info, position)}
          />
          {/* <ImportExport actionType={actionType} visible={isShowChoosePath} hide={() => setShowChoosePath(false)} selectedListRef={selectedListRef} /> */}
        </>
      : null
  )
}
