import { getMusicUrl } from '@/core/music'
import { downloadFile, mkdir, existsFile, moveFile, stopDownload, unlink } from '@/utils/fs'
import { formatMusicName, toast, checkStoragePermissions, requestStoragePermission } from '@/utils/tools'
import settingState from '@/store/setting/state'
import { log } from '@/utils/log'

/** 默认下载目录：公共 Download 下的 LindaMusic（targetSdk 29 +
 *  requestLegacyExternalStorage，直接写文件可行） */
export const DEFAULT_DOWNLOAD_PATH = '/storage/emulated/0/Download/LindaMusic'

/** 清理文件名中的非法字符（Android 文件系统不允许 / \ : * ? " < > |） */
const sanitizeFileName = (name: string) => {
  return name.replace(/[/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
}

/** 从 URL 猜测音频扩展名；猜不到按音质给默认（无损类 flac，其它 mp3） */
const guessExt = (url: string, quality: string) => {
  const m = url.split(/[?#]/)[0].toLowerCase().match(/\.(mp3|flac|m4a|aac|ogg|ape|wav)$/)
  if (m) return m[1]
  if (quality.startsWith('flac') || quality == 'hires') return 'flac'
  return 'mp3'
}

const downloadTasks = new Map<string, number>()

/** 取消某首歌的下载任务（预留） */
export const cancelDownload = (musicId: string) => {
  const jobId = downloadTasks.get(musicId)
  if (jobId != null) {
    downloadTasks.delete(musicId)
    try {
      stopDownload(jobId)
    } catch {}
  }
}

/**
 * 下载歌曲（第54轮）：获取播放地址 → 下载到「下载目录」设置（默认
 * Download/LindaMusic），文件名按「歌名 - 歌手」格式。
 * 走 RNFS downloadFile，完成后 toast + 运行日志。
 */
export const downloadMusic = async(musicInfo: LX.Music.MusicInfo, qualityArg?: LX.Quality) => {
  if (musicInfo.source == 'local') {
    toast('本地歌曲无需下载')
    return
  }
  if (downloadTasks.has(musicInfo.id)) {
    toast('该歌曲正在下载中')
    return
  }
  let granted = await checkStoragePermissions()
  if (!granted) granted = (await requestStoragePermission()) == true
  if (!granted) {
    toast('未授予存储权限，无法下载')
    return
  }

  const quality = qualityArg ?? settingState.setting['player.playQuality'] ?? '128k'
  toast('正在获取下载地址…')
  let url: string
  try {
    url = await getMusicUrl({ musicInfo, quality, isRefresh: true })
  } catch (err) {
    log.info(`[download] 获取地址失败 ${musicInfo.name}: ${(err as Error).message ?? err}`)
    toast(`获取下载地址失败：${(err as Error).message ?? err}`)
    return
  }
  if (!url) {
    toast('获取下载地址失败（接口没返回地址）')
    return
  }

  const dir = settingState.setting['common.downloadPath'] || DEFAULT_DOWNLOAD_PATH
  const nameFmt = settingState.setting['download.fileName'] ?? '歌名 - 歌手'
  const baseName = sanitizeFileName(formatMusicName(nameFmt, musicInfo.name, musicInfo.singer))
  const ext = guessExt(url, quality)

  try {
    await mkdir(dir)
  } catch {}

  // 同名文件追加序号，不覆盖已下载内容
  let target = `${dir}/${baseName}.${ext}`
  for (let i = 2; i < 100; i++) {
    if (!await existsFile(target)) break
    target = `${dir}/${baseName}(${i}).${ext}`
  }

  const tmpTarget = `${target}.downloading`
  log.info(`[download] 开始下载 ${baseName}.${ext} → ${dir}`)
  toast('开始下载…')
  try {
    const task = downloadFile(url, tmpTarget, {
      connectionTimeout: 20000,
      readTimeout: 30000,
      progressInterval: 2500,
    })
    downloadTasks.set(musicInfo.id, task.jobId)
    await task.promise
    downloadTasks.delete(musicInfo.id)
    // 下载完成改成正式文件名（.downloading 后缀去掉）
    await moveFile(tmpTarget, target)
    log.info(`[download] 下载完成 ${target}`)
    toast(`下载完成：${baseName}.${ext}`)
  } catch (err) {
    downloadTasks.delete(musicInfo.id)
    log.info(`[download] 下载失败 ${baseName}: ${(err as Error).message ?? err}`)
    toast(`下载失败：${(err as Error).message ?? err}`)
    try {
      if (await existsFile(tmpTarget)) await unlink(tmpTarget)
    } catch {}
  }
}
