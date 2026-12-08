// import { requestStoragePermission } from '@/utils/common'
import { temporaryDirectoryPath, existsFile, appendFile, unlink, writeFile, readFile, stat } from '@/utils/fs'

const logPath = temporaryDirectoryPath + '/error.log'

// ===== 第58轮：日志可控（用户反馈：日志越写越多，担心占内存） =====
// 实际情况：日志是纯文本追加写临时目录，不常驻内存；但有两点隐患——
//  ① 文件只追加不清理，长期使用能长到几 MB；
//  ② 设置页「查看日志 / 一键复制」会把整个文件读进内存再渲染成文本，
//     文件大时这一步才真正吃内存。
// 处理：
//  ① 文件累计上限 512KB，超过就整文件覆盖重写（保留最新一条）；
//  ② 读取只取末尾 1MB（按日志分段边界截断），查看/复制不再有大文件压力；
//  ③ 新增设置项 common.isSaveLog，关闭后完全不写盘（仅 console 输出）。
const MAX_LOG_SIZE = 512 * 1024
const MAX_READ_SIZE = 1024 * 1024
const LOG_SPLIT = '\n----lx log----\n'

let logEnabled = true
/** 是否写日志文件（设置 → 其它 → 记录运行日志） */
export const setLogEnabled = (enabled: boolean) => { logEnabled = !!enabled }
export const isLogEnabled = () => logEnabled
let writtenSize = 0

const logTools = {
  tempLog: [] as Array<{ time: string, type: 'LOG' | 'WARN' | 'ERROR', text: string }> | null,
  writeLog(msg: string) {
    console.log(msg)
    if (!logEnabled) return
    const line = LOG_SPLIT + msg
    // 超过上限：整文件覆盖成最新一条，避免无限增长
    if (writtenSize + line.length > MAX_LOG_SIZE) {
      writtenSize = line.length
      void writeFile(logPath, line).catch(() => {})
      return
    }
    writtenSize += line.length
    void appendFile(logPath, line).catch(() => {})
  },
  async initLogFile() {
    try {
      let isExists = await existsFile(logPath)
      // console.log(isExists)
      if (!isExists) await writeFile(logPath, '')
      else {
        // 续写时把已有大小计入上限（也顺便把历史遗留的超大文件清掉）
        try {
          const info = await stat(logPath)
          writtenSize = Number((info as { size?: number })?.size) || 0
          if (writtenSize > MAX_LOG_SIZE) {
            await writeFile(logPath, '')
            writtenSize = 0
          }
        } catch {}
      }
      if (this.tempLog?.length) this.writeLog(this.tempLog.map(m => `${m.time} ${m.type} ${m.text}`).join(LOG_SPLIT))
      this.tempLog = null
    } catch (err) {
      console.log(err)
    }
  },
}

export const init = async() => {
  return logTools.initLogFile()
}

export const getLogs = async() => {
  const log = await readFile(logPath)
  if (log == null) return log
  // 只取末尾 1MB：日志页要整段渲染，超大文本会明显占内存
  if (log.length <= MAX_READ_SIZE) return log
  const tail = log.slice(log.length - MAX_READ_SIZE)
  const firstBreak = tail.indexOf(LOG_SPLIT)
  return firstBreak > -1 ? tail.slice(firstBreak) : tail
}

export const clearLogs = async() => {
  writtenSize = 0
  return unlink(logPath).then(async() => writeFile(logPath, ''))
}

export const log = {
  info(...msgs: any[]) {
    // console.info(...msgs)
    const msg = msgs.map(m => typeof m == 'string' ? m : m instanceof Error ? m.stack ?? m.message : JSON.stringify(m)).join(' ')
    if (msg.startsWith('%c')) return
    const time = new Date().toLocaleString()
    if (logTools.tempLog) {
      logTools.tempLog.push({ type: 'LOG', time, text: msg })
    } else logTools.writeLog(`${time} LOG ${msg}`)
  },
  warn(...msgs: any[]) {
    // console.warn(...msgs)
    const msg = msgs.map(m => typeof m == 'string' ? m : m instanceof Error ? m.stack ?? m.message : JSON.stringify(m)).join(' ')
    const time = new Date().toLocaleString()
    if (logTools.tempLog) {
      logTools.tempLog.push({ type: 'WARN', time, text: msg })
    } else logTools.writeLog(`${time} WARN ${msg}`)
  },
  error(...msgs: any[]) {
    const msg = msgs.map(m => typeof m == 'string' ? m : m instanceof Error ? m.stack ?? m.message : JSON.stringify(m)).join(' ')
    const time = new Date().toLocaleString()
    if (logTools.tempLog) {
      logTools.tempLog.push({ type: 'ERROR', time, text: msg })
    } else {
      logTools.writeLog(`${time} ERROR ${msg}`)
    }
  },
}
/*
if (process.env.NODE_ENV !== 'development') {
  const logPath = externalDirectoryPath + '/debug.log'

  let tempLog = []

  const log = window.console.log
  const error = window.console.error
  const warn = window.console.warn

  const writeLog = msg => appendFile(logPath, '\n' + msg)

  window.console.log = (...msgs) => {
    log(...msgs)
    const msg = msgs.map(m => typeof m == 'string' ? m : JSON.stringify(m)).join(' ')
    if (msg.startsWith('%c')) return
    const time = new Date().toLocaleString()
    if (tempLog) {
      tempLog({ type: 'LOG', time, text: msg })
    } else writeLog(`${time} LOG ${msg}`)
  }
  window.console.error = (...msgs) => {
    error(...msgs)
    const msg = msgs.map(m => typeof m == 'string' ? m : JSON.stringify(m)).join(' ')
    const time = new Date().toLocaleString()
    if (tempLog) {
      tempLog({ type: 'ERROR', time, text: msg })
    } else writeLog(`${time} ERROR ${msg}`)
  }
  window.console.warn = (...msgs) => {
    warn(...msgs)
    const msg = msgs.map(m => typeof m == 'string' ? m : JSON.stringify(m)).join(' ')
    const time = new Date().toLocaleString()
    if (tempLog) {
      tempLog({ type: 'WARN', time, text: msg })
    } else writeLog(`${time} WARN ${msg}`)
  }

  const init = async() => {
    try {
      let result = await requestStoragePermission()
      if (!result) return
      let isExists = await existsFile(logPath)
      console.log(logPath, isExists)
      if (!isExists) await writeFile(logPath, '')
      writeLog(tempLog(m => `${m.time} ${m.type} ${m.text}`).join('\n'))
      tempLog = null
    } catch (err) {
      console.error(err)
    }
  }


  init()
}

 */
