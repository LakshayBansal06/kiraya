import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="container empty-state">
      <h1>No such page.</h1>
      <p className="lead">The link may be old, or the address mistyped.</p>
      <Link className="btn btn--primary" to="/">Check an agreement</Link>
    </div>
  )
}
