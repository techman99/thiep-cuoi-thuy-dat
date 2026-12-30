import { useEffect, useRef, useState } from 'react'
import { maxTitle, maxTrackBytes, maxTracks, musicFormats } from '../shared/music.js'
import { musicList, trackUrl } from './api.js'
import Icon from './Icon.jsx'

function Rename({ track, cancel, save }) {
  return <form className="track-rename" onSubmit={event => {
    event.preventDefault()
    const title = event.currentTarget.elements.title.value.trim()
    if (title) save(title)
  }}>
    <input autoFocus required name="title" aria-label="Tên bài nhạc" defaultValue={track.title}
      pattern=".*\S.*" maxLength={maxTitle} onKeyDown={e => { if (e.key === 'Escape') cancel() }} />
    <button title="Lưu tên" aria-label="Lưu tên"><Icon name="save" /></button>
    <button type="button" title="Huỷ" aria-label="Huỷ" onClick={cancel}><Icon name="close" /></button>
  </form>
}

export default function MusicLibrary({ onExpire, onToggle, visible }) {
  const [open, setOpen] = useState(false)
  const [tracks, setTracks] = useState(null)
  const [renaming, setRenaming] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const input = useRef(null)
  const section = useRef(null)

  useEffect(() => {
    let active = true
    musicList().then(list => { if (active) setTracks(list) }, err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!visible || !open) setPreview(null)
  }, [visible, open])

  async function update(options) {
    setError('')
    setStatus('')
    setBusy(true)
    try {
      setTracks(await musicList(options))
      setRenaming(null)
      setStatus(options ? 'Đã lưu danh sách nhạc' : '')
    } catch (err) {
      if (err.status === 401) onExpire()
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function upload(event) {
    const files = [...event.target.files]
    event.target.value = ''
    if (!files.length) return
    setBusy(true)
    setError('')
    const failed = []
    let count = 0
    // Upload one file at a time so even a large selection fits in phone memory.
    for (const [index, file] of files.entries()) {
      const title = file.name.replace(/\.[^.]+$/, '').replaceAll('_', ' ').trim().slice(0, maxTitle)
      setStatus(`Đang tải ${index + 1}/${files.length} · ${file.name}`)
      try {
        if (file.size > maxTrackBytes) throw new Error('Vượt quá 16 MB.')
        if (tracks.length + count >= maxTracks) throw new Error('Danh sách đã đầy.')
        setTracks(await musicList({ file, title: title || 'Nhạc cưới' }))
        count++
      } catch (err) {
        failed.push(file.name + ' — ' + err.message)
        if (err.status === 401) {
          onExpire()
          break
        }
      }
    }
    setBusy(false)
    setStatus(`Đã tải lên ${count}/${files.length} bài`)
    setError(failed.join('\n'))
  }

  function toggle() {
    onToggle()
    setOpen(!open)
    if (!open) requestAnimationFrame(() => section.current?.scrollIntoView({ block: 'start' }))
  }

  return <div className="section music-library" ref={section}>
    <button type="button" className="section-heading" aria-expanded={open} aria-controls="music-body" onClick={toggle}>
      <Icon name="music" />Nhạc nền
      {tracks && <span className="track-count">{tracks.length} bài</span>}
      <Icon name="chevron" />
    </button>
    <div className="section-body" id="music-body" hidden={!open}>
      <input type="file" multiple hidden accept=".mp3,.m4a,.wav,.ogg,audio/mpeg,audio/mp4,audio/wav,audio/ogg"
        ref={input} onChange={upload} aria-label="Chọn các bài nhạc" />
      <button type="button" className="track-add" onClick={() => input.current.click()}
        disabled={!tracks || busy || tracks.length >= maxTracks}>
        <Icon name="upload" />Chọn một hoặc nhiều bài
      </button>
      <p>{musicFormats} · Tối đa 16 MB mỗi bài, {maxTracks} bài.</p>
      <p>Thay đổi được lưu ngay. Thiệp phát lần lượt và lặp lại danh sách.</p>
      <div role="status">{status}</div>
      {error && <div role="alert">{error}<button type="button" disabled={busy} onClick={() => update()}>Tải lại danh sách</button></div>}
      <fieldset disabled={busy} aria-label="Danh sách nhạc">
        {tracks?.map((track, index) => <div className="track" key={track.id}>
          {renaming === track.id
            ? <Rename track={track} save={title => update({ id: track.id, title })} cancel={() => setRenaming(null)} />
            : <div className="track-row">
              <button type="button" className="track-play" aria-expanded={preview === track.id}
                aria-label={(preview === track.id ? 'Đóng trình phát ' : 'Nghe thử ') + track.title}
                onClick={() => setPreview(track.id === preview ? null : track.id)}>
                <Icon name={preview === track.id ? 'close' : 'play'} />
              </button>
              <div className="track-label">
                <strong title={track.title}>{track.title}</strong>
                <small>{index + 1} · {(track.size / 1048576).toFixed(1)} MB</small>
              </div>
              <div className="track-actions">
                <button type="button" title="Đưa lên" disabled={index === 0} aria-label={'Đưa lên ' + track.title}
                  onClick={() => update({ id: track.id, move: 'up' })}><Icon name="chevron" /></button>
                <button type="button" title="Đưa xuống" disabled={index === tracks.length - 1} aria-label={'Đưa xuống ' + track.title}
                  onClick={() => update({ id: track.id, move: 'down' })}><Icon name="chevron" /></button>
                <button type="button" title="Đổi tên" aria-label={'Đổi tên ' + track.title}
                  onClick={() => setRenaming(track.id)}><Icon name="pen" /></button>
                <button type="button" title="Xoá" aria-label={'Xoá ' + track.title} onClick={() => {
                  if (window.confirm('Xoá bài “' + track.title + '” khỏi thiệp?')) update({ id: track.id, remove: true })
                }}><Icon name="trash" /></button>
              </div>
            </div>}
          {preview === track.id && open && visible && <audio controls autoPlay src={trackUrl(track.id)}
            onError={() => setError('Trình duyệt không phát được bài này. Hãy thử tệp MP3.')} />}
        </div>)}
      </fieldset>
    </div>
  </div>
}
