import { useEffect, useMemo, useRef, useState } from 'react'
import { printDetails } from '../shared/content.js'
import { base, musicList, trackUrl } from './api.js'
import { paperSounds, soundtrack } from './soundtrack.js'
import { Loading, ViewerPage } from './Loading.jsx'
import { Stage, ViewButtons, Zoom } from './Stage.jsx'
import { useViewer } from './useViewer.js'
import Icon from './Icon.jsx'

const actions = {
  closed: ['Mở thiệp', 'envelope'],
  opening: ['Mở ngay', 'skip'],
  paused: ['Tiếp tục', 'play'],
  open: ['Mở lại thiệp', 'replay'],
  centering: ['Căn giữa…', 'reset'],
  closing: ['Gấp ngay', 'skip'],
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

export function OpenButton({ viewer, guide = true }) {
  const { phase, model, printStatus } = viewer
  const action = viewer.camera?.centering ? 'centering' : !model && phase !== 'closed' ? 'return' : phase
  const [label, icon] = actions[action]
  const waiting = model && action === 'closed' && printStatus === 'ready'
  return (
    <button id="replay" aria-label={label} disabled={action === 'centering'} onClick={viewer.openInvitation}>
      <Icon name={icon} /><span className="action-label">{label}</span>
      {guide && waiting && <OpenGuide />}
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

const lastTrack = {
  get() {
    try { return sessionStorage.getItem('invitation:lastTrack') } catch { return null }
  },
  set(id) {
    try { sessionStorage.setItem('invitation:lastTrack', id) } catch { /* private browsing */ }
  },
}

function Music({ sound, track: { title, state, canShuffle } }) {
  if (!title) return null
  const playing = state === 'playing' || state === 'loading'
  const label = playing ? 'Tắt nhạc' : state === 'error' ? 'Thử phát lại' : 'Bật nhạc'
  const icon = state === 'muted' ? 'mute' : state === 'error' ? 'replay' : playing ? 'music' : 'play'
  // A blocked song starts with the visitor's first touch anywhere, so it needs no separate prompt.
  const caption = state === 'error' ? 'Thử phát lại' : title
  return <div className="music-controls" role="group" aria-label="Nhạc nền">
    <button className="music-toggle" type="button" data-state={state} title={label + ' · ' + title}
      aria-label={label + ' · ' + title} onClick={() => sound.current?.toggle()}>
      {state === 'playing'
        ? <span className="music-bars" aria-hidden="true"><i /><i /><i /><i /></span>
        : <Icon name={icon} />}
      <span className="music-title" aria-live="polite">{caption}</span>
    </button>
    {canShuffle && <button className="music-shuffle" type="button" title="Phát ngẫu nhiên bài khác"
      aria-label="Phát ngẫu nhiên bài khác" onClick={() => sound.current?.shuffle()}>
      <Icon name="shuffle" />
    </button>}
  </div>
}

export function Guest({ data, silent = false, initialAudio }) {
  const audio = useRef(null)
  const sound = useRef(null)
  const playlist = useRef(initialAudio?.playlist)
  const { music = 'off', effects = 'off' } = data?.audio ?? initialAudio ?? {}
  const enabled = !silent && music !== 'off'
  const [track, setTrack] = useState({})
  useEffect(() => {
    if (silent) return
    const controller = soundtrack(audio.current, paperSounds(base + 'paper.wav'), setTrack, trackUrl, lastTrack)
    sound.current = controller
    if (enabled) {
      const load = list => controller.setTracks(list, music === 'auto')
      if (playlist.current) load(playlist.current)
      else musicList().then(load, () => load([]))
    }
    playlist.current = null
    // A gesture may arrive during loading, or be a drag without a click.
    function interact(event) {
      if (!event.target.closest?.('.music-controls')) controller.interact()
    }
    document.addEventListener('pointerup', interact, true)
    document.addEventListener('keydown', interact, true)
    return () => {
      document.removeEventListener('pointerup', interact, true)
      document.removeEventListener('keydown', interact, true)
      controller.dispose()
      sound.current = null
    }
  }, [silent, enabled, music])
  useEffect(() => {
    sound.current?.setEffects(effects)
  }, [silent, music, effects])
  return <>
    {enabled && <audio ref={audio} autoPlay={music === 'auto'} preload={music === 'auto' ? 'auto' : 'none'} />}
    {data ? <Invitation data={data} sound={sound} track={enabled ? track : {}} /> : <Loading />}
  </>
}

function Invitation({ data, sound, track }) {
  const details = useMemo(() => printDetails(data), [data])
  const viewer = useViewer()
  const mobile = viewer.size.w > 0 && viewer.size.w <= 960
  const { bride, groom, ceremony, envelopeDate } = details
  function interact(event) {
    if (event.target.closest('.music-controls')) return
    sound.current?.interact()
    if (event.target.closest('.zoom button, [data-view][aria-pressed=true]')) sound.current?.effect('flick')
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
      <div className="guest-stage">
        <Music sound={sound} track={track} />
        <Stage data={details} viewer={{ ...viewer, sound }} mobile={mobile} />
      </div>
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
