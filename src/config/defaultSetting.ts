const defaultSetting: LX.AppSetting = {
  version: '2.8',
  'common.isAutoTheme': false,
  'common.langId': null,
  'common.apiSource': '',
  'common.sourceNameType': 'real',
  'common.shareType': 'system',
  'common.isAgreePact': true,
  'common.autoHidePlayBar': true,
  'common.drawerLayoutPosition': 'right',
  'common.homePageScroll': true,
  'common.allowProgressBarSeek': true,
  'common.showBackBtn': false,
  'common.showExitBtn': true,
  'common.useSystemFileSelector': true,
  'common.downloadPath': '',
  'common.alwaysKeepStatusbarHeight': false,
  'common.isSaveLog': true,
  // 刷歌时混入收藏歌曲（≤5%，一天内不重复）（第60轮）
  'common.shuageMixLove': true,
  // 锁屏播放器卡片（第65轮）：默认开启，需悬浮窗权限才能弹出卡片
  'common.lockScreenPlayer': true,

  'player.startupAutoPlay': false,
  'player.startupPushPlayDetailScreen': false,
  'player.togglePlayMethod': 'listLoop',
  'player.playQuality': 'flac24bit',
  'player.highlightPreviewMode': 'hybrid',
  'player.isSavePlayTime': false,
  'player.volume': 1,
  'player.playbackRate': 1,
  'player.soundEffect.enabled': false,
  'player.soundEffect.preset': 'pop',
  'player.soundEffect.reverb': 0,
  'player.soundEffect.reverbWet': 90,
  'player.soundEffect.bass': 0,
  'player.soundEffect.virtual': 0,
  'player.soundEffect.virtualSpeed': 0,
  'player.soundEffect.loudness': 0,
  'player.soundEffect.pitch': 100,
  'player.soundEffect.eqLevels': '[]',
  'home.directPage': '',
  'home.swipeDirectPage': 'nav_search',
  'player.cacheSize': '2000',
  'player.timeoutExit': '',
  'player.timeoutExitPlayed': true,
  'player.timeoutExitCloseApp': false,
  'player.isAutoCleanPlayedList': false,
  'player.isHandleAudioFocus': true,
  'player.isEnableAudioOffload': false,
  'player.isShowLyricTranslation': false,
  'player.isShowLyricRoma': false,
  'player.isShowNotificationImage': true,
  'player.isS2t': false,
  'player.isShowBluetoothLyric': false,
  'player.isShowBluetoothFullLyric': false,

  // 'playDetail.isZoomActiveLrc': false,
  // 'playDetail.isShowLyricProgressSetting': false,
  'playDetail.style.align': 'center',
  'playDetail.vertical.style.lrcFontSize': 210,
  'playDetail.horizontal.style.lrcFontSize': 220,
  'playDetail.isShowLyricProgressSetting': true,

  'desktopLyric.enable': false,
  'desktopLyric.isLock': false,
  'desktopLyric.width': 100,
  'desktopLyric.maxLineNum': 5,
  'desktopLyric.isSingleLine': false,
  'desktopLyric.showToggleAnima': true,
  'desktopLyric.position.x': 0,
  'desktopLyric.position.y': 0,
  'desktopLyric.textPosition.x': 'left',
  'desktopLyric.textPosition.y': 'top',
  'desktopLyric.style.fontSize': 180,
  'desktopLyric.style.opacity': 100,
  'desktopLyric.style.lyricUnplayColor': 'rgba(255, 255, 255, 1)',
  'desktopLyric.style.lyricPlayedColor': 'rgba(7, 197, 86, 1)',
  'desktopLyric.style.lyricShadowColor': 'rgba(0, 0, 0, 0.6)',

  'search.isShowHotSearch': true,
  'search.isShowHistorySearch': true,

  'list.isClickPlayList': true,
  'list.isShowSource': true,
  'list.isShowAlbumName': true,
  'list.isShowInterval': true,
  'list.isSaveScrollLocation': true,
  'list.addMusicLocationType': 'top',
  // 第131轮：新增列表位置（top=排在5个固定列表之下最前；bottom=排在所有列表末尾）
  'list.addListPositionType': 'top',
  // 临时列表自动保存（刷歌/排行榜/歌单播放产生的临时-**** 自动存为用户列表）
  'list.tempListAutoSave': true,
  // 自动保存的临时列表数量上限（0=不限；超出后删最久的一个，移入已删除列表）
  'list.tempListSaveLimit': 10,
  // 是否在列表里显示「已删除列表」入口
  'list.isShowDeletedList': true,
  // 已删除列表的保留天数（1/3/7/15/30/60/90），到期自动彻底清除
  'list.deletedKeepDays': 7,

  'download.fileName': '歌名 - 歌手',

  'sync.enable': false,

  // 'theme.id': 'blue_plus',
  'theme.id': 'green',
  'theme.lightId': 'green',
  'theme.darkId': 'black',
  'theme.hideBgDark': false,
  'theme.dynamicBg': false,
  'theme.fontShadow': false,
}


// 使用新年皮肤
if (new Date().getMonth() < 2) {
  defaultSetting['theme.id'] = 'happy_new_year'
  defaultSetting['desktopLyric.style.lyricPlayedColor'] = 'rgba(255, 18, 34, 1)'
}

export default defaultSetting
