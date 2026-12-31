import { useContext, useLayoutEffect, useRef, useState } from 'react'
import { Panel, sizes } from './Panel.jsx'
import { paperMetrics, prepareImages, setTexture, textureLimit } from './printAssets.js'
import Icon from './Icon.jsx'
import Envelope from './Envelope.jsx'
import { EditingField } from './fieldPreview.js'
import { closingPose, craneAngle, flapDepth, framing, lotusAngle, openingPose, projectHinge } from './opening.js'
import { useOpening } from './useOpening.js'
import { moveSheet, reverseFace } from './sheetMotion.js'

export function viewLabels(title, preview = false) {
  return {
    studio: 'Thiệp 3D', vuquy: title || 'Hôn lễ', bottom: 'Mời tiệc',
    back: 'Cảm ơn', front: 'Bìa trước', envelope: 'Bao ngoài',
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

// Whether the card is still inside its envelope at this moment of the opening.
function packed({ phase, elapsed }) {
  if (phase === 'open') return false
  if (phase === 'closed') return true
  return (phase === 'closing' ? closingPose : openingPose)(elapsed?.current ?? 0).empty < 1
}

// Keep the previous sheet in place until the new artwork can move as one piece.
function useArtwork(viewer, leaving, setFold) {
  const face = useRef(null)
  const [pending, setPending] = useState(true)
  const { previous, setPrevious, flight, view, size, sound } = viewer
  useLayoutEffect(() => {
    let active = true
    const show = () => { if (active) setPending(false) }
    // Keep the current sheet in place for as long as decoding takes. A failed
    // request settles separately, so a slow response needn't reveal a partial print.
    prepareImages(face.current).then(show, show)
    return () => { active = false }
  }, [])
  useLayoutEffect(() => {
    if (leaving || pending || !previous) return
    const flat = previous.view === 'studio' ? view : view === 'studio' ? previous.view : null
    const folding = flat === 'front' || (flat === 'back' && !packed(viewer))
    sound?.current?.effect(folding ? 'fold' : view === 'studio' ? 'slide' : 'turn')
  }, [pending, leaving, previous, view, sound])
  useLayoutEffect(() => {
    if (leaving || pending || !previous) return
    const incoming = face.current
    const stop = moveSheet(incoming.previousElementSibling, incoming, previous, view, () => setPrevious(null), setFold)
    if (!stop) return
    flight.current = performance.now()
    return () => {
      flight.current = 0
      stop()
    }
  }, [pending, leaving, previous, view, size, setPrevious, setFold, flight])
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

function PopUp({ data, angle, pose, projection }) {
  const { x, y, z, yaw, pitch } = pose.card
  const transform = `translate3d(${x}px,${y}px,${z}px) rotateZ(${yaw}deg) rotateX(${pitch}deg)`
  const hinge = (z, tilt) => projection ? projectHinge(tilt, projection)
    : { transform: `translateZ(${z}px) rotateX(${tilt}deg)` }
  const flap = hinge(flapDepth(angle), angle)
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
        <div className="popup-tier-couple wide" style={hinge(1.6, angle - 180)}>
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
        <div className="popup-tier-lotus" style={hinge(1.35, lotus - 180)}>
          <Struts tier="lotus" angle={lotus} behind={angle} />
          <div className="cut-paper"><Panel name="lotus" /></div>
          <div className="cut-back" aria-hidden="true"><Panel name="lotusBack" /></div>
        </div>
      </div>
      <div className="upper-flap-3d" style={flap} data-inside={projection && flap.zIndex < 0}>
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

const flatLayers = globalThis.matchMedia?.('(-webkit-transform-3d: 0)').matches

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
  // Use the reading size for each physical piece, even while it's folded or
  // far from the camera, up to the smaller texture allowed for the 3D set.
  const sheetScale = name =>
    paperMetrics(sizes[name], viewer.size, controls, mobile, renderZoom, undefined, setTexture).scale
  const printScale = sheetScale('front')
  const envelopeScale = sheetScale('envelope')
  const insertScale = sheetScale('vuquy')
  const projectedScale = fit * zoom
  const artScale = Math.min(textureLimit(270, setTexture), Math.max(2, Math.ceil(rest * renderZoom * 4) / 2))
  // The moon and the crane wings keep three samples per pixel where the texture allows.
  const detail = (scale, height) => Math.max(scale, Math.min(3, textureLimit(height, setTexture)))
  const pitch = tilt - 53 + aim.tilt
  const roll = yaw - 9 + aim.yaw
  const transform = `translate3d(${x + aim.x * projectedScale - controls.side / 2}px, ${y + aim.y * projectedScale - controls.bottom / 2}px, 0)
    scale3d(${projectedScale}, ${projectedScale}, ${fit})
    rotateX(${pitch}deg) rotateZ(${roll}deg)`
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
        '--insert-scale': insertScale, '--moon-scale': detail(printScale, 450), '--wing-scale': detail(artScale, 270),
      }}>
        <div className="sleeve-shadow" style={{ opacity: raised, transform: shadow }} />
        <div className="paper-bundle" style={{ transform: bundle }}
          data-sealed={pose.turn === -180 || undefined} data-face-up={sleeve.turn === 180 || undefined}>
          <Envelope data={data} pose={pose} />
          <div className="card-contact" style={{ opacity: (1 - .56 * heightAboveTable) * pose.empty,
            transform: `translate3d(${card.x}px,${card.y + heightAboveTable * 14}px,-5px)` }} />
          <PopUp data={data} pose={pose} angle={(camera.angle ?? pose.angle) * (1 - fold)}
            projection={flatLayers ? { tilt: pitch, yaw: roll + card.yaw } : null} />
          <div className="vuquy-3d" style={{ transform: insertTransform }}>
            <div className="insert-face"><Panel name="vuquy" data={data} /></div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Reader({ data, viewer, controls, mobile, leaving, other, setFold }) {
  const artwork = useArtwork(viewer, leaving, setFold)
  const { view, camera: { zoom, renderZoom = zoom, x, y } } = viewer
  // Out of its envelope the card folds shut and turns over to its thank-you
  // side, so the other side of that print is the cover instead of the inner page.
  const reverse = view === 'back' && other === 'studio' && !packed(viewer) ? 'front' : reverseFace[view]
  const turning = reverse && (other === 'studio' || (!leaving && other === reverse))
  const { width, height, fit, scale } = paperMetrics(sizes[view], viewer.size, controls, mobile, renderZoom)
  const transform = `translate(${x}px, ${y - controls.bottom / 2}px) scale(${fit * zoom})`
  return (
    <div id={leaving ? undefined : 'reader'} {...artwork} className="reader">
      <div className="print" style={{ width, height, transform, '--reader-scale': scale }}>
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
