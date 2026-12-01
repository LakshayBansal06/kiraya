import { lazy, Suspense, type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import App from './App'
import Home from './pages/Home'

const ReportPage = lazy(() => import('./pages/Report'))
const Library = lazy(() => import('./pages/Library'))
const Benchmark = lazy(() => import('./pages/Benchmark'))
const Method = lazy(() => import('./pages/Method'))
const History = lazy(() => import('./pages/History'))
const NotFound = lazy(() => import('./pages/NotFound'))

function Page({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="container page" aria-busy="true"><p className="muted">Loading…</p></div>}>
      {children}
    </Suspense>
  )
}

/** Every page except Home is split into its own chunk and loaded on first visit. */
export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<App />}>
        <Route index element={<Home />} />
        <Route path="report/:id" element={<Page><ReportPage /></Page>} />
        <Route path="history" element={<Page><History /></Page>} />
        <Route path="law" element={<Page><Library /></Page>} />
        <Route path="benchmark" element={<Page><Benchmark /></Page>} />
        <Route path="method" element={<Page><Method /></Page>} />
        <Route path="*" element={<Page><NotFound /></Page>} />
      </Route>
    </Routes>
  )
}
