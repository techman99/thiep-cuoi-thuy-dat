import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { audioOptions, cleanContent, fields, formatDate, nameStyles, printDetails, validate } from '../shared/content.js'
import { base, login, logout, restoreSession, saveInvitation, staticMode } from './api.js'
import { Guest, OpenButton } from './Guest.jsx'
import { Loading, ViewerPage } from './Loading.jsx'
import Icon, { Lotus } from './Icon.jsx'
import MusicLibrary from './MusicLibrary.jsx'
import { Panel } from './Panel.jsx'
import { Stage, ViewButtons, Zoom } from './Stage.jsx'
import { EditingField, fieldView } from './fieldPreview.js'
import { editInvitation } from './editInvitation.js'
import { useViewer } from './useViewer.js'
import './admin.css'

function KeyDialog({ onLogin, onClose, expired }) {
  const dialog = useRef(null)
  const input = useRef(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    input.current.focus()
    return () => el.close()
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const key = input.current.value
    if (!/^\d{6}$/.test(key)) {
      setError('Vui lòng nhập đủ 6 chữ số.')
      input.current.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      onLogin(await login(key))
    } catch (err) {
      setError(err.message)
      input.current?.select()
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="key-dialog" aria-labelledby="dialog-title" aria-describedby="dialog-desc"
      onCancel={e => { e.preventDefault(); onClose() }}>
      <button type="button" className="close" aria-label="Trở về thiệp" onClick={onClose}><Icon name="close" /></button>
      <div className="flourish"><Lotus /></div>
      <h2 id="dialog-title">Quản trị thiệp cưới</h2>
      <p id="dialog-desc">{expired ? 'Phiên đã hết hạn. Nhập lại mã để giữ bản nháp.' : 'Nhập mã gồm 6 chữ số để chỉnh sửa thiệp.'}</p>
      <form onSubmit={submit} noValidate>
        <input ref={input} aria-label="Mã truy cập" aria-invalid={Boolean(error)} aria-describedby="login-error"
          type="password" inputMode="numeric" maxLength={6} autoComplete="current-password" placeholder="······"
          readOnly={busy} onInput={e => { e.currentTarget.value = e.currentTarget.value.replace(/\D/g, ''); setError('') }} />
        <div role="alert" id="login-error">{error}</div>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Đang kiểm tra…' : 'Đăng nhập'}<Icon name="arrow" />
        </button>
      </form>
    </dialog>
  )
}

const editorGroups = [
  { id: 'content', label: 'Nội dung thiệp', icon: 'pen' },
  { id: 'features', label: 'Chức năng', icon: 'controls' },
]
const sections = [
  { id: 'couple', label: 'Cô dâu & chú rể', icon: 'heart', view: 'vuquy' },
  { id: 'family', label: 'Thông tin hai gia đình', icon: 'family', view: 'vuquy' },
  { id: 'ceremony', label: 'Hôn lễ', icon: 'calendar', view: 'vuquy' },
  { id: 'reception', label: 'Tiệc cưới', icon: 'party', view: 'bottom' },
  { id: 'invitation', label: 'Bao thiệp & lời mời', icon: 'envelope', view: 'envelope' },
  { id: 'thanks', label: 'Lời cảm ơn', icon: 'pen', view: 'back' },
  { id: 'audio', label: 'Điều khiển chức năng', icon: 'controls', group: 'features' },
]
const coupleKeys = ['surname', 'name', 'role']
const familyKeys = ['father', 'mother', 'address']

const mobile = matchMedia('(max-width: 785px)')
function watchMobile(callback) {
  mobile.addEventListener('change', callback)
  return () => mobile.removeEventListener('change', callback)
}

function sectionFor({ section, key }) {
  if (section === 'bride' || section === 'groom') return familyKeys.includes(key) ? 'family' : 'couple'
  return section
}

function Field({ group, name, draft, change, focus, problem }) {
  const { label, type, required, max, lines, hint } = fields[group][name]
  const fieldId = `${group}-${name}`
  const inheritedLunar = fieldId === 'reception-lunar' && !draft.reception.date
  const fieldProps = {
    id: fieldId, name: fieldId, value: draft[group][name] ?? '', maxLength: max, required,
    placeholder: inheritedLunar ? draft.ceremony.lunar : undefined,
    onChange: e => change(group, name, e.target.value),
    onFocus: () => focus(group, name),
    onBlur: () => focus(null),
    'aria-invalid': problem?.section === group && problem.key === name,
  }
  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {lines ? <textarea {...fieldProps} rows={lines} /> : <input {...fieldProps} type={type || 'text'} />}
      {name === 'envelopeDate' && <small>Ngày này cũng hiện trên tiêu đề. Bỏ trống sẽ dùng ngày lễ {formatDate(draft.ceremony.date).short}.</small>}
      {(lines || hint) && <small>{lines && `Tối đa ${lines} dòng. `}
        {inheritedLunar ? 'Chọn ngày đãi tiệc để tự điền ngày âm. Bỏ trống cả hai ô ngày sẽ dùng ngày lễ.' : hint}
      </small>}
    </div>
  )
}

