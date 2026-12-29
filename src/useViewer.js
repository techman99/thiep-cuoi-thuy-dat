import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const initial = { zoom: 1, tilt: 53, yaw: 9, angle: 90, x: 0, y: 0 }
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const arrows = { ArrowRight: [26, 0], ArrowLeft: [-26, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }

function gap(pointers) {
  const [a, b] = pointers.values()
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function useViewer(start = 'studio') {
  const [view, setView] = useState(start)
  const [camera, setCamera] = useState(initial)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const stage = useRef(null)
  const frame = useRef(0)
  const fingers = useRef(new Map())
  const model = view === 'studio'

  function select(next) {
    cancelAnimationFrame(frame.current)
    fingers.current.clear()
    setView(next)
    setCamera(initial)
  }

  function replay() {
    select('studio')
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return
    setCamera({ ...initial, angle: 0 })
    const start = performance.now() + 450
    function step(time) {
      const f = clamp((time - start) / 2300, 0, 1)
      const angle = 90 * Math.sin(f * Math.PI / 2)
      setCamera(old => ({ ...old, angle }))
      if (f < 1) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }

  function magnify(ratio) {
    setCamera(old => {
      const zoom = clamp(old.zoom * ratio, 0.65, 2.85)
      return { ...old, zoom, x: zoom <= 1 ? 0 : old.x, y: zoom <= 1 ? 0 : old.y }
    })
  }

  function drag(dx, dy, pan) {
    setCamera(old => {
      if (pan || !model) {
        const maxX = size.w * old.zoom * 0.46
        const maxY = size.h * old.zoom * 0.46
        return { ...old, x: clamp(old.x + dx, -maxX, maxX), y: clamp(old.y + dy, -maxY, maxY) }
      }
      return { ...old, yaw: old.yaw + dx * 0.45, tilt: clamp(old.tilt - dy * 0.36, 6, 84) }
    })
  }

  function onPointerDown(e) {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function onPointerMove(e) {
    const pointers = fingers.current
    const old = pointers.get(e.pointerId)
    if (!old) return
    const before = pointers.size === 2 && gap(pointers)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (before) magnify(gap(pointers) / before)
    else if (pointers.size === 1) drag(e.clientX - old.x, e.clientY - old.y, e.shiftKey || camera.zoom > 1.25)
  }
  function release(e) {
    fingers.current.delete(e.pointerId)
  }
  function onKeyDown(e) {
    if (e.key === '+' || e.key === '=') magnify(1.2)
    else if (e.key === '-') magnify(1 / 1.2)
    else if (e.key === 'Home') select(view)
    else if (Object.hasOwn(arrows, e.key)) drag(...arrows[e.key], e.shiftKey)
    else return
    e.preventDefault()
  }

  useLayoutEffect(() => {
    const element = stage.current
    function resize() {
      setSize({ w: element.clientWidth, h: element.clientHeight })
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
      magnify(Math.exp(-0.0015 * e.deltaY))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', wheel)
      cancelAnimationFrame(frame.current)
    }
  }, [])

  const handlers = {
    ref: stage, onPointerDown, onPointerMove, onKeyDown,
    onLostPointerCapture: release, onPointerUp: release, onPointerCancel: release,
  }
  return { view, camera, size, model, handlers, select, replay, magnify }
}
