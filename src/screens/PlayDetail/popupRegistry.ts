// ===== PlayDetail 弹窗注册表（第60轮）=====
// 竖屏播放详情页的所有弹窗改为 ViewPopup（纯 View 覆盖层，零原生窗口）后，
// 弹窗实例统一渲染在屏幕根组件（Vertical/index）末尾；按钮通过本注册表拿到
// 各弹窗的句柄进行 show/hide。仅类型引用各组件（import type，运行时无依赖）。
import type { SoundEffectPopupType } from './components/SoundEffectPopup'
import type { SettingPopupType } from './components/SettingPopup'
import type { TimeoutExitEditModalType } from '@/components/TimeoutExitEditModal'
import type { PlayQueuePopupType } from './components/PlayQueuePopup'
import type { DownloadQualityPopupType } from './components/DownloadQualityPopup'
import type { SettingsHubType } from './components/SettingsHub'
import { log } from '@/utils/log'

export interface PanelHandle {
  show: () => void
  hide: () => void
}

export const detailPopups = {
  panel: null as PanelHandle | null,
  sound: null as SoundEffectPopupType | null,
  setting: null as SettingPopupType | null,
  timeout: null as TimeoutExitEditModalType | null,
  /** 第101轮：三页统一设置面板（音效/定时/播放），竖屏入口统一指向它 */
  settingsHub: null as SettingsHubType | null,
  queue: null as (PlayQueuePopupType & { hide: () => void }) | null,
  quality: null as DownloadQualityPopupType | null,
}

/** 熄屏/切后台统一收起全部弹窗（View 覆盖层虽无窗口风险，仍保持原行为） */
export const hideAllDetailPopups = (reason = '') => {
  const { panel, sound, setting, timeout, settingsHub, queue, quality } = detailPopups
  try { panel?.hide() } catch {}
  try { sound?.hide() } catch {}
  try { setting?.hide() } catch {}
  try { timeout?.hide() } catch {}
  try { settingsHub?.hide() } catch {}
  try { queue?.hide() } catch {}
  try { quality?.hide() } catch {}
  if (reason) log.info(`[panel] 后台自动收起全部弹窗 (${reason})`)
}
