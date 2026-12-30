import { useLayoutEffect, useState } from 'react'
import { closingDuration, closingPose, duration, openingPose } from './opening.js'

// Only the paper re-renders on each frame. The viewer keeps the elapsed time
// so switching to a flat face suspends the clock without rewinding the paper.
export function useOpening(viewer, pending, editing, portrait) {
  const { phase, setPhase, elapsed, printStatus, size, sound } = viewer
  const ready = !pending && printStatus === 'ready' && size.w > 0 && size.h > 0
  const [time, setTime] = useState(0)
  useLayoutEffect(() => {
    if (editing && phase !== 'open') {
      setPhase('open')
      return
    }
    const closing = phase === 'closing'
    const end = closing ? closingDuration : duration
    if (!closing && phase !== 'opening' && phase !== 'paused') return
    setTime(elapsed.current)
    if (!ready || phase === 'paused') return

    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finish = () => setPhase(closing ? 'closed' : 'open')
    if (media.matches) {
      finish()
      return
    }
    let frame, previous
    function tick(now) {
      const delta = Math.min(80, now - (previous ?? now))
      previous = now
      sound?.current?.tick(phase, elapsed.current, elapsed.current + delta)
      elapsed.current = Math.min(end, elapsed.current + delta)
      if (elapsed.current === end) finish()
      else {
        setTime(elapsed.current)
        frame = requestAnimationFrame(tick)
      }
    }
    frame = requestAnimationFrame(tick)
    media.addEventListener?.('change', finish)
    return () => {
      cancelAnimationFrame(frame)
      media.removeEventListener?.('change', finish)
    }
  }, [phase, setPhase, elapsed, ready, editing, sound])

  if (phase === 'open' || editing) return openingPose(duration, portrait)
  if (phase === 'closing') return closingPose(time, portrait)
  return openingPose(phase === 'closed' ? 0 : time, portrait)
}
