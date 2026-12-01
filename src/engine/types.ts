/** Jurisdictions the knowledge base covers. IN = central law that applies in every state. */
export type StateCode = 'MH' | 'KA' | 'DL'
export type Jurisdiction = StateCode | 'IN' | 'MODEL'

export const STATES: Record<StateCode, { name: string; cities: string[] }> = {
  MH: { name: 'Maharashtra', cities: ['Mumbai', 'Pune', 'Thane', 'Navi Mumbai', 'Nagpur', 'Nashik'] },
  KA: { name: 'Karnataka', cities: ['Bengaluru', 'Bangalore', 'Mysuru', 'Mysore', 'Mangaluru', 'Hubballi'] },
  DL: { name: 'Delhi', cities: ['New Delhi', 'Delhi'] },
}

/** Clause topics. Every law chunk and every clause is tagged with these. */
export type Topic =
  | 'deposit'
  | 'refund'
  | 'lockin'
  | 'notice'
  | 'escalation'
  | 'term'
  | 'registration'
  | 'stamp'
  | 'maintenance'
  | 'entry'
  | 'essential'
  | 'penalty'
  | 'eviction'
  | 'holdover'
  | 'subletting'
  | 'remedies'
  | 'applicability'
  | 'use'
  | 'rent'

export const TOPIC_LABEL: Record<Topic, string> = {
  deposit: 'Security deposit',
  refund: 'Deposit refund',
  lockin: 'Lock-in',
  notice: 'Notice period',
  escalation: 'Rent increase',
  term: 'Term',
  registration: 'Registration',
  stamp: 'Stamp duty',
  maintenance: 'Repairs and upkeep',
  entry: 'Landlord entry',
  essential: 'Water and power',
  penalty: 'Penalties',
  eviction: 'Eviction',
  holdover: 'Overstay',
  subletting: 'Subletting',
  remedies: 'Legal remedies',
  applicability: 'Which law applies',
  use: 'Permitted use',
  rent: 'Rent and payment',
}

export interface LawChunk {
  id: string
  jurisdiction: Jurisdiction
  act: string
  /** Short act name for citation chips, e.g. "TPA". */
  actShort: string
  section: string | null
  title: string
  /** Plain-language paraphrase. Never presented as the statute's exact words. */
  text: string
  topics: Topic[]
  /** statute = enacted law; model = Model Tenancy Act benchmark; practice = market custom, not law. */
  kind: 'statute' | 'model' | 'practice'
  /** primary = section number and gist checked against the official text; secondary = checked against court rulings or commentary only. */
  verification: 'primary' | 'secondary'
  sourceUrl: string
  /** Set only when a qualified reviewer has checked this entry against the Act (see CONTRIBUTING.md). */
  review?: { by: string; credential: string; date: string }
}

/** red: likely unlawful or unenforceable, fix before signing. amber: one-sided or unusual, negotiate.
 *  green: fair or protective. info: context about which law applies. */
export type Severity = 'red' | 'amber' | 'green' | 'info'

export interface Clause {
  id: string
  index: number
  /** Heading or number as written, e.g. "7." or "Security Deposit". */
  label: string
  text: string
  start: number
  end: number
  topics: Topic[]
}

export interface Facts {
  state: StateCode | null
  stateEvidence: string | null
  monthlyRent: number | null
  deposit: number | null
  depositMonths: number | null
  termMonths: number | null
  lockInMonths: number | null
  tenantNoticeDays: number | null
  landlordNoticeDays: number | null
  escalationPct: number | null
  escalationEveryMonths: number | null
  isLeaveAndLicence: boolean
  mentionsRegistration: boolean
  mentionsStamp: boolean
}

export interface Finding {
  id: string
  ruleId: string
  severity: Severity
  topic: Topic
  title: string
  /** Why it matters, in plain language. */
  detail: string
  /** What to ask for instead. */
  ask: string | null
  clauseId: string | null
  /** Exact words from the clause that triggered the rule, used for highlighting. */
  quote: string | null
  citations: string[]
}

export interface RetrievedChunk {
  chunk: LawChunk
  score: number
  /** Which retrievers found it: used for the provenance chip. */
  via: Array<'bm25' | 'dense' | 'topic'>
}

export interface Report {
  id: string
  createdAt: string
  title: string
  state: StateCode
  stateSource: 'detected' | 'chosen'
  text: string
  facts: Facts
  clauses: Clause[]
  findings: Finding[]
  related: Record<string, RetrievedChunk[]>
  counts: Record<Severity, number>
  verdict: 'negotiate' | 'review' | 'fair'
}
