import musicSdk from '@/utils/musicSdk'
import { deduplicationList, toNewMusicInfo } from '@/utils'
import { setTempList, setActiveList } from '@/core/list'
import { playList } from '@/core/player/player'
import { LIST_IDS } from '@/config/constant'
import { toast } from '@/utils/tools'

// 刷歌场景定义：每个场景用一组关键词聚合各平台歌单，合并洗牌成电台式随机列表
export interface ShuageScene {
  id: string
  name: string
  keywords: string[]
  // 多组关键词：每组独立搜索一轮歌单，组在数组中出现的次数即占比权重（用于控制 经典/流行/新歌 混合比例）
  kwGroups?: string[][]
}

// 常用关键词组
const KW_GT_CLASSIC = ['港台金曲', '香港经典', '台湾经典', '粤语经典老歌']
const KW_GT_POP = ['香港流行', '台湾流行', '粤语流行', '华语流行热歌']
const KW_GT_NEW = ['港台新歌', '粤语新歌速递', '台湾新歌', '香港台湾新歌']
const KW_CN_POP = ['华语流行', '国语流行', '流行热歌', '热门华语']
const KW_DEF_POP = ['流行金曲', '热门歌曲', '华语流行', '热歌榜']

export const SHUAGE_SCENES: ShuageScene[] = [
  // 默认模式：流行为主(75%) 经典为辅(25%)，小众歌曲少推
  { id: 'default', name: '默认模式', keywords: ['热门歌曲', '流行金曲'], kwGroups: [KW_DEF_POP, KW_DEF_POP, KW_DEF_POP, ['经典金曲', '怀旧金曲']] },
  { id: 'fresh', name: '尝鲜', keywords: ['新歌', '新歌速递'] },
  // 港台：经典40% 流行40% 新歌20%
  { id: 'gangtai', name: '港台', keywords: ['港台金曲', '香港台湾流行', '粤语金曲', '台湾金曲'], kwGroups: [KW_GT_CLASSIC, KW_GT_CLASSIC, KW_GT_POP, KW_GT_POP, KW_GT_NEW] },
  { id: 'hot', name: '热歌', keywords: ['热歌', '抖音热歌', '流行经典'] },
  { id: 'classic', name: '经典', keywords: ['经典老歌', '怀旧金曲'] },
  { id: 'sad', name: '伤感', keywords: ['伤感', '悲伤情歌', '失恋'] },
  { id: 'pop', name: '流行', keywords: ['流行', '流行金曲', '华语流行'] },
  { id: 'dj', name: 'DJ舞曲', keywords: ['DJ舞曲', '车载DJ'] },
  // 华语：流行为主(约90%)，小众风格不推
  { id: 'cn', name: '华语', keywords: ['华语经典', '国语金曲'], kwGroups: [KW_CN_POP, KW_CN_POP, KW_CN_POP, KW_CN_POP, ['华语经典']] },
  { id: 'yue', name: '粤语', keywords: ['粤语', '粤语经典', '港乐'] },
  { id: 'en', name: '英语', keywords: ['英文歌', '欧美经典'] },
  { id: 'age70', name: '70后', keywords: ['70后经典老歌', '七十年代金曲', '70年代老歌'] },
  { id: 'age80', name: '80后', keywords: ['80后经典老歌', '八十年代金曲', '80年代金曲'] },
  { id: 'age90', name: '90后', keywords: ['90后经典老歌', '九十年代金曲', '90年代金曲'] },
  { id: 'age00', name: '00后', keywords: ['00后歌曲', '2000年代流行', '00后青春', '千禧流行'] },
  { id: 'drive', name: '驾车', keywords: ['驾车', '开车听', '公路之歌'] },
  { id: 'sleep', name: '助眠', keywords: ['助眠', '轻音乐', '纯音乐'] },
  { id: 'happy', name: '快乐', keywords: ['快乐', '欢快', '治愈系'] },
]

