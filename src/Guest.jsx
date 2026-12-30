import { useEffect, useMemo, useRef, useState } from 'react'
import { printDetails } from '../shared/content.js'
import { base } from './api.js'
import { ViewerPage } from './Loading.jsx'
import { Stage, ViewButtons, Zoom } from './Stage.jsx'
import { useViewer } from './useViewer.js'
import Icon from './Icon.jsx'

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
  const replayLabel = viewer.model ? 'Mở lại thiệp' : 'Mở thiệp 3D'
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
          <button id="replay" aria-label={replayLabel} onClick={() => viewer.select('studio')}>
            <Icon name="replay" /><span>{replayLabel}</span>
          </button>
          <Zoom viewer={viewer} />
          {mobile && <Share />}
        </div>
        <nav className="view-tabs" aria-label="Các mặt thiệp">
          <ViewButtons viewer={viewer} title={ceremony.title} />
        </nav>
        <p id="hint" aria-live="polite">
          {viewer.model && viewer.camera.zoom <= 1.25
            ? <>
              <span className="opening-hint">Kéo sang phải để rút thiệp · Giữ để dừng · Kéo dọc để mở hoặc khép · Nhấn End để mở ngay</span>
              <span className="orbit-hint">Kéo để xoay · Chụm hai ngón hoặc cuộn để thu phóng</span>
            </>
            : 'Phóng to và kéo để đọc từng chi tiết'}
        </p>
      </footer>
    </ViewerPage>
  )
}
