import { CHUNK_BY_ID } from '../kb/statutes'

/**
 * Split model text into plain runs and citation ids such as [tpa-106].
 * Ids that are not in the knowledge base are left as plain text, so the model
 * cannot invent a provision that renders as a real citation.
 */
export function parseCitations(text: string): Array<{ text: string } | { cite: string }> {
  const out: Array<{ text: string } | { cite: string }> = []
  let last = 0
  for (const m of text.matchAll(/\[([a-z]{2,5}-[a-z0-9-]+)\]/g)) {
    const at = m.index ?? 0
    if (!CHUNK_BY_ID[m[1]]) continue
    if (at > last) out.push({ text: text.slice(last, at) })
    out.push({ cite: m[1] })
    last = at + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}
