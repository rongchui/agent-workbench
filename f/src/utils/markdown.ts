/**
 * 文件：src/utils/markdown.ts
 * 分块：工具层 / 轻量 Markdown 渲染
 *
 * 只覆盖聊天回答里常见的语法：标题、段落、加粗、行内代码、代码块、列表、分隔线。
 * 先转义 HTML 再生成标签，不解析 HTML 原文，避免 XSS；不引入第三方依赖，
 * 以便在 SSE 流式增量内容上逐段渲染。
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function renderMarkdown(source: string): string {
  const escaped = escapeHtml(source.replace(/\r\n?/g, '\n'))
  const lines = escaped.split('\n')

  const html: string[] = []
  let paragraph: string[] = []
  let listType: 'ul' | 'ol' | null = null
  let index = 0

  function inline(text: string): string {
    const codes: string[] = []
    let out = text.replace(/`([^`]+)`/g, (_match, code: string) => {
      codes.push(`<code>${code}</code>`)
      return `\u0000${codes.length - 1}\u0000`
    })
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    out = out.replace(/\u0000(\d+)\u0000/g, (_match, i: string) => codes[Number(i)] ?? '')
    return out
  }

  function flushParagraph(): void {
    if (!paragraph.length) return
    html.push(`<p>${paragraph.map(inline).join('<br>')}</p>`)
    paragraph = []
  }

  function closeList(): void {
    if (!listType) return
    html.push(`</${listType}>`)
    listType = null
  }

  while (index < lines.length) {
    const line = lines[index]

    // 代码块（含流式输出中尚未闭合的情况）
    if (line.startsWith('```')) {
      flushParagraph()
      closeList()
      index += 1
      const codeLines: string[] = []
      while (index < lines.length && !lines[index].startsWith('```')) {
        codeLines.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      html.push(`<pre><code>${codeLines.join('\n')}</code></pre>`)
      continue
    }

    if (line.trim() === '') {
      flushParagraph()
      closeList()
      index += 1
      continue
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      flushParagraph()
      closeList()
      const level = heading[1].length + 2
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`)
      index += 1
      continue
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      flushParagraph()
      closeList()
      html.push('<hr>')
      index += 1
      continue
    }

    const bullet = line.match(/^\s*[-*+]\s+(.*)$/)
    if (bullet) {
      flushParagraph()
      if (listType !== 'ul') {
        closeList()
        html.push('<ul>')
        listType = 'ul'
      }
      html.push(`<li>${inline(bullet[1])}</li>`)
      index += 1
      continue
    }

    const ordered = line.match(/^\s*\d+\.\s+(.*)$/)
    if (ordered) {
      flushParagraph()
      if (listType !== 'ol') {
        closeList()
        html.push('<ol>')
        listType = 'ol'
      }
      html.push(`<li>${inline(ordered[1])}</li>`)
      index += 1
      continue
    }

    closeList()
    paragraph.push(line)
    index += 1
  }

  flushParagraph()
  closeList()
  return html.join('')
}