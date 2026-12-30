import { useContext, useLayoutEffect, useRef, useState } from 'react'
import { Panel, sizes } from './Panel.jsx'
import { prepareImages } from './printAssets.js'
import Icon from './Icon.jsx'
import Envelope from './Envelope.jsx'
import { EditingField } from './fieldPreview.js'
import { craneAngle, framing, lotusAngle } from './opening.js'
import { useOpening } from './useOpening.js'
import { moveSheet, reverseFace } from './sheetMotion.js'

export function viewLabels(title, preview = false) {
  return {
    studio: 'Thiệp 3D', vuquy: title || 'Hôn lễ', bottom: 'Mời tiệc',
    front: 'Bìa trước', back: 'Cảm ơn', envelope: 'Bao ngoài',
    ...(preview ? { envBack: 'Lưng bao' } : {}),
  }
}

export function ViewButtons({ viewer, title, preview = false }) {
  const active = useRef(null)
  useLayoutEffect(() => {
    const button = active.current
    const row = button.parentElement
    function showEdges() {
      row.toggleAttribute('data-more-left', row.scrollLeft > 1)
      row.toggleAttribute('data-more-right', row.scrollWidth - row.clientWidth - row.scrollLeft > 1)
    }
    // Keep the highlight in the strip's own coordinates as the user swipes.
    function align() {
      row.style.setProperty('--tab-x', `${button.offsetLeft}px`)
      row.style.setProperty('--tab-y', `${button.offsetTop}px`)
      row.style.setProperty('--tab-w', `${button.offsetWidth}px`)
      row.style.setProperty('--tab-h', `${button.offsetHeight}px`)
      if (!preview) {
        if (row.scrollWidth > row.clientWidth) {
          row.scrollTo({ left: button.offsetLeft + (button.offsetWidth - row.clientWidth) / 2 })
        }
        showEdges()
      }
    }
    align()
    const observer = new ResizeObserver(align)
    observer.observe(row)
    observer.observe(button)
    if (!preview) row.addEventListener('scroll', showEdges, { passive: true })
    return () => {
      observer.disconnect()
      row.removeEventListener('scroll', showEdges)
    }
  }, [viewer.view, title, preview])

  return Object.entries(viewLabels(title, preview)).map(([id, label]) => (
    <button key={id} type="button" data-view={id} aria-pressed={viewer.view === id}
      ref={viewer.view === id ? active : null} onClick={() => viewer.select(id)}>{label}</button>
  ))
}

// Keep the previous sheet in place until the new artwork can move as one piece.
function useArtwork(viewer, leaving, setFold) {
  const face = useRef(null)
  const [pending, setPending] = useState(true)
  const { previous, setPrevious, view, size, sound } = viewer
  useLayoutEffect(() => {
    let active = true
    const show = () => { if (active) setPending(false) }
    // Broken artwork is reported on the first load. Never leave a later face hidden.
    const timer = setTimeout(show, 2000)
    prepareImages(face.current).then(show, show)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])
  useLayoutEffect(() => {
    if (leaving || pending || !previous) return
    const folding = (previous.view === 'front' && view === 'studio') || (previous.view === 'studio' && view === 'front')
    sound?.current?.effect(folding ? 'fold' : view === 'studio' ? 'slide' : 'turn')
  }, [pending, leaving, previous, view, sound])
  useLayoutEffect(() => {
    if (leaving || pending || !previous) return
    const incoming = face.current
    return moveSheet(incoming.previousElementSibling, incoming, previous, view, () => setPrevious(null), setFold)
  }, [pending, leaving, previous, view, size, setPrevious, setFold])
  return { ref: face, 'data-pending': pending || undefined, 'aria-hidden': leaving || undefined }
}

function Struts({ tier, angle, behind = angle }) {
  // The two tabs are 20 px up the lotus and slide behind the couple.
  // Keep their tips attached while the two tiers rise at different angles.
  const rad = Math.PI / 180
  const dy = 45 + 20 * (Math.cos(angle * rad) - Math.cos(behind * rad))
  const dz = 20 * (Math.sin(angle * rad) - Math.sin(behind * rad))
  const tilt = 180 - angle + Math.atan2(dz, dy) / rad
  const style = { transform: `translateZ(-.2px) rotateX(${tilt}deg) scaleY(${Math.hypot(dy, dz) / 45})` }
  return <>
    <div className={`paper-strut paper-strut-${tier}`} style={style} />
    <div className={`paper-strut paper-strut-${tier} second`} style={style} />
  </>
}

