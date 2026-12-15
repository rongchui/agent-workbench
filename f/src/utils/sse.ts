/**
 * 文件：src/utils/sse.ts
 * 分块：工具层 / SSE 解析器
 * 职责：把服务端推送的 text/event-stream 文本切成事件（event / data）。
 *
 * 只负责协议解析，不关心业务事件名。
 * 支持 \n、\r\n、\r 三种换行，并处理跨 chunk 的分片（含 \r\n 被拆开的情况）。
 */
export interface SseEvent {
  event: string
  data: string
}

export interface SseParser {
  /** 塞入一段新收到的文本 */
  push(chunk: string): void
  /** 流结束时调用，冲刷缓冲区里残留的最后一个事件 */
  end(): void
}

export function createSseParser(onEvent: (evt: SseEvent) => void): SseParser {
  let buffer = ''
  let eventName = ''
  let dataLines: string[] = []

  function flush(): void {
    if (dataLines.length > 0) {
      onEvent({ event: eventName || 'message', data: dataLines.join('\n') })
    }
    eventName = ''
    dataLines = []
  }

  function handleLine(line: string): void {
    if (line === '') {
      flush()
      return
    }
    // 以冒号开头的是注释行，忽略
    if (line.startsWith(':')) return

    const sep = line.indexOf(':')
    const field = sep === -1 ? line : line.slice(0, sep)
    let value = sep === -1 ? '' : line.slice(sep + 1)
    if (value.startsWith(' ')) value = value.slice(1)

    if (field === 'event') eventName = value
    else if (field === 'data') dataLines.push(value)
  }

  return {
    push(chunk: string): void {
      buffer += chunk
      const lineEnding = /\r\n|\n|\r/
      while (true) {
        const match = lineEnding.exec(buffer)
        if (!match) break
        // 末尾单独的 \r 可能是被拆开的 \r\n，等下一段再判断
        if (match[0] === '\r' && match.index === buffer.length - 1) break

        const line = buffer.slice(0, match.index)
        buffer = buffer.slice(match.index + match[0].length)
        handleLine(line)
      }
    },

    end(): void {
      if (buffer) {
        handleLine(buffer.replace(/\r$/, ''))
        buffer = ''
      }
      flush()
    },
  }
}