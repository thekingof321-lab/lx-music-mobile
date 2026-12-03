import { httpFetch } from '../../request'
import { getMusicInfosByList } from './musicInfo'
import { createHttpFetch } from './util'
import { decodeName, formatPlayTime, sizeFormate } from '../../index'

export default {
  /**
   * 浏览专辑目录（热门/新专辑）
   */
  async getList(page = 1, limit = 20) {
    const requestObj = httpFetch(`http://mobiles.kugou.com/api/v3/album/list?format=json&page=${page}&pagesize=${limit}`)
    let { body, statusCode } = await requestObj.promise
    if (statusCode !== 200 || !body || !body.data) throw new Error('get album list failed')
    const list = (body.data.info ?? []).map(info => ({
      id: `album__${info.albumid}`,
      albumId: info.albumid,
      name: info.albumname,
      author: info.singername,
      img: info.imgurl ? info.imgurl.replace('{size}', '480') : null,
      time: info.publishtime ? String(info.publishtime).slice(0, 10) : '',
      total: '',
      source: 'kg',
    }))
    return {
      list,
      total: body.data.total ?? list.length,
      limit,
      source: 'kg',
    }
  },
  /**
   * 搜索专辑
   */
  async search(str, page = 1, limit = 20) {
    const requestObj = httpFetch(`http://mobilecdn.kugou.com/api/v3/search/album?format=json&keyword=${encodeURIComponent(str)}&page=${page}&pagesize=${limit}`)
    let { body, statusCode } = await requestObj.promise
    if (statusCode !== 200 || !body || !body.data) throw new Error('album search failed')
    const list = (body.data.info ?? []).map(info => ({
      id: `album__${info.albumid}`,
      albumId: info.albumid,
      name: info.albumname,
      author: info.singername,
      img: info.imgurl ? info.imgurl.replace('{size}', '480') : null,
      time: info.publishtime ? String(info.publishtime).slice(0, 10) : '',
      total: info.songcount ? `${info.songcount}首` : '',
      source: 'kg',
    }))
    return {
      list,
      total: body.data.total ?? list.length,
      limit,
      source: 'kg',
    }
  },

  /**
   * 通过AlbumId获取专辑信息
   * @param {*} id
   */
  async getAlbumInfo(id) {
    const albumInfoRequest = await createHttpFetch('http://kmrserviceretry.kugou.com/container/v1/album?dfid=1tT5He3kxrNC4D29ad1MMb6F&mid=22945702112173152889429073101964063697&userid=0&appid=1005&clientver=11589', {
      method: 'POST',
      body: {
        appid: 1005,
        clienttime: 1681833686,
        clientver: 11589,
        data: [{ album_id: id }],
        fields: 'language,grade_count,intro,mix_intro,heat,category,sizable_cover,cover,album_name,type,quality,publish_company,grade,special_tag,author_name,publish_date,language_id,album_id,exclusive,is_publish,trans_param,authors,album_tag',
        isBuy: 0,
        key: 'e6f3306ff7e2afb494e89fbbda0becbf',
        mid: '22945702112173152889429073101964063697',
        show_album_tag: 0,
      },
    })
    if (!albumInfoRequest || !albumInfoRequest[0]) return Promise.reject(new Error('get album info failed.'))
    const albumInfo = albumInfoRequest[0]

    return {
      name: albumInfo.album_name ?? '',
      image: albumInfo.sizable_cover ? albumInfo.sizable_cover.replace('{size}', 240) : '',
      desc: albumInfo.intro ?? '',
      authorName: albumInfo.author_name ?? '',
      // play_count: this.formatPlayCount(info.count),
    }
  },
  /**
   * 直接用搜索接口返回的歌曲信息构建音乐信息（不依赖 gateway 批量接口，手机端更稳定）
   */
  buildInfoFromSearchItem(item) {
    const types = []
    const _types = {}
    const addType = (type, hash, size) => {
      if (!hash || !size || parseInt(size) === 0) return
      const sizeStr = sizeFormate(parseInt(size))
      types.push({ type, size: sizeStr, hash })
      _types[type] = { size: sizeStr, hash }
    }
    addType('128k', item.hash, item.filesize)
    addType('320k', item['320hash'], item['320filesize'])
    addType('flac', item.sqhash, item.sqfilesize)
    return {
      singer: decodeName(item.singername),
      name: decodeName(item.songname),
      albumName: decodeName(item.album_name),
      albumId: item.album_id,
      songmid: item.audio_id ?? item.album_audio_id,
      source: 'kg',
      interval: formatPlayTime(parseInt(item.duration) || 0),
      img: null,
      lrc: null,
      hash: item.hash,
      otherSource: null,
      types,
      _types,
      typeUrl: {},
    }
  },

  /**
   * 方案A：用歌曲搜索接口按「歌手 专辑名」搜索，再按专辑 ID 精确过滤
   * 搜索接口在手机端已验证稳定；同时扫描 group 分组里的同专辑版本
   */
  async getAlbumSongsBySearch(albumId, name, author) {
    const keyword = encodeURIComponent([author, name].filter(Boolean).join(' ').trim() || String(albumId))
    const matched = new Map()
    for (let page = 1; page <= 3; page++) {
      const requestObj = httpFetch(`http://mobilecdn.kugou.com/api/v3/search/song?format=json&keyword=${keyword}&page=${page}&pagesize=30`)
      let { body, statusCode } = await requestObj.promise
      if (statusCode !== 200 || !body || !body.data) break
      const infos = body.data.info ?? []
      const candidates = []
      for (const item of infos) {
        candidates.push(item)
        if (Array.isArray(item.group)) candidates.push(...item.group)
      }
      for (const item of candidates) {
        if (item && item.hash && String(item.album_id) === String(albumId) && !matched.has(item.hash)) {
          matched.set(item.hash, item)
        }
      }
      const total = body.data.total ?? 0
      if (!infos.length || page * 30 >= total) break
    }
    if (!matched.size) throw new Error('album songs not found by search')
    return [...matched.values()].map(item => this.buildInfoFromSearchItem(item))
  },

  /**
   * 通过AlbumId获取专辑
   * @param {*} id
   * @param {*} page
   * @param {*} limit
   * @param {*} extra { name, author } 专辑名/歌手，用于搜索兜底
   */
  async getAlbumDetail(id, page = 1, limit = 200, { name = '', author = '' } = {}) {
    // 专辑容器信息接口偶发不可用，失败不阻塞，由搜索/页面信息兜底
    let info = null
    try {
      info = await this.getAlbumInfo(id)
    } catch (err) {
      console.log('get album info failed, fallback to search info:', err)
      info = null
    }

    // 主方案：搜索接口按专辑 ID 过滤（稳定）
    let list
    try {
      list = await this.getAlbumSongsBySearch(id, name, author)
    } catch (searchErr) {
      console.log('get album songs by search failed, fallback to album/song api:', searchErr)
      // 备用方案：原专辑歌曲接口
      const albumList = await createHttpFetch(`http://mobiles.kugou.com/api/v3/album/song?version=9108&albumid=${id}&plat=0&pagesize=${limit}&area_code=0&page=${page}&with_res_tag=0`)
      if (!albumList.info) return Promise.reject(new Error('Get album list failed.'))
      list = await getMusicInfosByList(albumList.info)
    }

    return {
      list: list || [],
      page: 1,
      limit,
      total: list.length,
      source: 'kg',
      info: {
        name: info?.name ?? name,
        img: info?.image ?? '',
        desc: info?.desc ?? '',
        author: info?.authorName ?? author,
      },
    }
  },
}
