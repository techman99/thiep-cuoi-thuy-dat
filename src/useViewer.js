import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { preparePrint } from './printAssets.js'

const initial = { zoom: 1, tilt: 53, yaw: 9, x: 0, y: 0 }
const resetDuration = 420
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const arrows = { ArrowRight: [26, 0], ArrowLeft: [-26, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Opening the paper and moving the camera run independently.
function animate(duration, update) {
  let frame, previous, elapsed = 0
  function step(time) {
    // Avoid skipping much of the unfolding if the first paint takes a long time.
    elapsed += Math.min(80, time - (previous ?? time))
    previous = time
    const progress = Math.min(1, elapsed / duration)
    update(progress)
    if (progress < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
  return () => cancelAnimationFrame(frame)
}

function gap(pointers) {
  const [a, b] = pointers.values()
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function useViewer(start = 'studio') {
  const [view, setView] = useState(start)
  const [previous, setPrevious] = useState(null)
  // Keep the paper's progress and the user's viewpoint across face changes.
  const [phase, setPhase] = useState('closed')
  const elapsed = useRef(0)
  const studioCamera = useRef(initial)
  const [camera, setCamera] = useState(initial)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [printStatus, setPrintStatus] = useState('loading')
  const stage = useRef(null)
  const position = useRef(initial)
  const motion = useRef(null)
  const fingers = useRef(new Map())
  const tap = useRef(null)
  // The stage notes when a sheet takes off. A face requested during the flight waits here.
  const flight = useRef(0)
  const queued = useRef(null)
  const model = view === 'studio'

  useLayoutEffect(() => {
    // Attach the load listeners before the browser can paint even a cached SVG.
    let active = true
    preparePrint(stage.current, document.fonts).then(
      () => { if (active) setPrintStatus('ready') },
      () => { if (active) setPrintStatus('error') },
    )
    return () => { active = false }
  }, [])

  function place(next, renderZoom, centering = false) {
    position.current = next
    setCamera(renderZoom ? { ...next, renderZoom, centering } : next)
  }

  function moveTo(to, duration = 0, onArrival) {
    setPrevious(null)
    motion.current?.cancel()
    motion.current = null
    const from = position.current
    function arrive() {
      motion.current = null
      place(to)
      onArrival?.()
    }
    if (!duration || reducedMotion() || from === to) return arrive()
    // Return by the shorter arc, even after several complete rotations.
    const turn = ((from.yaw - to.yaw) % 360 + 540) % 360 - 180
    if (!turn && from.tilt === to.tilt && from.x === to.x && from.y === to.y &&
        Math.abs(from.zoom - to.zoom) < .0001) return arrive()
    // Prepare the sharper print once instead of reallocating layers mid-zoom.
    const renderZoom = Math.max(from.zoom, to.zoom)
    const centering = !!onArrival
    place(from, renderZoom, centering)
    const cancel = animate(duration, t => {
      if (t === 1) return arrive()
      const remaining = (1 - t) ** 3
      place({
        zoom: to.zoom + (from.zoom - to.zoom) * remaining,
        x: to.x + (from.x - to.x) * remaining,
        y: to.y + (from.y - to.y) * remaining,
        tilt: to.tilt + (from.tilt - to.tilt) * remaining,
        yaw: to.yaw + turn * remaining,
      }, renderZoom, centering)
    })
    motion.current = { cancel, to, centering }
  }

  function reset() {
    if (motion.current?.centering) return
    fingers.current.clear()
    moveTo(initial, resetDuration)
  }

  function select(next, targetCamera) {
    // Expanding a section and focusing a field can request the same face
    // twice. Let the first transition finish before allowing a camera reset.
    if (next === view) {
      queued.current = null
      if (!previous) reset()
      return
    }
    const back = previous?.view === next
    const reversing = back && (model || next === 'studio')
    // Rapid taps would cut every sheet off in mid-air and mount a new set of
    // layers each time. Let the sheet land, then go to the last face requested.
    // A flight lasts under two seconds, so an older mark is no longer in the air.
    const flying = previous && flight.current && performance.now() - flight.current < 3000
    if (flying && !reversing) {
      queued.current = [next, targetCamera]
      return
    }
    queued.current = null
    const positionBeforeSelection = position.current
    if (model) studioCamera.current = positionBeforeSelection
    fingers.current.clear()
    const destination = back ? previous.camera : next === 'studio' ? studioCamera.current : initial
    // A face that is still decoding hasn't replaced the one on screen.
    const waiting = previous && !flying
    moveTo(targetCamera ?? destination)
    // Keep the actual paper on screen until the new print is ready to lift.
    if (!reducedMotion() && printStatus === 'ready' && size.w && size.h) {
      // A second tap can put the paper back before it reaches the reader.
      // If the print is still decoding, the original is already in place.
      const progress = reversing
        ? stage.current.querySelector('.print')?.getAnimations?.()[0]?.effect.getComputedTiming().progress
        : undefined
      if (waiting) {
        if (!back) setPrevious(previous)
      } else if (!reversing || progress != null) {
        setPrevious({ view, model, camera: positionBeforeSelection, phase, progress })
      }
    }
    setView(next)
  }

  useEffect(() => {
    if (previous || !queued.current) return
    const [next, targetCamera] = queued.current
    queued.current = null
    select(next, targetCamera)
  }, [previous])

  function openInvitation() {
    if (motion.current?.centering) return
    if (!model) {
      // Returning the sheet already animates from its current zoom. Land at
      // the standard view before opening, even if the saved studio was zoomed.
      const opening = phase === 'closed'
      select('studio', opening ? initial : undefined)
      if (opening) {
        elapsed.current = 0
        setPhase('opening')
      }
      return
    }
    setPrevious(null)
    if (phase === 'opening') return setPhase('open')
    if (phase === 'paused') return setPhase('opening')
    if (phase === 'closing') return setPhase('closed')
    const closing = phase === 'open'
    fingers.current.clear()
    moveTo(initial, resetDuration, () => {
      elapsed.current = 0
      setPhase(closing ? 'closing' : 'opening')
    })
  }

  function magnify(ratio, smooth = true) {
    if (motion.current?.centering) return
    // Queue rapid button presses against the destination, but let gestures take over immediately.
    const old = (smooth && motion.current?.to) || position.current
    const zoom = clamp(old.zoom * ratio, 0.65, 2.85)
    moveTo({ ...old, zoom, x: zoom <= 1 ? 0 : old.x, y: zoom <= 1 ? 0 : old.y }, smooth ? 300 : 0)
  }

  function drag(dx, dy, pan) {
    if (motion.current?.centering) return
    const old = position.current
    if (pan || !model) {
      const maxX = size.w * old.zoom * 0.46
      const maxY = size.h * old.zoom * 0.46
      moveTo({ ...old, x: clamp(old.x + dx, -maxX, maxX), y: clamp(old.y + dy, -maxY, maxY) })
    } else {
      moveTo({ ...old, yaw: old.yaw - dx * 0.45, tilt: clamp(old.tilt - dy * 0.36, 6, 84) })
    }
  }

  function onPointerDown(e) {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    // One finger that lifts where it landed is a tap, not a turn of the table.
    tap.current = fingers.current.size === 1 && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function onPointerMove(e) {
    const pointers = fingers.current
    const old = pointers.get(e.pointerId)
    if (!old) return
    const before = pointers.size === 2 && gap(pointers)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (before) magnify(gap(pointers) / before, false)
    else if (pointers.size === 1) {
      const dx = e.clientX - old.x, dy = e.clientY - old.y
      drag(dx, dy, e.shiftKey || camera.zoom > 1.25)
    }
  }
  function release(e) {
    fingers.current.delete(e.pointerId)
    tap.current = null
  }
  function onPointerUp(e) {
    const start = tap.current
    release(e)
    if (start?.id !== e.pointerId || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return
    // A tap on the sealed envelope opens it, as the button does.
    const sleeve = model && phase === 'closed' && !previous &&
      e.currentTarget.querySelector('.envelope-front')?.getBoundingClientRect()
    if (sleeve && e.clientX >= sleeve.left && e.clientX <= sleeve.right &&
        e.clientY >= sleeve.top && e.clientY <= sleeve.bottom) openInvitation()
  }
  function onKeyDown(e) {
    const active = model && (phase === 'opening' || phase === 'paused')
    if (e.key === '+' || e.key === '=') magnify(1.2)
    else if (e.key === '-') magnify(1 / 1.2)
    else if (e.key === 'Home') reset()
    else if (e.key === 'End' && model && phase === 'closing') setPhase('closed')
    else if (e.key === 'End' && active) setPhase('open')
    else if (e.key === ' ' && active) {
      if (!e.repeat) setPhase(phase === 'opening' ? 'paused' : 'opening')
    }
    else if (Object.hasOwn(arrows, e.key)) drag(...arrows[e.key], e.shiftKey)
    else return
    setPrevious(null)
    e.preventDefault()
  }

  useLayoutEffect(() => {
    const element = stage.current
    function resize() {
      const w = element.clientWidth, h = element.clientHeight
      setSize(old => old.w === w && old.h === h ? old : { w, h })
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = stage.current
    function wheel(e) {
      e.preventDefault()
      magnify(Math.exp(-0.0015 * e.deltaY), false)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', wheel)
      motion.current?.cancel()
    }
  }, [])

  const handlers = {
    ref: stage, onPointerDown, onPointerMove, onKeyDown,
    onLostPointerCapture: release, onPointerUp, onPointerCancel: release,
  }
  return { view, previous, setPrevious, flight, camera, size, model, phase, setPhase, elapsed, openInvitation, printStatus, handlers, select, reset, magnify }
}
