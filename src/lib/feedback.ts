import type { Finding, Report } from '../engine/types'
import { load, save } from './storage'

/**
 * "Was this flag right?" Votes stay in this browser. A wrong flag can be sent to the
 * project as a pre-filled GitHub issue, so the benchmark grows from real disagreements;
 * the reader sees and edits the issue before anything is posted.
 */
const KEY = 'kiraya.feedback.v1'
type Vote = 'right' | 'wrong'

export const getVote = (reportId: string, findingId: string): Vote | null => load<Record<string, Vote>>(KEY, {})[`${reportId}:${findingId}`] ?? null

export function setVote(reportId: string, findingId: string, vote: Vote | null) {
  const all = load<Record<string, Vote>>(KEY, {})
  const k = `${reportId}:${findingId}`
  if (vote) all[k] = vote
  else delete all[k]
  save(KEY, all)
}

export function issueUrl(repo: string, report: Report, f: Finding): string {
  const clause = report.clauses.find((c) => c.id === f.clauseId)
  const body = [
    `**Flag:** ${f.title} (\`${f.ruleId}\`, ${f.severity})`,
    `**State:** ${report.state}`,
    '',
    '**Clause** (remove any names, addresses or ID numbers before posting):',
    '',
    '> ' + (clause?.text ?? f.quote ?? '').replace(/\n+/g, ' ').slice(0, 900),
    '',
    '**What should the flag have been?**',
    '',
  ].join('\n')
  const params = new URLSearchParams({ title: `Wrong flag: ${f.title}`, body, labels: 'wrong-flag' })
  return `${repo}/issues/new?${params.toString()}`
}
