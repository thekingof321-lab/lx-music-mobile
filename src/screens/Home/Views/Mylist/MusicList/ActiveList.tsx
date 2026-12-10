import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'

import { Icon } from '@/components/common/Icon'
import { BorderWidths } from '@/theme'
import { useTheme } from '@/store/theme/hook'
import { useActiveListId, useListFetching } from '@/store/list/hook'
import listState from '@/store/list/state'
import { createStyle } from '@/utils/tools'
import { confirmDialog, toast } from '@/utils/tools'
import { getListPrevSelectId } from '@/utils/data'
import { setActiveList, clearListMusics, createList, getListMusics, overwriteListMusics } from '@/core/list'
import { clearTempPlayeList } from '@/core/player/tempPlayList'
import Text from '@/components/common/Text'
import { LIST_IDS } from '@/config/constant'
import Loading from '@/components/common/Loading'
import LocatePlayingBtn from '@/components/common/LocatePlayingBtn'
import { useSettingValue } from '@/store/setting/hook'

export interface ActiveListProps {
  onShowSearchBar: () => void
  onScrollToTop: () => void
  onLocatePlaying: () => void
  /** 正反序切换（第48轮，定位键左侧按钮） */
  onToggleReverse: () => void
}
export interface ActiveListType {
  setVisibleBar: (visible: boolean) => void
  setLocateActive: (active: boolean) => void
  setReverseActive: (active: boolean) => void
}