function NameStyle({ group, person, change }) {
  return (
    <div className="name-style">
      <div className="name-preview">Họ tên trên tờ hôn lễ <strong>{person.full || '—'}</strong></div>
      <div className="style-label">Tên trên tiêu đề, bao thiệp và thiệp 3D</div>
      <div className="name-options" role="group" aria-label={group === 'bride' ? 'Cách ghi tên cô dâu' : 'Cách ghi tên chú rể'}>
        {Object.entries(nameStyles).map(([id, label]) =>
          <button key={id} type="button" data-style={id}
            aria-pressed={person.nameStyle === id} disabled={!person.nameOptions[id]}
            onClick={() => change(group, 'nameStyle', id)}>
            <span>{label}</span>
            <strong>{person.nameOptions[id] || '—'}</strong>
          </button>)}
      </div>
      {person.surname && person.name.trim().split(/\s+/).length > 2 &&
        <small>Nếu đã nhập đủ họ tên vào ô “Tên”, hãy để trống ô “Họ và tên đệm”.</small>}
    </div>
  )
}

const audioHints = {
  music: {
    auto: 'Phát khi khách vào trang. Nếu trình duyệt chặn, nhạc sẽ phát khi khách chạm vào trang.',
    manual: 'Hiện thanh nhạc và chỉ phát khi khách bấm phát hoặc đổi bài.',
    off: 'Ẩn thanh nhạc với khách. Các bài hát vẫn được giữ trong thư viện.',
  },
  effects: {
    always: 'Phát tiếng giấy khi mở, gấp và chuyển mặt thiệp, kể cả khi đang nghe nhạc.',
    alone: 'Chỉ phát tiếng giấy khi không có nhạc nền đang phát.',
    off: 'Tắt tiếng giấy khi mở, gấp và chuyển mặt thiệp. Nhạc nền vẫn theo cài đặt ở trên.',
  },
}

function AudioSettings({ audio, change }) {
  return Object.entries(audioOptions).map(([key, options]) => (
    <fieldset className="field" key={key} aria-describedby={`audio-${key}-hint`}>
      <legend>{fields.audio[key].label}</legend>
      <div className="audio-options">
        {Object.entries(options).map(([value, label]) => (
          <button type="button" key={value} aria-pressed={audio[key] === value}
            onClick={() => change('audio', key, value)}>{label}</button>
        ))}
      </div>
      <small id={`audio-${key}-hint`} aria-live="polite">{audioHints[key][audio[key]]}</small>
    </fieldset>
  ))
}

