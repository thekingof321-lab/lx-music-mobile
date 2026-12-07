import musicSdk from '@/utils/musicSdk'
import { deduplicationList, toNewMusicInfo } from '@/utils'
import { setTempList, setActiveList } from '@/core/list'
import { playList } from '@/core/player/player'
import { LIST_IDS } from '@/config/constant'
import { toast } from '@/utils/tools'
import { getListMusics } from '@/utils/listManage'
import { hasDislike } from '@/core/dislikeList'
import { getData, saveData } from '@/plugins/storage'
import settingState from '@/store/setting/state'
import { log } from '@/utils/log'

// ===== 收藏混入（第60轮）=====
// 生成刷歌歌单时，从「我的收藏」（LOVE 列表）中抽最多 5% 的歌混入，
// 位置随机打散；同一天内同一首收藏歌不会被重复混入（按日持久化已用记录）。
const SHUAGE_LOVE_USED_KEY = 'shuage_love_used'
const LOVE_MIX_MAX_PERCENT = 0.05

const getTodayStr = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/**
 * 抽取今天可混入的收藏歌曲（排除已拉黑、与生成列表重复、当日已用过的）。
 * 第61轮：返回 reason 说明「为什么没混入」，让用户能看到反馈而不是静默失败。
 */
const pickLoveSongs = async(targetLen: number, existIds: Set<string>): Promise<{ picks: LX.Music.MusicInfo[], reason: string }> => {
  if (settingState.setting['common.shuageMixLove'] === false) return { picks: [], reason: '' }
  const cap = Math.floor(targetLen * LOVE_MIX_MAX_PERCENT)
  if (cap < 1) return { picks: [], reason: '' }
  let usedIds: string[] = []
  try {
    const saved = await getData<{ date: string, ids: string[] }>(SHUAGE_LOVE_USED_KEY)
    if (saved && saved.date == getTodayStr()) usedIds = saved.ids
  } catch {}
  const used = new Set(usedIds)
  let loveList: LX.Music.MusicInfo[] = []
  try {
    loveList = await getListMusics(LIST_IDS.LOVE)
  } catch {}
  if (!loveList.length) {
    return { picks: [], reason: '我的收藏里还没有歌曲，可在播放页「更多功能」里先收藏几首' }
  }
  const pool = loveList.filter(m => !used.has(m.id) && !existIds.has(m.id) && !hasDislike(m))
  if (!pool.length) {
    return { picks: [], reason: '收藏的歌曲今天已混入过、或已被拉黑、或已在列表中，本次未混入' }
  }
  const picked = shuffle(pool).slice(0, cap)
  if (picked.length) {
    // 当日记录只保留今天的，追加本次用过的
    try {
      await saveData(SHUAGE_LOVE_USED_KEY, { date: getTodayStr(), ids: [...usedIds, ...picked.map(m => m.id)] })
    } catch {}
  }
  return { picks: picked, reason: '' }
}

// 榜单引用：平台 + 榜单 id（id 见各平台 leaderboard 模块）
export interface ShuageBoard {
  source: LX.OnlineSource
  bangid: string
  name: string
}

/**
 * 槽位：刷歌的调度单位，一个槽位 = 一份配额
 * - boards：榜单池，运行时随机选一个榜单，抓该榜单前 N 首
 * - keywords：歌单关键词组，运行时随机选一个词搜索歌单，抓歌单第一页
 * 场景里同类槽位重复几次，就代表该类内容占几份比例
 */
export interface ShuageSlot {
  boards?: ShuageBoard[]
  keywords?: string[]
}

export interface ShuageScene {
  id: string
  name: string
  slots: ShuageSlot[]
}

// 常用关键词组
const KW_GT_CLASSIC = ['港台金曲', '香港经典', '台湾经典', '粤语经典老歌']
const KW_GT_POP = ['香港流行', '台湾流行', '粤语流行', '华语流行热歌']
const KW_CN_POP = ['华语流行', '国语流行', '流行热歌', '热门华语']
const KW_DEF_POP = ['流行金曲', '热门歌曲', '华语流行', '热歌榜']

