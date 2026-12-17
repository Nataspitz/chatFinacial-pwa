import { compact, fold, maskMissing, parseItem, priceSpans, type BatchItem } from './item'
export { parseItem, type BatchItem } from './item'

const query = /\b(?:quanto|quantos|quantas|quais|qual|consultar|consulte|consulta|resumo|saldo|listar|liste|lista de transacoes|mostrar|mostre|mostra|buscar|busque|comparar|compare|ver|relatorio|total|somar|some|calcular|calcule|analisar|analise|cancelar|estornar|apagar|excluir|editar|corrigir|nao registre|nao lance)\b/
const contextOnly = (item: BatchItem) => !item.description && !item.amount && !!(item.type || item.date || item.dateError || item.paymentMethod)
const meaningful = (item: BatchItem) => !!(item.type || item.description || item.amount || item.dateError)
const noDate = (item: BatchItem) => !item.date && !item.dateError

// A comma or "e" can be part of a value, description or metadata. Split only
// with evidence of a second operation. A hard separator can also hold a bare name.
function splitLine(line: string, now: Date, isList: boolean) {
  const source = fold(line)
  const pieces: string[] = []
  let end = 0
  for (const { start, length } of priceSpans(source)) {
    pieces.push(source.slice(end, start), '#'.repeat(length))
    end = start + length
  }
  const mask = pieces.join('') + source.slice(end)
  const result: BatchItem[] = []
  const boundaries = [...mask.matchAll(/(?<!\d),|,(?!\d)|\be\b|\bmais\b| \+ |\. /g)]
  let offset = 0
  for (const [i, boundary] of boundaries.entries()) {
    const after = boundary.index + boundary[0].length
    const next = line.slice(after, boundaries[i + 1]?.index)
    if (!next.trim()) continue
    const right = parseItem(next, now)
    const incomplete = right.description && (isList || /\b(?:sem valor|esqueci|faltou|nao sei)\b/.test(fold(next)))
    if (!(right.amount || right.type || right.dateError || incomplete)) continue
    const left = parseItem(line.slice(offset, boundary.index), now)
    if (!meaningful(left) || contextOnly(left)) continue
    if (!isList && !left.amount && !left.type && !right.type) continue
    if (!right.amount && !right.description && !right.type) continue
    result.push(left)
    offset = after
  }
  const tail = parseItem(line.slice(offset), now)
  if (tail.raw) result.push(tail)
  // "Recebi 100 do João e 200 da Ana" inherits the verb until a new verb occurs.
  let currentType: BatchItem['type']
  for (const item of result) {
    if (item.type) currentType = item.type
    else if (currentType) item.type = currentType
  }
  return result
}

export function parseBatch(input: string, now: Date): BatchItem[] {
  if (!/[;\n|,+]|\be\b|\bmais\b|\. /i.test(input) || input.includes('?') || query.test(maskMissing(fold(input)))) return []
  const rows: BatchItem[] = []
  let header: BatchItem = { raw: '' }
  const lines = input.split(/[\n;|]+/)
  for (const line of lines) {
    let body = compact(line.replace(/^\s*(?:[-*•] |\d+[.)] )/, ''))
    if (!body) continue
    const colon = body.indexOf(':')
    if (colon !== -1 || (!rows.length && lines.length > 1)) {
      const raw = colon === -1 ? body : body.slice(0, colon)
      const prefix = parseItem(raw, now)
      if (contextOnly(prefix) && !priceSpans(fold(raw)).length) {
        header = prefix
        if (colon === -1) continue
        body = body.slice(colon + 1).trim()
      }
    }
    if (!body) continue
    for (const row of splitLine(body, now, !!header.type)) {
      if (!row.type && header.type) row.type = header.type
      if (noDate(row) && header.date) row.date = header.date
      if (noDate(row) && header.dateError) row.dateError = header.dateError
      if (!row.paymentMethod && header.paymentMethod) row.paymentMethod = header.paymentMethod
      rows.push(row)
    }
  }
  const footer = fold(rows.at(-1)?.raw ?? '').match(/\b(?:tudo|ambos|todos|todas|ambas)\b.*/)?.[0]
  if (footer) {
    const shared = parseItem(footer, now)
    if (contextOnly(shared)) {
      if (contextOnly(rows[rows.length - 1])) rows.pop()
      for (const row of rows) {
        if (noDate(row) && shared.date) row.date = shared.date
        if (noDate(row) && shared.dateError) row.dateError = shared.dateError
        if (!row.paymentMethod && shared.paymentMethod) row.paymentMethod = shared.paymentMethod
      }
    }
  }
  if (rows.length < 2 || !rows.some(item => item.type || item.amount)) return []
  const dated = rows.filter(item => item.date)
  if (dated.length === 1 && (dated[0] === rows[0] || dated[0] === rows[rows.length - 1])) {
    const first = fold(rows[0].raw)
    const last = fold(rows[rows.length - 1].raw)
    const leading = /^(?:hoje|ontem|amanha|anteontem|(?:dia )?\d{1,2}\/\d{1,2})\b/.test(first)
    const trailing = /\b(?:hoje|ontem|amanha|anteontem|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\.?$/.test(last)
    if (leading || (trailing && lines.length === 1)) {
      for (const item of rows) if (noDate(item)) item.date = dated[0].date
    }
  }
  return rows
}
