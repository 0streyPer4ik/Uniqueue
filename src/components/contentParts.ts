export type ContentPart = { kind: 'text' | 'svg' | 'tex' | 'displayTex' | 'code' | 'inlineCode' | 'blank'; value: string }

// Explicit code markers take precedence over SVG, TeX and blanks inside code.
export function contentParts(source: string | null | undefined, blanks = false): ContentPart[] {
  const text = source || ''
  const pattern = /```[^\r\n`]*\r?\n[\s\S]*?```|`[^`\r\n]+`|<svg\b[^>]*\/>|<svg\b[^>]*>[\s\S]*?<\/svg\s*>|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\$)[^$\r\n]+?(?<!\\)\$/gi
  const parts: ContentPart[] = []
  function plain(value: string) {
    if (!value) return
    for (const piece of blanks ? value.split(/(?<!\w)(_{5,})(?!\w)/) : [value]) {
      if (!piece) continue
      if (blanks && /^_{5,}$/.test(piece)) { parts.push({ kind: 'blank', value: piece }); continue }
      // Legacy questions often contain raw C/C++ lines without Markdown fences.
      for (const line of piece.split(/(?<=\n)/)) {
        if (!line) continue
        const code = /^\s*(?:#\s*include\b|(?:int|void|double|float|char|bool|auto|class|struct|using|return|if|else|for|while|switch|delete|public:|private:|protected:)\b|[{}]|(?:std::)?(?:cout|cin)\b)/.test(line) || /^\s*[A-Za-z_]\w*\s*(?:[+*/%-]?=|\+\+|--|\([^\n]*\)\s*;)/.test(line)
        parts.push({ kind: code ? 'inlineCode' : 'text', value: line })
      }
    }
  }
  let offset = 0
  for (const match of text.matchAll(pattern)) {
    const index = match.index!
    plain(text.slice(offset, index))
    const value = match[0]
    if (value.startsWith('```')) {
      const code = value.slice(value.indexOf('\n') + 1, -3).replace(/\r?\n$/, '')
      if (blanks && /(?<!\w)_{5,}(?!\w)/.test(code)) {
        for (const piece of code.split(/(?<!\w)(_{5,})(?!\w)/)) {
          if (piece) parts.push({ kind: /^_{5,}$/.test(piece) ? 'blank' : 'inlineCode', value: piece })
        }
      } else parts.push({ kind: 'code', value: code })
    }
    else if (value.startsWith('`')) parts.push({ kind: 'inlineCode', value: value.slice(1, -1) })
    else if (/^<svg\b/i.test(value)) {
      const svg = /^<svg\b[^>]*\sxmlns\s*=/i.test(value) ? value : value.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"')
      parts.push({ kind: 'svg', value: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) })
    } else {
      const display = value.startsWith('$$') || value.startsWith('\\[')
      const n = value.startsWith('\\') || display ? 2 : 1
      parts.push({ kind: display ? 'displayTex' : 'tex', value: value.slice(n, -n) })
    }
    offset = index + value.length
  }
  plain(text.slice(offset))
  if (blanks && !parts.some(p => p.kind === 'blank')) parts.push({ kind: 'blank', value: '_____' })
  return parts
}
