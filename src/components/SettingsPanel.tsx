import { useState } from 'react'
import { STATES, type StateCode } from '../engine/types'
import { useT } from '../i18n'
import { useSettings, type Settings } from '../lib/contexts'
import { useDenseStatus } from '../lib/dense'
import { reportStore, useReports } from '../lib/reports'
import { Segmented, Toggle } from './Segmented'
import { Sheet } from './Sheet'

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, update, reset } = useSettings()
  const { t } = useT()
  const dense = useDenseStatus()
  const reports = useReports()
  const [confirmClear, setConfirmClear] = useState(false)

  const denseNote =
    dense.state === 'ready'
      ? t('Loaded. Retrieval is hybrid: keywords, meaning and topic.')
      : dense.state === 'loading'
        ? t('Loading the model, {p}%.', { p: Math.round(dense.progress * 100) })
        : dense.state === 'error'
          ? t('The model could not load here; keyword and topic retrieval still work.')
          : t('Off. Retrieval uses keywords and topic only.')

  return (
    <Sheet open={open} onClose={onClose} title={t('Settings')}>
      <div className="settings">
        <section className="settings__group" aria-label={t('Language')}>
          <Segmented<Settings['lang']>
            label={t('Language')}
            value={settings.lang}
            onChange={(lang) => update({ lang })}
            options={[
              { value: 'en', label: 'English' },
              { value: 'hi', label: 'हिंदी' },
            ]}
          />
        </section>

        <section className="settings__group" aria-label={t('Theme')}>
          <Segmented<Settings['theme']>
            label={t('Theme')}
            value={settings.theme}
            onChange={(theme) => update({ theme })}
            options={[
              { value: 'system', label: t('System') },
              { value: 'light', label: t('Light') },
              { value: 'dark', label: t('Dark') },
            ]}
          />
          <Segmented<Settings['text']>
            label={t('Text size')}
            value={settings.text}
            onChange={(text) => update({ text })}
            options={[
              { value: 's', label: t('Small') },
              { value: 'm', label: t('Default') },
              { value: 'l', label: t('Large') },
            ]}
          />
          <Segmented<Settings['motion']>
            label={t('Motion')}
            value={settings.motion}
            onChange={(motion) => update({ motion })}
            options={[
              { value: 'system', label: t('Follow system') },
              { value: 'reduce', label: t('Reduce') },
            ]}
          />
        </section>

        <section className="settings__group" aria-label={t('State for new agreements')}>
          <Segmented<Settings['defaultState']>
            label={t('State for new agreements')}
            value={settings.defaultState}
            onChange={(defaultState) => update({ defaultState })}
            options={[{ value: 'auto', label: t('Detect') }, ...(Object.keys(STATES) as StateCode[]).map((s) => ({ value: s, label: t(STATES[s].name) }))]}
          />
          <Toggle label={t('Show fair terms too')} hint={t('Green and context notes alongside the red and amber flags.')} checked={settings.showFair} onChange={(showFair) => update({ showFair })} />
          <Toggle
            label={t('Semantic retrieval')}
            hint={`${t('Downloads a 23 MB embedding model once and runs it on this device.')} ${denseNote}`}
            checked={settings.semantic}
            onChange={(semantic) => update({ semantic })}
          />
        </section>

        <section className="settings__group" aria-label={t('Saved reports')}>
          <h3 className="settings__h">{t('Saved reports')}</h3>
          <p className="settings__p">{reports.length ? t('{n} reports saved in this browser.', { n: reports.length }) : t('No reports saved in this browser.')}</p>
          <div className="settings__actions">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  onClick={() => {
                    reportStore.clear()
                    setConfirmClear(false)
                  }}
                >
                  {t('Delete all reports')}
                </button>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setConfirmClear(false)}>
                  {t('Keep them')}
                </button>
              </>
            ) : (
              <button type="button" className="btn btn--secondary btn--sm" disabled={!reports.length} onClick={() => setConfirmClear(true)}>
                {t('Delete saved reports')}
              </button>
            )}
            <button type="button" className="btn btn--secondary btn--sm" onClick={reset}>
              {t('Restore default settings')}
            </button>
          </div>
        </section>
      </div>
    </Sheet>
  )
}