// 榜单池
const B_GT: ShuageBoard[] = [ // 港台地区榜（仅 QQ / 酷狗 / 咪咕有）
  { source: 'tx', bangid: '59', name: 'QQ香港地区榜' },
  { source: 'tx', bangid: '61', name: 'QQ台湾地区榜' },
  { source: 'kg', bangid: '31313', name: '酷狗香港地区榜' },
  { source: 'kg', bangid: '54848', name: '酷狗台湾地区榜' },
  { source: 'mg', bangid: '23189800', name: '咪咕港台榜' },
]
const B_YUE: ShuageBoard[] = [ // 粤语专属榜（港乐/粤语金曲，排除台湾国语榜）
  { source: 'tx', bangid: '59', name: 'QQ香港地区榜' },
  { source: 'kg', bangid: '31313', name: '酷狗香港地区榜' },
  { source: 'kg', bangid: '33165', name: '酷狗粤语金曲榜' },
  { source: 'kw', bangid: '182', name: '酷我粤语榜' },
]
const B_HOT: ShuageBoard[] = [ // 热歌榜
  { source: 'tx', bangid: '26', name: 'QQ热歌榜' },
  { source: 'kw', bangid: '16', name: '酷我热歌榜' },
  { source: 'wy', bangid: '3778678', name: '网易热歌榜' },
  { source: 'mg', bangid: '27186466', name: '咪咕热歌榜' },
  { source: 'kg', bangid: '8888', name: '酷狗TOP500' },
]
const B_NEW: ShuageBoard[] = [ // 新歌榜
  { source: 'tx', bangid: '27', name: 'QQ新歌榜' },
  { source: 'kg', bangid: '31308', name: '酷狗华语新歌榜' },
  { source: 'mg', bangid: '27553319', name: '咪咕新歌榜' },
  { source: 'wy', bangid: '3779629', name: '网易新歌榜' },
]
const B_CN: ShuageBoard[] = [ // 华语/内地榜
  { source: 'tx', bangid: '5', name: 'QQ内地榜' },
  { source: 'kg', bangid: '31308', name: '酷狗内地榜' },
  { source: 'kw', bangid: '104', name: '酷我华语榜' },
  { source: 'mg', bangid: '23189399', name: '咪咕内地榜' },
]
const B_EN: ShuageBoard[] = [ // 欧美/英文榜
  { source: 'tx', bangid: '3', name: 'QQ欧美榜' },
  { source: 'kg', bangid: '31310', name: '酷狗欧美榜' },
  { source: 'kw', bangid: '22', name: '酷我欧美榜' },
  { source: 'mg', bangid: '19190036', name: '咪咕欧美榜' },
]
const B_CLASSIC: ShuageBoard[] = [ // 怀旧/老歌榜
  { source: 'kw', bangid: '26', name: '酷我怀旧榜' },
]
const B_SAD: ShuageBoard[] = [ // 伤感榜（全网仅酷狗有）
  { source: 'kg', bangid: '51340', name: '酷狗伤感榜' },
]
const B_POP: ShuageBoard[] = [ // 流行榜
  { source: 'tx', bangid: '4', name: 'QQ流行指数榜' },
  { source: 'kg', bangid: '59703', name: '酷狗蜂鸟流行音乐榜' },
]
const B_DJ: ShuageBoard[] = [ // DJ/电音榜
  { source: 'tx', bangid: '63', name: 'QQ DJ舞曲榜' },
  { source: 'kg', bangid: '24971', name: '酷狗DJ热歌榜' },
  { source: 'kg', bangid: '33160', name: '酷狗电音榜' },
  { source: 'wy', bangid: '1978921795', name: '网易电音榜' },
]
const B_AGE80: ShuageBoard[] = [{ source: 'kg', bangid: '49225', name: '酷狗80后热歌榜' }]
const B_AGE90: ShuageBoard[] = [{ source: 'kg', bangid: '49223', name: '酷狗90后热歌榜' }]
const B_AGE00: ShuageBoard[] = [{ source: 'kg', bangid: '49224', name: '酷狗00后热歌榜' }]
const B_INSTRUMENT: ShuageBoard[] = [{ source: 'kg', bangid: '33164', name: '酷狗纯音乐榜' }]

