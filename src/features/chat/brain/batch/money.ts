// Input is lowercase, accent-free text with dates masked. Keep offsets so an
// "e" inside a price cannot be mistaken for a transaction boundary.
const values: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
  seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16,
  dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30,
  quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80,
  noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300,
  quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700,
  oitocentos: 800, novecentos: 900
}

const words = (min: number, max: number) =>
  '(?:' + Object.keys(values).filter(word => values[word] >= min && values[word] <= max).join('|') + ')'
const small = '(?:' + words(20, 90) + '(?: e ' + words(1, 9) + ')?|' + words(0, 19) + ')'
const group = '(?:' + words(100, 900) + '(?: e ' + small + ')?|' + small + ')'
const spelled = '(?:(?:' + group + ' )?mil(?: (?:e )?' + group + ')?|' + group + ')'
const decimal = String.raw`(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)`
const amountPattern = new RegExp(
  String.raw`(?<!\w)(?<!\d[,.])(?:r\$ *)?(${decimal}|${spelled})(?!\w|[,.]\d)(?: *(reais|real|centavos?)\b)?(?: e (\d{1,2}|${small}) centavos?\b)?`,
  'g'
)

function asNumber(raw: string): number {
  if (/^\d/.test(raw)) {
    const grouped = raw.includes(',') || /^\d{1,3}(?:\.\d{3})+$/.test(raw)
    return Number(grouped ? raw.replace(/\./g, '').replace(',', '.') : raw)
  }
  let total = 0
  for (const word of raw.split(' ')) {
    if (word === 'mil') total = (total || 1) * 1000
    else if (word !== 'e') total += values[word]
  }
  return total
}

export function prices(text: string) {
  const matches: { start: number; length: number; amount: number }[] = []
  for (const found of text.matchAll(amountPattern)) {
    const [full, integer, unit, cents] = found
    const start = found.index
    // An article in "uma diária" and a room number are not prices.
    if ((integer === 'um' || integer === 'uma') && !unit && text.trim() !== full) continue
    if (/\b(?:chale|quarto|apto|reserva n|parcela|item|pedido) *#? *$/.test(text.slice(0, start)) && !unit && !full.startsWith('r$')) continue
    const base = asNumber(integer)
    const amount = unit?.startsWith('centavo') ? base / 100 : cents ? (base * 100 + asNumber(cents)) / 100 : base
    matches.push({ start, length: full.length, amount })
  }
  return matches
}
