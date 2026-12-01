import { useSyncExternalStore } from 'react'
import type { Report } from '../engine/types'
import { load, save } from './storage'

/**
 * Reports live in this browser only. The agreement text never leaves the device
 * unless the reader turns on the optional AI assistant with their own key.
 */
const KEY = 'kiraya.reports.v1'
const LIMIT = 10

let reports: Report[] = load<Report[]>(KEY, [])
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function persist() {
  // If the quota is hit, drop the oldest reports until it fits.
  let list = reports
  while (list.length && !save(KEY, list)) list = list.slice(0, -1)
}

export const reportStore = {
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  all: () => reports,
  get: (id: string) => reports.find((r) => r.id === id) ?? null,
  put(r: Report) {
    reports = [r, ...reports.filter((x) => x.id !== r.id)].slice(0, LIMIT)
    persist()
    emit()
  },
  remove(id: string) {
    reports = reports.filter((r) => r.id !== id)
    persist()
    emit()
  },
  clear() {
    reports = []
    persist()
    emit()
  },
}

export const useReports = () => useSyncExternalStore(reportStore.subscribe, reportStore.all, reportStore.all)
export const useReport = (id: string | undefined) => {
  const all = useReports()
  return id ? (all.find((r) => r.id === id) ?? null) : null
}
