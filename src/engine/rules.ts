import { CHUNK_BY_ID } from '../kb/statutes'
import { findAmounts, findDurations, formatINR, formatMonths } from './numbers'
import type { Clause, Facts, Finding, Severity, StateCode, Topic } from './types'
import { STATES } from './types'

export interface RuleContext {
  state: StateCode
  facts: Facts
}

type Draft = Omit<Finding, 'id' | 'clauseId'> & { clauseId?: string | null }

interface ClauseRule {
  id: string
  /** The clause must carry one of these topics, or match `when` directly. */
  topics: Topic[]
  test: (clause: Clause, ctx: RuleContext) => Draft | null
}

const T = String.raw`(?:tenants?|licensees?|lessees?)`
const L = String.raw`(?:landlords?|licensors?|lessors?|owners?)`

function match(re: RegExp, text: string): string | null {
  const m = text.match(re)
  return m ? m[0] : null
}

/** Keep only citations that apply in this state, in the order given. */
export function cite(state: StateCode, ...ids: string[]): string[] {
  return ids.filter((id) => {
    const c = CHUNK_BY_ID[id]
    return c && (c.jurisdiction === 'IN' || c.jurisdiction === 'MODEL' || c.jurisdiction === state)
  })
}

const delhiActApplies = (ctx: RuleContext) =>
  ctx.state === 'DL' && ctx.facts.monthlyRent !== null && ctx.facts.monthlyRent <= 3_500

const draft = (
  ruleId: string,
  severity: Severity,
  topic: Topic,
  title: string,
  detail: string,
  ask: string | null,
  quote: string | null,
  citations: string[],
): Draft => ({ ruleId, severity, topic, title, detail, ask, quote, citations })

// ─────────────────────────── Clause rules ───────────────────────────

