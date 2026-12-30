import { useLayoutEffect, useState } from 'react'
import { advancePaper, duration } from './opening.js'

// Only the paper re-renders on each frame. The viewer keeps the elapsed time
// so switching to a flat face suspends the clock without rewinding the paper.
export function useOpening(viewer, pending, editing) {
  const { phase, setPhase, elapsed, printStatus, size } = viewer
  const ready = !pending && printStatus === 'ready' && size.w > 0 && size.h > 0
  const [time, setTime] = useState(0)
  useLayoutEffect(() => {
    if (editing && phase !== 'open') {
      setPhase('open')
      return
    }
    const closing = phase === 'closing'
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
      elapsed.current = advancePaper(elapsed.current, delta, closing)
      if (elapsed.current === (closing ? 0 : duration)) finish()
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
  }, [phase, setPhase, elapsed, ready, editing])

  if (phase === 'open' || editing) return duration
  return phase === 'closed' ? 0 : time
}
