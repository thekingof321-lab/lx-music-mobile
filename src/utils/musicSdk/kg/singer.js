import { httpFetch } from '../../request'
// import { decodeName, formatPlayTime, sizeFormate } from '../../index'
// import { signatureParams } from './util'
import { getMusicInfosByList } from './musicInfo'

export default {
  /**
   * 搜索歌手（无结果时接口返回 data:null，按空列表处理）
   */
  async search(str, page = 1, limit = 20) {
    const requestObj = httpFetch(`http://mobilecdn.kugou.com/api/v3/search/singer?format=json&keyword=${encodeURIComponent(str)}&page=${page}&pagesize=${limit}`)
    let { body, statusCode } = await requestObj.promise
    if (statusCode !== 200 || !body) throw new Error('singer search failed')
    const list = (body.data ?? []).map(info => ({
      id: `singer__${info.singerid}`,
      singerid: info.singerid,
      name: info.singername,
      img: null,
      source: 'kg',
    }))
    return {
      list,
      total: list.length,
      limit,
      source: 'kg',
    }
  },
  /**
   * 浏览歌手目录（classid: 0全部 1华语 7粤语 8闽南语 2欧美 5日本 6韩国）
   */
  async getList(classid = 0, page = 1, limit = 30) {
    const requestObj = httpFetch(`http://mobiles.kugou.com/api/v3/singer/list?format=json&page=${page}&pagesize=${limit}&classid=${classid}`)
    let { body, statusCode } = await requestObj.promise
    if (statusCode !== 200 || !body || !body.data) throw new Error('get singer list failed')
    const list = (body.data.info ?? []).map(info => ({
      id: `singer__${info.singerid}`,
      singerid: info.singerid,
      name: info.singername,
      img: info.imgurl ? info.imgurl.replace('{size}', '480') : null,
      source: 'kg',
    }))
    return {
      list,
      total: body.data.total ?? list.length,
      limit,
      source: 'kg',
    }
  },
  filterAlbum(rawList) {
    let returnList = []
    rawList.forEach((albumInfo) => {
      returnList.push({
        name: albumInfo.albumname,
        author: albumInfo.singername,
        img: albumInfo.replaceAll('{size}', '480'),
        album_id: albumInfo.albumid,
      })
    })
  },
  async getSingerInfo(singerid) {
    if (singerid == 0) throw new Error('歌手不存在') // kg源某些歌曲在歌手没被kg收录时返回的歌手id为0
    const requestObj = httpFetch(`http://mobiles.kugou.com/api/v5/singer/info?singerid=${singerid}`)
    let { body, statusCode } = await requestObj.promise
    if (statusCode !== 200) throw new Error('获取歌手信息失败')
    return {
      source: 'kg',
      singerid,
      info: {
        name: body.data.singername,
        desc: body.data.intro,
        img: body.data.imgurl.replace('{size}', '480'),
      },
    }
  },
  async getSingerSongList(singerid, page, limit) {
    if (singerid == 0) throw new Error('歌手不存在') // kg源某些歌曲在歌手没被kg收录时返回的歌手id为0
    const requestObj = httpFetch(`http://mobiles.kugou.com/api/v5/singer/song?singerid=${singerid}&page=${page}&pagesize=${limit}`)
    let { body, statusCode } = await requestObj.promise
    if (statusCode !== 200) throw new Error('获取歌手歌曲列表失败')
    let listData = await getMusicInfosByList(body.data.info)
    return {
      source: 'kg',
      list: listData,
      id: `kg__singer_${singerid}`,
      singerid,
      total: body.data.total,
      allPage: Math.ceil(body.data.total / limit),
    }
  },
  async getSingerAlbumList(singerid, page, limit) {
    if (singerid == 0) throw new Error('歌手不存在') // kg源某些歌曲在歌手没被kg收录时返回的歌手id为0
    const requestObj = httpFetch(`http://mobiles.kugou.com/api/v5/singer/song?singerid=${singerid}&page=${page}&pagesize=${limit}`)
    let { body, statusCode } = await requestObj.promise
    if (statusCode !== 200) throw new Error('获取歌手专辑列表失败')
    return {
      source: 'kg',
      albums: this.filterAlbum(body.data.info),
      singerid,
    }
  },
}