// 槽位构造工具
const boardSlot = (boards: ShuageBoard[]): ShuageSlot => ({ boards })
const playlistSlot = (keywords: string[]): ShuageSlot => ({ keywords })
const repeatSlot = (count: number, slot: ShuageSlot): ShuageSlot[] => Array.from({ length: count }, () => slot)

export const SHUAGE_SCENES: ShuageScene[] = [
  // 港台为默认刷歌位：经典40% / 流行40% / 地区榜20%
  {
    id: 'gangtai',
    name: '港台',
    slots: [
      ...repeatSlot(2, playlistSlot(KW_GT_CLASSIC)),
      ...repeatSlot(2, playlistSlot(KW_GT_POP)),
      boardSlot(B_GT),
    ],
  },
  // 热歌（原「默认模式」改名）：热歌榜50% / 流行歌单50%
  {
    id: 'default',
    name: '热歌',
    slots: [
      ...repeatSlot(2, boardSlot(B_HOT)),
      ...repeatSlot(2, playlistSlot(KW_DEF_POP)),
    ],
  },
  // 尝鲜：新歌榜50% / 新歌歌单50%
  {
    id: 'fresh',
    name: '尝鲜',
    slots: [
      ...repeatSlot(2, boardSlot(B_NEW)),
      ...repeatSlot(2, playlistSlot(['新歌', '新歌速递'])),
    ],
  },
  // 华语：华语榜17% / 流行歌单50% / 经典歌单33%
  {
    id: 'cn',
    name: '华语',
    slots: [
      boardSlot(B_CN),
      ...repeatSlot(3, playlistSlot(KW_CN_POP)),
      ...repeatSlot(2, playlistSlot(['华语经典'])),
    ],
  },
  // 粤语：粤语专属榜20% / 粤语歌单80%
  {
    id: 'yue',
    name: '粤语',
    slots: [
      boardSlot(B_YUE),
      ...repeatSlot(4, playlistSlot(['粤语', '粤语经典', '港乐'])),
    ],
  },
  // 英语：欧美榜50% / 英文歌歌单50%
  {
    id: 'en',
    name: '英语',
    slots: [
      ...repeatSlot(2, boardSlot(B_EN)),
      ...repeatSlot(2, playlistSlot(['英文歌', '欧美经典'])),
    ],
  },
  // 曲风（原「热歌」场景已移除）
  {
    id: 'classic',
    name: '经典',
    slots: [
      boardSlot(B_CLASSIC),
      ...repeatSlot(3, playlistSlot(['经典老歌', '怀旧金曲'])),
    ],
  },
  {
    id: 'sad',
    name: '伤感',
    slots: [
      boardSlot(B_SAD),
      ...repeatSlot(3, playlistSlot(['伤感', '悲伤情歌', '失恋'])),
    ],
  },
  {
    id: 'pop',
    name: '流行',
    slots: [
      ...repeatSlot(2, boardSlot(B_POP)),
      ...repeatSlot(2, playlistSlot(['流行', '流行金曲', '华语流行'])),
    ],
  },
  {
    id: 'dj',
    name: 'DJ舞曲',
    slots: [
      ...repeatSlot(2, boardSlot(B_DJ)),
      ...repeatSlot(2, playlistSlot(['DJ舞曲', '车载DJ'])),
    ],
  },
  // 年代（70后无对应榜单，纯歌单）
  { id: 'age70', name: '70后', slots: repeatSlot(4, playlistSlot(['70后经典老歌', '七十年代金曲', '70年代老歌'])) },
  {
    id: 'age80',
    name: '80后',
    slots: [
      boardSlot(B_AGE80),
      ...repeatSlot(3, playlistSlot(['80后经典老歌', '八十年代金曲', '80年代金曲'])),
    ],
  },
  {
    id: 'age90',
    name: '90后',
    slots: [
      boardSlot(B_AGE90),
      ...repeatSlot(3, playlistSlot(['90后经典老歌', '九十年代金曲', '90年代金曲'])),
    ],
  },
  {
    id: 'age00',
    name: '00后',
    slots: [
      boardSlot(B_AGE00),
      ...repeatSlot(3, playlistSlot(['00后歌曲', '2000年代流行', '00后青春', '千禧流行'])),
    ],
  },
  // 场景
  { id: 'drive', name: '驾车', slots: repeatSlot(4, playlistSlot(['驾车', '开车听', '公路之歌'])) },
  {
    id: 'sleep',
    name: '助眠',
    slots: [
      boardSlot(B_INSTRUMENT),
      ...repeatSlot(3, playlistSlot(['助眠', '轻音乐', '纯音乐'])),
    ],
  },
  { id: 'happy', name: '快乐', slots: repeatSlot(4, playlistSlot(['快乐', '欢快', '治愈系'])) },
]

