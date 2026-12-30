import { useEffect, useMemo, useRef, useState } from 'react'
import { printDetails } from '../shared/content.js'
import { base } from './api.js'
import Icon from './Icon.jsx'
import { ViewerPage } from './Loading.jsx'
import { Stage, ViewButtons, Zoom } from './Stage.jsx'
import { useViewer } from './useViewer.js'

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
    <button id="share" type="button" onClick={share} aria-label="Chia sẻ liên kết thiệp" title="Chia sẻ liên kết thiệp">
      <Icon name="share" /><span>Chia sẻ</span>
    </button>
    <div id="toast" role="status">{notice}</div>
  </>
}

const unboxMeta = {
  front: {
    step: 0,
    icon: 'flip',
    action: 'Chạm lật phong bì',
    hint: 'Phong bì riêng gửi tặng quý khách · Chạm vào bao thiệp để lật mở',
  },
  sealed: {
    step: 1,
    icon: 'sparkles',
    action: 'Mở dấu sáp hoa sen',
    hint: 'Chạm vào con dấu sáp đỏ ánh kim để mở nắp phong bì',
  },
  peek: {
    step: 2,
    icon: 'pullUp',
    action: 'Rút bộ thiệp ra',
    hint: 'Vuốt nhẹ lên trên hoặc chạm vào mép giấy để rút bộ thiệp',
  },
}

export function Guest({ data }) {
  const details = useMemo(() => printDetails(data), [data])
  const viewer = useViewer()
  const mobile = viewer.size.w > 0 && viewer.size.w <= 960
  const phase = viewer.unboxPhase
  const isOpened = phase === 'open'
  const { bride, groom, ceremony, envelopeDate } = details

  const replayLabel = viewer.model ? 'Đóng & mở lại' : 'Bàn thiệp 3D'
  const replayIcon = viewer.model ? 'envelope' : 'sparkles'
  const canFlip = isOpened && ['front', 'bottom', 'back'].includes(viewer.view)
  const flipLabel = viewer.view === 'back' ? 'Lật mặt trước' : 'Lật lời cảm ơn'
  const stepInfo = unboxMeta[phase]

  const hintText = !isOpened
    ? stepInfo.hint
    : viewer.model
      ? 'Chạm vào từng tờ trên bàn để đọc · Kéo để xoay · Chụm hai ngón để thu phóng'
      : 'Kéo để di chuyển · Cuộn hoặc chụm hai ngón để đọc rõ từng chi tiết'

  return (
    <ViewerPage className="guest" viewer={viewer}>
      <header className="floating-masthead">
        <div className={details.couple.length > 22 ? 'title long' : 'title'}>
          <h1><b>{bride.displayName} <span>&amp;</span></b> <b>{groom.displayName}</b></h1>
          <p>{ceremony.title} <i /> {envelopeDate.short}</p>
        </div>
        {!mobile && <Share />}
      </header>

      <Stage data={details} viewer={viewer} mobile={mobile} />

      <footer className="floating-dock">
        {!isOpened ? (
          <div className="unbox-controls">
            <div className="unbox-steps" aria-hidden="true">
              {[0, 1, 2].map(i => (
                <span key={i} className={i === stepInfo.step ? 'active' : i < stepInfo.step ? 'done' : ''} />
              ))}
            </div>
            <div className="unbox-actions">
              <button
                id="unbox-action"
                type="button"
                className={`unbox-cta step-${phase}`}
                onClick={viewer.advanceUnbox}
              >
                <Icon name={stepInfo.icon} />
                <span>{stepInfo.action}</span>
              </button>
              {phase !== 'peek' && (
                <button
                  id="skip-unbox"
                  type="button"
                  className="unbox-skip"
                  onClick={() => viewer.skipUnbox('studio')}
                >
                  Mở nhanh
                </button>
              )}
              {mobile && <Share />}
            </div>
          </div>
        ) : (
          <div className="tools">
            <button
              id="replay"
              type="button"
              aria-label={replayLabel}
              onClick={() => (viewer.model ? viewer.replayUnbox() : viewer.select('studio'))}
            >
              <Icon name={replayIcon} /><span>{replayLabel}</span>
            </button>
            {canFlip && (
              <button
                id="flip-card"
                type="button"
                className="flip-btn"
                aria-label={flipLabel}
                title={flipLabel}
                onClick={viewer.flipCard}
              >
                <Icon name="flip" /><span>{flipLabel}</span>
              </button>
            )}
            <Zoom viewer={viewer} />
            {mobile && <Share />}
          </div>
        )}

        <div className={`dock-bar${!isOpened ? ' subtle' : ''}`}>
          <nav className="view-tabs" aria-label="Các mặt thiệp">
            <ViewButtons viewer={viewer} title={ceremony.title} />
          </nav>
        </div>

        <p id="hint" aria-live="polite">{hintText}</p>
      </footer>
    </ViewerPage>
  )
}
