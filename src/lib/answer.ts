import { classifyTopics } from '../engine/classify'
import { withEnglishTerms } from '../engine/hindi'
import { retrieve, tokenize } from '../engine/retrieve'
import type { Clause, Finding, Report, RetrievedChunk } from '../engine/types'
import { STATES } from '../engine/types'
import { findingText } from '../i18n/findings'
import { provisionTitle } from '../i18n/provisions'
import { CHUNK_BY_ID } from '../kb/statutes'

/**
 * Grounding shared by every answer mode. Retrieval happens twice: provisions from the
 * law library (hybrid, filtered to the state) and passages from the agreement itself, so
 * a small on-device model gets only the few hundred words that matter.
 */
export interface Grounding {
  provisions: RetrievedChunk[]
  clauses: Clause[]
  findings: Finding[]
  intent: 'draft' | 'overview' | 'specific'
}

const firstSentences = (t: string, n = 2) => t.split(/(?<=[.!?])\s+/).slice(0, n).join(' ')

function rankClauses(report: Report, question: string, k: number): Clause[] {
  const q = new Set(tokenize(question))
  if (!q.size) return []
  const df = new Map<string, number>()
  const toks = report.clauses.map((c) => new Set(tokenize(c.text)))
  toks.forEach((set) => set.forEach((w) => df.set(w, (df.get(w) ?? 0) + 1)))
  const N = report.clauses.length
  return report.clauses
    .map((c, i) => {
      let s = 0
      for (const w of q) if (toks[i].has(w)) s += Math.log(1 + N / (df.get(w) ?? 1))
      return { c, s }
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((x) => x.c)
}

export async function ground(report: Report, question: string): Promise<Grounding> {
  // A question in Hindi is matched through its English legal terms.
  question = withEnglishTerms(question)
  const draft = /\b(draft|write|letter|message|email|whatsapp|request)\b/i.test(question)
  const overview = /\b(most|main|biggest|important|overall|summar|should i sign|safe to sign|what.*change|which.*change|red flags?|problems?)\b/i.test(question)
  const intent: Grounding['intent'] = draft ? 'draft' : overview ? 'overview' : 'specific'
  const provisions = await retrieve(question, { state: report.state, k: 4 })
  const clauses = rankClauses(report, question, 3)
  const topics = new Set(classifyTopics(question))
  // Everyday phrasings the clause classifier was not written for.
  if (/leave early|leaving early|vacate early|move out early|before the (?:end|term)|break the (?:lease|agreement)|exit early/i.test(question)) ['lockin', 'penalty', 'notice', 'refund'].forEach((t) => topics.add(t as never))
  if (/deposit|advance|security/i.test(question)) ['deposit', 'refund'].forEach((t) => topics.add(t as never))
  if (/kick|throw|lock me out|evict|vacate me/i.test(question)) ['eviction', 'notice'].forEach((t) => topics.add(t as never))
  if (/water|electric|power|lift/i.test(question)) topics.add('essential' as never)
  if (/repair|fix|maintenance|paint/i.test(question)) ['maintenance', 'refund'].forEach((t) => topics.add(t as never))
  if (/increase|hike|raise/i.test(question)) topics.add('escalation' as never)
  const clauseIds = new Set(clauses.map((c) => c.id))
  const issues = report.findings.filter((f) => f.severity === 'red' || f.severity === 'amber')
  const findings =
    intent === 'specific'
      ? report.findings.filter((f) => f.severity !== 'info' && (topics.has(f.topic) || (f.clauseId && clauseIds.has(f.clauseId))))
      : issues
  return { provisions, clauses, findings: findings.slice(0, 6), intent }
}

type Lang = 'en' | 'hi'

const clauseLabel = (r: Report, f: Finding, lang: Lang) => {
  const l = r.clauses.find((c) => c.id === f.clauseId)?.label
  if (!l || !/^\d/.test(l)) return null
  return `${lang === 'hi' ? 'शर्त' : 'Clause'} ${l.replace(/\.$/, '')}`
}

export function letterFor(r: Report, lang: Lang = 'en'): string {
  const asks = r.findings.filter((f) => (f.severity === 'red' || f.severity === 'amber') && f.ask)
  const items = asks.map((f, i) => {
    const t = findingText(f, r, lang)
    const where = clauseLabel(r, f, lang)
    return `${i + 1}. ${where ? `${where}: ` : ''}${t.title}. ${t.ask ?? ''}`.trim()
  })
  if (lang === 'hi') {
    return ['आदरणीय महोदय/महोदया,', '', 'समझौते का मसौदा भेजने के लिए धन्यवाद। साइन करने से पहले मैं ये बदलाव चाहूँगा/चाहूँगी:', '', ...items, '', 'मैं इन पर बात करने के लिए तैयार हूँ। कृपया संशोधित मसौदा भेजें।', '', 'सादर,'].join('\n')
  }
  return ['Dear Sir/Madam,', '', 'Thank you for sharing the draft agreement. Before signing, I would like to request the following changes:', '', ...items, '', 'I am happy to discuss these. Please share a revised draft.', '', 'Regards,'].join('\n')
}

const ANSWER = {
  en: {
    draft: (n: number) => `Here is a message you can send, built from the ${n} terms worth changing:`,
    noDraft: 'Nothing in this agreement was flagged as needing a change, so there is no request letter to draft.',
    noIssues: 'No term in this agreement was flagged as unlawful or one-sided by the checks Kiraya runs. That is not a legal approval; it means none of its rules fired.',
    someRed: (red: number, rest: number) => `${red} ${red === 1 ? 'term needs' : 'terms need'} fixing before you sign, and ${rest} more are worth negotiating.`,
    noRed: (n: number) => `Nothing looks unlawful, but ${n} ${n === 1 ? 'term leans' : 'terms lean'} the landlord’s way.`,
    whole: 'The agreement',
    says: (q: string) => ` says “${q}”`,
    nothingLaw: 'Kiraya’s law library has nothing on that question. A lawyer is the right person to ask.',
    closest: (c: string) => `Nothing was flagged on this. The closest clause is ${c}. What the law says:`,
    preamble: 'in the preamble',
    clause: (l: string) => `clause ${l}`,
    noFlag: 'Nothing in the agreement was flagged on this. What the law says:',
  },
  hi: {
    draft: (n: number) => `यह संदेश भेज सकते हैं, बदलने लायक़ ${n} शर्तों से बना:`,
    noDraft: 'इस समझौते में बदलने लायक़ कोई शर्त नहीं मिली, इसलिए अनुरोध पत्र की ज़रूरत नहीं।',
    noIssues: 'किराया की जाँचों में कोई शर्त ग़ैरक़ानूनी या एकतरफ़ा नहीं मिली। यह क़ानूनी मंज़ूरी नहीं है; बस इसका कोई नियम लागू नहीं हुआ।',
    someRed: (red: number, rest: number) => `साइन से पहले ${red} ${red === 1 ? 'शर्त ठीक करानी है' : 'शर्तें ठीक करानी हैं'}, और ${rest} पर मोलभाव करना चाहिए।`,
    noRed: (n: number) => `कुछ ग़ैरक़ानूनी नहीं दिखता, पर ${n} ${n === 1 ? 'शर्त' : 'शर्तें'} मकान-मालिक के पक्ष में ${n === 1 ? 'झुकी है' : 'झुकी हैं'}।`,
    whole: 'समझौता',
    says: (q: string) => ` में लिखा है “${q}”`,
    nothingLaw: 'किराया की क़ानून लाइब्रेरी में इस सवाल पर कुछ नहीं है। इसके लिए किसी वकील से पूछें।',
    closest: (c: string) => `इस पर कोई चेतावनी नहीं मिली। सबसे क़रीबी ${c} है। क़ानून क्या कहता है:`,
    preamble: 'प्रस्तावना',
    clause: (l: string) => `शर्त ${l}`,
    noFlag: 'समझौते में इस पर कोई चेतावनी नहीं मिली। क़ानून क्या कहता है:',
  },
}

/** Instant answer with no model at all: assembled from the findings and retrieved provisions. */
export function extractiveAnswer(report: Report, g: Grounding, lang: Lang = 'en'): string {
  const A = ANSWER[lang]
  const cites = (ids: string[]) => ids.map((id) => `[${id}]`).join(' ')
  const label = (f: Finding) => clauseLabel(report, f, lang) ?? A.whole
  const text = (f: Finding) => findingText(f, report, lang)
  if (g.intent === 'draft') return g.findings.length ? `${A.draft(g.findings.length)}\n\n${letterFor(report, lang)}` : A.noDraft
  if (g.intent === 'overview') {
    if (!g.findings.length) return A.noIssues
    const red = g.findings.filter((f) => f.severity === 'red').length
    return [
      red ? A.someRed(red, g.findings.length - red) : A.noRed(g.findings.length),
      ...g.findings.slice(0, 5).map((f) => `${label(f)}: ${text(f).title}. ${text(f).ask ?? ''} ${cites(f.citations.slice(0, 2))}`.trim()),
    ].join('\n\n')
  }
  if (g.findings.length) {
    return g.findings
      .slice(0, 3)
      .map((f) => `${label(f)}${f.quote ? A.says(f.quote) : ''}${lang === 'hi' ? '।' : '.'} ${firstSentences(text(f).detail)} ${text(f).ask ?? ''} ${cites(f.citations.slice(0, 2))}`.replace(/\s+/g, ' ').trim())
      .join('\n\n')
  }
  const top = g.provisions.slice(0, 2)
  if (!top.length) return A.nothingLaw
  const first = g.clauses[0]
  const intro = first ? A.closest(/^\d/.test(first.label) ? A.clause(first.label.replace(/\.$/, '')) : A.preamble) : A.noFlag
  return [intro, ...top.map((h) => `${provisionTitle(h.chunk, lang)}. ${firstSentences(h.chunk.text)} [${h.chunk.id}]`)].join('\n\n')
}

/** Compact prompt for a small on-device model: only the retrieved passages, never the whole agreement. */
export function localMessages(report: Report, g: Grounding, history: Array<{ role: 'user' | 'assistant'; content: string }>, question: string, lang: Lang = 'en') {
  const provisions = [...new Set([...g.findings.flatMap((f) => f.citations), ...g.provisions.map((h) => h.chunk.id)])]
    .slice(0, 6)
    .map((id) => CHUNK_BY_ID[id])
    .filter(Boolean)
    .map((c) => `[${c.id}] ${c.title}${c.kind === 'model' ? ' (Model Act benchmark, not binding)' : ''}: ${firstSentences(c.text, 3)}`)
  const clauses = g.clauses.map((c) => `Clause ${c.label} ${c.text.slice(0, 500)}`)
  // Ids sit next to the facts they support, which is what small models copy most reliably.
  const findings = g.findings.map((f) => `- ${f.severity === 'red' ? 'Must fix' : f.severity === 'amber' ? 'Negotiate' : 'Fine'}: ${f.title}. ${f.ask ?? ''} ${f.citations.slice(0, 2).map((c) => `[${c}]`).join(' ')}`.trim())
  const system = `You help a tenant in ${STATES[report.state].name}, India understand their rent agreement.

Rules:
1. Use ONLY the facts below. The CHECKS are reliable; base your answer on them first.
2. Write 2 to 4 short sentences in ${lang === 'hi' ? 'simple Hindi, in Devanagari script' : 'plain English'}.
3. End every sentence that states the law with the id in square brackets that supports it, copied exactly, for example [ica-74].
4. If the facts do not answer the question, say so and suggest asking a lawyer. Never invent a section number.

CHECKS ON THIS AGREEMENT:
${findings.join('\n') || '- None on this topic.'}

AGREEMENT PASSAGES:
${clauses.join('\n') || '(none matched)'}

LAW:
${provisions.join('\n')}`
  return [{ role: 'system' as const, content: system }, ...history.slice(-4), { role: 'user' as const, content: question }]
}

/**
 * Wrap a small model's answer so it can never stand alone unverified: a cited answer
 * keeps a list of the sources it was given; an uncited one is followed by the rule
 * engine's own cited answer, labelled as the thing to check it against.
 */
export function finalizeLocalAnswer(raw: string, report: Report, g: Grounding, lang: Lang = 'en'): string {
  const text = raw.trim()
  if (!text) return extractiveAnswer(report, g, lang)
  const known = [...text.matchAll(/\[([a-z]{2,5}-[a-z0-9-]+)\]/g)].some((m) => CHUNK_BY_ID[m[1]])
  if (!known) return `${text}\n\n${lang === 'hi' ? 'मॉडल ने कोई स्रोत नहीं दिया, इसलिए इसे रूल इंजन के नतीजों से मिलाकर देखें:' : 'The model cited no source, so check it against what the rule engine found:'}\n\n${extractiveAnswer(report, g, lang)}`
  const sources = [...new Set([...g.findings.flatMap((f) => f.citations), ...g.provisions.map((h) => h.chunk.id)])].slice(0, 4)
  return `${text}\n\n${lang === 'hi' ? 'मॉडल को दिए गए स्रोत:' : 'Sources given to the model:'} ${sources.map((s) => `[${s}]`).join(' ')}`
}