// 场景分组（用于页面排版，数组顺序即显示顺序；首个分组的首个场景为默认选中）
export const SHUAGE_GROUPS: Array<{ name: string, ids: string[] }> = [
  { name: '推荐', ids: ['gangtai', 'default', 'fresh'] },
  { name: '语种', ids: ['cn', 'yue', 'en'] },
  { name: '曲风', ids: ['classic', 'sad', 'pop', 'dj'] },
  { name: '年代', ids: ['age70', 'age80', 'age90', 'age00'] },
  { name: '场景', ids: ['drive', 'sleep', 'happy'] },
]

// 日期后缀：YY.MM.DD，如 26.12.03
export const getShuageDateStr = () => {
  const now = new Date()
  return `${String(now.getFullYear()).slice(2)}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`
}

const CANDIDATE_SOURCES: LX.OnlineSource[] = ['kw', 'kg', 'tx', 'mg', 'wy']

const MAX_SONGS = 120 // 最终生成的歌曲数上限
const SLOT_SONG_LIMIT = 40 // 单个槽位最多贡献的歌曲数（避免长榜单吃掉配额）
const PLAYLISTS_PER_SLOT = 2 // 单个歌单槽位抓取的歌单数

const shuffle = <T,>(list: T[]): T[] => {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// 打散同一歌手的连续歌曲（歌单来源常出现同一歌手连排），随机挑一个与上一首不同歌手的歌
const scatterArtists = (list: LX.Music.MusicInfo[]): LX.Music.MusicInfo[] => {
  const pool = [...list]
  const result: LX.Music.MusicInfo[] = []
  let lastSinger: string | null = null
  while (pool.length) {
    const diff: number[] = []
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].singer != lastSinger) diff.push(i)
    }
    const idx = diff.length ? diff[Math.floor(Math.random() * diff.length)] : 0
    lastSinger = pool[idx].singer
    result.push(pool.splice(idx, 1)[0])
  }
  return result
}

// 兼容不同平台返回格式：已是新格式（带 meta）直接使用，旧格式补齐默认字段后再转换
const normalizeMusicInfo = (m: any, fallbackSource: LX.OnlineSource): LX.Music.MusicInfo | null => {
  if (!m || !m.name) return null
  if (m.id && m.meta) return m as LX.Music.MusicInfo
  if (!m.source) m.source = fallbackSource
  if (!m.types) m.types = []
  if (!m._types) m._types = {}
  try {
    return toNewMusicInfo(m)
  } catch {
    return null
  }
}

// 抓取一个榜单槽位的前 N 首
const fetchBoardSongs = async(slot: ShuageSlot): Promise<LX.Music.MusicInfo[]> => {
  const boards = slot.boards
  if (!boards?.length) return []
  const board = boards[Math.floor(Math.random() * boards.length)]
  const sdk = musicSdk[board.source]
  if (!sdk?.leaderboard?.getList) return []
  try {
    const result = await sdk.leaderboard.getList(board.bangid, 1)
    if (!result?.list?.length) return []
    return result.list
      .map((m: any) => normalizeMusicInfo(m, board.source))
      .filter(Boolean)
      .slice(0, SLOT_SONG_LIMIT) as LX.Music.MusicInfo[]
  } catch {
    return []
  }
}

