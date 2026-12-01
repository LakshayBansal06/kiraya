import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { retrieve } from '../engine/retrieve'
import { STATES, type Jurisdiction, type LawChunk, type RetrievedChunk, type StateCode } from '../engine/types'
import { useT } from '../i18n'
import { provisionTitle } from '../i18n/provisions'
import { KB_SNAPSHOT, STATUTES } from '../kb/statutes'
import { citeLabel, useOpenProvision } from '../lib/contexts'
import { useDenseStatus } from '../lib/dense'
import { usePageMeta } from '../lib/meta'

const JURIS_ORDER: Jurisdiction[] = ['IN', 'MH', 'KA', 'DL', 'MODEL']
const JURIS_NAME: Record<Jurisdiction, string> = { IN: 'Central law', MH: 'Maharashtra', KA: 'Karnataka', DL: 'Delhi', MODEL: 'Model Act (benchmark)' }
const VIA = { bm25: 'keyword', dense: 'meaning', topic: 'topic' } as const

function Row({ c, hit }: { c: LawChunk; hit?: RetrievedChunk }) {
  const open = useOpenProvision()
  const { t, lang } = useT()
  const status = c.kind === 'model' ? 'Benchmark only' : c.kind === 'practice' ? 'Practice note' : c.verification === 'primary' ? 'Checked against text' : 'Checked against rulings'
  return (
    <li>
      <button type="button" className="law-row" onClick={() => open(c.id)}>
        <span className="law-row__cite">{citeLabel(c)}</span>
        <span className="law-row__title">{provisionTitle(c, lang)}</span>
        <span className="law-row__meta">
          {t(status)}
          {hit && <>, {t('found by {v}', { v: hit.via.map((v) => t(VIA[v])).join(t(' and ')) })}</>}
        </span>
        <Icon name="chevron" size={16} />
      </button>
    </li>
  )
}

export default function Library() {
  usePageMeta('Law library', 'Every tenancy provision Kiraya cites, for Maharashtra, Karnataka, Delhi and central law, in plain language with a link to the exact section.')
  const { t } = useT()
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
    const timer = setTimeout(async () => {
      const r = await retrieve(q, { state, k: 6 })
      if (live) setFound({ key: `${state}:${q.trim()}`, hits: r })
    }, 180)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [q, state, dense.state])

  const grouped = useMemo(() => JURIS_ORDER.map((j) => ({ j, items: STATUTES.filter((c) => c.jurisdiction === j) })), [])
  const set = (patch: Record<string, string>) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p)
        for (const [k, v] of Object.entries(patch)) {
          if (v) n.set(k, v)
          else n.delete(k)
        }
        return n
      },
      { replace: true },
    )

  return (
    <div className="container page">
      <header className="page__head">
        <h1>{t('The law library.')}</h1>
        <p className="lead">{t('Every provision Kiraya cites, in plain language, with its source. Search it the way the report does.')}</p>
      </header>

      <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="law-q" className="visually-hidden">
          {t('Search the law')}
        </label>
        <div className="search__box">
          <Icon name="search" />
          <input id="law-q" className="search__input" type="search" placeholder={t('Can my landlord cut the water supply?')} value={q} onChange={(e) => set({ q: e.target.value })} />
        </div>
        <label className="state-select">
          <span className="state-select__label">{t('Property in')}</span>
          <select value={state} onChange={(e) => set({ state: e.target.value })}>
            {(Object.keys(STATES) as StateCode[]).map((s) => (
              <option key={s} value={s}>
                {t(STATES[s].name)}
              </option>
            ))}
          </select>
        </label>
      </form>
      <p className="search__mode">
        {t(dense.state === 'ready' ? 'Hybrid retrieval: keyword, meaning and topic, fused by rank.' : dense.state === 'loading' ? 'Keyword and topic retrieval; the meaning model is still loading.' : 'Keyword and topic retrieval.')}
      </p>

      {hits ? (
        <section className="law-group" aria-label={t('Search results')}>
          <h2 className="law-group__h">{hits.length ? t('Most relevant in {s}', { s: t(STATES[state].name) }) : t('Nothing relevant found')}</h2>
          {hits.length ? (
            <ul className="law-list">
              {hits.map((h) => (
                <Row key={h.chunk.id} c={h.chunk} hit={h} />
              ))}
            </ul>
          ) : (
            <p className="muted">{t('Try different words, such as “deposit”, “notice” or “eviction”.')}</p>
          )}
        </section>
      ) : (
        grouped.map((g) => (
          <section key={g.j} className="law-group" aria-labelledby={`g-${g.j}`}>
            <h2 id={`g-${g.j}`} className="law-group__h">
              {t(JURIS_NAME[g.j])} <span className="num law-group__n">{g.items.length}</span>
            </h2>
            <ul className="law-list">
              {g.items.map((c) => (
                <Row key={c.id} c={c} />
              ))}
            </ul>
          </section>
        ))
      )}
      <p className="page__note">{t('Snapshot {d}. Paraphrases, not the statutes’ words; open any provision for its source.', { d: KB_SNAPSHOT })}</p>
    </div>
  )
}
