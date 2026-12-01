/**
 * Number, money and duration parsing tuned for Indian rent agreements:
 * "Rs. 1,50,000/-", "₹ 25,000", "Rupees Fifty Thousand Only", "2.5 lakh",
 * "11 (Eleven) months", "fifteen days", "one year".
 */

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, a: 1, an: 1,
}
const SCALES: Record<string, number> = {
  hundred: 100, thousand: 1_000, lakh: 100_000, lakhs: 100_000, lac: 100_000, lacs: 100_000,
  crore: 10_000_000, crores: 10_000_000,
}

const WORD = `(?:${[...Object.keys(UNITS), ...Object.keys(SCALES)].sort((a, b) => b.length - a.length).join('|')})\\b`
/** A run of number words such as "one lakh fifty thousand" or "twenty-five". */
export const NUMBER_WORDS_RE = new RegExp(`\\b${WORD}(?:[\\s-]+(?:and[\\s-]+)?${WORD})*\\b`, 'gi')

export function wordsToNumber(input: string): number | null {
  const tokens = input.toLowerCase().replace(/-/g, ' ').split(/\s+/).filter((t) => t && t !== 'and')
  if (!tokens.length) return null
  let total = 0
  let current = 0
  let seen = false
  for (const t of tokens) {
    if (t in UNITS) {
      current += UNITS[t]
      seen = true
    } else if (t in SCALES) {
      const scale = SCALES[t]
      if (scale === 100) current = (current || 1) * 100
      else {
        total += (current || 1) * scale
        current = 0
      }
      seen = true
    } else return null
  }
  return seen ? total + current : null
}

/** Parse "1,50,000", "25000.00", "2.5 lakh", "1.2 crore". */
export function parseNumeric(raw: string): number | null {
  const m = raw.match(/(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|crores?|k)?\b/i)
  if (!m) return null
  const n = Number(m[1].replace(/,/g, ''))
  if (!Number.isFinite(n)) return null
  const scale = m[2]?.toLowerCase()
  if (!scale) return n
  if (scale.startsWith('la')) return n * 100_000
  if (scale.startsWith('cr')) return n * 10_000_000
  if (scale === 'k') return n * 1_000
  return n
}

const CURRENCY = String.raw`(?:₹|rs[.․]?|inr|rupees)`
const AMOUNT_RE = new RegExp(
  String.raw`${CURRENCY}\s*(\d[\d,]*(?:\.\d+)?(?:\s*(?:lakhs?|lacs?|crores?))?)(?:\s*\/-)?` +
    '|' +
    String.raw`(\d[\d,]*(?:\.\d+)?\s*(?:lakhs?|lacs?|crores?))` +
    '|' +
    String.raw`rupees\s+((?:${WORD}[\s-]+)*${WORD})`,
  'gi',
)

export interface MoneyHit {
  value: number
  index: number
  raw: string
}

/** Every money amount in a string, in order. Ignores tiny numbers that are clearly not rent. */
export function findAmounts(text: string): MoneyHit[] {
  const out: MoneyHit[] = []
  for (const m of text.matchAll(AMOUNT_RE)) {
    let value: number | null = null
    if (m[1]) value = parseNumeric(m[1])
    else if (m[2]) value = parseNumeric(m[2])
    else if (m[3]) value = wordsToNumber(m[3])
    if (value !== null && value >= 100) out.push({ value, index: m.index ?? 0, raw: m[0] })
  }
  return out
}

export type DurationUnit = 'day' | 'week' | 'month' | 'year'
export interface DurationHit {
  value: number
  unit: DurationUnit
  days: number
  months: number
  index: number
  raw: string
}

export const DURATION_RE = new RegExp(
  String.raw`\b(?:(\d+(?:\.\d+)?)|(${WORD}(?:[\s-]+${WORD})*))\s*(?:\(\s*(?:\d+|${WORD}(?:[\s-]+${WORD})*)\s*\)\s*)?(?:calendar\s+|clear\s+|english\s+)?(days?|weeks?|months?|years?)\b`,
  'gi',
)

/** Every duration in a string: "11 (eleven) months", "fifteen days", "one year". */
export function findDurations(text: string): DurationHit[] {
  const out: DurationHit[] = []
  for (const m of text.matchAll(DURATION_RE)) {
    const value = m[1] ? Number(m[1]) : wordsToNumber(m[2] ?? '')
    if (value === null || !Number.isFinite(value) || value <= 0) continue
    const unit = m[3].toLowerCase().replace(/s$/, '') as DurationUnit
    const days = unit === 'day' ? value : unit === 'week' ? value * 7 : unit === 'month' ? value * 30 : value * 365
    const months = unit === 'year' ? value * 12 : unit === 'month' ? value : days / 30
    out.push({ value, unit, days, months, index: m.index ?? 0, raw: m[0] })
  }
  return out
}

/** Percentages: "5%", "10 percent", "ten per cent". */
export function findPercents(text: string): Array<{ value: number; index: number; raw: string }> {
  const re = new RegExp(String.raw`\b(?:(\d+(?:\.\d+)?)|(${WORD}))\s*(?:%|per\s*cent|percent)`, 'gi')
  const out: Array<{ value: number; index: number; raw: string }> = []
  for (const m of text.matchAll(re)) {
    const value = m[1] ? Number(m[1]) : wordsToNumber(m[2] ?? '')
    if (value !== null && value > 0 && value <= 100) out.push({ value, index: m.index ?? 0, raw: m[0] })
  }
  return out
}

export const formatINR = (n: number) =>
  '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n))

export const formatMonths = (m: number) => {
  const r = Math.round(m * 10) / 10
  return `${r} month${r === 1 ? '' : 's'}`
}