export default forwardRef<ActiveListType, ActiveListProps>(({ onShowSearchBar, onScrollToTop, onLocatePlaying, onToggleReverse }, ref) => {
  const theme = useTheme()
  const currentListId = useActiveListId()
  const fetching = useListFetching(currentListId)
  const langId = useSettingValue('common.langId')
  const [locateActive, setLocateActive] = useState(false)
  const [reverseActive, setReverseActive] = useState(false)
  const currentListName = useMemo(() => {
    switch (currentListId) {
      case LIST_IDS.TEMP:
        return listState.tempListMeta.name ?? global.i18n.t('list_name_temp')
      case LIST_IDS.DEFAULT:
        return global.i18n.t('list_name_default')
      case LIST_IDS.PLAY_LATER:
        return global.i18n.t('list_name_play_later')
      case LIST_IDS.LOVE:
        return global.i18n.t('list_name_love')
      default:
        return listState.allList.find(l => l.id === currentListId)?.name ?? ''
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentListId, langId])
  const [visibleBar, setVisibleBar] = useState(true)

  useImperativeHandle(ref, () => ({
    setVisibleBar(visible) {
      setVisibleBar(visible)
    },
    setLocateActive(active) {
      setLocateActive(active)
    },
    setReverseActive(active) {
      setReverseActive(active)
    },
  }))

  const showList = () => {
    global.app_event.changeLoveListVisible(true)
  }

  const handleClearDefaultList = () => {
    void confirmDialog({
      message: global.i18n.t('list_clear_default_tip'),
      cancelButtonText: global.i18n.t('cancel_button_text_2'),
      confirmButtonText: global.i18n.t('confirm_button_text'),
    }).then((confirm) => {
      if (!confirm) return
      void clearListMusics([LIST_IDS.DEFAULT]).then(() => {
        toast(global.i18n.t('list_clear_default_success'))
      })
    })
  }

  const handleClearPlayLaterList = () => {
    void confirmDialog({
      message: global.i18n.t('list_clear_play_later_tip'),
      cancelButtonText: global.i18n.t('cancel_button_text_2'),
      confirmButtonText: global.i18n.t('confirm_button_text'),
    }).then((confirm) => {
      if (!confirm) return
      clearTempPlayeList()
      toast(global.i18n.t('list_clear_play_later_success'))
    })
  }

  const handleSaveTempList = () => {
    void getListMusics(LIST_IDS.TEMP).then((musics) => {
      if (!musics.length) {
        toast(global.i18n.t('list_save_temp_empty'))
        return
      }
      // 第68轮：保存临时列表时去掉显示用的「临时-」前缀，落盘为原始歌单名（如「临时-123」→「123」）
      const rawName = listState.tempListMeta.name ?? global.i18n.t('list_name_temp')
      const name = rawName.startsWith('临时-') ? rawName.slice(3) : rawName
      const targetList = listState.userList.find(l => l.name == name)
      if (targetList) {
        // 同名列表已存在，直接覆盖其中的歌曲，避免重复创建
        void overwriteListMusics(targetList.id, musics)
      } else {
        void createList({ name, list: musics })
      }
      toast(global.i18n.t('list_save_temp_success'))
    })
  }

  useEffect(() => {
    void getListPrevSelectId().then((id) => {
      setActiveList(id)
    })
  }, [])

  return (
    <TouchableOpacity onPress={showList} onLongPress={onScrollToTop} style={{ ...styles.currentList, opacity: visibleBar ? 1 : 0, borderBottomColor: theme['c-border-background'] }}>
      { fetching ? <Loading color={theme['c-button-font']} style={styles.loading} /> : null }
      <View style={styles.currentListNameWrap}>
        <Text style={styles.currentListText} numberOfLines={1} color={theme['c-button-font']}>{currentListName}</Text>
        <Icon style={styles.dropdownIcon} color={theme['c-button-font']} name="play" size={9} />
      </View>
      <View style={styles.spacer} />
      {
        currentListId == LIST_IDS.DEFAULT
          ? <TouchableOpacity style={styles.currentListBtns} onPress={handleClearDefaultList}>
              <Icon color={theme['c-button-font']} name="eraser" size={16} />
            </TouchableOpacity>
          : null
      }
      {
        currentListId == LIST_IDS.PLAY_LATER
          ? <TouchableOpacity style={styles.currentListBtns} onPress={handleClearPlayLaterList}>
              <Icon color={theme['c-button-font']} name="eraser" size={16} />
            </TouchableOpacity>
          : null
      }
      {
        currentListId == LIST_IDS.TEMP
          ? <TouchableOpacity style={styles.currentListBtns} onPress={handleSaveTempList}>
              <Icon color={theme['c-button-font']} name="add-music" size={16} />
            </TouchableOpacity>
          : null
      }
      {/* 正反序按钮（第48轮，定位键左侧）：倒序显示歌单（第一变倒数第一） */}
      <TouchableOpacity style={styles.currentListBtns} onPress={onToggleReverse}>
        <Icon color={reverseActive ? theme['c-primary'] : theme['c-button-font']} name="list-order" size={16} style={reverseActive ? styles.reverseIconActive : undefined} />
      </TouchableOpacity>
      <LocatePlayingBtn active={locateActive} onPress={onLocatePlaying} size={18} style={styles.currentListBtns} />
      <TouchableOpacity style={styles.currentListBtns} onPress={onShowSearchBar}>
        <Icon color={theme['c-button-font']} name="search-2" />
      </TouchableOpacity>
    </TouchableOpacity>
  )
})


const styles = createStyle({
  currentList: {
    flexDirection: 'row',
    paddingRight: 2,
    paddingLeft: 15,
    height: 36,
    alignItems: 'center',
    borderBottomWidth: BorderWidths.normal,
    // backgroundColor: 'rgba(0,0,0,0.2)',
  },
  currentListNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  currentListText: {
    flexShrink: 1,
    // minWidth: 70,
    // paddingLeft: 10,
    // paddingTop: 10,
    // paddingBottom: 10,
  },
  dropdownIcon: {
    marginLeft: 5,
    transform: [{ rotate: '90deg' }],
  },
  spacer: {
    flexGrow: 1,
  },
  loading: {
    marginRight: 5,
  },
  currentListBtns: {
    width: 46,
    justifyContent: 'center',
    alignItems: 'center',
    height: '100%',
    // backgroundColor: 'rgba(0,0,0,0.2)',
  },
  reverseIconActive: {
    transform: [{ rotate: '180deg' }],
  },
})