export const CLAUSE_RULES: ClauseRule[] = [
  {
    id: 'deposit.non-refundable',
    topics: ['deposit', 'refund'],
    test: (c, ctx) => {
      const q = match(/non[\s-]?refundable|shall\s+not\s+be\s+refund\w*|not\s+(?:be\s+)?refundable|will\s+not\s+be\s+(?:refunded|returned)/i, c.text)
      if (!q || !/deposit|advance|amount|sum/i.test(c.text)) return null
      return draft('deposit.non-refundable', 'red', 'deposit',
        'Deposit is not refundable',
        'A security deposit secures the landlord against unpaid rent and damage; keeping it regardless of loss works as a penalty, which the Contract Act limits to reasonable compensation. Even the landlord-friendly Model Tenancy Act makes the deposit refundable on handover.',
        'Make the full deposit refundable on handover, less documented unpaid dues and damage beyond normal wear and tear.',
        q, cite(ctx.state, 'ica-74', 'mta-11', ...(delhiActApplies(ctx) ? ['dl-5'] : [])))
    },
  },
  {
    id: 'deposit.forfeiture',
    topics: ['deposit', 'refund', 'penalty', 'lockin'],
    test: (c, ctx) => {
      const q = match(/forfeit\w*[^.;]{0,90}(?:entire|whole|full|total|security|deposit)|(?:entire|whole|full|total)\s+(?:of\s+the\s+)?(?:security\s+)?deposit[^.;]{0,70}forfeit\w*/i, c.text)
      if (!q) return null
      return draft('deposit.forfeiture', 'red', 'penalty',
        'Whole deposit forfeited on breach or early exit',
        'Losing the entire deposit, however small the breach or however much notice you give, is a penalty. Under Section 74 a court awards only reasonable compensation up to the stated amount, so this clause promises the landlord more than the law will.',
        'Replace forfeiture with a fixed, proportionate charge (for example one month’s rent) or actual documented loss.',
        q, cite(ctx.state, 'ica-74', 'mta-11'))
    },
  },
  {
    id: 'deposit.discretion',
    topics: ['refund', 'deposit', 'maintenance'],
    test: (c, ctx) => {
      const q = match(/(?:sole|absolute|own)\s+discretion|as\s+(?:the\s+)?(?:landlord|licensor|owner|he|she|they|it)\s+(?:may\s+)?(?:deem|think)s?\s+fit|as\s+decided\s+by\s+the\s+(?:landlord|licensor|owner)|final\s+and\s+binding/i, c.text)
      if (!q || !/deduct|adjust|withh[oe]ld|charge|repair|damage/i.test(c.text)) return null
      return draft('deposit.discretion', 'amber', 'refund',
        'Deductions at the landlord’s sole discretion',
        'Deductions decided only by the landlord, with no bills or inspection, are the most common cause of deposit disputes. The law expects you to return the property as received, allowing for ordinary wear and tear, and deductions should match actual loss.',
        'Ask for a joint move-out inspection, deductions only against bills or photographs, and an itemised statement with the refund.',
        q, cite(ctx.state, 'tpa-108-repairs', 'ica-74'))
    },
  },
  {
    id: 'deposit.painting',
    topics: ['refund', 'maintenance', 'deposit'],
    test: (c, ctx) => {
      const q = match(/(?:painting|repaint\w*|whitewash\w*|deep[\s-]clean\w*|cleaning\s+charges?)[^.;]{0,140}(?:deduct\w*|charged|borne|payable|recover\w*)|(?:deduct\w*|charge\w*|recover\w*)[^.;]{0,90}(?:painting|repaint\w*|whitewash\w*|cleaning)/i, c.text)
      if (!q) return null
      if (/beyond\s+(?:normal|ordinary|reasonable)\s+wear|actual\s+damage|damage\s+caused\s+by\s+the\s+(?:tenant|licensee)/i.test(c.text)) return null
      return draft('deposit.painting', 'amber', 'refund',
        'Fixed painting or cleaning charge taken from the deposit',
        'Paint fading and routine cleaning are ordinary wear and tear, which the tenant is not bound to make good under the Transfer of Property Act. A flat painting charge, deducted whatever the condition, shifts the landlord’s upkeep onto you.',
        'Limit deductions to damage beyond normal wear and tear, backed by bills.',
        q, cite(ctx.state, 'tpa-108-repairs', 'mta-repairs'))
    },
  },
  {
    id: 'refund.slow',
    topics: ['refund', 'deposit'],
    test: (c, ctx) => {
      const sentence = c.text.split(/(?<=[.;])\s+(?=[A-Z(])/).find((s) => /\b(?:refund(?:ed)?|return(?:ed)?|repa(?:y|id))\b/i.test(s))
      if (!sentence) return null
      if (/(?:new|next|another|incoming)\s+(?:tenant|licensee|occupant)|re-?let|sale\s+of|after\s+the\s+premises\s+(?:is|are)\s+(?:let|rented)/i.test(sentence)) {
        return draft('refund.slow', 'amber', 'refund',
          'Refund waits for a new tenant',
          'Tying your refund to the landlord finding the next tenant makes the timing depend on something you do not control. The Model Tenancy Act benchmark is refund when vacant possession is handed back.',
          'Ask for the refund on the day you hand over keys, or within a fixed short period such as 7 days.',
          match(/(?:new|next|another|incoming)\s+(?:tenant|licensee|occupant)[^.;]{0,40}|re-?let\w*/i, sentence), cite(ctx.state, 'mta-11', 'ica-74'))
      }
      // Only a duration attached to the refund itself counts, not "two months of the rent".
      const verb = sentence.search(/\b(?:refund(?:ed)?|return(?:ed)?|repa(?:y|id))\b/i)
      const d = findDurations(sentence).find((x) => x.days >= 1 && x.days <= 365 && x.index > verb && x.index - verb < 60)
      if (!d) return null
      if (d.days > 30) {
        return draft('refund.slow', 'amber', 'refund',
          `Refund takes ${d.raw}`,
          'A long refund window keeps your money with the landlord after you have left. The Model Tenancy Act benchmark is refund at handover of vacant possession, after lawful deductions.',
          'Ask for refund at handover, or within 7 to 15 days at most.',
          d.raw, cite(ctx.state, 'mta-11'))
      }
      return draft('refund.ok', 'green', 'refund',
        `Deposit refunded within ${d.raw}`,
        'A short, fixed refund window is in line with the Model Tenancy Act benchmark of refund at handover.',
        null, d.raw, cite(ctx.state, 'mta-11'))
    },
  },
  {
    id: 'notice.landlord-none',
    topics: ['notice', 'eviction'],
    test: (c, ctx) => {
      const q = match(new RegExp(String.raw`${L}[^.;]{0,140}(?:terminat\w*|cancel\w*|revok\w*|(?:ask|call\s+upon|direct)\s+the\s+\w+\s+to\s+vacate|determine)[^.;]{0,110}(?:without\s+(?:assigning\s+any\s+reason\s+(?:and\s+)?|any\s+)?(?:prior\s+|advance\s+)?notice|at\s+any\s+time(?!\s+after)|immediately|forthwith|with\s+immediate\s+effect)`, 'i'), c.text)
      if (!q) return null
      if (/(?:breach|default|non[\s-]?payment)[^.;]{0,60}(?:fifteen|15|thirty|30)\s+days/i.test(c.text)) return null
      return draft('notice.landlord-none', 'red', 'notice',
        'Landlord can end the agreement without notice',
        'Without a contract term, a residential monthly tenancy needs fifteen days’ written notice under Section 106, and ending a lease never allows dispossession without due process. A clause letting the landlord end it at any moment leaves you without a home on a day’s warning.',
        'Make notice mutual: the same written notice period (typically one month) for both sides, except for serious breach.',
        q, cite(ctx.state, 'tpa-106', 'tpa-111', ...(delhiActApplies(ctx) ? ['dl-14'] : [])))
    },
  },
  {
    id: 'escalation.discretion',
    topics: ['escalation', 'rent'],
    test: (c, ctx) => {
      const q = match(/(?:revis\w*|increas\w*|enhanc\w*|escalat\w*)[^.;]{0,100}(?:(?:sole|absolute)\s+discretion|as\s+(?:may\s+be\s+)?(?:decided|determined|fixed)\s+by\s+the\s+(?:landlord|licensor|owner)|at\s+any\s+time|from\s+time\s+to\s+time|as\s+per\s+(?:prevailing\s+)?market)/i, c.text)
      if (!q) return null
      return draft('escalation.discretion', 'amber', 'escalation',
        'Rent can be raised at the landlord’s discretion',
        'With no formula or cap, the rent can be raised whenever and by however much the landlord decides. The Model Tenancy Act expects revision as fixed in the agreement or, failing that, three months’ written notice.',
        'Fix the increase in writing: a percentage, how often, and from which date (for example 5% on each renewal).',
        q, cite(ctx.state, 'mta-9', ...(delhiActApplies(ctx) ? ['dl-6a'] : [])))
    },
  },
  {
    id: 'essential.cutoff',
    topics: ['essential', 'penalty', 'rent'],
    test: (c, ctx) => {
      const q = match(/(?:disconnect\w*|cut[\s-]?off|cut\s+the|withh[oe]ld\w*|stop\w*|suspend\w*|discontinu\w*)\s+(?:the\s+)?(?:water|electric\w*|power|gas|lift|essential)[\w\s,/]{0,40}(?:supply|supplies|connection|services?)?/i, c.text)
      if (!q) return null
      if (new RegExp(String.raw`${T}\s+shall\s+not[^.;]{0,40}(?:disconnect|cut|tamper)`, 'i').test(c.text)) return null
      const binding = ctx.state === 'MH' ? ['mh-29'] : delhiActApplies(ctx) ? ['dl-45'] : []
      return draft('essential.cutoff', binding.length ? 'red' : 'amber', 'essential',
        'Landlord may cut water or electricity',
        ctx.state === 'MH'
          ? 'Section 29 of the Maharashtra Rent Control Act forbids a landlord from cutting off or withholding water, electricity, lifts and similar services without just or sufficient cause. Unpaid rent is recovered through the law, not by switching off supply.'
          : binding.length
            ? 'Section 45 of the Delhi Rent Control Act forbids a landlord from cutting off or withholding an essential supply without just and sufficient cause, and the Rent Controller can order it restored.'
            : 'Cutting supplies to pressure a tenant breaches the landlord’s covenant of quiet enjoyment, and a clause authorising it in advance is open to challenge as against public policy.',
        'Delete the clause. Unpaid dues can be adjusted against the deposit or recovered through due process.',
        q, cite(ctx.state, ...binding, 'tpa-108-quiet', 'ica-23'))
    },
  },
  {
    id: 'entry.anytime',
    topics: ['entry'],
    test: (c, ctx) => {
      const q = match(/(?:enter|entry|inspect\w*|visit\w*|access)[^.;]{0,90}(?:at\s+any\s+time|without\s+(?:any\s+)?(?:prior\s+)?(?:notice|intimation|permission)|whenever\s+(?:he|she|they|the\s+(?:landlord|licensor|owner))|at\s+all\s+times)/i, c.text)
      if (q) {
        return draft('entry.anytime', 'amber', 'entry',
          'Landlord may enter at any time without notice',
          'Unannounced entry cuts against the covenant of quiet enjoyment. The Model Tenancy Act benchmark is at least 24 hours’ written or electronic notice, except in emergencies.',
          'Ask for 24 hours’ notice, at reasonable hours, in your presence, with an emergency exception.',
          q, cite(ctx.state, 'mta-entry', 'tpa-108-quiet'))
      }
      const ok = match(/(?:24|twenty[\s-]four)\s+hours['’]?\s+(?:prior\s+|advance\s+|written\s+)*notice|reasonable\s+(?:prior\s+)?notice|prior\s+(?:written\s+)?(?:notice|intimation|appointment)/i, c.text)
      if (ok) {
        return draft('entry.notice', 'green', 'entry', 'Entry only with prior notice',
          'Notice before entry matches the Model Tenancy Act benchmark and protects quiet enjoyment.', null, ok, cite(ctx.state, 'mta-entry'))
      }
      return null
    },
  },
  {
    id: 'maintenance.all-on-tenant',
    topics: ['maintenance'],
    test: (c, ctx) => {
      const q = match(
        new RegExp(
          String.raw`${T}[^.;]{0,90}(?:all|any\s+and\s+all|every)\s+(?:kinds?\s+of\s+)?(?:repairs?|maintenance)|(?:all|any\s+and\s+all)\s+repairs?[^.;]{0,120}${T}|(?:structural|major|capital)\s+repairs?[^.;]{0,90}${T}|${T}[^.;]{0,90}(?:structural|major|capital)\s+repairs?|\bmajor\s+or\s+minor\b[^.;]{0,90}${T}`,
          'i',
        ),
        c.text,
      )
      if (!q) return null
      if (new RegExp(String.raw`(?:structural|major|capital)\s+repairs?[^.;]{0,60}${L}|${L}[^.;]{0,60}(?:structural|major|capital)\s+repairs?`, 'i').test(c.text)) return null
      // "Minor repairs by the tenant" is a fair split, unless the same words hand over everything.
      if (/minor|day[\s-]to[\s-]day|routine/i.test(q) && !/\ball\b|\bmajor\b|structural/i.test(q)) return null
      return draft('maintenance.all-on-tenant', 'amber', 'maintenance',
        'All repairs, including structural ones, fall on you',
        'Structural repairs, whitewashing and major replacements are the owner’s responsibility under the Model Tenancy Act schedule, and under the Transfer of Property Act a tenant may make repairs the lessor fails to make and deduct the cost from rent.',
        'Split it: minor day-to-day repairs to you; structural, plumbing-line, wiring and appliance replacement to the landlord.',
        q, cite(ctx.state, 'tpa-108-repairs', 'mta-repairs'))
    },
  },
  {
    id: 'remedies.waiver',
    topics: ['remedies'],
    test: (c, ctx) => {
      const q = match(/waive[sd]?\s+(?:all\s+|any\s+)?(?:(?:his|her|their|its)\s+)?(?:legal\s+)?(?:rights?|claims?|remed\w*)|(?:shall\s+not|not\s+be\s+entitled\s+to|cannot|will\s+not)\s+(?:approach|file|move|initiate|seek)[^.;]{0,50}(?:court|forum|suit|police|complaint|legal|authority)/i, c.text)
      if (!q) return null
      return draft('remedies.waiver', 'red', 'remedies',
        'You give up the right to go to court',
        'An agreement that absolutely restricts a party from enforcing their rights through legal proceedings is void to that extent under Section 28. The clause will not hold, but its presence signals how disputes will be handled.',
        'Delete the waiver. A neutral clause naming the local courts, or arbitration, is fine.',
        q, cite(ctx.state, 'ica-28', 'ica-23'))
    },
  },
  {
    id: 'eviction.self-help',
    topics: ['eviction', 'holdover', 'penalty'],
    test: (c, ctx) => {
      const q = match(/(?:lock\w*\s+(?:the\s+)?(?:premises|flat|house|room)|change\s+the\s+locks?|remove\s+(?:the\s+)?(?:tenant|licensee|occupant)?['’s]*\s*(?:belongings|articles|goods|furniture|luggage)|throw\s+out|forcibl\w*|use\s+force)[^.;]{0,140}|(?:take|re-?enter\s+and\s+take|resume)\s+(?:back\s+)?(?:physical\s+)?possession[^.;]{0,80}(?:forthwith|immediately|without\s+(?:recourse|reference|any))/i, c.text)
      if (!q) return null
      if (/through\s+(?:due\s+process|the\s+(?:court|competent\s+authority))|in\s+accordance\s+with\s+law/i.test(c.text)) return null
      const local = ctx.state === 'MH' ? ['mh-24'] : delhiActApplies(ctx) ? ['dl-14'] : []
      return draft('eviction.self-help', 'red', 'eviction',
        'Landlord may lock you out or remove your belongings',
        'A landlord recovers possession through the court or the competent authority, not by changing locks or removing belongings. A clause authorising self-help eviction cannot override that, and acting on it can expose the landlord to civil and criminal liability.',
        'Delete the clause. Overstay and unpaid dues have legal remedies; self-help is not one of them.',
        q, cite(ctx.state, 'tpa-111', ...local, 'ica-23'))
    },
  },
  {
    id: 'holdover.multiplier',
    topics: ['holdover', 'penalty'],
    test: (c, ctx) => {
      const m = c.text.match(/(double|twice|two\s+times|2\s*x|triple|thrice|three\s+times|3\s*x|four\s+times|4\s*x|five\s+times|5\s*x)\s+(?:the\s+)?(?:(?:monthly|agreed|last\s+paid|daily)\s+)?(?:rent|licen[cs]e\s+fees?|compensation|amount)/i)
      if (!m) return null
      const word = m[1].toLowerCase().replace(/\s+/g, ' ')
      const times = /double|twice|two|2/.test(word) ? 2 : /triple|thrice|three|3/.test(word) ? 3 : /four|4/.test(word) ? 4 : 5
      const limit = ctx.state === 'MH' ? 2 : 4
      if (times <= limit) {
        return draft('holdover.ok', 'green', 'holdover',
          `Overstay charged at ${times}× the rent`,
          ctx.state === 'MH'
            ? 'Double the licence fee for overstaying is what Section 24 of the Maharashtra Rent Control Act itself provides.'
            : 'This is within the Model Tenancy Act benchmark (twice the rent for two months, four times after).',
          null, m[0], cite(ctx.state, ctx.state === 'MH' ? 'mh-24' : 'mta-holdover'))
      }
      return draft('holdover.steep', 'amber', 'holdover',
        `Overstay charged at ${times}× the rent`,
        ctx.state === 'MH'
          ? 'Section 24 of the Maharashtra Rent Control Act sets damages for an overstaying licensee at double the licence fee. A higher multiple is a penalty, which the Contract Act limits to reasonable compensation.'
          : 'This exceeds even the landlord-friendly Model Tenancy Act benchmark and reads as a penalty, which the Contract Act limits to reasonable compensation.',
        ctx.state === 'MH' ? 'Cap overstay damages at double the licence fee.' : 'Cap overstay charges at twice the rent.',
        m[0], cite(ctx.state, ...(ctx.state === 'MH' ? ['mh-24'] : ['mta-holdover']), 'ica-74'))
    },
  },
  {
    id: 'penalty.late-fee',
    topics: ['penalty', 'rent'],
    test: (c, ctx) => {
      const pct = c.text.match(/(\d+(?:\.\d+)?)\s*(?:%|per\s*cent|percent)\s*(?:interest\s+)?(?:per|a|each|every)\s*(day|week|month|annum|year)/i)
      let annual: number | null = null
      let quote: string | null = null
      if (pct) {
        const v = Number(pct[1])
        const unit = pct[2].toLowerCase()
        annual = unit === 'day' ? v * 365 : unit === 'week' ? v * 52 : unit === 'month' ? v * 12 : v
        quote = pct[0]
      }
      const perDay = c.text.match(/(?:₹|rs[.․]?|inr)\s*[\d,]+(?:\/-)?\s*(?:per|for\s+each|for\s+every|a|each)\s+day/i)
      if (perDay) {
        const amt = findAmounts(perDay[0])[0]?.value ?? 0
        const rent = ctx.facts.monthlyRent
        if (amt >= 500 || (rent && amt * 30 > rent * 0.25)) {
          return draft('penalty.late-fee', 'amber', 'penalty',
            `Late fee of ${formatINR(amt)} a day`,
            'A daily late fee adds up quickly and is a penalty in substance. The Contract Act allows only reasonable compensation for late payment.',
            'Ask for a grace period of 5 to 7 days and simple interest at a modest rate (for example 12% a year) on the late amount.',
            perDay[0], cite(ctx.state, 'ica-74'))
        }
      }
      if (annual !== null && annual > 24) {
        return draft('penalty.late-fee', 'amber', 'penalty',
          `Late interest works out to ${Math.round(annual)}% a year`,
          'Interest at this rate is far above market lending rates and reads as a penalty, which the Contract Act limits to reasonable compensation.',
          'Ask for a grace period and simple interest of around 12% a year on the late amount.',
          quote, cite(ctx.state, 'ica-74'))
      }
      return null
    },
  },
  {
    id: 'lockin.terms',
    topics: ['lockin'],
    test: (c, ctx) => {
      const months = findDurations(c.text).find((d) => d.months >= 1 && d.months <= 60)?.months ?? null
      const tenantOnly = new RegExp(T, 'i').test(c.text) && !new RegExp(L, 'i').test(c.text) && !/either\s+party|both\s+parties|mutual/i.test(c.text)
      const remaining = match(/(?:rent|licen[cs]e\s+fee)\s+for\s+the\s+(?:entire|whole|remaining|balance|unexpired)[^.;]{0,60}/i, c.text)
      if (remaining) {
        return draft('lockin.remaining-rent', 'amber', 'lockin',
          'Leaving early means paying rent for the rest of the lock-in',
          'Paying out the remaining lock-in can far exceed the landlord’s real loss, especially if they re-let quickly. Courts award reasonable compensation, not a stated sum automatically.',
          'Cap the early-exit charge at one or two months’ rent, or the rent until a new tenant moves in, whichever is less.',
          remaining, cite(ctx.state, 'ica-74'))
      }
      if (months && months > 12) {
        return draft('lockin.long', 'amber', 'lockin',
          `Lock-in of ${formatMonths(months)}`,
          'A lock-in beyond a year ties you to the flat through job changes and emergencies; most residential agreements use six months or less.',
          'Ask for a lock-in of six months or less.',
          findDurations(c.text).find((d) => d.months === months)?.raw ?? null, cite(ctx.state, 'ica-74'))
      }
      if (tenantOnly) {
        return draft('lockin.one-sided', 'amber', 'lockin',
          'Lock-in binds only you',
          'The clause stops you from leaving early but places no matching limit on the landlord ending the agreement.',
          'Make the lock-in mutual, so the landlord also cannot end the agreement during it except for breach.',
          match(/lock[\s-]?in[^.;]{0,80}/i, c.text), cite(ctx.state, 'ica-74'))
      }
      return null
    },
  },
  {
    id: 'use.guests',
    topics: ['use'],
    test: (c, ctx) => {
      const q = match(/(?:guests?|visitors?|friends|relatives|family\s+members)[^.;]{0,70}(?:not\s+(?:be\s+)?(?:allowed|permitted)|prohibited|barred|without\s+(?:the\s+)?(?:prior\s+)?(?:written\s+)?(?:consent|permission|approval))/i, c.text)
      if (!q) return null
      if (/stay(?:ing)?\s+(?:for\s+)?(?:more\s+than|beyond|exceeding)|overnight\s+for\s+more|long[\s-]term/i.test(c.text)) return null
      return draft('use.guests', 'amber', 'use',
        'Guests need the landlord’s permission',
        'A blanket ban on visitors reaches into how you live in your own home and cuts against quiet enjoyment. Limits on long stays are reasonable; permission for every visit is not.',
        'Limit it to guests staying longer than, say, 15 consecutive nights.',
        q, cite(ctx.state, 'tpa-108-quiet'))
    },
  },
  {
    id: 'subletting.ban',
    topics: ['subletting'],
    test: (c, ctx) => {
      const q = match(
        /(?:shall\s+not|will\s+not|not\s+(?:be\s+)?(?:allowed|permitted|entitled))[^.;]{0,40}(?:sub[\s-]?let|sub[\s-]?lease|sub[\s-]?licen[cs]e|assign|part\s+with)|sub[\s-]?(?:let|lease|licen[cs])\w*[^.;]{0,60}(?:not\s+(?:be\s+)?(?:allowed|permitted)|prohibited|barred)/i,
        c.text,
      )
      if (!q) return null
      return draft('subletting.ban', 'green', 'subletting', 'No subletting without consent',
        'Barring subletting is standard and lawful; by default the Transfer of Property Act would allow it, so the agreement states the exception clearly.', null, q, cite(ctx.state, 'tpa-108-transfer'))
    },
  },
  {
    id: 'stamp.unstamped',
    topics: ['stamp'],
    test: (c, ctx) => {
      const q = match(/plain\s+paper|(?:not|un)[\s-]?stamped|without\s+(?:any\s+)?stamp/i, c.text)
      if (!q) return null
      return draft('stamp.unstamped', 'red', 'stamp', 'Agreement on plain, unstamped paper',
        'An agreement that should bear stamp duty and does not cannot be admitted in evidence until the deficit duty and penalty are paid. Your main proof of the terms becomes unusable when you most need it.',
        'Execute it on e-stamp paper of the correct value for your state before signing.',
        q, cite(ctx.state, 'stamp-35', ...(ctx.state === 'MH' ? ['mh-stamp'] : ctx.state === 'KA' ? ['ka-stamp'] : [])))
    },
  },
]

// ─────────────────────────── Document rules ───────────────────────────

function firstClause(clauses: Clause[], ...topics: Topic[]): Clause | null {
  for (const t of topics) {
    const c = clauses.find((x) => x.topics[0] === t) ?? clauses.find((x) => x.topics.includes(t))
    if (c) return c
  }
  return null
}

function quoteIn(clause: Clause | null, re: RegExp): string | null {
  return clause ? match(re, clause.text) : null
}

export function documentRules(clauses: Clause[], ctx: RuleContext): Draft[] {
  const { facts, state } = ctx
  const out: Draft[] = []

  // Which law applies.
  if (state === 'DL' && facts.monthlyRent !== null) {
    if (facts.monthlyRent > 3_500) {
      out.push(draft('applicability.delhi', 'info', 'applicability', 'Delhi Rent Control Act does not cover this tenancy',
        `At ${formatINR(facts.monthlyRent)} a month the rent is above the ₹3,500 threshold in Section 3(c), so the Transfer of Property Act, the Contract Act and the agreement itself govern. That makes the written terms matter more, not less.`,
        null, null, cite(state, 'dl-3c', 'tpa-105')))
    } else {
      out.push(draft('applicability.delhi', 'info', 'applicability', 'Delhi Rent Control Act applies',
        `At ${formatINR(facts.monthlyRent)} a month the rent is within the Act, so its limits on rent increases, premiums and eviction apply.`,
        null, null, cite(state, 'dl-3c', 'dl-6a', 'dl-14')))
    }
  }
  if (state === 'KA') {
    out.push(draft('applicability.karnataka', 'info', 'applicability', 'Check whether the Karnataka Rent Act applies',
      'Many present-day Bengaluru tenancies fall outside the Karnataka Rent Act under its Section 2(3) exclusions. Where it does not apply, the Transfer of Property Act and the Contract Act govern the agreement.',
      null, null, cite(state, 'ka-2-3', 'tpa-105')))
  }
  if (state === 'MH' && facts.isLeaveAndLicence) {
    out.push(draft('applicability.mh-licence', 'info', 'applicability', 'This is a leave and licence, not a lease',
      'A licence gives permission to occupy without transferring an interest in the flat. In Maharashtra it must still be registered, and overstay disputes go to the Competent Authority under the Rent Control Act.',
      null, null, cite(state, 'tpa-105', 'mh-55', 'mh-24')))
  }

  // Deposit size.
  if (facts.depositMonths !== null && facts.depositMonths > 0) {
    const c = firstClause(clauses, 'deposit')
    const m = facts.depositMonths
    const q = quoteIn(c, /(?:₹|rs[.․]?|inr|rupees)\s*[\d,]+(?:\/-)?|\d+\s*(?:\(\s*\w+\s*\)\s*)?months?['’]?\s*(?:of\s+)?(?:the\s+)?(?:monthly\s+)?(?:rent|licen[cs]e\s+fee)/i)
    const extra = state === 'KA' ? ['ka-deposit-practice'] : []
    if (m <= 2) {
      out.push({ ...draft('deposit.size', 'green', 'deposit', `Deposit of ${formatMonths(m)}’ rent`,
        'Within the Model Tenancy Act benchmark of two months’ rent for homes.', null, q, cite(state, 'mta-11')), clauseId: c?.id ?? null })
    } else {
      out.push({ ...draft('deposit.size', 'amber', 'deposit', `Deposit of ${formatMonths(m)}’ rent`,
        `${STATES[state].name} has no statutory cap that this knowledge base has verified, so the amount is negotiable rather than unlawful. It is ${m >= 2 ? `${Math.round((m / 2) * 10) / 10}×` : ''} the Model Tenancy Act benchmark of two months.${state === 'KA' ? ' Six to ten months is a Bengaluru custom, not a legal requirement.' : ''}`,
        m >= 6 ? 'Ask to bring the deposit down to two or three months, or to pay part of it as post-dated rent.' : 'Ask to bring the deposit down to two months.',
        q, cite(state, 'mta-11', ...extra)), clauseId: c?.id ?? null })
    }
  }

  // Registration and the 11-month question.
  const regClause = state === 'MH' ? firstClause(clauses, 'registration', 'term') : firstClause(clauses, 'term', 'registration')
  if (state === 'MH') {
    out.push({ ...(facts.mentionsRegistration
      ? draft('registration.mh', 'green', 'registration', 'Registration is provided for',
          'Maharashtra requires every leave and licence or tenancy to be registered, whatever its length. The agreement accounts for it.', null,
          quoteIn(regClause, /regist\w*[^.;]{0,60}/i), cite(state, 'mh-55'))
      : draft('registration.mh', 'red', 'registration', 'No registration, though Maharashtra requires it',
          'Section 55 of the Maharashtra Rent Control Act requires every tenancy and leave and licence to be in writing and registered, even for 11 months. The duty is the landlord’s; if it is not registered, your version of the terms prevails, but an unregistered agreement invites disputes.',
          'Ask the landlord to register it (online e-registration is common in Maharashtra) and share the registered copy.',
          null, cite(state, 'mh-55', 'reg-49'))), clauseId: regClause?.id ?? null })
  } else if (facts.termMonths !== null) {
    if (facts.termMonths > 12 && !facts.mentionsRegistration) {
      out.push({ ...draft('registration.long-term', 'red', 'registration', `${formatMonths(facts.termMonths)} term, but no registration`,
        'A lease for more than one year must be registered. Unregistered, it cannot be relied on as evidence of the lease, and long-term protections such as the lock-in and the rent formula become hard to enforce.',
        'Register the agreement with the sub-registrar, or keep the term to 11 months with a renewal clause.',
        null, cite(state, 'reg-17', 'tpa-107', 'reg-49')), clauseId: regClause?.id ?? null })
    } else if (facts.termMonths <= 12) {
      out.push({ ...draft('registration.short-term', 'green', 'registration', `${formatMonths(facts.termMonths)} term: registration optional`,
        'Leases up to one year are not compulsorily registrable under the Registration Act, which is why 11-month agreements are common. Stamp duty is still payable.',
        null, null, cite(state, 'reg-17', 'stamp-35')), clauseId: regClause?.id ?? null })
    }
  }

  // Notice periods.
  const noticeClause = firstClause(clauses, 'notice')
  const tn = facts.tenantNoticeDays
  const ln = facts.landlordNoticeDays
  if (!noticeClause && tn === null && ln === null) {
    out.push(draft('notice.missing', 'amber', 'notice', 'No notice period stated',
      'Without a notice clause the default is a month-to-month tenancy ending on fifteen days’ written notice under Section 106, which is short for both of you.',
      'Add a mutual written notice period of one month.', null, cite(state, 'tpa-106')))
  } else if (tn !== null && ln !== null) {
    if (tn > ln) {
      out.push({ ...draft('notice.asymmetric', 'amber', 'notice', `You give ${Math.round(tn)} days’ notice; the landlord gives ${Math.round(ln)}`,
        'The landlord can ask you to leave faster than you can leave. Notice periods are usually mutual.',
        `Make both sides give ${Math.round(tn)} days, or both ${Math.round(ln)}.`, null, cite(state, 'tpa-106')), clauseId: noticeClause?.id ?? null })
    } else {
      out.push({ ...draft('notice.mutual', 'green', 'notice', `${Math.round(ln)} days’ notice${tn === ln ? ' for both sides' : ''}`,
        tn === ln ? 'Mutual notice is the fair standard.' : 'The landlord gives you at least as much notice as you give them.',
        null, null, cite(state, 'tpa-106')), clauseId: noticeClause?.id ?? null })
    }
    if (ln < 15) {
      out.push({ ...draft('notice.short', 'amber', 'notice', `Landlord’s notice is only ${Math.round(ln)} days`,
        'Less than the fifteen days the Transfer of Property Act gives by default. Finding a new home in under two weeks is hard.',
        'Ask for at least 30 days.', null, cite(state, 'tpa-106')), clauseId: noticeClause?.id ?? null })
    }
  }

  // Escalation.
  if (facts.escalationPct !== null) {
    const c = firstClause(clauses, 'escalation')
    const every = facts.escalationEveryMonths ?? 12
    const annual = (facts.escalationPct * 12) / every
    const q = quoteIn(c, /\d+(?:\.\d+)?\s*(?:%|per\s*cent|percent)[^.;]{0,60}/i)
    if (delhiActApplies(ctx) && (facts.escalationPct > 10 || every < 36)) {
      out.push({ ...draft('escalation.delhi', 'red', 'escalation', `${facts.escalationPct}% every ${formatMonths(every)} exceeds the Delhi limit`,
        'For a tenancy the Delhi Rent Control Act covers, Section 6A allows an increase of 10% once every three years.',
        'Limit increases to 10% every three years.', q, cite(state, 'dl-6a')), clauseId: c?.id ?? null })
    } else if (facts.escalationPct > 10 || annual > 11) {
      out.push({ ...draft('escalation.high', 'amber', 'escalation', `Rent rises ${facts.escalationPct}% every ${formatMonths(every)}`,
        `That works out to about ${Math.round(annual)}% a year, above the 5 to 10% that renewals typically carry. It is lawful, but it compounds.`,
        'Ask for 5% on each renewal.', q, cite(state, 'mta-9')), clauseId: c?.id ?? null })
    } else {
      out.push({ ...draft('escalation.ok', 'green', 'escalation', `Rent rises ${facts.escalationPct}% every ${formatMonths(every)}`,
        'A fixed, moderate increase written into the agreement is the fair standard.', null, q, cite(state, 'mta-9')), clauseId: c?.id ?? null })
    }
  }

  return out
}
