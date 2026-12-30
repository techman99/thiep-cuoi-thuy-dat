import { useLayoutEffect, useState } from 'react'
import { duration, pullEnd } from './opening.js'

// This clock lives on the mounted paper, so the header, editor and controls
// don't re-render on each frame. Start again only for a new face or a replay.
export function useOpening(viewer, pending, editing) {
  const { opening, replay, printStatus, size } = viewer
  const ready = !pending && printStatus === 'ready' && size.w > 0 && size.h > 0
  const [time, setTime] = useState(0)
  useLayoutEffect(() => {
    if (!ready) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let current = 0, frame, previous
    let paused = false, hand = null
    function stop() {
      cancelAnimationFrame(frame)
      previous = undefined
    }
    function seek(next) {
      current = Math.max(0, Math.min(duration, next))
      setTime(current)
    }
    function tick(now) {
      seek(current + Math.min(80, now - (previous ?? now)))
      previous = now
      if (current < duration) frame = requestAnimationFrame(tick)
    }
    function play() {
      stop()
      if (!paused && !hand && current < duration) frame = requestAnimationFrame(tick)
    }
    function finish() {
      stop()
      hand = null
      seek(duration)
    }
    // Pull through the long edge while the invitation is inside. Once clear,
    // horizontal movement orbits again. Vertical movement scrubs the full path.
    const controls = {
      finish,
      hold() {
        if (current >= duration) return
        stop()
        const { clientWidth, clientHeight } = viewer.handlers.ref.current
        hand = {
          start: current, x: 0, y: 0, distance: Math.max(180, clientHeight * .62),
          travel: Math.max(120, Math.min(clientWidth * .45, clientHeight * .46)),
        }
      },
      pull(dx, dy) {
        if (!hand) return false
        hand.x += dx
        hand.y += dy
        if (!hand.axis && Math.hypot(hand.x, hand.y) >= 5) {
          if (Math.abs(hand.x) > Math.abs(hand.y)) hand.axis = hand.start < pullEnd ? 'draw' : 'orbit'
          else hand.axis = 'open'
        }
        if (hand.axis === 'orbit') return false
        if (hand.axis === 'draw') {
          const delta = hand.x * Math.max(1240, pullEnd - hand.start) / hand.travel
          seek(Math.min(pullEnd, hand.start + delta))
        }
        if (hand.axis === 'open') seek(hand.start - hand.y * duration / hand.distance)
        return true
      },
      release() {
        if (!hand) return
        hand = null
        play()
      },
      toggle() {
        paused = !paused
        play()
      },
    }
    opening.current = controls
    if (media.matches) finish()
    else {
      seek(0)
      play()
    }
    media.addEventListener?.('change', finish)
    return () => {
      stop()
      media.removeEventListener?.('change', finish)
      opening.current = null
    }
  }, [ready, replay, opening])
  useLayoutEffect(() => {
    if (editing && ready) opening.current?.finish()
  }, [editing, ready, replay, opening])
  return time
}
