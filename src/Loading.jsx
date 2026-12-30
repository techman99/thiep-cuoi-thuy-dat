import { useEffect, useState } from 'react'
import { Lotus } from './Icon.jsx'

export function Loading({ error, label = 'Đang tải thiệp…' }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 45000)
    return () => clearTimeout(timer)
  }, [])

  if (error || slow) {
    return (
      <div className="loading" role="alert">
        <p>{error || 'Thiệp tải quá lâu. Vui lòng kiểm tra kết nối và thử lại.'}</p>
        <button onClick={() => location.reload()}>Thử lại</button>
      </div>
    )
  }
  return (
    <div className="loading" role="status">
      <div className="flourish"><Lotus /></div>
      {label}
    </div>
  )
}

// Keep the real paper in the layout for SVG measurements, but hide the entire
// page and its controls until the first frame is ready.
export function ViewerPage({ viewer, className, children, onClickCapture }) {
  const pending = viewer.printStatus !== 'ready'
  const error = viewer.printStatus === 'error' && 'Không tải được hình trang trí hoặc phông chữ của thiệp. Vui lòng thử lại.'
  return <>
    <div className={className} inert={pending} onClickCapture={onClickCapture}>{children}</div>
    {pending && <Loading error={error} />}
  </>
}
