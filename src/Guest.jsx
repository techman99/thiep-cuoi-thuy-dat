import { useEffect, useMemo, useRef, useState } from 'react'
import { printDetails } from '../shared/content.js'
import { base } from './api.js'
import { Stage, viewLabels, Zoom } from './Stage.jsx'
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
  const { bride, groom, ceremony, date } = details
  return (
    <div className="guest">
      <header>
        <div className={details.couple.length > 22 ? 'title long' : 'title'}>
          <h1><b>{bride.displayName} <span>&amp;</span></b> <b>{groom.displayName}</b></h1>
          <p>{ceremony.title} <i /> {date.short}</p>
        </div>
        <Share />
      </header>
      <Stage data={details} viewer={viewer} />
      <footer>
        <div className="tools">
          <button id="replay" onClick={viewer.replay}>
            <Icon name="replay" />{viewer.model ? 'Mở lại thiệp' : 'Mở thiệp 3D'}
          </button>
          <Zoom viewer={viewer} />
        </div>
        <nav aria-label="Các mặt thiệp">
          {Object.entries(viewLabels(ceremony.title)).map(([view, label]) =>
            <button key={view} data-view={view} aria-pressed={viewer.view === view}
              onClick={() => viewer.select(view)}>{label}</button>)}
        </nav>
        <p id="hint" aria-live="polite">
          {viewer.model ? 'Kéo để xoay · Chụm hai ngón hoặc cuộn để thu phóng' : 'Phóng to và kéo để đọc từng chi tiết'}
        </p>
      </footer>
    </div>
  )
}