function SectionFields({ section, details, ...props }) {
  if (section === 'audio') return <AudioSettings audio={props.draft.audio} change={props.change} />
  if (section === 'couple' || section === 'family') {
    const couple = section === 'couple'
    return ['bride', 'groom'].map((person, i) => (
      <fieldset key={person}>
        <legend>{couple ? ['Cô dâu', 'Chú rể'][i] : ['Nhà gái', 'Nhà trai'][i]}</legend>
        <div className="field-pair">
          {(couple ? coupleKeys : familyKeys).map(name =>
            <Field key={name} group={person} name={name} {...props} />)}
        </div>
        {couple && <NameStyle group={person} person={details[person]} change={props.change} />}
      </fieldset>
    ))
  }
  return (
    <div className={`field-list ${section}`}>
      {Object.keys(fields[section]).map(name =>
        <Field key={name} group={section} name={name} {...props} />)}
    </div>
  )
}

function PreviewBar({ viewer, title }) {
  const bar = useRef(null)
  const strip = useRef(null)
  const [overflow, setOverflow] = useState(false)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(false)

  function updateEdges() {
    const { scrollLeft, clientWidth, scrollWidth } = strip.current.parentElement
    setAtStart(scrollLeft <= 1)
    setAtEnd(scrollLeft + clientWidth >= scrollWidth - 1)
  }

  useLayoutEffect(() => {
    const row = strip.current
    const container = bar.current
    const observer = new ResizeObserver(() => {
      setOverflow(row.scrollWidth > container.clientWidth)
      row.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      updateEdges()
    })
    observer.observe(container)
    observer.observe(row)
    return () => observer.disconnect()
  }, [viewer.view, overflow])

  function scroll(direction) {
    const viewport = strip.current.parentElement
    viewport.scrollBy({ left: direction * viewport.clientWidth })
  }

  return (
    <div className="preview-bar" ref={bar}>
      {overflow && <button className="scroll-left" disabled={atStart} aria-label="Cuộn sang trái" onClick={() => scroll(-1)}>
        <Icon name="chevron" />
      </button>}
      <div className="preview-scroll" onScroll={updateEdges}>
        <div className="preview-views view-tabs" ref={strip} role="group" aria-label="Mặt thiệp xem trước">
          <ViewButtons viewer={viewer} title={title} preview />
        </div>
      </div>
      {overflow && <button className="scroll-right" disabled={atEnd} aria-label="Cuộn sang phải" onClick={() => scroll(1)}>
        <Icon name="chevron" />
      </button>}
    </div>
  )
}

