import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { printDetails } from '../shared/content.js'
import { loadInvitation } from './api.js'
import { Guest } from './Guest.jsx'
import './paper.css'
import './guest.css'

const isAdmin = /\/admin(?:\/index\.html|\/)?$/.test(location.pathname)
const Admin = lazy(() => import('./Admin.jsx'))

function App() {
  const [invitation, setInvitation] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let revision = 0
    async function refresh() {
      const current = ++revision
      try {
        const result = await loadInvitation()
        if (current !== revision) return
        setInvitation(result)
        setError('')
      } catch (err) {
        if (current === revision) setError(err.message)
      }
    }
    refresh()
    if (!isAdmin) {
      window.addEventListener('focus', refresh)
      return () => window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    if (!invitation) return
    const { couple, ceremony } = printDetails(invitation.data)
    document.title = isAdmin ? 'Quản lý thiệp cưới' : `${couple} · ${ceremony.title}`
  }, [invitation])

  if (!invitation && error) {
    return (
      <div className="loading" role="alert">
        <p>{error}</p>
        <button onClick={() => location.reload()}>Thử lại</button>
      </div>
    )
  }
  const loading = <div className="loading" role="status">Đang mở thiệp…</div>
  if (!invitation) return loading
  return isAdmin
    ? <Suspense fallback={loading}><Admin initial={invitation} /></Suspense>
    : <Guest data={invitation.data} />
}

createRoot(document.getElementById('root')).render(<App />)
