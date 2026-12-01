/**
 * On-device anonymiser for sharing real agreements with the benchmark.
 *
 * Removes what identifies a person or a home while keeping what the rules read: money,
 * durations, percentages, clause wording and the city or state. Every replacement is a
 * bracketed tag so a reviewer can see what was taken out. It is deliberately aggressive;
 * the reader still checks the preview before anything leaves their device.
 */
export interface Redaction {
  kind: 'name' | 'address' | 'phone' | 'email' | 'pan' | 'aadhaar' | 'pin' | 'id'
  count: number
}

const TITLES = String.raw`(?:Mr|Mrs|Ms|Miss|Shri|Sri|Smt|Kumari|Dr|Master)[.․]?`
const NAME_WORD = String.raw`[A-Z][a-zA-Z'’-]+`
const RELATION = String.raw`(?:S\/o|D\/o|W\/o|C\/o|son of|daughter of|wife of)`

const RULES: Array<{ kind: Redaction['kind']; re: RegExp; tag: string }> = [
  { kind: 'email', re: /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, tag: '[EMAIL]' },
  { kind: 'pan', re: /\b[A-Z]{5}\d{4}[A-Z]\b/g, tag: '[PAN]' },
  { kind: 'aadhaar', re: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, tag: '[AADHAAR]' },
  { kind: 'phone', re: /(?:\+91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, tag: '[PHONE]' },
  // Addresses: from "residing at", "R/o" or "resident of" up to the next role marker or bracket.
  {
    kind: 'address',
    re: /\b(?:residing at|r\/o|resident of|presently residing at|permanent address)\b[\s:,-]*[^()\n]*?(?=\s*(?:\(|hereinafter|\bof the (?:one|other) part|\band\b\s+(?:Mr|Mrs|Ms|Shri|Smt)|[.;]\s|\n|$))/gi,
    tag: '[ADDRESS]',
  },
  // The property itself: "owner of ...", "let out ...", "situated at ..." up to the next bracket or verb.
  {
    kind: 'address',
    re: /(?<=\b(?:owner of|let out|give on (?:leave and )?licen[cs]e|known as|situated at|located at|premises at)\s)[^()\n]*?(?=\s*(?:\(|\band has\b|\bto the (?:tenant|licensee)\b|(?<!\bNo)[.;]\s|\n|$))/gi,
    tag: '[PROPERTY]',
  },
  // Flat, plot and house numbers that sit outside an "address" phrase.
  { kind: 'address', re: /\b(?:bearing|property|premises)\s+No[.․]?\s*[\w/-]+/gi, tag: '[UNIT]' },
  { kind: 'address', re: /\b(?:Flat|Plot|House|Door|Shop|Unit|Room)\s+No[.․]?\s*[\w/-]+|\b(?:Flat|Plot|House)\s+[A-Z]?-?\d+[\w/-]*/g, tag: '[UNIT]' },
  // PIN codes: six digits after a place name, never after a currency marker.
  { kind: 'pin', re: /(?<!(?:Rs|INR|₹)[.․]?\s?)(?<=[A-Za-z,]\s)[1-9]\d{2}\s?\d{3}\b/g, tag: '[PIN]' },
  { kind: 'name', re: new RegExp(String.raw`\b${TITLES}\s+(?:${NAME_WORD}\s?){1,4}`, 'g'), tag: '[NAME] ' },
  { kind: 'name', re: new RegExp(String.raw`\b${RELATION}\s+(?:${TITLES}\s+)?(?:${NAME_WORD}\s?){1,4}`, 'gi'), tag: '[RELATION OF NAME] ' },
  { kind: 'id', re: /\b(?:passport|voter id|driving licen[cs]e|epic)\s*(?:no[.․]?|number)?\s*[:-]?\s*[A-Z0-9-]{6,}\b/gi, tag: '[ID]' },
]

export function anonymise(text: string): { text: string; redactions: Redaction[] } {
  const counts = new Map<Redaction['kind'], number>()
  let out = text
  for (const r of RULES) {
    out = out.replace(r.re, () => {
      counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1)
      return r.tag
    })
  }
  out = out.replace(/\[NAME\] +([,.)])/g, '[NAME]$1').replace(/ {2,}/g, ' ')
  return { text: out, redactions: [...counts.entries()].map(([kind, count]) => ({ kind, count })) }
}
