import { useEffect, useMemo, useRef, useState } from 'react'
import { printDetails } from '../shared/content.js'
import { base } from './api.js'
import { ViewerPage } from './Loading.jsx'
import { Stage, ViewButtons, Zoom } from './Stage.jsx'
import { useViewer } from './useViewer.js'
import Icon from './Icon.jsx'

const actions = {
  closed: ['Mở thiệp', 'envelope'],
  opening: ['Mở ngay', 'skip'],
  paused: ['Tiếp tục', 'play'],
  open: ['Mở lại thiệp', 'replay'],
  centering: ['Căn giữa…', 'reset'],
  closing: ['Đang gấp…', 'envelope'],
  return: ['Xem thiệp 3D', 'eye'],
}

function OpenGuide() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 3000)
    return () => clearTimeout(timer)
  }, [])
  return visible && <span className="open-guide" role="status">Nhấn để mở thiệp</span>
}

export function OpenButton({ viewer }) {
  const { phase, model, printStatus } = viewer
  const action = viewer.camera?.centering ? 'centering' : !model && phase !== 'closed' ? 'return' : phase
  const [label, icon] = actions[action]
  const waiting = model && action === 'closed' && printStatus === 'ready'
  const busy = action === 'closing' || action === 'centering'
  return (
    <button id="replay" aria-label={label} disabled={busy} onClick={viewer.openInvitation}>
      <Icon name={icon} /><span className="action-label">{label}</span>
      {waiting && <OpenGuide />}
    </button>
  )
}

function Share() {
  const [notice, setNotice] = useState('')
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function share() {
    const url = new URL(base, location.origin).href
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url })
        return
      } catch (err) {
        if (err.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setNotice('Đã sao chép liên kết thiệp')
    } catch {
      setNotice(url)
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNotice(''), 3800)
  }
  return <>
    <button id="share" onClick={share} aria-label="Chia sẻ liên kết thiệp" title="Chia sẻ liên kết thiệp">
      <Icon name="share" /><span>Chia sẻ</span>
    </button>
    <div id="toast" role="status">{notice}</div>
  </>
}

export function Guest({ data }) {
  const details = useMemo(() => printDetails(data), [data])
  const viewer = useViewer()
  const mobile = viewer.size.w > 0 && viewer.size.w <= 960
  const { bride, groom, ceremony, envelopeDate } = details
  return (
    <ViewerPage className="guest" viewer={viewer}>
      <header>
        <div className={details.couple.length > 22 ? 'title long' : 'title'}>
          <h1><b>{bride.displayName} <span>&amp;</span></b> <b>{groom.displayName}</b></h1>
          <p>{ceremony.title} <i /> {envelopeDate.short}</p>
        </div>
        {!mobile && <Share />}
      </header>
      <Stage data={details} viewer={viewer} mobile={mobile} />
      <footer>
        <div className="tools">
          <OpenButton viewer={viewer} />
          <Zoom viewer={viewer} />
          {mobile && <Share />}
        </div>
        <nav className="view-tabs" aria-label="Các mặt thiệp">
          <ViewButtons viewer={viewer} title={ceremony.title} />
        </nav>
        <p id="hint" aria-live="polite">
          {viewer.model && viewer.camera.zoom <= 1.25
            ? <>Kéo để xoay · Chụm hai ngón hoặc cuộn để thu phóng
              {viewer.phase === 'opening' && ' · Phím cách để tạm dừng'}
              {viewer.phase === 'paused' && ' · Phím cách để tiếp tục'}
            </>
            : 'Phóng to và kéo để đọc từng chi tiết'}
        </p>
      </footer>
    </ViewerPage>
  )
}
