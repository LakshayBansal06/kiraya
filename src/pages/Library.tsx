import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { citeLabel, useOpenProvision } from '../lib/contexts'
import { retrieve } from '../engine/retrieve'
import { STATES, type Jurisdiction, type LawChunk, type RetrievedChunk, type StateCode } from '../engine/types'
import { useDenseStatus } from '../lib/dense'
import { KB_SNAPSHOT, STATUTES } from '../kb/statutes'

const JURIS_ORDER: Jurisdiction[] = ['IN', 'MH', 'KA', 'DL', 'MODEL']
const JURIS_NAME: Record<Jurisdiction, string> = { IN: 'Central law', MH: 'Maharashtra', KA: 'Karnataka', DL: 'Delhi', MODEL: 'Model Tenancy Act, 2021' }
const VIA = { bm25: 'keyword', dense: 'meaning', topic: 'topic' } as const

function Row({ c, hit }: { c: LawChunk; hit?: RetrievedChunk }) {
  const open = useOpenProvision()
  return (
    <li>
      <button type="button" className="law-row" onClick={() => open(c.id)}>
        <span className="law-row__cite">{citeLabel(c)}</span>
        <span className="law-row__title">{c.title}</span>
        <span className="law-row__meta">
          {c.kind === 'model' ? 'Benchmark' : c.kind === 'practice' ? 'Practice note' : c.verification === 'primary' ? 'Checked against text' : 'Checked against rulings'}
          {hit && <>, found by {hit.via.map((v) => VIA[v]).join(' and ')}</>}
        </span>
        <Icon name="chevron" size={16} />
      </button>
    </li>
  )
}

export default function Library() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const state = (params.get('state') as StateCode | null) ?? 'MH'
  const [found, setFound] = useState<{ key: string; hits: RetrievedChunk[] } | null>(null)
  const dense = useDenseStatus()

  // Results are keyed by the query they answer, so an empty or changed query never shows stale hits.
  const key = `${state}:${q.trim()}`
  const hits = q.trim() && found?.key === key ? found.hits : null
  useEffect(() => {
    if (!q.trim()) return
    let live = true
    const t = setTimeout(async () => {
      const r = await retrieve(q, { state, k: 6 })
      if (live) setFound({ key: `${state}:${q.trim()}`, hits: r })
    }, 180)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q, state, dense.state])

  const grouped = useMemo(() => JURIS_ORDER.map((j) => ({ j, items: STATUTES.filter((c) => c.jurisdiction === j) })), [])
  const set = (patch: Record<string, string>) => setParams((p) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k) } return n }, { replace: true })

  return (
    <div className="container page">
      <header className="page__head">
        <h1>The law library.</h1>
        <p className="lead">Every provision Kiraya cites, in plain language, with its source. Search it the way the report does.</p>
      </header>

      <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="law-q" className="visually-hidden">Search the law</label>
        <div className="search__box">
          <Icon name="search" />
          <input id="law-q" className="search__input" type="search" placeholder="Can my landlord cut the water supply?" value={q} onChange={(e) => set({ q: e.target.value })} />
        </div>
        <label className="state-select">
          <span className="state-select__label">Property in</span>
          <select value={state} onChange={(e) => set({ state: e.target.value })}>
            {(Object.keys(STATES) as StateCode[]).map((s) => <option key={s} value={s}>{STATES[s].name}</option>)}
          </select>
        </label>
      </form>
      <p className="search__mode">
        {dense.state === 'ready' ? 'Hybrid retrieval: keyword, meaning and topic, fused by rank.' : dense.state === 'loading' ? 'Keyword and topic retrieval; the meaning model is still loading.' : 'Keyword and topic retrieval.'}
      </p>

      {hits ? (
        <section className="law-group" aria-label="Search results">
          <h2 className="law-group__h">{hits.length ? `Most relevant in ${STATES[state].name}` : 'Nothing relevant found'}</h2>
          {hits.length ? <ul className="law-list">{hits.map((h) => <Row key={h.chunk.id} c={h.chunk} hit={h} />)}</ul> : <p className="muted">Try different words, such as “deposit”, “notice” or “eviction”.</p>}
        </section>
      ) : (
        grouped.map((g) => (
          <section key={g.j} className="law-group" aria-labelledby={`g-${g.j}`}>
            <h2 id={`g-${g.j}`} className="law-group__h">{JURIS_NAME[g.j]} <span className="num law-group__n">{g.items.length}</span></h2>
            <ul className="law-list">{g.items.map((c) => <Row key={c.id} c={c} />)}</ul>
          </section>
        ))
      )}
      <p className="page__note">Snapshot {KB_SNAPSHOT}. Paraphrases, not the statutes’ words; open any provision for its source.</p>
    </div>
  )
}
