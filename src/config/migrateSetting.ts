import { compareVer } from '@/utils'

export const migrateOldSetting = (setting: any): Partial<LX.AppSetting> => {
  setting = { ...setting }

  // 迁移 v1 之前的配置
  if (compareVer(setting.version as string, '2.0') < 0) {
    setting['player.startupAutoPlay'] = setting.startupAutoPlay
    setting['player.togglePlayMethod'] = setting.player?.togglePlayMethod
    setting['player.isSavePlayTime'] = setting.player?.isSavePlayTime
    setting['player.cacheSize'] = setting.player?.cacheSize
    setting['player.timeoutExit'] = setting.player?.timeoutExit
    setting['player.timeoutExitPlayed'] = setting.player?.timeoutExitPlayed
    setting['player.isHandleAudioFocus'] = setting.player?.isHandleAudioFocus
    setting['player.isShowLyricTranslation'] = setting.player?.isShowLyricTranslation
    setting['player.isShowLyricRoma'] = setting.player?.isShowLyricRoma
    setting['player.isShowNotificationImage'] = setting.player?.isShowNotificationImage
    setting['player.isS2t'] = setting.player?.isS2t
    setting['playDetail.portrait.style.lrcFontSize'] = setting.player?.portrait?.style?.lrcFontSize
    setting['playDetail.landscape.style.lrcFontSize'] = setting.player?.landscape?.style?.lrcFontSize
    setting['desktopLyric.enable'] = setting.desktopLyric?.enable
    setting['desktopLyric.isLock'] = setting.desktopLyric?.isLock
    setting['desktopLyric.width'] = setting.desktopLyric?.width
    setting['desktopLyric.maxLineNum'] = setting.desktopLyric?.maxLineNum
    setting['desktopLyric.isSingleLine'] = setting.desktopLyric?.isSingleLine
    setting['desktopLyric.showToggleAnima'] = setting.desktopLyric?.showToggleAnima
    setting['desktopLyric.position.x'] = setting.desktopLyric?.position?.x
    setting['desktopLyric.position.y'] = setting.desktopLyric?.position?.y
    setting['desktopLyric.textPosition.x'] = setting.desktopLyric?.textPosition?.x
    setting['desktopLyric.textPosition.y'] = setting.desktopLyric?.textPosition?.y
    setting['desktopLyric.style.fontSize'] = setting.desktopLyric?.style?.fontSize
    setting['desktopLyric.style.opacity'] = setting.desktopLyric?.style?.opacity
    setting['list.isClickPlayList'] = setting.list?.isClickPlayList
    setting['list.isShowSource'] = setting.list?.isShowSource
    setting['list.isSaveScrollLocation'] = setting.list?.isSaveScrollLocation
    setting['list.addMusicLocationType'] = setting.list?.addMusicLocationType
    setting['common.themeId'] = setting.themeId
    setting['common.isAutoTheme'] = setting.isAutoTheme
    setting['common.langId'] = setting.langId
    setting['common.apiSource'] = setting.apiSource
    setting['common.sourceNameType'] = setting.sourceNameType
    setting['common.shareType'] = setting.shareType
    setting['common.isAgreePact'] = setting.isAgreePact
    setting['sync.enable'] = setting.sync?.enable
    setting['theme.id'] = setting.themeId
  }


  return setting
}

export const migrateSetting = (setting: any): Partial<LX.AppSetting> => {
  setting = { ...setting }

  if (setting.version == '2.0') setting.version = '2.1'
  if (setting.version == '2.1') {
    if (setting['player.isEnableAudioOffload']) setting['player.isEnableAudioOffload'] = false
  }
  // 2.3：重置默认值（动态背景默认关闭、歌词居中、允许拖拽歌词调进度默认开启）
  if (setting.version == '2.2') {
    setting.version = '2.3'
    setting['theme.dynamicBg'] = false
    setting['playDetail.style.align'] = 'center'
    setting['playDetail.isShowLyricProgressSetting'] = true
  }
  // 2.4：优先播放音质默认无损超清
  if (setting.version == '2.3') {
    setting.version = '2.4'
    setting['player.playQuality'] = 'flac24bit'
  }
  // 2.5：新增音效设置（默认关闭，保持原声音质）
  if (setting.version == '2.4') {
    setting.version = '2.5'
    setting['player.soundEffect.enabled'] = false
    setting['player.soundEffect.preset'] = 'pop'
    setting['player.soundEffect.reverb'] = 0
    setting['player.soundEffect.bass'] = 0
    setting['player.soundEffect.virtual'] = 0
    setting['player.soundEffect.loudness'] = 0
    setting['player.soundEffect.eqLevels'] = '[]'
  }
  // 2.6：新增主页按钮直达（默认未设置）
  if (setting.version == '2.5') {
    setting.version = '2.6'
    setting['home.directPage'] = ''
  }
  // 2.7：音效方案对齐桌面版（混响增益/3D 环绕速度/音调）+ 定时结束关闭软件
  if (setting.version == '2.6') {
    setting.version = '2.7'
    setting['player.soundEffect.reverbWet'] = 90
    setting['player.soundEffect.virtualSpeed'] = 0
    setting['player.soundEffect.pitch'] = 100
    setting['player.timeoutExitCloseApp'] = false
  }
  // 2.8：新增主导航页下滑直达（默认搜索）
  if (setting.version == '2.7') {
    setting.version = '2.8'
    setting['home.swipeDirectPage'] = 'nav_search'
  }
  // 兜底：任何版本缺该键都补默认值
  if (setting['home.swipeDirectPage'] == null) setting['home.swipeDirectPage'] = 'nav_search'
  return setting
}
