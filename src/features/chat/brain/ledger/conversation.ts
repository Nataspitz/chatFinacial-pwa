import { normalizeText } from '../../assistant/core/normalizeText'
import { parseBatch, parseItem } from '../batch'
import { correctDraft } from '../corrections'
import { editBatch, issue, pendingRow, type BatchState, type Patch, type Row } from './model'

const ordinal = ['primeir', 'segund', 'terceir', 'quart', 'quint', 'sext', 'setim', 'oitav', 'non', 'decim']
const removeCommand = /^(?:remova|remover|apague|apagar|exclua|excluir|tira|tire|retire|retirar|descarte|cancelar)\b/
const addCommand = /^(?:adicion(?:ar|a|e)|inclu(?:ir|a)|acrescent(?:a|ar|e)|mais uma?|esqueci (?:tambem )?de (?:lancar|registrar|anotar))\s+/i
const all = /\b(?:(?:em|pra|para|de|nos|nas) )?(?:tod[ao]s|amb[ao]s|tudo)\b/
const generic = /^(?:ok|sim|nao|confirmar|confirmo|confirma|salvar|salve|nao sei|ajuda|esqueci|faltou|pode salvar|nao entendi)$/

function position(text: string, count: number) {
  const numeric = /\b(?:item|linha|numero|lancamento|transacao)\s*#?\s*(\d+)\b|#(\d+)\b|\b(\d+)[ºª]/.exec(text)
  if (numeric) return { index: Number(numeric[1] ?? numeric[2] ?? numeric[3]) - 1, token: numeric[0] }
  const word = /\b(?:primeir|segund|terceir|quart|quint|sext|setim|oitav|non|decim|ultim|penultim)[oa]\b/.exec(text)
  if (!word) return null
  const key = word[0].slice(0, -1)
  return { index: key === 'ultim' ? count - 1 : key === 'penultim' ? count - 2 : ordinal.indexOf(key), token: word[0] }
}

function namedRows(text: string, rows: Row[]) {
  const words = (value: string) => normalizeText(value).split(/\s+/).filter(word => word.length >= 3)
  const tokens = new Set(words(text.replace(/[.,]/g, ' ')))
  const scores = rows.map(row => {
    const description = normalizeText(row.description ?? '')
    if (description && (' ' + text + ' ').includes(' ' + description + ' ')) return 10 + description.length
    return words(description).filter(word => tokens.has(word)).length
  })
  const best = Math.max(...scores)
  return best > 0 ? rows.filter((_, index) => scores[index] === best) : []
}

// Multiple explicit corrections are applied together. A partial interpretation
// must not leave the first row changed or create new financial entries.
function correctMany(state: BatchState, input: string, now: Date, lockedBefore?: string): BatchState | null {
  const pieces = input.split(/\s+e\s+|[;\n]+|,\s+/i).map(part => part.trim()).filter(Boolean)
  if (pieces.length < 2) return null
  const targets = pieces.map(part => {
    const text = normalizeText(part)
    const explicit = position(text, state.items.length)
    if (explicit) return explicit.index
    if (!/\b(?:foi|era|ficou|corrija|mude)\b/.test(text)) return null
    const matches = namedRows(text, state.items)
    return matches.length === 1 ? state.items.indexOf(matches[0]) : null
  })
  if (targets.filter(index => index !== null).length < 2) return null
  const unresolved = { ...state, notice: 'Não consegui separar os ajustes com segurança. Corrija um item por vez.' }
  if (new Set(targets).size !== targets.length || pieces.length > state.items.length) return unresolved
  let current = state
  for (const [i, part] of pieces.entries()) {
    const index = targets[i]
    if (index === null || !current.items[index]) return unresolved
    const changed = replyToBatch(current, part, now, lockedBefore)
    if (changed.choice || changed.notice || changed.items.length !== current.items.length ||
        changed.items[index] === current.items[index] ||
        changed.items.some((row, j) => j !== index && row !== current.items[j])) return unresolved
    current = changed
  }
  return { ...current, history: [...state.history.slice(-19), state.items] }
}

