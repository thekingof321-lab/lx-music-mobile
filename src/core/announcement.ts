import { Alert } from 'react-native'
import { getData, saveData } from '@/plugins/storage'
import { storageDataPrefix } from '@/config/constant'

// 服务器公告（version.json 的 announcement 字段），同一 id 只弹一次
export interface AppAnnouncement {
  id: string
  title: string
  content: string
}

export const showAnnouncement = async(announcement?: AppAnnouncement | null): Promise<boolean> => {
  if (!announcement?.id || !announcement.title || !announcement.content) return false
  try {
    const shownId = await getData<string>(storageDataPrefix.announcementId)
    if (shownId === announcement.id) return false
    await saveData(storageDataPrefix.announcementId, announcement.id)
    Alert.alert(announcement.title, announcement.content, [{ text: '知道了' }], { cancelable: true })
    return true
  } catch {
    return false
  }
}
