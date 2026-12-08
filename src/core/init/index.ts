import { initSetting, showPactModal } from '@/core/common'
import registerPlaybackService from '@/plugins/player/service'
import initTheme from './theme'
import initI18n from './i18n'
import initUserApi from './userApi'
import initPlayer from './player'
import dataInit from './dataInit'
import initSync from './sync'
import initCommonState from './common'
import initLockScreen from '@/core/lockScreen'
import { initDeeplink } from './deeplink'
import { setApiSource } from '@/core/apiSource'
import { applySoundEffect } from '@/core/soundEffect'
import commonActions from '@/store/common/action'
import settingState from '@/store/setting/state'
import { checkUpdate } from '@/core/version'
import { bootLog } from '@/utils/bootLog'
import { setLogEnabled, log } from '@/utils/log'
import { AppState } from 'react-native'

let isFirstPush = true
const handlePushedHomeScreen = async() => {
  if (settingState.setting['common.isAgreePact']) {
    if (isFirstPush) {
      isFirstPush = false
      void checkUpdate()
      void initDeeplink()
    }
  } else {
    if (isFirstPush) isFirstPush = false
    showPactModal()
  }
}

let isInited = false
export default async() => {
  if (isInited) return handlePushedHomeScreen
  bootLog('Initing...')
  commonActions.setFontSize(global.lx.fontSize)
  bootLog('Font size changed.')
  const setting = await initSetting()
  bootLog('Setting inited.')
  // 第58轮：日志开关（设置 → 其它 → 记录运行日志）
  setLogEnabled(setting['common.isSaveLog'] !== false)
  // 第59轮：全局生命周期日志。排查「卡死 / 静置后点击失效」时，看这一行是否还在
  // 打印就能判断 JS 线程有没有活着（之前问题反复，就是因为关键节点没有日志）。
  AppState.addEventListener('change', state => {
    log.info(`[lifecycle] AppState=${state}`)
  })
  // console.log(setting)

  await initTheme(setting)
  bootLog('Theme inited.')
  await initI18n(setting)
  bootLog('I18n inited.')

  await initUserApi(setting)
  bootLog('User Api inited.')

  setApiSource(setting['common.apiSource'])
  bootLog('Api inited.')

  registerPlaybackService()
  bootLog('Playback Service Registered.')
  await initPlayer(setting)
  void applySoundEffect()
  bootLog('Player inited.')
  await dataInit(setting)
  bootLog('Data inited.')
  await initCommonState(setting)
  bootLog('Common State inited.')
  initLockScreen()
  bootLog('Lock screen player inited.')

  void initSync(setting)
  bootLog('Sync inited.')

  // syncSetting()

  isInited ||= true

  return handlePushedHomeScreen
}