function downloadJson(data) {
  const json = JSON.stringify(cleanContent(data), null, 2) + '\n'
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'invitation.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Editor({ initial, onExpire, onLeave }) {
  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState(initial.data)
  const [group, setGroup] = useState('content')
  const [expanded, setExpanded] = useState({ couple: true, audio: true })
  const [selection, setSelection] = useState(null)
  const isMobile = useSyncExternalStore(watchMobile, () => mobile.matches)
  const [showPreview, setShowPreview] = useState(false)
  const [status, setStatus] = useState('')
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
  const viewer = useViewer('vuquy')
  const data = useMemo(() => printDetails(draft), [draft])
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved.data)
  const unsaved = dirty && !(staticMode && downloaded)

  useLayoutEffect(() => {
    // The close-up takes space above the form after the browser has focused the input.
    if (isMobile && selection?.active) {
      document.getElementById(selection.field)?.closest('.field')?.scrollIntoView({ block: 'nearest' })
    }
  }, [isMobile, selection])

  useEffect(() => {
    if (!unsaved) return
    function warn(event) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  function change(group, key, value) {
    if (key === 'nameStyle') setSelection(null)
    if (key === 'nameStyle' && !viewer.model && viewer.view !== 'envelope') viewer.select('envelope')
    setDraft(prev => editInvitation(prev, group, key, value))
    setProblem(null)
    setStatus('')
    setDownloaded(false)
  }

  function setSectionOpen(id, open) {
    setSelection(null)
    setExpanded(current => ({ ...current, [id]: open }))
    if (!open) return
    const { view, group = 'content' } = sections.find(item => item.id === id)
    setGroup(group)
    if (view) viewer.select(view)
    requestAnimationFrame(() => document.getElementById(`section-${id}`)?.scrollIntoView({ block: 'start' }))
  }

  function focus(group, name) {
    if (!group) {
      // Keep the mobile close-up in place on blur, so a tap can't move its own target.
      setSelection(prev => isMobile && prev ? { ...prev, active: false } : null)
      return
    }
    const view = fieldView(group, name, data, viewer.view)
    setSelection({ field: `${group}-${name}`, view, active: true })
    viewer.select(view)
  }

  function togglePreview(visible) {
    setSelection(null)
    setShowPreview(visible)
  }

  function reset() {
    if (!window.confirm('Bỏ các thay đổi và trở về nội dung đã lưu?')) return
    setDraft(saved.data)
    setProblem(null)
    setStatus('')
    setDownloaded(false)
  }

  async function save(download = false) {
    if (saving) return
    const error = validate(draft)
    setProblem(error)
    setStatus('')
    if (error) {
      setShowPreview(false)
      setSectionOpen(sectionFor(error), true)
      requestAnimationFrame(() => document.getElementById(`${error.section}-${error.key}`)?.focus())
      return
    }
    if (download || staticMode) {
      downloadJson(draft)
      setDownloaded(true)
      setStatus('Đã tải invitation.json')
      return
    }
    setSaving(true)
    try {
      const result = await saveInvitation(draft, saved.version)
      setSaved(result)
      setDraft(result.data)
      setStatus('Đã lưu thay đổi')
    } catch (err) {
      if (err.status === 401) onExpire()
      else setProblem({ message: err.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <ViewerPage className="editor" viewer={viewer}>
      <div className="admin-bar">
        <div className="brand"><Lotus />Quản lý thiệp</div>
        <button className="toggle-editor" aria-controls="editor-sidebar" aria-expanded={!showPreview}
          onClick={() => togglePreview(!showPreview)}>
          <Icon name={showPreview ? 'panelOpen' : 'panelClose'} />
          {showPreview ? 'Hiện khung sửa' : 'Ẩn khung sửa'}
        </button>
        <a className="view-link" href={base} target="_blank" rel="noopener noreferrer">
          Xem thiệp<Icon name="external" />
        </a>
        <button className="sign-out" disabled={saving} onClick={() => onLeave(unsaved)} aria-label="Đăng xuất">
          <Icon name="logout" /><span>Đăng xuất</span>
        </button>
      </div>
      <div className="mobile-toggle">
        <button aria-pressed={showPreview} onClick={() => togglePreview(true)}><Icon name="eye" />Xem trước</button>
        <button aria-pressed={!showPreview} onClick={() => togglePreview(false)}><Icon name="pen" />Chỉnh sửa</button>
      </div>
      <div className={`workspace${showPreview ? ' showing-preview' : ''}`}>
        <div className="preview" inert={isMobile && !showPreview}>
          <PreviewBar viewer={viewer} title={data.ceremony.title} />
          <EditingField.Provider value={!isMobile && selection?.active ? selection.field : null}>
            <Stage data={data} viewer={viewer} preview />
          </EditingField.Provider>
          <div className="preview-controls">
            <OpenButton viewer={viewer} guide={false} />
            <Zoom viewer={viewer} />
          </div>
        </div>
        <div className="sidebar" id="editor-sidebar" inert={showPreview}>
          {isMobile && selection && (
            <div key={selection.view} className="field-detail" data-active={selection.active} aria-hidden="true">
              <EditingField.Provider value={selection.field}>
                <Panel name={selection.view === 'studio' ? 'moon' : selection.view} data={data} detail />
              </EditingField.Provider>
            </div>
          )}
          <div className="sidebar-title">
            <div role="group" aria-label="Nhóm chỉnh sửa" className="editor-groups">
              {editorGroups.map(({ id, label, icon }) => (
                <button type="button" key={id} id={`group-${id}`} aria-controls={`editor-${id}`}
                  aria-pressed={group === id} onClick={() => { setSelection(null); setGroup(id) }}>
                  <Icon name={icon} />{label}
                </button>
              ))}
            </div>
            {import.meta.env.DEV && !staticMode && <button className="download" title="Tải JSON" aria-label="Tải JSON"
              disabled={saving} onClick={() => save(true)}><Icon name="download" /><span>Tải JSON</span></button>}
          </div>
          {editorGroups.map(({ id: groupId }) => (
            <div key={groupId} className="editor-scroll" id={`editor-${groupId}`} role="region"
              aria-labelledby={`group-${groupId}`} hidden={group !== groupId}>
              {staticMode && <p className="pages-note">Bản GitHub Pages chỉ cho phép tải JSON. Để cập nhật thiệp cho khách, thay tệp data/invitation.json trong dự án rồi xuất bản lại.</p>}
              <fieldset className="sections" disabled={saving}>
                {sections.filter(item => (item.group ?? 'content') === groupId).map(({ id, icon, label }) => (
                  <div key={id} className="section" id={`section-${id}`}>
                    <button className="section-heading" aria-expanded={Boolean(expanded[id])}
                      onClick={() => setSectionOpen(id, !expanded[id])}>
                      <Icon name={icon} />{label}<Icon name="chevron" />
                    </button>
                    {expanded[id] && <div className="section-body">
                      <SectionFields section={id} details={data} draft={draft} change={change} focus={focus} problem={problem} />
                    </div>}
                  </div>
                ))}
                {groupId === 'features' && !staticMode && <MusicLibrary onExpire={onExpire}
                  visible={!showPreview && group === groupId} />}
              </fieldset>
            </div>
          ))}
        </div>
        <div className="save-bar" inert={!isMobile && showPreview}>
          {problem && <div className="form-error" role="alert">{problem.message}</div>}
          <span className={unsaved && !status ? 'modified' : ''} role="status">
            {status || (unsaved ? 'Chưa lưu' : 'Đã đồng bộ')}
          </span>
          <button disabled={!dirty || saving} onClick={reset}>Hoàn tác</button>
          <button className="primary" disabled={(!staticMode && !dirty) || saving} onClick={() => save()}>
            <Icon name={staticMode ? 'download' : 'save'} />
            {saving ? 'Đang lưu…' : staticMode ? 'Tải JSON' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </ViewerPage>
  )
}

export default function Admin({ initial }) {
  const [session, setSession] = useState(undefined)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (leaving) {
      location.replace(base)
      return
    }
    let active = true
    async function checkSession() {
      try {
        const restored = await restoreSession()
        if (!active) return
        if (restored) setSession(restored)
        else if (session?.expiresAt) setSession({ expired: true })
        else if (session === undefined) setSession(null)
      } catch {
        if (active && session === undefined) setSession(null)
      }
    }
    if (session === undefined) checkSession()
    const timer = session?.expiresAt && setTimeout(
      () => setSession({ expired: true }), Math.max(0, session.expiresAt - Date.now()),
    )
    window.addEventListener('focus', checkSession)
    window.addEventListener('pageshow', checkSession)
    if (staticMode) window.addEventListener('storage', checkSession)
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('focus', checkSession)
      window.removeEventListener('pageshow', checkSession)
      window.removeEventListener('storage', checkSession)
    }
  }, [session, leaving])

  async function leave(unsaved) {
    if (unsaved && !window.confirm('Bạn có thay đổi chưa lưu. Đăng xuất và bỏ các thay đổi?')) return
    try {
      if (session?.expiresAt) await logout()
      setLeaving(true)
    } catch {
      window.alert('Không thể đăng xuất. Vui lòng thử lại.')
    }
  }

  if (session === undefined || leaving) return <Loading label="Đang kiểm tra phiên…" />
  return <>
    {session === null
      ? <Guest data={initial.data} silent />
      : <Editor initial={initial} onExpire={() => setSession({ expired: true })} onLeave={leave} />}
    {!session?.expiresAt && <KeyDialog onLogin={setSession} onClose={() => leave(session?.expired)} expired={session?.expired} />}
  </>
}