// 场景分组（用于页面排版）
export const SHUAGE_GROUPS: Array<{ name: string, ids: string[] }> = [
  { name: '推荐', ids: ['default', 'fresh', 'gangtai'] },
  { name: '语种', ids: ['cn', 'yue', 'en'] },
  { name: '曲风', ids: ['hot', 'classic', 'sad', 'pop', 'dj'] },
  { name: '年代', ids: ['age70', 'age80', 'age90', 'age00'] },
  { name: '场景', ids: ['drive', 'sleep', 'happy'] },
]

// 日期后缀：YY.MM.DD，如 26.12.03
export const getShuageDateStr = () => {
  const now = new Date()
  return `${String(now.getFullYear()).slice(2)}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`
}

const CANDIDATE_SOURCES: LX.OnlineSource[] = ['kw', 'kg', 'tx', 'mg', 'wy']

const MAX_PLAYLISTS = 10 // 每次最多抓取的歌单数（多关键词组场景会更多轮搜索）
const PLAYLISTS_PER_GROUP = 2 // 每个关键词组抓取的歌单数
const MAX_SONGS = 120 // 最终生成的歌曲数上限

const shuffle = <T,>(list: T[]): T[] => {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/**
 * 开始刷歌：按场景聚合搜索各平台歌单 → 抓取歌单歌曲 → 合并去重洗牌 → 存入临时列表并播放
 * @returns 是否成功
 */
export const startShuage = async(sceneId: string): Promise<boolean> => {
  const scene = SHUAGE_SCENES.find(s => s.id == sceneId) ?? SHUAGE_SCENES[0]

  // 1. 按关键词组逐组搜索歌单（组在 kwGroups 中的重复次数即占比权重；每组随机换关键词与源）
  const sources = shuffle(CANDIDATE_SOURCES.filter(s => musicSdk[s]?.songList?.search)).slice(0, 2)
  if (!sources.length) {
    toast('没有可用的聚合源')
    return false
  }
  const kwGroups = scene.kwGroups ?? [scene.keywords]
  const searchTasks = kwGroups.map(async(kws): Promise<any[]> => {
    const keyword = kws[Math.floor(Math.random() * kws.length)]
    const source = sources[Math.floor(Math.random() * sources.length)]
    try {
      const result = await musicSdk[source]!.songList.search(keyword, 1, 15)
      return shuffle(result.list).slice(0, PLAYLISTS_PER_GROUP)
    } catch {
      return []
    }
  })
  const searchResults = await Promise.all(searchTasks)
  // 按组轮询合并（保留各关键词组的配额比例），总量封顶
  const songlists: any[] = []
  const maxLen = Math.max(...searchResults.map(r => r.length), 0)
  for (let i = 0; i < maxLen; i++) {
    for (const group of searchResults) {
      if (group[i]) songlists.push(group[i])
    }
  }
  const pickedLists = songlists.slice(0, MAX_PLAYLISTS)
  if (!pickedLists.length) {
    toast('没有找到相关歌单，换个场景试试')
    return false
  }

  // 2. 抓取各歌单第一页歌曲
  const detailTasks = pickedLists.map(async(info: any) => {
    try {
      const detail = await musicSdk[info.source as LX.OnlineSource]!.songList.getListDetail(info.id, 1)
      return detail.list.map((m: any) => toNewMusicInfo(m)) as LX.Music.MusicInfoOnline[]
    } catch {
      return []
    }
  })
  const details = await Promise.all(detailTasks)
  let songs = shuffle(deduplicationList(details.flat() as LX.Music.MusicInfoOnline[]))
  if (!songs.length) {
    toast('歌单抓取失败，请重试')
    return false
  }
  songs = songs.slice(0, MAX_SONGS)

  // 3. 写入临时列表（命名：刷歌·场景名 26.12.03），切到我的列表展示并开始播放
  await setTempList(`shuage__${scene.id}__${Date.now()}`, songs, `刷歌·${scene.name} ${getShuageDateStr()}`)
  void setActiveList(LIST_IDS.TEMP)
  void playList(LIST_IDS.TEMP, 0)
  return true
}
