import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './styles/app.css'
import { SettingsProvider } from './lib/settings'
import { preloadRoute } from './lib/split'
import AppRoutes from './routes'

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '')

// Links from the first version used hash routes (/#/report/abc). Keep them working.
if (location.hash.startsWith('#/')) {
  history.replaceState(null, '', `${BASE}/${location.hash.slice(2)}`)
}

// GitHub Pages serves 404.html for unknown paths; it stores the path so the app can open it.
const redirect = sessionStorage.getItem('kiraya.redirect')
if (redirect) {
  sessionStorage.removeItem('kiraya.redirect')
  if (redirect !== location.pathname + location.search) history.replaceState(null, '', redirect)
}

const path = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname

// The page is pre-rendered; load its code first so React replaces it with the same page, not a skeleton.
void preloadRoute(path).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <SettingsProvider>
        <BrowserRouter basename={BASE || '/'}>
          <AppRoutes />
        </BrowserRouter>
      </SettingsProvider>
    </StrictMode>,
  )
})

// Installable and usable offline once visited. Production only: a worker would cache dev modules.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).catch(() => undefined)
  })
}