function PopUp({ data, angle, pose }) {
  const { x, y, z, yaw, pitch } = pose.card
  const transform = `translate3d(${x}px,${y}px,${z}px) rotateZ(${yaw}deg) rotateX(${pitch}deg)`
  const depth = 1.6 + (1 - Math.min(1, angle / 15)) * 3.3
  const flap = `translateZ(${depth}px) rotateX(${angle}deg)`
  const tier = (z, tilt) => `translateZ(${z}px) rotateX(${tilt - 180}deg)`
  const wing = craneAngle(angle)
  const lotus = lotusAngle(angle)
  const shade = Math.cos(angle * Math.PI / 180)
  return (
    <div className="popup-card-3d" style={{ transform }} data-angle={angle}>
      <div className="lower-flap-3d">
        <div className="flap-face lower-inside-face">
          <Panel name="bottom" data={data} />
          <div className="cover-shadow" style={{ transform: `scaleY(${shade})`, opacity: shade * .58 }} />
        </div>
        <div className="flap-face lower-back-face"><Panel name="back" data={data} /></div>
        <div className="spine" />
        <div className="popup-tier-couple wide" style={{ transform: tier(1.6, angle) }}>
          <Struts tier="couple" angle={angle} />
          <div className="cut-paper" id="couple-print"><Panel name="wide" data={data} box="25 0 80 108" /></div>
          <div className="cut-back couple-back" aria-hidden="true"><Panel name="reverse" box="25 0 80 108" /></div>
          {['left', 'right'].map((side, i) => {
            const box = i ? '105 0 39 108' : '-14 0 39 108'
            const transform = `translateZ(${wing / 180 * 0.2}px) rotateY(${i ? -wing : wing}deg)`
            return (
              <div className="wing" id={`fold-${side}`} key={side} style={{ transform }}>
                <div><Panel name="wide" box={box} data={data} /></div>
                <div className="reverse"><Panel name="reverse" box={box} /></div>
              </div>
            )
          })}
        </div>
        <div className="popup-tier-lotus" style={{ transform: tier(1.35, lotus) }}>
          <Struts tier="lotus" angle={lotus} behind={angle} />
          <div className="cut-paper"><Panel name="lotus" /></div>
          <div className="cut-back" aria-hidden="true"><Panel name="lotusBack" /></div>
        </div>
      </div>
      <div className="upper-flap-3d" style={{ transform: flap }}>
        <div className="flap-face upper-front-cover">
          <Panel name="front" data={data} />
          <div className="cover-sheen" style={{ opacity: Math.sin(angle * Math.PI / 90) * .55 }} />
        </div>
        <div className="cover-edge" />
        <div className="flap-face upper-inside-backdrop">
          <div className="backdrop-svg-clip">
            <Panel name="top" />
            <div className="spine-shade" style={{ opacity: .18 + shade * .6 }} />
          </div>
          <div className="moon-3d-layer" style={{ visibility: angle < 2 ? 'hidden' : 'inherit' }}>
            <Panel name="moon" data={data} />
          </div>
        </div>
      </div>
    </div>
  )
}

function Studio({ data, viewer, controls, mobile, leaving, fold, setFold }) {
  const artwork = useArtwork(viewer, leaving, setFold)
  const editing = useContext(EditingField)
  const { camera, size: { w, h } } = viewer
  const { zoom, renderZoom = zoom, tilt, yaw, x, y } = camera
  const portrait = h - controls.bottom > w * 1.15
  const pending = artwork['data-pending'] || !!viewer.previous
  const pose = useOpening(viewer, pending, !!editing && !leaving, portrait)
  const { camera: aim, sleeve, insert, card } = pose
  const width = w - controls.side - 16
  const height = h - controls.bottom - 8
  const fit = framing(aim, width, height, portrait, mobile)
  const rest = framing({ frame: 1, extended: 0 }, width, height, portrait, mobile)
  const sealed = framing({ frame: 0, extended: 0, closeup: 1 }, width, height, portrait, mobile)
  // The browser paints each 3D face before applying the camera transform.
  // Use discrete resolutions so small wheel/pinch movements can reuse the same layer.
  const maxScale = Math.max(2, Math.min(5, Math.floor(7 / (globalThis.devicePixelRatio || 1))))
  const projectedScale = fit * zoom
  const resolution = rest * renderZoom
  const printScale = resolution <= 1 ? 1 : Math.min(maxScale, Math.ceil(resolution * 1.6))
  // The envelope fills the camera before the three pieces separate. Keep its
  // layer sharp through the turn, without reallocating it on every frame.
  const envelopeScale = pose.empty > 0 ? printScale
    : Math.min(maxScale, Math.max(1, Math.ceil(sealed * renderZoom * 1.8)))
  // The small cutouts can afford 3x on high-DPI phones, like the crane wings.
  // Round 1.5x the projected size up to half steps to avoid shimmer when small.
  const maxArtScale = Math.max(3, maxScale)
  const artScale = Math.min(maxArtScale, Math.max(1, Math.ceil(resolution * 3) / 2))
  const transform = `translate3d(${x + aim.x * projectedScale - controls.side / 2}px, ${y + aim.y * projectedScale - controls.bottom / 2}px, 0)
    scale3d(${projectedScale}, ${projectedScale}, ${fit})
    rotateX(${tilt - 53 + aim.tilt}deg) rotateZ(${yaw - 9 + aim.yaw}deg)`
  const bundle = `translateZ(${pose.lift}px) rotateY(${pose.turn}deg)`
  const insertTransform = `translate3d(${insert.x}px,${insert.y}px,${insert.z}px)
    rotateZ(${insert.yaw}deg) scale(${insert.size})`
  // A turning envelope projects a narrower shadow on the table. The card
  // casts its own shadow as the two sheets separate.
  const raised = Math.abs(Math.sin((pose.turn + sleeve.turn) * Math.PI / 180))
  const shadow = `translate3d(${sleeve.x}px,${sleeve.y + raised * 18}px,-8px)
    rotateZ(${sleeve.yaw}deg) scale(${sleeve.size * (1 - .68 * raised)}, ${sleeve.size})`
  const heightAboveTable = (card.z + 4) / 58
  return (
    <div className="viewport-3d" style={{ perspective: fit * 1880 }} {...artwork}
      data-phase={viewer.phase} data-hinge-angle={pose.angle} data-packed={pose.empty < 1 || undefined}>
      <div className={`turntable-3d${portrait ? ' portrait' : ''}`} style={{
        transform, '--print-scale': printScale, '--art-scale': artScale, '--envelope-scale': envelopeScale,
      }}>
        <div className="sleeve-shadow" style={{ opacity: raised, transform: shadow }} />
        <div className="paper-bundle" style={{ transform: bundle }}
          data-sealed={pose.turn === -180 || undefined} data-face-up={sleeve.turn === 180 || undefined}>
          <Envelope data={data} pose={pose} />
          <div className="card-contact" style={{ opacity: (1 - .56 * heightAboveTable) * pose.empty,
            transform: `translate3d(${card.x}px,${card.y + heightAboveTable * 14}px,-5px)` }} />
          <PopUp data={data} pose={pose} angle={(camera.angle ?? pose.angle) * (1 - fold)} />
          <div className="vuquy-3d card-svg-host" style={{ transform: insertTransform }}><Panel name="vuquy" data={data} /></div>
        </div>
      </div>
    </div>
  )
}

