import type { Topic } from './types'

/**
 * Topic classifier: weighted phrase patterns, tuned on the dev split of the benchmark
 * and measured on the held-out test split (see eval/). Deterministic and explainable:
 * every topic a clause gets can be traced to the phrases that fired.
 */
const PATTERNS: Record<Topic, Array<[RegExp, number]>> = {
  deposit: [
    [/security\s+deposit|refundable\s+deposit|interest[\s-]free\s+(?:security\s+)?deposit/i, 3],
    [/\bdeposit\b/i, 1.5],
    [/advance\s+(?:amount|rent)|caution\s+money|premium|pagdi/i, 1.5],
    [/\bas\s+(?:interest[\s-]free\s+)?security\b|security\s+(?:amount|money)|non[\s-]?refundable/i, 3],
  ],
  refund: [
    [/\brefund(?:ed|s)?\b|return(?:ed)?\s+(?:the\s+)?(?:said\s+)?(?:security\s+)?deposit|\brepa(?:y|id)\b/i, 3],
    [/deduct(?:ed|ion|ions)?|adjust(?:ed)?\s+against|recover(?:ed)?\s+from\s+the\s+deposit/i, 1.5],
    [/at\s+the\s+time\s+of\s+(?:vacating|handing\s+over)|upon\s+vacating/i, 1],
    [/painting|whitewash|deep\s+clean|cleaning\s+charges/i, 1.5],
    [/deposit[^.;]{0,40}\b(?:refunded|returned|repaid)\b|(?:deduct|recover)\w*[^.;]{0,60}\bdeposit\b|\b(?:refund|return|repay)\w*\s+(?:the\s+)?(?:said\s+)?(?:security|deposit|advance)/i, 3],
  ],
  lockin: [
    [/lock[\s-]?in/i, 4],
    [/shall\s+not\s+(?:be\s+entitled\s+to\s+)?(?:terminate|vacate)\s+(?:this\s+agreement\s+)?(?:before|during|within)/i, 2.5],
    [/minimum\s+(?:period|stay|tenure)/i, 2],
  ],
  notice: [
    [/notice\s+(?:period|in\s+writing)|written\s+notice|(?:days?|months?)['’]?\s+(?:prior\s+|advance\s+)?notice|notice\s+of\s+(?:\d+|\w+)\s+(?:days?|months?)/i, 3],
    [/terminat(?:e|ion)|vacate|determine\s+(?:this|the)\s+(?:agreement|tenancy|licence)/i, 1.5],
    [/without\s+(?:any\s+)?(?:prior\s+)?notice|at\s+any\s+time/i, 1],
    [/revok\w*|cancel\w*\s+(?:this|the)\s+(?:agreement|licen[cs]e|tenancy)/i, 2.5],
    [/\bnotices?\b/i, 1.5],
  ],
  escalation: [
    [/escalat(?:e|ion)|enhance(?:d|ment)?\s+(?:the\s+)?(?:rent|licence\s+fee)|increase(?:d)?\s+(?:in\s+)?(?:the\s+)?(?:rent|licence\s+fee|monthly)|revis(?:e|ion)\s+(?:of\s+)?(?:the\s+)?(?:rent|licence\s+fee)/i, 4],
    [/(?:rent|licen[cs]e\s+fee)[^.;]{0,50}\b(?:increased|enhanced|revised|escalated|raised)\b/i, 4],
    [/hike|increment/i, 2],
    [/(?:\d+|ten|five|seven)\s*(?:%|per\s*cent|percent)/i, 1.2],
  ],
  term: [
    [/(?:period|term|duration)\s+of\s+(?:this\s+)?(?:agreement|tenancy|licence|lease)|for\s+a\s+(?:period|term)\s+of/i, 3],
    [/commenc(?:e|ing|ement)|(?:from|w\.?e\.?f\.?)\s+\d{1,2}/i, 1.5],
    [/renew(?:al|ed|able)?|extend(?:ed)?|extension/i, 1.5],
  ],
  registration: [
    [/regist(?:er|ered|ration)|sub[\s-]?registrar/i, 4],
    [/rent\s+authority|police\s+verification/i, 1.5],
  ],
  stamp: [
    [/stamp\s+(?:duty|paper)|e[\s-]?stamp|non[\s-]judicial|un[\s-]?stamped|plain\s+paper|\bstamped\b/i, 4],
  ],
  maintenance: [
    [/repairs?|maintenance|maintain|upkeep|wear\s+and\s+tear|structural/i, 3],
    [/plumbing|electrical\s+(?:fittings|repairs)|seepage|leakage|fixtures|fittings|appliances/i, 1.5],
    [/society\s+(?:charges|maintenance)|common\s+area/i, 1],
  ],
  entry: [
    [/(?:enter|entry|access|inspect(?:ion)?|visit)\b[^.]{0,60}\b(?:premises|flat|house|property|apartment)/i, 3.5],
    [/(?:premises|flat|house|property)[^.]{0,40}\b(?:inspect|visit|enter|entry)/i, 2],
    [/at\s+all\s+reasonable\s+times|at\s+any\s+time\s+(?:of\s+the\s+day|without)/i, 1.5],
    [/duplicate\s+key|spare\s+key/i, 2],
  ],
  essential: [
    [/(?:disconnect|cut[\s-]?off|withhold|suspend|stop)\w*\s+(?:the\s+)?(?:water|electric(?:ity)?|power|gas|lift|supply|supplies)/i, 4],
    [/(?:water|electric(?:ity)?|power|lift)\s+(?:supply|connection)[^.]{0,60}(?:disconnect|cut|discontinu|stop)/i, 3],
    [/essential\s+(?:supply|supplies|service|services)/i, 3],
  ],
  penalty: [
    [/penalt(?:y|ies)|fine\s+of|liquidated\s+damages/i, 3],
    [/late\s+(?:fee|payment|charges)|interest\s+(?:@|at\s+the\s+rate)/i, 2.5],
    [/forfeit/i, 3],
    [/forfeit\w*[^.;]{0,60}deposit|deposit[^.;]{0,60}forfeit/i, 2],
    [/delay(?:ed)?\s+(?:in\s+)?payment|delay\s+in\s+(?:paying|payment)|interest\s+(?:at|@)\s*\d|late\s+payment/i, 3],
  ],
  eviction: [
    [/evict(?:ed|ion)?|dispossess|remove\s+(?:the\s+)?(?:tenant|licensee|belongings)|lock\s+(?:the\s+)?(?:premises|flat|house|room|door)|change\s+the\s+locks?/i, 4],
    [/(?:take|re-?enter\s+and\s+take|resume|recover\w*)\s+(?:back\s+)?(?:vacant\s+|physical\s+)?possession/i, 3],
    [/without\s+(?:recourse\s+to|any)\s+(?:court|legal\s+process)/i, 2],
  ],
  holdover: [
    [/(?:fail|fails|failure|neglect)\w*\s+to\s+(?:vacate|hand\s+over|deliver)/i, 3.5],
    [/(?:overstay|over[\s-]?stay|holding\s+over|beyond\s+the\s+(?:expiry|term))/i, 3],
    [/double\s+(?:the\s+)?(?:rent|licence\s+fee)|twice\s+the\s+(?:rent|licence\s+fee)|(?:three|four)\s+times\s+the/i, 2],
  ],
  subletting: [
    [/sub[\s-]?let|sub[\s-]?lease|sub[\s-]?licen[cs]e|part\s+with\s+(?:the\s+)?possession|\bassign(?:s|ed|ment)?\b/i, 4],
    [/paying\s+guest|third\s+part(?:y|ies)\s+(?:to\s+)?(?:occupy|reside)/i, 2],
  ],
  remedies: [
    [/waive[sd]?\s+(?:all\s+|any\s+|his\s+|her\s+|their\s+)?(?:rights?|claims?|remed)/i, 4],
    [/(?:shall\s+not|not\s+entitled\s+to)\s+(?:approach|file|move|initiate)\b[^.]{0,40}\b(?:court|forum|suit|police|complaint|legal)/i, 4],
    [/jurisdiction|arbitrat(?:ion|or)|courts?\s+(?:at|of|in)\s+[A-Z]/i, 2],
    [/final\s+and\s+binding|shall\s+not\s+be\s+(?:questioned|challenged)/i, 2],
  ],
  applicability: [
    [/rent\s+control\s+act|governed\s+by|transfer\s+of\s+property\s+act/i, 3],
    [/leave\s+and\s+licen[cs]e|licen[cs]or|licen[cs]ee/i, 0.8],
  ],
  use: [
    [/(?:residential|commercial)\s+(?:purpose|use)|used?\s+(?:only|solely)\s+(?:for|as)|bachelors?|family/i, 3],
    [/pets?|non[\s-]?veg|guests?|visitors?|relatives|friends|stay\s+overnight|parties|smoking|alcohol/i, 2.5],
    [/illegal|immoral|nuisance|unlawful\s+(?:purpose|activit)/i, 1.5],
  ],
  rent: [
    [/(?:monthly\s+)?(?:rent|licence\s+fee|license\s+fee)\s+(?:of|is|shall\s+be|amounting|@)/i, 2],
    [/(?:on\s+or\s+before|by\s+the|before\s+the)\s+\w+\s+(?:day\s+)?(?:of\s+)?(?:each|every)\s+(?:english\s+calendar\s+)?month/i, 2],
    [/payable\s+(?:monthly|in\s+advance)|per\s+month|p\.?m\.?\b/i, 1],
    [/(?:electricity|water|gas|maintenance)\s+(?:and\s+\w+\s+)?charges|as\s+per\s+actual/i, 1.5],
  ],
}

export function topicScores(text: string): Array<{ topic: Topic; score: number }> {
  const out: Array<{ topic: Topic; score: number }> = []
  for (const [topic, patterns] of Object.entries(PATTERNS) as Array<[Topic, Array<[RegExp, number]>]>) {
    let score = 0
    for (const [re, w] of patterns) if (re.test(text)) score += w
    if (score > 0) out.push({ topic, score })
  }
  return out.sort((a, b) => b.score - a.score)
}

/** Topics strong enough to label a clause, best first. */
export function classifyTopics(text: string): Topic[] {
  const scores = topicScores(text)
  if (!scores.length) return []
  const top = scores[0].score
  return scores.filter((s) => s.score >= 2.5 || (s.score >= top * 0.6 && s.score >= 1.5)).map((s) => s.topic)
}

export function primaryTopic(text: string): Topic | null {
  return topicScores(text)[0]?.topic ?? null
}
