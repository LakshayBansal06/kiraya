import { useState } from 'react'
import { STATES, type StateCode } from '../engine/types'
import { useDenseStatus } from '../lib/dense'
import { reportStore, useReports } from '../lib/reports'
import { useSettings, type Settings } from '../lib/contexts'
import { Segmented, Toggle } from './Segmented'
import { Sheet } from './Sheet'

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, update, reset } = useSettings()
  const dense = useDenseStatus()
  const reports = useReports()
  const [confirmClear, setConfirmClear] = useState(false)

  const denseNote =
    dense.state === 'ready' ? 'Loaded. Retrieval is hybrid: keywords, meaning and topic.'
      : dense.state === 'loading' ? `Loading the model, ${Math.round(dense.progress * 100)}%.`
        : dense.state === 'error' ? 'The model could not load here; keyword and topic retrieval still work.'
          : 'Off. Retrieval uses keywords and topic only.'

  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <div className="settings">
        <section className="settings__group" aria-label="Appearance">
          <Segmented<Settings['theme']> label="Theme" value={settings.theme} onChange={(theme) => update({ theme })}
            options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          <Segmented<Settings['text']> label="Text size" value={settings.text} onChange={(text) => update({ text })}
            options={[{ value: 's', label: 'Small' }, { value: 'm', label: 'Default' }, { value: 'l', label: 'Large' }]} />
          <Segmented<Settings['motion']> label="Motion" value={settings.motion} onChange={(motion) => update({ motion })}
            options={[{ value: 'system', label: 'Follow system' }, { value: 'reduce', label: 'Reduce' }]} />
        </section>

        <section className="settings__group" aria-label="Analysis">
          <Segmented<Settings['defaultState']> label="State for new agreements" value={settings.defaultState} onChange={(defaultState) => update({ defaultState })}
            options={[{ value: 'auto', label: 'Detect' }, ...(Object.keys(STATES) as StateCode[]).map((s) => ({ value: s, label: STATES[s].name }))]} />
          <Toggle label="Show fair terms too" hint="Green and context notes alongside the red and amber flags." checked={settings.showFair} onChange={(showFair) => update({ showFair })} />
          <Toggle label="Semantic retrieval" hint={`Downloads a 23 MB embedding model once and runs it on this device. ${denseNote}`} checked={settings.semantic} onChange={(semantic) => update({ semantic })} />
        </section>


        <section className="settings__group" aria-label="Data">
          <h3 className="settings__h">Saved reports</h3>
          <p className="settings__p">{reports.length ? `${reports.length} report${reports.length === 1 ? '' : 's'} saved in this browser.` : 'No reports saved in this browser.'}</p>
          <div className="settings__actions">
            {confirmClear ? (
              <>
                <button type="button" className="btn btn--danger btn--sm" onClick={() => { reportStore.clear(); setConfirmClear(false) }}>Delete all reports</button>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setConfirmClear(false)}>Keep them</button>
              </>
            ) : (
              <button type="button" className="btn btn--secondary btn--sm" disabled={!reports.length} onClick={() => setConfirmClear(true)}>Delete saved reports</button>
            )}
            <button type="button" className="btn btn--secondary btn--sm" onClick={reset}>Restore default settings</button>
          </div>
        </section>
      </div>
    </Sheet>
  )
}
