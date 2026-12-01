import { Suspense, type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import App from './App'
import Home from './pages/Home'
import { split } from './lib/split'

const ReportPage = split('report')
const Library = split('law')
const Benchmark = split('benchmark')
const Method = split('method')
const History = split('history')
const NotFound = split('notFound')

function Page({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="container page skeleton" aria-busy="true" aria-label="Loading">
          <span className="skeleton__bar skeleton__bar--title" />
          <span className="skeleton__bar skeleton__bar--lead" />
          <span className="skeleton__bar" />
          <span className="skeleton__bar" />
          <span className="skeleton__bar skeleton__bar--short" />
        </div>
      }
    >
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
