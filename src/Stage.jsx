import { useContext, useLayoutEffect, useRef, useState } from 'react'
import { Envelope3D } from './Envelope3D.jsx'
import { EditingField } from './fieldPreview.js'
import Icon from './Icon.jsx'
import { Panel } from './Panel.jsx'
import { prepareImages } from './printAssets.js'
import { poseForState } from './useViewer.js'

export function viewLabels(title, preview = false) {
  return {
    studio: 'Thiệp 3D',
    vuquy: title || 'Hôn lễ',
    bottom: 'Mời tiệc',
    front: 'Bìa trước',
    back: 'Cảm ơn',
    envelope: 'Bao ngoài',
    ...(preview ? { envBack: 'Lưng bao' } : {}),
  }
}

export function ViewButtons({ viewer, title, preview = false }) {
  const active = useRef(null)
  useLayoutEffect(() => {
    const button = active.current
    if (!button) return
    const row = button.parentElement
    function align() {
      row.style.setProperty('--tab-x', `${button.offsetLeft}px`)
      row.style.setProperty('--tab-y', `${button.offsetTop}px`)
      row.style.setProperty('--tab-w', `${button.offsetWidth}px`)
      row.style.setProperty('--tab-h', `${button.offsetHeight}px`)
      if (!preview && row.scrollWidth > row.clientWidth) {
        button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
    }
    align()
    const observer = new ResizeObserver(align)
    observer.observe(row)
    observer.observe(button)
    return () => observer.disconnect()
  }, [viewer.view, title, preview])

  return Object.entries(viewLabels(title, preview)).map(([id, label]) => (
    <button
      key={id}
      type="button"
      data-view={id}
      aria-pressed={viewer.view === id}
      ref={viewer.view === id ? active : null}
      onClick={() => viewer.select(id)}
    >
      {label}
    </button>
  ))
}

function useArtwork() {
  const face = useRef(null)
  const [pending, setPending] = useState(true)
  useLayoutEffect(() => {
    const show = () => setPending(false)
    const timer = setTimeout(show, 2000)
    prepareImages(face.current).then(show, show)
    return () => clearTimeout(timer)
  }, [])
  return { ref: face, 'data-pending': pending || undefined }
}

function Struts({ tier, angle }) {
  const style = { transform: `translateZ(-.2px) rotateX(${180 - angle}deg)` }
  return <>
    <div className={`paper-strut paper-strut-${tier}`} style={style} />
    <div className={`paper-strut paper-strut-${tier} second`} style={style} />
  </>
}

function PopUp({ data, angle, editingFront, editingBottom, editingBack, editingMoon, flatReading, onTapBottom }) {
  const depth = 1.6 + (1 - Math.min(1, angle / 15)) * 3.3
  const flap = `translateZ(${depth}px) rotateX(${angle}deg)`
  const tier = z => `translateZ(${z}px) rotateX(${angle - 180}deg)`
  // Both cranes unfold with the cover. Ease the hinges to clear the lower flap.
  const folded = 1 - angle / 90
  const wing = 180 * folded * folded * (3 - 2 * folded)

  return (
    <div className={`popup-card-3d${flatReading ? ' flat-reading' : ''}`}>
      <div className="lower-flap-3d">
        <div
          className="flap-face lower-inside-face"
          onClick={onTapBottom ? e => { e.stopPropagation(); onTapBottom() } : undefined}
        >
          <EditingField.Provider value={editingBottom}>
            <Panel name="bottom" data={data} />
          </EditingField.Provider>
        </div>
        <div className="flap-face lower-back-face">
          <EditingField.Provider value={editingBack}>
            <Panel name="back" data={data} />
          </EditingField.Provider>
        </div>
        <div className="popup-tier-couple wide" style={{ transform: tier(1.6) }}>
          <Struts tier="couple" angle={angle} />
          <div className="cut-paper" id="couple-print">
            <EditingField.Provider value={null}>
              <Panel name="wide" data={data} box="25 0 80 108" />
            </EditingField.Provider>
          </div>
          {['left', 'right'].map((side, i) => {
            const box = i ? '105 0 39 108' : '-14 0 39 108'
            const transform = `translateZ(${folded * 0.55}px) rotateY(${i ? -wing : wing}deg)`
            return (
              <div className="wing" id={`fold-${side}`} key={side} style={{ transform }}>
                <div>
                  <EditingField.Provider value={null}>
                    <Panel name="wide" box={box} data={data} />
                  </EditingField.Provider>
                </div>
                <div className="reverse">
                  <EditingField.Provider value={null}>
                    <Panel name="reverse" box={box} />
                  </EditingField.Provider>
                </div>
              </div>
            )
          })}
        </div>
        <div className="popup-tier-lotus" style={{ transform: tier(1.35) }}>
          <Struts tier="lotus" angle={angle} />
          <div className="cut-paper">
            <EditingField.Provider value={null}>
              <Panel name="lotus" />
            </EditingField.Provider>
          </div>
        </div>
      </div>
      <div className="upper-flap-3d" style={{ transform: flap }}>
        <div className="flap-face upper-front-cover">
          <EditingField.Provider value={editingFront}>
            <Panel name="front" data={data} />
          </EditingField.Provider>
        </div>
        <div className="flap-face upper-inside-backdrop">
          <div className="backdrop-svg-clip">
            <EditingField.Provider value={null}>
              <Panel name="top" />
            </EditingField.Provider>
          </div>
          <div className="moon-3d-layer" style={{ visibility: angle < 2 ? 'hidden' : 'inherit' }}>
            <EditingField.Provider value={editingMoon}>
              <Panel name="moon" data={data} />
            </EditingField.Provider>
          </div>
        </div>
      </div>
    </div>
  )
}

function PieceShadow({ className, x, y, z, rotZ, scale = 1, opacity = 1 }) {
  if (opacity <= 0.02) return null
  const lift = Math.max(0, z)
  const sx = x + lift * 0.24
  const sy = y + 10 + lift * 0.44
  const spread = scale * (1 + lift * 0.0014)
  const alpha = opacity * Math.max(0.08, 0.29 - lift * 0.002)
  return (
    <div
      className={`piece-shadow ${className}`}
      aria-hidden="true"
      style={{
        transform: `translate3d(${sx}px, ${sy}px, 0.2px) rotateZ(${rotZ}deg) scale(${spread})`,
        opacity: alpha,
      }}
    />
  )
}

function TabletopScene({ data, viewer, controls, mobile, preview }) {
  const artwork = useArtwork()
  const activeField = useContext(EditingField)
  const { view = 'studio', camera = {}, size: { w = 960, h = 760 } = {} } = viewer
  const portrait = h - controls.bottom > w * 1.15
  const unboxPhase = viewer.unboxPhase ?? 'open'

  const basePose = viewer.pose ?? {
    ...poseForState({ view, phase: unboxPhase, portrait, mobile }),
    ...(camera.angle !== undefined && view === 'studio' ? { angle: camera.angle } : {}),
  }

  const {
    zoom = 1,
    renderZoom = zoom,
    x = 0,
    y = 0,
  } = camera

  const hover = viewer.hover ?? { x: 0, y: 0 }
  const hoverTilt = unboxPhase !== 'open' ? -hover.y * 3.2 : 0
  const hoverYaw = unboxPhase !== 'open' ? hover.x * 2.4 : 0
  const hoverRollY = unboxPhase !== 'open' ? hover.x * 4.5 : 0

  const tilt = (viewer.pose ? camera.tilt : (view === 'studio' && camera.tilt !== undefined ? camera.tilt - (1 - basePose.angle / 90) * 28 : basePose.camTilt)) + hoverTilt
  const yaw = (viewer.pose ? camera.yaw : (view === 'studio' && camera.yaw !== undefined ? camera.yaw - (portrait ? 9 : 0) : basePose.camYaw)) + hoverYaw

  const marginX = mobile ? 20 : 28
  const marginY = mobile ? 14 : 20
  const topClear = controls.top ?? 0
  const bottomClear = controls.bottom ?? 0
  const fit = Math.max(0.01, Math.min(
    (w - controls.side - marginX) / basePose.fitW,
    (h - topClear - bottomClear - marginY) / basePose.fitH,
  ))

  const maxScale = Math.max(2, Math.min(5, Math.floor(7 / (globalThis.devicePixelRatio || 1))))
  const projectedScale = fit * zoom
  const resolution = fit * renderZoom
  const printScale = resolution <= 1 ? 1 : Math.min(maxScale, Math.ceil(resolution * 1.65))
  const maxArtScale = Math.max(3, maxScale)
  const artScale = Math.min(maxArtScale, Math.max(1, Math.ceil(resolution * 3) / 2))

  const centerOffsetY = (topClear - bottomClear) / 2
  const turntableTransform = `translate3d(${x}px, ${y + basePose.aimY * projectedScale + centerOffsetY}px, 0)
    scale3d(${projectedScale}, ${projectedScale}, ${fit})
    rotateX(${tilt}deg) rotateZ(${yaw}deg)`

  // Scope field highlights solely to the active view face so duplicate print targets stay clean.
  const editingEnvelopeFront = view === 'envelope' ? activeField : null
  const editingEnvelopeBack = view === 'envBack' ? activeField : null
  const editingVuquy = view === 'vuquy' ? activeField : null
  const editingFront = view === 'front' ? activeField : null
  const editingBottom = view === 'bottom' ? activeField : null
  const editingBack = view === 'back' ? activeField : null
  const editingMoon = view === 'studio' ? activeField : null

  const canClickTableCards = !preview && unboxPhase === 'open'

  function handleEnvelopeClick(e) {
    if (unboxPhase === 'front') {
      e.stopPropagation()
      viewer.advanceUnbox?.()
    } else if (unboxPhase === 'sealed') {
      e.stopPropagation()
      viewer.openWaxSeal?.()
    } else if (unboxPhase === 'peek') {
      e.stopPropagation()
      viewer.advanceUnbox?.()
    } else if (canClickTableCards && view !== 'envelope') {
      e.stopPropagation()
      viewer.select?.('envelope')
    }
  }

  function handleCardsClick(targetView, e) {
    if (unboxPhase === 'peek') {
      e.stopPropagation()
      viewer.advanceUnbox?.()
    } else if (canClickTableCards && view !== targetView) {
      e.stopPropagation()
      viewer.select?.(targetView)
    }
  }

  const envTransform = `translate3d(${basePose.envX}px, ${basePose.envY}px, ${basePose.envZ}px)
    rotateZ(${basePose.envRotZ}deg) rotateY(${basePose.envFlip + hoverRollY}deg) scale(${basePose.envScale})`

  const popTransform = `translate3d(${basePose.popX}px, ${basePose.popY}px, ${basePose.popZ}px)
    rotateZ(${basePose.popRotZ}deg) rotateY(${basePose.popFlip}deg) scale(${basePose.popScale})`

  const cerTransform = `translate3d(${basePose.cerX}px, ${basePose.cerY}px, ${basePose.cerZ}px)
    rotateZ(${basePose.cerRotZ}deg) scale(${basePose.cerScale})`

  return (
    <div
      className="viewport-3d"
      data-phase={unboxPhase}
      data-focus={view}
      style={{ perspective: Math.max(950, fit * 1950) }}
      {...artwork}
    >
      <div
        className={`turntable-3d${portrait ? ' portrait' : ''}`}
        style={{ transform: turntableTransform, '--print-scale': printScale, '--art-scale': artScale }}
      >
        {/* Dynamic cast shadows on the desk surface */}
        <PieceShadow
          className="env-shadow"
          x={basePose.envX}
          y={basePose.envY}
          z={basePose.envZ}
          rotZ={basePose.envRotZ}
          scale={basePose.envScale}
          opacity={basePose.envOpacity}
        />
        <PieceShadow
          className="pop-shadow"
          x={basePose.popX}
          y={basePose.popY}
          z={basePose.popZ}
          rotZ={basePose.popRotZ}
          scale={basePose.popScale}
          opacity={basePose.popOpacity}
        />
        <PieceShadow
          className="cer-shadow"
          x={basePose.cerX}
          y={basePose.cerY}
          z={basePose.cerZ}
          rotZ={basePose.cerRotZ}
          scale={basePose.cerScale}
          opacity={basePose.cerOpacity}
        />

        {/* 1. Physical 3D Outer Envelope (front medallion + back V-throat pocket + hinged flap + wax seal) */}
        <div
          className={`env-3d piece-rig${unboxPhase !== 'open' || (canClickTableCards && view !== 'envelope') ? ' clickable' : ''}`}
          style={{ transform: envTransform, opacity: basePose.envOpacity }}
          onClick={handleEnvelopeClick}
        >
          <Envelope3D
            data={data}
            flapAngle={basePose.flapAngle}
            sealRelease={basePose.sealRelease}
            editingFront={editingEnvelopeFront}
            editingBack={editingEnvelopeBack}
            interactiveSeal={unboxPhase === 'sealed'}
            onOpenSeal={viewer.openWaxSeal}
          />
        </div>

        {/* 2. Ceremony Insert Sheet ('vuquy' / Lễ Cưới) */}
        <div
          className={`vuquy-3d card-svg-host piece-rig${unboxPhase === 'peek' || (canClickTableCards && view !== 'vuquy') ? ' clickable' : ''}`}
          style={{
            transform: cerTransform,
            opacity: basePose.cerOpacity,
            pointerEvents: basePose.cerOpacity < 0.05 ? 'none' : undefined,
          }}
          onClick={e => handleCardsClick('vuquy', e)}
        >
          <EditingField.Provider value={editingVuquy}>
            <Panel name="vuquy" data={data} />
          </EditingField.Provider>
        </div>

        {/* 3. Centerpiece 3D Pop-Up Wedding Card (Cover, Cranes, Couple, Lotus, Moon, Reception, Thank You) */}
        <div
          className={`popup-rig-3d piece-rig${unboxPhase === 'peek' ? ' clickable' : ''}`}
          style={{
            transform: popTransform,
            opacity: basePose.popOpacity,
            pointerEvents: basePose.popOpacity < 0.05 ? 'none' : undefined,
          }}
          onClick={unboxPhase === 'peek' ? e => handleCardsClick('studio', e) : undefined}
        >
          <PopUp
            data={data}
            angle={basePose.angle}
            editingFront={editingFront}
            editingBottom={editingBottom}
            editingBack={editingBack}
            editingMoon={editingMoon}
            flatReading={view === 'bottom' && tilt < 6}
            onTapBottom={canClickTableCards && view === 'studio' ? () => viewer.select?.('bottom') : null}
          />
        </div>
      </div>
    </div>
  )
}

export function Stage({ data, viewer, preview = false, mobile = false }) {
  const sideTools = !preview && Boolean(globalThis.matchMedia?.('(max-height:580px) and (orientation:landscape)').matches)
  const controls = preview
    ? { top: 8, bottom: 58, side: 0 }
    : sideTools
      ? { top: 38, bottom: 52, side: mobile ? 56 : 0 }
      : { top: mobile ? 68 : 82, bottom: mobile ? 108 : 132, side: 0 }
  const unboxPhase = viewer.unboxPhase ?? 'open'

  const stageLabel = unboxPhase === 'front'
    ? 'Phong bì thiệp cưới. Chạm để lật phong bì.'
    : unboxPhase === 'sealed'
      ? 'Mặt sau phong bì có dấu sáp hoa sen. Chạm vào dấu sáp để mở nắp phong bì.'
      : unboxPhase === 'peek'
        ? 'Bộ thiệp đang hé mở trong phong bì. Vuốt lên hoặc chạm để rút thiệp ra.'
        : 'Bàn thiệp cưới 3D. Kéo hoặc dùng phím mũi tên để xoay, chụm hai ngón tay hoặc cuộn chuột để thu phóng.'

  return (
    <div
      className={`stage-3d-wrap phase-${unboxPhase}`}
      id="stage-3d-wrap"
      tabIndex="0"
      role="region"
      aria-label={stageLabel}
      onClick={unboxPhase !== 'open' ? () => viewer.advanceUnbox?.() : undefined}
      {...viewer.handlers}
    >
      <div className="desk-ambience" aria-hidden="true" />
      <TabletopScene data={data} viewer={viewer} controls={controls} mobile={mobile} preview={preview} />
    </div>
  )
}

export function Zoom({ viewer }) {
  return (
    <div className="zoom">
      <button type="button" aria-label="Thu nhỏ" title="Thu nhỏ" onClick={() => viewer.magnify(1 / 1.2)}>
        <Icon name="minus" />
      </button>
      <button type="button" aria-label="Đặt lại góc nhìn" title="Đặt lại góc nhìn" onClick={viewer.reset}>
        <Icon name="reset" />
      </button>
      <button type="button" aria-label="Phóng to" title="Phóng to" onClick={() => viewer.magnify(1.2)}>
        <Icon name="plus" />
      </button>
    </div>
  )
}