export function replyToBatch(state: BatchState, input: string, now: Date, lockedBefore?: string): BatchState {
  const text = normalizeText(input)
  const apply = (edit: Parameters<typeof editBatch>[1]) => editBatch(state, edit, lockedBefore)
  const hint = (notice: string) => ({ ...state, notice })
  if (/^(desfazer|voltar|desfazer ultima alteracao)$/.test(text)) return apply({ op: 'undo' })
  if (/^(?:o que falta|o que faltou|ver pendencias|faltantes|proximo incompleto|qual falta)$/.test(text)) {
    const pending = pendingRow(state, lockedBefore)
    return pending ? apply({ op: 'focus', id: pending.id }) : hint('Todos os itens estão preenchidos.')
  }
  if (generic.test(text) || input.includes('?')) {
    return hint('Você pode responder só o dado que falta, corrigir “item 2 foi 90” ou cancelar o lote.')
  }
  const added = text.match(addCommand)
  if (added) {
    const body = input.trim().replace(/[^\S\n]+/g, ' ').slice(added[0].length)
    const parts = parseBatch(body, now)
    return apply({ op: 'add', items: parts.length ? parts : [parseItem(body, now)] })
  }
  if (/\b(?:(?:na|de|pra|para|ate|desde) (?:segunda|terca|quarta|quinta|sexta)|(?:segunda|terca|quarta|quinta|sexta) (?:- )?feira)\b/.test(text)) {
    return hint('Para não confundir o dia da semana com o número do item, informe a data como DD/MM.')
  }
  const many = correctMany(state, input, now, lockedBefore)
  if (many) return many
  const target = position(text, state.items.length)
  const removing = removeCommand.test(text)
  const explicitlyEditing = /^(?:categoria|descricao|corrija|altere|mude|troque|item|linha|na verdade)\b/.test(text)
  if (!target && !removing && !explicitlyEditing) {
    const incoming = parseBatch(input, now)
    if (incoming.length) return apply({ op: 'add', items: incoming, fillEmpty: true })
  }
  const both = /\b(?:os dois|as duas|os 2|as 2)\b/
  if (both.test(text) && state.items.length !== 2) return hint('Indique cada item pelo número para eu saber quais são os dois.')
  const every = all.test(text) || both.test(text)
  if (target && !state.items[target.index]) return hint('Esse número não existe no lote. Escolha um dos itens da lista.')
  const selectorOnly = target && /^(?:o|a|no|na|e o|e a)?$/.test(text.replace(target.token, '').trim())
  if (state.choice && (selectorOnly || /^\d+$/.test(text))) {
    const id = state.items[target ? target.index : Number(text) - 1]?.id
    if (state.choice.ids.includes(id)) return apply({ op: 'choose', id })
    return hint('Escolha um dos números sugeridos.')
  }
  const field = /^(?:categoria|descri[cç][aã]o)\b/i.exec(input.trim())
  const explicitField = Boolean(field)
  const named = explicitField ? [] : namedRows(text, state.items)
  if (target && named.length && !named.includes(state.items[target.index]) && !/\bdescricao\b/.test(text)) {
    return hint('O número e a descrição indicam itens diferentes. Diga só o número e o ajuste.')
  }
  const matches = target ? [state.items[target.index]] : named
  if (removing) {
    if (matches.length === 1) return apply({ op: 'remove', id: matches[0].id })
    return { ...state, choice: { ids: (matches.length ? matches : state.items).map(row => row.id), remove: true } }
  }
  if (every && target) return hint('Escolha um item ou aplique a todos, uma ação por vez.')
  const focus = pendingRow(state, lockedBefore) ?? state.items.find(item => item.id === state.focus)!
  const row = matches[0] ?? focus
  const cleaned = text.replace(target?.token ?? '', '').replace(all, '').replace(both, '').replace(/^(?:na verdade |corrigindo |corrija |corrigir |mude |troque )/, '').trim()
  const value = field && input.match(/[:=]\s*(.+)$/)?.[1]?.trim()
  if (value && !every) {
    const patch = field[0].toLowerCase() === 'categoria' ? { categoryHint: value } : { description: value }
    if (!target && state.items.length > 1 && !issue(row, lockedBefore)) {
      return { ...state, choice: { ids: state.items.map(item => item.id), patch } }
    }
    return apply({ op: 'update', ids: [row.id], patch })
  }
  const parsed = parseItem(cleaned, now)
  if (parsed.dateError) return hint(parsed.dateError)
  const patch: Patch = {}
  const direct = correctDraft(input, now)
  if (direct && !every && !target) Object.assign(patch, direct)
  else {
    if (parsed.amount) patch.amount = parsed.amount
    if (parsed.date) patch.date = parsed.date
    if (parsed.paymentMethod) patch.paymentMethod = parsed.paymentMethod
    if (parsed.type) patch.type = parsed.type
    if (parsed.categoryHint && /\bcategoria\b/.test(cleaned)) patch.categoryHint = parsed.categoryHint
    if (/\bdescricao\b/.test(cleaned) && parsed.description) patch.description = parsed.description
    if (!row.description && parsed.description && !every && !explicitField &&
        (!matches.length || target) && !/^(?:na verdade|faltou|esqueci|certo|valor)$/.test(parsed.description)) {
      const original = input.normalize('NFC').trim().replace(/\s+/g, ' ')
      const fragment = parseItem(target ? original.replace(new RegExp(target.token, 'i'), '') : original, now)
      if (fragment.description) patch.description = fragment.description
      if (fragment.categoryHint) patch.categoryHint = fragment.categoryHint
    }
  }
  if (!Object.keys(patch).length) {
    if (matches.length === 1) return apply({ op: 'focus', id: row.id })
    if (matches.length > 1) return { ...state, choice: { ids: matches.map(item => item.id) } }
    return hint('Indique o número do lançamento e o ajuste, por exemplo “item 2 no Pix”.')
  }
  if (every) {
    if (patch.amount || patch.description || patch.type) return hint('Para alterar valores, tipos ou descrições, escolha um item por vez.')
    return apply({ op: 'update', ids: state.items.map(item => item.id), patch })
  }
  if (matches.length > 1) return { ...state, choice: { ids: matches.map(item => item.id), patch } }
  if (!matches.length && !direct && parsed.description && !patch.description && !explicitField &&
      !/^(?:para|de|pra|por|valor|certo|agora|s[oó]|na verdade|era|faltou|uns|reais)$/.test(parsed.description)) {
    return hint('Em qual lançamento faço esse ajuste? Use “item 2” ou toque no item para editar.')
  }
  if (!matches.length && !issue(row, lockedBefore) && state.items.length > 1) {
    return { ...state, choice: { ids: state.items.map(item => item.id), patch } }
  }
  return apply({ op: 'update', ids: [row.id], patch })
}
