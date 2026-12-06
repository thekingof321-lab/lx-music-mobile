import { stringMd5 } from 'react-native-quick-md5'

// ===== B站 MV 搜索与播放（第45轮）=====
// 方案：wbi 签名调用官方搜索接口 → view 接口取 cid → html5 playurl 取 MP4 直链。
// 参考社区公开的 mixinKeyEncTab 混淆表与签名流程（bilibili-API-collect）。

const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
]

const UA = 'Mozilla/5.0 (Linux; Android 13; M2012K11AC Build/TKQ1.220829.002) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'

const genBuvid = () => {
  const hex = (n: number) => {
    let s = ''
    for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 16).toString(16)
    return s
  }
  return `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}infoc`
}

const buildHeaders = () => ({
  'User-Agent': UA,
  Referer: 'https://www.bilibili.com/',
  Cookie: `buvid3=${genBuvid()}`,
})

const getMixinKey = (orig: string) =>
  MIXIN_KEY_ENC_TAB.map(n => orig[n]).join('').slice(0, 32)

let wbiCache: { key: string, at: number } | null = null

const getWbiKey = async(): Promise<string> => {
  if (wbiCache && Date.now() - wbiCache.at < 6 * 3600 * 1000) return wbiCache.key
  const res = await fetch('https://api.bilibili.com/x/web-interface/nav', { headers: buildHeaders() })
  const json = await res.json()
  const imgUrl: string | undefined = json?.data?.wbi_img?.img_url
  const subUrl: string | undefined = json?.data?.wbi_img?.sub_url
  if (!imgUrl || !subUrl) throw new Error('B站 wbi key 获取失败')
  const imgKey = imgUrl.slice(imgUrl.lastIndexOf('/') + 1).split('.')[0]
  const subKey = subUrl.slice(subUrl.lastIndexOf('/') + 1).split('.')[0]
  const key = getMixinKey(imgKey + subKey)
  wbiCache = { key, at: Date.now() }
  return key
}

const encWbiQuery = async(params: Record<string, string | number>): Promise<string> => {
  const mixinKey = await getWbiKey()
  const signed: Record<string, string | number> = { ...params, wts: Math.round(Date.now() / 1000) }
  const query = Object.keys(signed).sort()
    .map(k => `${encodeURIComponent(k)}=${encodeURIComponent(String(signed[k]).replace(/[!'()*]/g, ''))}`)
    .join('&')
  return `${query}&w_rid=${stringMd5(query + mixinKey)}`
}

export interface MVItem {
  bvid: string
  title: string
  author: string
  duration: string
  pic: string
}

/** B站封面常返回 "//i1.hdslb.com/..." 协议相对地址（第46轮修复：缩略图全空白的根因），
 *  RN Image 需要完整 https URL。hdslb CDN 实测不校验 Referer，可直接加载。 */
const normalizePic = (pic: string): string => {
  const p = String(pic ?? '')
  if (p.startsWith('//')) return `https:${p}`
  return p.replace(/^http:\/\//, 'https://')
}

/** B站搜索 MV（关键词 = 歌名 + 歌手），返回视频列表 */
export const searchMv = async(keyword: string): Promise<MVItem[]> => {
  const query = await encWbiQuery({ search_type: 'video', keyword: keyword.slice(0, 60), page: 1 })
  const res = await fetch(`https://api.bilibili.com/x/web-interface/search/type?${query}`, { headers: buildHeaders() })
  const json = await res.json()
  if (json?.code != 0) throw new Error(`B站搜索失败(code=${json?.code})`)
  const result: any[] = json?.data?.result ?? []
  return result
    .filter(r => (r.result_type == 'video' || r.type == 'video') && r.bvid)
    .map(r => ({
      bvid: String(r.bvid),
      title: String(r.title ?? '').replace(/<[^>]+>/g, ''),
      author: String(r.author ?? ''),
      duration: String(r.duration ?? ''),
      pic: normalizePic(r.pic),
    }))
    .slice(0, 30)
}

/** 取 B站视频 MP4 直链（html5 平台接口，免登录 480P） */
export const getMvPlayUrl = async(bvid: string): Promise<string> => {
  const headers = buildHeaders()
  const res1 = await fetch(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, { headers })
  const j1 = await res1.json()
  if (j1?.code != 0) throw new Error(`获取视频信息失败(code=${j1?.code})`)
  const cid = j1?.data?.cid
  if (!cid) throw new Error('获取视频 cid 失败')
  const res2 = await fetch(
    `https://api.bilibili.com/x/player/playurl?bvid=${bvid}&cid=${cid}&qn=64&platform=html5&high_quality=1`,
    { headers },
  )
  const j2 = await res2.json()
  const url: string | undefined = j2?.data?.durl?.[0]?.url ?? j2?.data?.dash?.video?.[0]?.baseUrl
  if (!url) throw new Error('未取得视频播放地址')
  return normalizePic(url)
}
