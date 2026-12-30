import { useLayoutEffect, useRef, useState } from 'react'
import { Panel, sizes } from './Panel.jsx'
import { prepareImages } from './printAssets.js'
import Icon from './Icon.jsx'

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
    // Measure within the strip so the highlight also follows wrapped or scrolled tabs.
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
    <button key={id} type="button" data-view={id} aria-pressed={viewer.view === id}
      ref={viewer.view === id ? active : null} onClick={() => viewer.select(id)}>{label}</button>
  ))
}

// Every change of face mounts new pictures. Keep the face hidden until they are
// decoded, so the artwork fades in with the text instead of appearing after it.
function useArtwork() {
  const face = useRef(null)
  const [pending, setPending] = useState(true)
  useLayoutEffect(() => {
    const show = () => setPending(false)
    // Broken artwork is reported on the first load. Never leave a later face hidden.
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

function PopUp({ data, angle }) {
  const depth = 1.6 + (1 - Math.min(1, angle / 15)) * 3.3
  const flap = `translateZ(${depth}px) rotateX(${angle}deg)`
  const tier = z => `translateZ(${z}px) rotateX(${angle - 180}deg)`
  // Both cranes unfold with the cover. Ease the hinges to clear the lower flap.
  const folded = 1 - angle / 90
  const wing = 180 * folded * folded * (3 - 2 * folded)
  return (
    <div className="popup-card-3d">
      <div className="lower-flap-3d">
        <div className="flap-face lower-inside-face"><Panel name="bottom" data={data} /></div>
        <div className="flap-face lower-back-face"><Panel name="back" data={data} /></div>
        <div className="popup-tier-couple wide" style={{ transform: tier(1.6) }}>
          <Struts tier="couple" angle={angle} />
          <div className="cut-paper" id="couple-print"><Panel name="wide" data={data} box="25 0 80 108" /></div>
          {['left', 'right'].map((side, i) => {
            const box = i ? '105 0 39 108' : '-14 0 39 108'
            const transform = `translateZ(${folded * 0.55}px) rotateY(${i ? -wing : wing}deg)`
            return (
              <div className="wing" id={`fold-${side}`} key={side} style={{ transform }}>
                <div><Panel name="wide" box={box} data={data} /></div>
                <div className="reverse"><Panel name="reverse" box={box} /></div>
              </div>
            )
          })}
        </div>
        <div className="popup-tier-lotus" style={{ transform: tier(1.35) }}>
          <Struts tier="lotus" angle={angle} />
          <div className="cut-paper"><Panel name="lotus" /></div>
        </div>
      </div>
      <div className="upper-flap-3d" style={{ transform: flap }}>
        <div className="flap-face upper-front-cover"><Panel name="front" data={data} /></div>
        <div className="flap-face upper-inside-backdrop">
          <div className="backdrop-svg-clip"><Panel name="top" /></div>
          <div className="moon-3d-layer" style={{ visibility: angle < 2 ? 'hidden' : 'inherit' }}>
            <Panel name="moon" data={data} />
          </div>
        </div>
      </div>
    </div>
  )
}

function Studio({ data, viewer, controls, mobile }) {
  const artwork = useArtwork()
  const { camera, size: { w, h } } = viewer
  const { zoom, renderZoom = zoom, tilt, yaw, angle, x, y } = camera
  const opening = 1 - angle / 90
  const portrait = h - controls.bottom > w * 1.15
  const portraitWidth = mobile ? 665 : 700
  const fit = Math.max(0.01, Math.min(
    (w - controls.side - 16) / (portrait ? portraitWidth : 1280),
    (h - controls.bottom - 8) / (portrait ? 1100 : 835),
  ))
  const aimY = (portrait ? -24 : 119) - opening * 194
  // The browser paints each 3D face before applying the camera transform.
  // Use discrete resolutions so small wheel/pinch movements can reuse the same layer.
  const maxScale = Math.max(2, Math.min(5, Math.floor(7 / (globalThis.devicePixelRatio || 1))))
  const projectedScale = fit * zoom
  const resolution = fit * renderZoom
  const printScale = resolution <= 1 ? 1 : Math.min(maxScale, Math.ceil(resolution * 1.6))
  // The small cutouts can afford 3x on high-DPI phones, like the crane wings.
  // Round 1.5x the projected size up to half steps to avoid shimmer when small.
  const maxArtScale = Math.max(3, maxScale)
  const artScale = Math.min(maxArtScale, Math.max(1, Math.ceil(resolution * 3) / 2))
  const transform = `translate3d(${x}px, ${y + aimY * projectedScale - controls.bottom / 2}px, 0)
    scale3d(${projectedScale}, ${projectedScale}, ${fit})
    rotateX(${tilt - opening * 28}deg) rotateZ(${yaw - (portrait ? 9 : 0)}deg)`
  return (
    <div className="viewport-3d" style={{ perspective: fit * 1880 }} {...artwork}>
      <div className={`turntable-3d${portrait ? ' portrait' : ''}`} style={{ transform, '--print-scale': printScale, '--art-scale': artScale }}>
        <div className="env-3d card-svg-host"><Panel name="envelope" data={data} /></div>
        <PopUp data={data} angle={angle} />
        <div className="vuquy-3d card-svg-host"><Panel name="vuquy" data={data} /></div>
      </div>
    </div>
  )
}

function Reader({ data, viewer, controls, mobile }) {
  const artwork = useArtwork()
  const { view, camera: { zoom, renderZoom, x, y }, size: { w, h } } = viewer
  const [pw, ph] = sizes[view]
  const margin = mobile ? 12 : 16
  const fit = Math.max(0, Math.min((w - controls.side - margin * 2) / pw, (h - controls.bottom - 28) / ph))
  const transform = `translate(${x}px, ${y - controls.bottom / 2}px) scale(${zoom})`
  // Reuse the layer during movement, then let the SVG repaint at the final zoom.
  const willChange = renderZoom ? 'transform' : undefined
  return (
    <div id="reader" {...artwork}>
      <div className="print" style={{ width: pw * fit, height: ph * fit, transform, willChange }}>
        <Panel name={view} data={data} />
      </div>
    </div>
  )
}

export function Stage({ data, viewer, preview = false, mobile = false }) {
  const sideTools = !preview && globalThis.matchMedia?.('(max-height:580px) and (orientation:landscape)').matches
  const controls = { bottom: sideTools ? 12 : 58, side: sideTools && mobile ? 52 : 0 }
  const Scene = viewer.model ? Studio : Reader
  return (
    <div className="stage-3d-wrap" id="stage-3d-wrap" tabIndex="0" role="region"
      aria-label="Thiệp cưới. Kéo hoặc dùng các phím mũi tên để xoay, dùng hai ngón tay để thu phóng."
      {...viewer.handlers}>
      <Scene key={viewer.view} data={data} viewer={viewer} controls={controls} mobile={mobile} />
    </div>
  )
}

export function Zoom({ viewer }) {
  return (
    <div className="zoom">
      <button type="button" aria-label="Thu nhỏ" onClick={() => viewer.magnify(1 / 1.2)}><Icon name="minus" /></button>
      <button type="button" aria-label="Đặt lại góc nhìn" title="Đặt lại góc nhìn"
        onClick={viewer.reset}><Icon name="reset" /></button>
      <button type="button" aria-label="Phóng to" onClick={() => viewer.magnify(1.2)}><Icon name="plus" /></button>
    </div>
  )
}
