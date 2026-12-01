import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { citeLabel, ProvisionContext, useOpenProvision } from '../lib/contexts'
import type { LawChunk } from '../engine/types'
import { CHUNK_BY_ID, KB_SNAPSHOT, STATUTES } from '../kb/statutes'
import { REPO } from '../lib/constants'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

const JURIS: Record<LawChunk['jurisdiction'], string> = { IN: 'Central law', MODEL: 'Model Act (benchmark)', MH: 'Maharashtra', KA: 'Karnataka', DL: 'Delhi' }
const KIND: Record<LawChunk['kind'], string> = { statute: 'Statute in force', model: 'Model law, not in force here', practice: 'Market practice, not law' }



export function LawDrawerProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(null)
  const open = useCallback((x: string) => setId(x), [])
  const close = useCallback(() => setId(null), [])
  const chunk = id ? CHUNK_BY_ID[id] : null
  return (
    <ProvisionContext.Provider value={open}>
      {children}
      <Sheet open={!!chunk} onClose={close} title={chunk ? citeLabel(chunk) : ''}>
        {chunk && <Provision chunk={chunk} onOpen={open} />}
      </Sheet>
    </ProvisionContext.Provider>
  )
}

function Provision({ chunk, onOpen }: { chunk: LawChunk; onOpen: (id: string) => void }) {
  const nearby = useMemo(
    () => STATUTES.filter((c) => c.id !== chunk.id && c.topics.some((t) => chunk.topics.includes(t)) && (c.jurisdiction === chunk.jurisdiction || c.jurisdiction === 'IN')).slice(0, 4),
    [chunk],
  )
  return (
    <article className="provision">
      <p className="provision__act">{chunk.act}{chunk.section ? `, section ${chunk.section}` : ''}</p>
      <h3 className="provision__title">{chunk.title}</h3>
      <p className="provision__text">{chunk.text}</p>
      <dl className="provision__meta">
        <div><dt>Applies in</dt><dd>{JURIS[chunk.jurisdiction]}</dd></div>
        <div><dt>Status</dt><dd>{KIND[chunk.kind]}</dd></div>
        <div>
          <dt>Checked against</dt>
          <dd>{chunk.verification === 'primary' ? 'The official text' : 'Court rulings and commentary'}</dd>
        </div>
        <div><dt>Snapshot</dt><dd className="num">{KB_SNAPSHOT}</dd></div>
        <div className="provision__review">
          <dt>Legal review</dt>
          <dd>
            {chunk.review ? (
              <>{chunk.review.by}, {chunk.review.credential}, <span className="num">{chunk.review.date}</span></>
            ) : (
              <>Not yet reviewed by a lawyer. <a href={`${REPO}/issues/new?template=legal-review.yml&title=${encodeURIComponent(`Review: ${chunk.id}`)}`} target="_blank" rel="noreferrer">Review it</a></>
            )}
          </dd>
        </div>
      </dl>
      <p className="provision__note">This is a plain-language paraphrase, not the statute’s exact words. Read the source before relying on it.</p>
      <a className="btn btn--secondary" href={chunk.sourceUrl} target="_blank" rel="noreferrer">
        Read the source <Icon name="external" size={16} />
      </a>
      {nearby.length > 0 && (
        <section className="provision__nearby" aria-label="Related provisions">
          <h4 className="label">Related provisions</h4>
          <ul>
            {nearby.map((c) => (
              <li key={c.id}>
                <button type="button" className="linkish" onClick={() => onOpen(c.id)}>
                  <span className="cite-code">{citeLabel(c)}</span> {c.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}

export function CiteChip({ id }: { id: string }) {
  const open = useOpenProvision()
  const c = CHUNK_BY_ID[id]
  if (!c) return null
  return (
    <button type="button" className={`cite cite--${c.kind}`} onClick={() => open(id)} title={c.title}>
      {citeLabel(c)}
    </button>
  )
}
