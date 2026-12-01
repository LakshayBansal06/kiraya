import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnalyzeDialog, DropOverlay } from './components/AnalyzeDialog'
import { CommandPalette } from './components/CommandPalette'
import { openPalette } from './lib/contexts'
import { Icon } from './components/Icon'
import { LawDrawerProvider } from './components/LawDrawer'
import { SettingsPanel } from './components/SettingsPanel'
import { Seal } from './components/StampPaper'
import { ToastProvider } from './components/Toast'
import { AnalyzerProvider } from './lib/analyzer'
import { REPO } from './lib/constants'
import { disableDense, enableDense } from './lib/dense'
import { useSettings } from './lib/contexts'

const NAV = [
  { to: '/', label: 'Check', end: true },
  { to: '/law', label: 'Law library' },
  { to: '/benchmark', label: 'Benchmark' },
  { to: '/method', label: 'How it works' },
  { to: '/history', label: 'Reports' },
]

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

function ThemeToggle() {
  const { settings, update } = useSettings()
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  return (
    <button type="button" className="icon-btn" onClick={() => update({ theme: dark ? 'light' : 'dark' })} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  )
}

export default function App() {
  const { settings } = useSettings()
  const location = useLocation()
  const [settingsOpen, setSettingsOpen] = useState(false)
  // The mobile menu belongs to the page it was opened on; navigating closes it.
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const menuOpen = menuFor === location.pathname
  const setMenuOpen = (fn: (open: boolean) => boolean) => setMenuFor(fn(menuOpen) ? location.pathname : null)
  const [scrolled, setScrolled] = useState(false)
  const main = useRef<HTMLElement>(null)

  // Semantic retrieval loads in the background once the page is idle.
  useEffect(() => {
    if (!settings.semantic) {
      disableDense()
      return
    }
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback
    const start = () => void enableDense()
    if (idle) idle(start)
    else setTimeout(start, 1200)
  }, [settings.semantic])

  useEffect(() => {
    const open = () => setSettingsOpen(true)
    const onScroll = () => setScrolled(window.scrollY > 8)
    window.addEventListener('kiraya:open-settings', open)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('kiraya:open-settings', open)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0 })
    main.current?.focus({ preventScroll: true })
  }, [location.pathname])

  return (
    <MotionConfig reducedMotion={settings.motion === 'reduce' ? 'always' : 'user'}>
      <ToastProvider>
        <AnalyzerProvider>
          <LawDrawerProvider>
            <a className="skip" href="#main">Skip to content</a>
            <header className={`masthead ${scrolled ? 'is-scrolled' : ''}`}>
              <div className="container masthead__row">
                <Link to="/" className="wordmark">
                  <Seal size={30} />
                  <span>Kiraya</span>
                </Link>
                <nav className={`nav ${menuOpen ? 'is-open' : ''}`} aria-label="Main">
                  {NAV.map((n) => (
                    <NavLink key={n.to} to={n.to} end={n.end} className="nav__link">
                      {n.label}
                    </NavLink>
                  ))}
                </nav>
                <div className="masthead__tools">
                  <button type="button" className="search-trigger" onClick={openPalette}>
                    <Icon name="search" size={16} />
                    <span className="search-trigger__text">Search</span>
                    <kbd className="kbd">{isMac ? '⌘' : 'Ctrl'} K</kbd>
                  </button>
                  <ThemeToggle />
                  <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Settings">
                    <Icon name="settings" />
                  </button>
                  <a className="icon-btn hide-sm" href={REPO} target="_blank" rel="noreferrer" aria-label="Source code on GitHub">
                    <Icon name="github" />
                  </a>
                  <button type="button" className="icon-btn nav-toggle" aria-expanded={menuOpen} aria-label="Menu" onClick={() => setMenuOpen((o) => !o)}>
                    <Icon name={menuOpen ? 'close' : 'menu'} />
                  </button>
                </div>
              </div>
            </header>

            <main id="main" ref={main} tabIndex={-1}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Outlet />
                </motion.div>
              </AnimatePresence>
            </main>

            <footer className="colophon">
              <div className="container">
                <div className="colophon__top">
                  <div className="colophon__brand">
                    <p className="colophon__mark">Kiraya</p>
                    <p className="colophon__note">
                      Rent agreements read against the law of Maharashtra, Karnataka and Delhi. Free, open source, and private by design: nothing you check leaves your browser.
                    </p>
                  </div>
                  <nav className="colophon__col" aria-label="Product">
                    <p className="colophon__h">Product</p>
                    <Link to="/">Check an agreement</Link>
                    <Link to="/law">Law library</Link>
                    <Link to="/history">Your reports</Link>
                  </nav>
                  <nav className="colophon__col" aria-label="Project">
                    <p className="colophon__h">Project</p>
                    <Link to="/method">How it works</Link>
                    <Link to="/benchmark">Benchmark</Link>
                    <a href={REPO} target="_blank" rel="noreferrer">Source on GitHub</a>
                  </nav>
                  <nav className="colophon__col" aria-label="Help">
                    <p className="colophon__h">Help</p>
                    <a href={`${REPO}/issues/new`} target="_blank" rel="noreferrer">Report a problem</a>
                    <button type="button" className="linkish" onClick={() => setSettingsOpen(true)}>Settings</button>
                  </nav>
                </div>
                <div className="colophon__bottom">
                  <p>Legal information, not legal advice. For a disputed or high-value tenancy, speak to a lawyer.</p>
                  <p>Built by Lakshay Bansal. MIT licence.</p>
                </div>
              </div>
            </footer>

            <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} />
            <AnalyzeDialog />
            <DropOverlay />
            <CommandPalette />
          </LawDrawerProvider>
        </AnalyzerProvider>
      </ToastProvider>
    </MotionConfig>
  )
}
