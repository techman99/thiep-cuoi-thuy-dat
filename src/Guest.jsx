import { useEffect, useMemo, useRef, useState } from 'react'
import { printDetails } from '../shared/content.js'
import { base, musicList, trackUrl } from './api.js'
import { paperSounds, soundtrack } from './soundtrack.js'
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

const preference = {
  get() {
    try { return localStorage.getItem('invitation:muted') === 'yes' } catch { return false }
  },
  set(muted) {
    try { localStorage.setItem('invitation:muted', muted ? 'yes' : 'no') } catch { /* private browsing */ }
  },
}

function Music({ sound }) {
  const audio = useRef(null)
  const [{ title, state }, setTrack] = useState({})
  useEffect(() => {
    const controller = soundtrack(audio.current, paperSounds(base + 'paper.wav'), setTrack, trackUrl, preference)
    sound.current = controller
    musicList().then(controller.setTracks).catch(() => controller.setTracks([]))
    return () => {
      controller.dispose()
      sound.current = null
    }
  }, [sound])
  const playing = state === 'playing' || state === 'loading'
  const label = playing ? 'Tắt nhạc' : state === 'error' ? 'Thử phát lại' : 'Bật nhạc'
  return <>
    <audio ref={audio} preload="none" />
    {title && <button className="music-toggle" type="button" data-state={state} title={label + ' · ' + title}
      aria-label={label + ' · ' + title} onClick={() => sound.current?.toggle()}>
      {state === 'playing'
        ? <span className="music-bars" aria-hidden="true"><i /><i /><i /><i /></span>
        : <Icon name={state === 'muted' ? 'mute' : state === 'error' ? 'replay' : 'music'} />}
      <span className="music-title">{state === 'error' ? 'Thử phát lại' : title}</span>
    </button>}
  </>
}

export function Guest({ data, silent = false }) {
  const details = useMemo(() => printDetails(data), [data])
  const sound = useRef(null)
  const viewer = useViewer()
  const mobile = viewer.size.w > 0 && viewer.size.w <= 960
  const { bride, groom, ceremony, envelopeDate } = details
  function interact(event) {
    const target = event.target.closest('#replay, [data-view], .stage-3d-wrap, .zoom button')
    if (!target) return
    sound.current?.interact()
    if (target.closest('.zoom') || target.dataset.view === viewer.view) sound.current?.effect('flick')
  }
  return (
    <ViewerPage className="guest" viewer={viewer} onClickCapture={interact}>
      <header>
        <div className={details.couple.length > 22 ? 'title long' : 'title'}>
          <h1><b>{bride.displayName} <span>&amp;</span></b> <b>{groom.displayName}</b></h1>
          <p>{ceremony.title} <i /> {envelopeDate.short}</p>
        </div>
        {!mobile && <Share />}
      </header>
      <Stage data={details} viewer={{ ...viewer, sound }} mobile={mobile} />
      <footer>
        <div className="tools">
          <OpenButton viewer={viewer} />
          <Zoom viewer={viewer} />
          {mobile && <Share />}
        </div>
        {!silent && <Music sound={sound} />}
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