// 抓取一个歌单槽位（随机关键词 + 随机源 → 搜歌单 → 取歌单第一页）
const fetchPlaylistSongs = async(kws: string[], sources: LX.OnlineSource[]): Promise<LX.Music.MusicInfo[]> => {
  const keyword = kws[Math.floor(Math.random() * kws.length)]
  const source = sources[Math.floor(Math.random() * sources.length)]
  try {
    const result = await musicSdk[source]!.songList.search(keyword, 1, 15)
    const picked = shuffle(result.list).slice(0, PLAYLISTS_PER_SLOT)
    if (!picked.length) return []
    const details = await Promise.all(picked.map(async(info: any) => {
      try {
        const detail = await musicSdk[info.source as LX.OnlineSource]!.songList.getListDetail(info.id, 1)
        return detail.list
          .map((m: any) => normalizeMusicInfo(m, info.source as LX.OnlineSource))
          .filter(Boolean) as LX.Music.MusicInfo[]
      } catch {
        return []
      }
    }))
    return shuffle(deduplicationList(details.flat())).slice(0, SLOT_SONG_LIMIT)
  } catch {
    return []
  }
}

/**
 * 开始刷歌：按场景槽位聚合榜单与歌单歌曲 → 槽位轮询混合 → 去重洗牌 → 存入临时列表并播放
 * @returns 是否成功
 */
export const startShuage = async(sceneId: string): Promise<boolean> => {
  const scene = SHUAGE_SCENES.find(s => s.id == sceneId) ?? SHUAGE_SCENES[0]

  const sources = shuffle(CANDIDATE_SOURCES.filter(s => musicSdk[s]?.songList?.search)).slice(0, 2)

  // 1. 并行抓取所有槽位
  const slotLists = await Promise.all(scene.slots.map(async(slot) => {
    if (slot.boards?.length) return fetchBoardSongs(slot)
    if (slot.keywords?.length) return fetchPlaylistSongs(slot.keywords, sources)
    return [] as LX.Music.MusicInfo[]
  }))

  // 2. 按槽位轮询混合（保留各槽位配额比例），再整体去重洗牌并封顶
  const merged: LX.Music.MusicInfo[] = []
  const maxLen = Math.max(0, ...slotLists.map(list => list.length))
  for (let i = 0; i < maxLen; i++) {
    for (const list of slotLists) {
      if (list[i]) merged.push(list[i])
    }
  }
  let songs = scatterArtists(shuffle(deduplicationList(merged)))
  if (!songs.length) {
    toast('歌曲抓取失败，请重试')
    return false
  }
  songs = songs.slice(0, MAX_SONGS)

  // 收藏混入（第60轮）：从「我的收藏」抽 ≤5% 的歌随机插入（一天内不重复）
  // 第61轮：混入成功/失败都有 toast 反馈，不再静默
  try {
    const { picks: lovePicks, reason: loveSkipReason } = await pickLoveSongs(songs.length, new Set(songs.map(m => m.id)))
    for (const love of lovePicks) {
      songs.splice(Math.floor(Math.random() * (songs.length + 1)), 0, love)
    }
    if (lovePicks.length) {
      toast(`已从我的收藏混入 ${lovePicks.length} 首`)
      log.info(`[shuage] 收藏混入 ${lovePicks.length} 首：${lovePicks.map(m => m.name).join('、')}`)
    } else if (loveSkipReason) {
      toast(loveSkipReason)
      log.info(`[shuage] 收藏未混入：${loveSkipReason}`)
    }
  } catch (err) {
    log.error('[shuage] 收藏混入异常', err)
  }

  // 3. 写入临时列表（命名：刷歌·场景名 26.12.03），切到我的列表展示并开始播放
  await setTempList(`shuage__${scene.id}__${Date.now()}`, songs as LX.Music.MusicInfoOnline[], `刷歌·${scene.name} ${getShuageDateStr()}`)
  void setActiveList(LIST_IDS.TEMP)
  void playList(LIST_IDS.TEMP, 0)
  return true
}