function Reader({ data, viewer, controls, mobile, leaving, other, setFold }) {
  const artwork = useArtwork(viewer, leaving, setFold)
  const { view, camera: { zoom, renderZoom, x, y }, size: { w, h } } = viewer
  const [pw, ph] = sizes[view]
  const reverse = reverseFace[view]
  const turning = reverse && (other === 'studio' || (!leaving && other === reverse))
  const margin = mobile ? 12 : 16
  const fit = Math.max(0, Math.min((w - controls.side - margin * 2) / pw, (h - controls.bottom - 28) / ph))
  const transform = `translate(${x}px, ${y - controls.bottom / 2}px) scale(${zoom})`
  // Rasterize the SVG at reading resolution even when it starts far away.
  // Cap the longest edge on dense displays and keep the layer through landing.
  const maxScale = Math.max(1, 4096 / (ph * fit * (globalThis.devicePixelRatio || 1)))
  const printScale = Math.min(maxScale, Math.max(2, Math.ceil(renderZoom ?? zoom)))
  return (
    <div id={leaving ? undefined : 'reader'} {...artwork} className="reader">
      <div className="print" style={{ width: pw * fit, height: ph * fit, transform, '--reader-scale': printScale }}>
        <Panel name={view} data={data} />
        {turning &&
          <div className="sheet-reverse" aria-hidden="true">
            <Panel name={reverse} data={data} />
          </div>}
      </div>
    </div>
  )
}

export function Stage({ data, viewer, preview = false, mobile = false }) {
  const [fold, setFold] = useState(0)
  const sideTools = !preview && globalThis.matchMedia?.('(max-height:580px) and (orientation:landscape)').matches
  const controls = { bottom: sideTools ? 12 : 58, side: sideTools && mobile ? 52 : 0 }
  const scenes = viewer.previous ? [{ ...viewer, ...viewer.previous }, viewer] : [viewer]
  return (
    <div className="stage-3d-wrap" id="stage-3d-wrap" tabIndex="0" role="region"
      aria-label={viewer.model
        ? 'Thiệp cưới 3D. Kéo để xoay, chụm hai ngón để thu phóng. Trong lúc mở thiệp, nhấn phím cách để tạm dừng hoặc tiếp tục. Nhấn End để mở hoặc gấp ngay.'
        : 'Thiệp cưới. Kéo hoặc dùng phím mũi tên để di chuyển, chụm hai ngón để thu phóng.'}
      {...viewer.handlers}>
      {scenes.map(scene => {
        const Scene = scene.model ? Studio : Reader
        return <Scene key={scene.view} data={data} viewer={scene} controls={controls} mobile={mobile} fold={fold} setFold={setFold}
          leaving={scene !== viewer} other={scene !== viewer ? viewer.view : viewer.previous?.view} />
      })}
    </div>
  )
}

export function Zoom({ viewer }) {
  return (
    <div className="zoom" inert={viewer.camera.centering}>
      <button type="button" aria-label="Thu nhỏ" onClick={() => viewer.magnify(1 / 1.2)}><Icon name="minus" /></button>
      <button type="button" aria-label="Đặt lại góc nhìn" title="Đặt lại góc nhìn"
        onClick={viewer.reset}><Icon name="reset" /></button>
      <button type="button" aria-label="Phóng to" onClick={() => viewer.magnify(1.2)}><Icon name="plus" /></button>
    </div>
  )
}
