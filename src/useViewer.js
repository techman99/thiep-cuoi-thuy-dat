import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { preparePrint } from './printAssets.js'

const initialCamera = { zoom: 1, tilt: 0, yaw: 0, x: 0, y: 0 }
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const lerp = (a, b, t) => a + (b - a) * t
const easeOutCubic = t => 1 - (1 - t) ** 3
const easeOutQuart = t => 1 - (1 - t) ** 4
const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeInOutSine = t => -(Math.cos(Math.PI * t) - 1) / 2
const sub = (t, a, b) => clamp((t - a) / (b - a), 0, 1)

const arrows = { ArrowRight: [26, 0], ArrowLeft: [-26, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }
const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

function animate(duration, update) {
  let frame, previous, elapsed = 0
  function step(time) {
    elapsed += Math.min(64, time - (previous ?? time))
    previous = time
    const progress = duration <= 0 ? 1 : Math.min(1, elapsed / duration)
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

// Compute the canonical 3D pose vector for every unboxing phase & focused card view.
export function poseForState({ view = 'studio', phase = 'open', portrait = false, mobile = false }) {
  if (phase === 'front') {
    return {
      fitW: mobile ? 405 : 455, fitH: mobile ? 555 : 610,
      camTilt: 10, camYaw: -1.4, aimY: -6,
      envX: 0, envY: 0, envZ: 6, envRotZ: -1.2, envFlip: 0, envScale: 1, envOpacity: 1,
      flapAngle: 0, sealRelease: 0,
      popX: 0, popY: 8, popZ: 4, popRotZ: 0, popFlip: 0, popScale: 0.98, popOpacity: 0, angle: 0,
      cerX: 0, cerY: 12, cerZ: 2.6, cerRotZ: 0, cerScale: 0.98, cerOpacity: 0,
    }
  }

  if (phase === 'sealed') {
    return {
      fitW: mobile ? 405 : 455, fitH: mobile ? 555 : 610,
      camTilt: 12, camYaw: 1, aimY: -4,
      envX: 0, envY: 0, envZ: 6, envRotZ: 0.8, envFlip: 180, envScale: 1, envOpacity: 1,
      flapAngle: 0, sealRelease: 0,
      popX: 0, popY: 8, popZ: 4, popRotZ: 0, popFlip: 0, popScale: 0.98, popOpacity: 0, angle: 0,
      cerX: 0, cerY: 12, cerZ: 2.6, cerRotZ: 0, cerScale: 0.98, cerOpacity: 0,
    }
  }

  if (phase === 'peek') {
    return {
      fitW: mobile ? 430 : 485, fitH: mobile ? 650 : 700,
      camTilt: 13.5, camYaw: 0, aimY: 14,
      envX: 0, envY: 56, envZ: 0, envRotZ: 0, envFlip: 180, envScale: 1, envOpacity: 1,
      flapAngle: 172, sealRelease: 1,
      popX: -3, popY: -26, popZ: 4.0, popRotZ: -0.9, popFlip: 0, popScale: 1, popOpacity: 1, angle: 0,
      cerX: 7, cerY: -6, cerZ: 2.6, cerRotZ: 1.9, cerScale: 1, cerOpacity: 1,
    }
  }

  // Opened states: either 3D tabletop ('studio') or focused physical card reading views.
  if (view === 'vuquy') {
    return {
      fitW: mobile ? 342 : 372, fitH: mobile ? 478 : 515,
      camTilt: 0, camYaw: 0, aimY: 0,
      envX: -660, envY: 45, envZ: 1, envRotZ: -8, envFlip: 0, envScale: 0.92, envOpacity: 0.14,
      flapAngle: 0, sealRelease: 1,
      popX: -395, popY: 32, popZ: 2, popRotZ: -4, popFlip: 0, popScale: 0.94, popOpacity: 0.2, angle: 90,
      cerX: 0, cerY: 0, cerZ: 26, cerRotZ: 0, cerScale: 1, cerOpacity: 1,
    }
  }

  if (view === 'bottom') {
    return {
      fitW: mobile ? 352 : 384, fitH: mobile ? 490 : 528,
      camTilt: 0, camYaw: 0, aimY: 0,
      envX: -415, envY: 20, envZ: 2, envRotZ: -6, envFlip: 0, envScale: 0.94, envOpacity: 0.18,
      flapAngle: 0, sealRelease: 1,
      popX: 0, popY: 0, popZ: 26, popRotZ: 0, popFlip: 0, popScale: 1, popOpacity: 1, angle: 90,
      cerX: 410, cerY: 26, cerZ: 2, cerRotZ: 7, cerScale: 0.94, cerOpacity: 0.18,
    }
  }

  if (view === 'front') {
    return {
      fitW: mobile ? 352 : 384, fitH: mobile ? 490 : 528,
      camTilt: 0, camYaw: 0, aimY: 0,
      envX: -415, envY: 22, envZ: 2, envRotZ: -6, envFlip: 0, envScale: 0.94, envOpacity: 0.18,
      flapAngle: 0, sealRelease: 1,
      popX: 0, popY: 0, popZ: 26, popRotZ: 0, popFlip: 0, popScale: 1, popOpacity: 1, angle: 0,
      cerX: 410, cerY: 28, cerZ: 2, cerRotZ: 7, cerScale: 0.94, cerOpacity: 0.18,
    }
  }

  if (view === 'back') {
    return {
      fitW: mobile ? 352 : 384, fitH: mobile ? 490 : 528,
      camTilt: 0, camYaw: 0, aimY: 0,
      envX: -415, envY: 22, envZ: 2, envRotZ: -6, envFlip: 0, envScale: 0.94, envOpacity: 0.16,
      flapAngle: 0, sealRelease: 1,
      popX: 0, popY: 0, popZ: 26, popRotZ: 0, popFlip: 180, popScale: 1, popOpacity: 1, angle: 0,
      cerX: 410, cerY: 28, cerZ: 2, cerRotZ: 7, cerScale: 0.94, cerOpacity: 0.16,
    }
  }

  if (view === 'envelope') {
    return {
      fitW: mobile ? 372 : 406, fitH: mobile ? 508 : 548,
      camTilt: 0, camYaw: 0, aimY: 0,
      envX: 0, envY: 0, envZ: 26, envRotZ: 0, envFlip: 0, envScale: 1, envOpacity: 1,
      flapAngle: 0, sealRelease: 1,
      popX: 420, popY: 26, popZ: 2, popRotZ: 4, popFlip: 0, popScale: 0.94, popOpacity: 0.18, angle: 90,
      cerX: 720, cerY: 42, cerZ: 1, cerRotZ: 8, cerScale: 0.92, cerOpacity: 0.14,
    }
  }

  if (view === 'envBack') {
    return {
      fitW: mobile ? 372 : 406, fitH: mobile ? 508 : 548,
      camTilt: 0, camYaw: 0, aimY: 0,
      envX: 0, envY: 0, envZ: 26, envRotZ: 0, envFlip: 180, envScale: 1, envOpacity: 1,
      flapAngle: 0, sealRelease: 0,
      popX: 420, popY: 26, popZ: 2, popRotZ: 4, popFlip: 0, popScale: 0.94, popOpacity: 0.14, angle: 90,
      cerX: 720, cerY: 42, cerZ: 1, cerRotZ: 8, cerScale: 0.92, cerOpacity: 0.1,
    }
  }

  // Default 'studio': full 3-piece wedding suite arranged on the tabletop with 3D Pop-Up unfolded.
  return {
    fitW: portrait ? (mobile ? 660 : 700) : 1260,
    fitH: portrait ? 1090 : 835,
    camTilt: 25,
    camYaw: portrait ? 0 : 8,
    aimY: portrait ? -118 : -42,
    envX: portrait ? -144 : -382,
    envY: portrait ? 386 : 30,
    envZ: 2,
    envRotZ: portrait ? -5.5 : -6.5,
    envFlip: 0,
    envScale: portrait ? 0.65 : 1,
    envOpacity: 1,
    flapAngle: 0,
    sealRelease: 1,
    popX: 0,
    popY: portrait ? -16 : 40,
    popZ: 10,
    popRotZ: 0,
    popFlip: 0,
    popScale: 1,
    popOpacity: 1,
    angle: 90,
    cerX: portrait ? 144 : 374,
    cerY: portrait ? 396 : 38,
    cerZ: 3,
    cerRotZ: portrait ? 6 : 7,
    cerScale: portrait ? 0.66 : 1,
    cerOpacity: 1,
  }
}

function interpolatePoses(from, to, t, arcZ = 0, envArcZ = 0) {
  const e = easeInOutCubic(t)
  const out = {}
  for (const key of Object.keys(to)) {
    out[key] = lerp(from[key] ?? to[key], to[key], e)
  }
  if (arcZ) out.popZ += Math.sin(Math.PI * t) * arcZ
  if (envArcZ) out.envZ += Math.sin(Math.PI * t) * envArcZ
  return out
}

// Multi-phase physical extraction trajectory from 'peek' (u=0) to 'open' studio (u=1)
// ensuring cards clear the top of the envelope pocket completely before rising in Z.
export function extractionPose(u, targetStudio, peekPose) {
  const slideOut = easeInOutSine(sub(u, 0, 0.44))
  const arrange = easeInOutCubic(sub(u, 0.40, 0.88))
  const blossom = easeInOutSine(sub(u, 0.52, 1.0))

  // Midpoint apex (cards pulled clear above the envelope pocket)
  const midFitW = Math.max(peekPose.fitW, lerp(peekPose.fitW, targetStudio.fitW, 0.42))
  const midFitH = 960

  if (u <= 0.44) {
    return {
      ...peekPose,
      fitW: lerp(peekPose.fitW, midFitW, slideOut),
      fitH: lerp(peekPose.fitH, midFitH, slideOut),
      camTilt: lerp(peekPose.camTilt, 16, slideOut),
      aimY: lerp(peekPose.aimY, 10, slideOut),
      envY: lerp(peekPose.envY, 248, slideOut),
      popY: lerp(peekPose.popY, -276, slideOut),
      popRotZ: lerp(peekPose.popRotZ, -1.6, slideOut),
      cerY: lerp(peekPose.cerY, -254, slideOut),
      cerX: lerp(peekPose.cerX, 16, slideOut),
      cerRotZ: lerp(peekPose.cerRotZ, 3.2, slideOut),
      angle: 0,
    }
  }

  const envTurn = easeInOutCubic(sub(u, 0.44, 0.86))
  return {
    fitW: lerp(midFitW, targetStudio.fitW, arrange),
    fitH: lerp(midFitH, targetStudio.fitH, arrange),
    camTilt: lerp(16, targetStudio.camTilt, arrange),
    camYaw: lerp(0, targetStudio.camYaw, arrange),
    aimY: lerp(10, targetStudio.aimY, arrange),

    envX: lerp(0, targetStudio.envX, arrange),
    envY: lerp(248, targetStudio.envY, arrange),
    envZ: lerp(0, targetStudio.envZ, arrange) + Math.sin(Math.PI * envTurn) * 42,
    envRotZ: lerp(0, targetStudio.envRotZ, arrange),
    envFlip: lerp(180, targetStudio.envFlip, envTurn),
    envScale: lerp(1, targetStudio.envScale, arrange),
    envOpacity: 1,
    flapAngle: lerp(172, 0, easeOutCubic(sub(u, 0.42, 0.78))),
    sealRelease: 1,

    popX: lerp(-3, targetStudio.popX, arrange),
    popY: lerp(-276, targetStudio.popY, arrange),
    popZ: lerp(4.0, targetStudio.popZ, easeOutCubic(sub(u, 0.44, 0.62))),
    popRotZ: lerp(-1.6, targetStudio.popRotZ, arrange),
    popFlip: 0,
    popScale: 1,
    popOpacity: 1,
    angle: blossom * 90,

    cerX: lerp(16, targetStudio.cerX, arrange),
    cerY: lerp(-254, targetStudio.cerY, arrange),
    cerZ: lerp(2.6, targetStudio.cerZ, easeOutCubic(sub(u, 0.46, 0.68))),
    cerRotZ: lerp(3.2, targetStudio.cerRotZ, arrange),
    cerScale: lerp(1, targetStudio.cerScale, arrange),
    cerOpacity: 1,
  }
}

export function useViewer(start = 'studio') {
  const initialPhase = start === 'studio' && !reducedMotion() ? 'front' : 'open'
  const [view, setView] = useState(start)
  const [unboxPhase, setUnboxPhase] = useState(initialPhase)
  const [camera, setCamera] = useState(initialCamera)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [printStatus, setPrintStatus] = useState('loading')
  const [hover, setHover] = useState({ x: 0, y: 0 })
  const [pullOffset, setPullOffset] = useState(0)

  const portrait = size.h - 58 > size.w * 1.15
  const mobile = size.w > 0 && size.w <= 960

  const [pose, setPose] = useState(() =>
    poseForState({ view: start, phase: initialPhase, portrait: false, mobile: false }),
  )

  const stage = useRef(null)
  const camRef = useRef(initialCamera)
  const poseRef = useRef(pose)
  const phaseRef = useRef(initialPhase)
  const viewRef = useRef(start)
  const camMotion = useRef(null)
  const poseMotion = useRef(null)
  const fingers = useRef(new Map())
  const gesture = useRef(null)

  const model = view === 'studio'

  function commitPose(next) {
    poseRef.current = next
    setPose(next)
  }

  function placeCam(next, renderZoom) {
    camRef.current = next
    setCamera(renderZoom ? { ...next, renderZoom } : next)
  }

  // Keep layout-dependent resting coordinates updated when resizing if no tween is active.
  useLayoutEffect(() => {
    if (poseMotion.current || size.w === 0) return
    commitPose(poseForState({ view: viewRef.current, phase: phaseRef.current, portrait, mobile }))
  }, [portrait, mobile, size.w])

  useLayoutEffect(() => {
    let active = true
    preparePrint(stage.current, document.fonts).then(
      () => { if (active) setPrintStatus('ready') },
      () => { if (active) setPrintStatus('error') },
    )
    return () => { active = false }
  }, [])

  function moveCamTo(to, duration = 0) {
    camMotion.current?.cancel()
    camMotion.current = null
    const from = camRef.current
    if (!duration || reducedMotion()) {
      placeCam(to)
      return
    }
    const turn = ((from.yaw - to.yaw) % 360 + 540) % 360 - 180
    const renderZoom = Math.max(from.zoom, to.zoom)
    placeCam(from, renderZoom)
    const cancel = animate(duration, t => {
      if (t === 1) {
        camMotion.current = null
        placeCam(to)
        return
      }
      const rem = (1 - t) ** 3
      placeCam({
        zoom: to.zoom + (from.zoom - to.zoom) * rem,
        x: to.x + (from.x - to.x) * rem,
        y: to.y + (from.y - to.y) * rem,
        tilt: to.tilt + (from.tilt - to.tilt) * rem,
        yaw: to.yaw + turn * rem,
      }, renderZoom)
    })
    camMotion.current = { cancel, to }
  }

  function tweenPoseTo(target, duration = 680, { arcZ = 0, envArcZ = 0, onDone } = {}) {
    poseMotion.current?.cancel()
    poseMotion.current = null
    if (!duration || reducedMotion()) {
      commitPose(target)
      onDone?.()
      return
    }
    const from = { ...poseRef.current }
    const cancel = animate(duration, t => {
      if (t === 1) {
        poseMotion.current = null
        commitPose(target)
        onDone?.()
        return
      }
      commitPose(interpolatePoses(from, target, t, arcZ, envArcZ))
    })
    poseMotion.current = { cancel }
  }

  // Step 1 -> Step 2: Flip envelope 180 deg to show the embossed wax seal
  function flipToSeal() {
    if (phaseRef.current !== 'front') return
    phaseRef.current = 'sealed'
    setUnboxPhase('sealed')
    setHover({ x: 0, y: 0 })
    const target = poseForState({ view: 'studio', phase: 'sealed', portrait, mobile })
    tweenPoseTo(target, 860, { envArcZ: 74 })
  }

  // Step 2 -> Step 3: Release wax seal, hinge curved top flap open, slide cards up to peek
  function openWaxSeal() {
    if (phaseRef.current !== 'sealed') return
    phaseRef.current = 'peek'
    setUnboxPhase('peek')
    setHover({ x: 0, y: 0 })
    const from = { ...poseRef.current }
    const target = poseForState({ view: 'studio', phase: 'peek', portrait, mobile })
    poseMotion.current?.cancel()
    if (reducedMotion()) {
      commitPose(target)
      return
    }
    const cancel = animate(960, t => {
      const sealT = easeOutCubic(sub(t, 0, 0.52))
      const flapT = easeInOutCubic(sub(t, 0.14, 0.78))
      const peekT = easeOutQuart(sub(t, 0.40, 1.0))
      const frameT = easeInOutCubic(t)
      const next = {
        ...target,
        fitW: lerp(from.fitW, target.fitW, frameT),
        fitH: lerp(from.fitH, target.fitH, frameT),
        camTilt: lerp(from.camTilt, target.camTilt, frameT),
        camYaw: lerp(from.camYaw, target.camYaw, frameT),
        aimY: lerp(from.aimY, target.aimY, frameT),
        envY: lerp(from.envY, target.envY, frameT),
        envRotZ: lerp(from.envRotZ, target.envRotZ, frameT),
        sealRelease: sealT,
        flapAngle: lerp(from.flapAngle, 172, flapT),
        popOpacity: t > 0.16 ? 1 : 0,
        cerOpacity: t > 0.16 ? 1 : 0,
        popX: lerp(0, target.popX, peekT),
        popY: lerp(target.envY + 8, target.popY, peekT),
        popRotZ: lerp(0, target.popRotZ, peekT),
        cerX: lerp(0, target.cerX, peekT),
        cerY: lerp(target.envY + 12, target.cerY, peekT),
        cerRotZ: lerp(0, target.cerRotZ, peekT),
      }
      if (t === 1) {
        poseMotion.current = null
        commitPose(target)
      } else {
        commitPose(next)
      }
    })
    poseMotion.current = { cancel }
  }

  // Step 3 -> Step 4: Pull cards completely out of envelope, arrange suite, and unfold 3D Pop-Up
  function extractCards(startProgress = 0, targetView = 'studio') {
    phaseRef.current = 'open'
    viewRef.current = targetView
    setUnboxPhase('open')
    setView(targetView)
    setPullOffset(0)
    setHover({ x: 0, y: 0 })
    moveCamTo(initialCamera, 400)

    const peekPose = poseForState({ view: 'studio', phase: 'peek', portrait, mobile })
    const studioPose = poseForState({ view: 'studio', phase: 'open', portrait, mobile })
    const finalPose = targetView === 'studio'
      ? studioPose
      : poseForState({ view: targetView, phase: 'open', portrait, mobile })

    poseMotion.current?.cancel()
    if (reducedMotion()) {
      commitPose(finalPose)
      return
    }
    const u0 = clamp(startProgress * 0.36, 0, 0.36)
    const duration = Math.round(2250 * (1 - u0 * 0.55))
    const cancel = animate(duration, t => {
      const u = lerp(u0, 1, t)
      const current = extractionPose(u, studioPose, peekPose)
      if (t === 1) {
        poseMotion.current = null
        commitPose(studioPose)
        if (targetView !== 'studio') {
          tweenPoseTo(finalPose, 620, {
            arcZ: targetView === 'back' ? 68 : 18,
            envArcZ: targetView === 'envBack' ? 68 : 0,
          })
        }
      } else {
        commitPose(current)
      }
    })
    poseMotion.current = { cancel }
  }

  // Quick 1-click full unbox from 'front' or 'sealed' straight to 'open'
  function skipUnbox(targetView = 'studio') {
    if (phaseRef.current === 'open') {
      select(targetView)
      return
    }
    if (phaseRef.current === 'peek') {
      extractCards(0, targetView)
      return
    }
    const startFlip = poseRef.current.envFlip
    phaseRef.current = 'open'
    viewRef.current = targetView
    setUnboxPhase('open')
    setView(targetView)
    setHover({ x: 0, y: 0 })
    moveCamTo(initialCamera, 350)

    const peekPose = poseForState({ view: 'studio', phase: 'peek', portrait, mobile })
    const studioPose = poseForState({ view: 'studio', phase: 'open', portrait, mobile })
    const finalPose = targetView === 'studio'
      ? studioPose
      : poseForState({ view: targetView, phase: 'open', portrait, mobile })

    poseMotion.current?.cancel()
    if (reducedMotion()) {
      commitPose(finalPose)
      return
    }
    const from = { ...poseRef.current }
    const cancel = animate(2450, t => {
      if (t < 0.34) {
        const p = sub(t, 0, 0.34)
        const flipE = easeInOutCubic(sub(p, 0, 0.65))
        const flapE = easeOutCubic(sub(p, 0.38, 1))
        const peekE = easeOutCubic(sub(p, 0.55, 1))
        commitPose({
          ...peekPose,
          fitW: lerp(from.fitW, peekPose.fitW, p),
          fitH: lerp(from.fitH, peekPose.fitH, p),
          envFlip: lerp(startFlip, 180, flipE),
          envZ: lerp(from.envZ, 0, p) + (startFlip < 90 ? Math.sin(Math.PI * flipE) * 64 : 0),
          envY: lerp(from.envY, peekPose.envY, flapE),
          sealRelease: easeOutCubic(sub(p, 0.3, 0.85)),
          flapAngle: lerp(0, 172, flapE),
          popOpacity: p > 0.42 ? 1 : 0,
          cerOpacity: p > 0.42 ? 1 : 0,
          popY: lerp(peekPose.envY + 8, peekPose.popY, peekE),
          cerY: lerp(peekPose.envY + 12, peekPose.cerY, peekE),
          angle: 0,
        })
      } else {
        const u = sub(t, 0.34, 1)
        const current = extractionPose(u, studioPose, peekPose)
        if (t === 1) {
          poseMotion.current = null
          commitPose(studioPose)
          if (targetView !== 'studio') {
            tweenPoseTo(finalPose, 560, {
              arcZ: targetView === 'back' ? 68 : 18,
              envArcZ: targetView === 'envBack' ? 68 : 0,
            })
          }
        } else {
          commitPose(current)
        }
      }
    })
    poseMotion.current = { cancel }
  }

  function advanceUnbox() {
    if (phaseRef.current === 'front') flipToSeal()
    else if (phaseRef.current === 'sealed') openWaxSeal()
    else if (phaseRef.current === 'peek') extractCards(pullOffset, 'studio')
  }

  // Tuck everything cleanly back into the sealed front envelope so guests can replay anytime
  function replayUnbox() {
    fingers.current.clear()
    phaseRef.current = 'front'
    viewRef.current = 'studio'
    setUnboxPhase('front')
    setView('studio')
    setPullOffset(0)
    moveCamTo(initialCamera, 450)
    const target = poseForState({ view: 'studio', phase: 'front', portrait, mobile })
    tweenPoseTo(target, 780, { envArcZ: 45 })
  }

  function reset() {
    fingers.current.clear()
    moveCamTo(initialCamera, 420)
  }

  function select(next) {
    fingers.current.clear()
    if (phaseRef.current !== 'open') {
      skipUnbox(next)
      return
    }
    if (next === viewRef.current) {
      reset()
      return
    }
    const prev = viewRef.current
    viewRef.current = next
    setView(next)
    moveCamTo(initialCamera, 520)
    const target = poseForState({ view: next, phase: 'open', portrait, mobile })
    const popFlipChange = Math.abs((poseRef.current.popFlip ?? 0) - target.popFlip) > 30
    const envFlipChange = Math.abs((poseRef.current.envFlip ?? 0) - target.envFlip) > 30
    const duration = popFlipChange || envFlipChange ? 780 : (prev === 'studio' || next === 'studio' ? 720 : 620)
    tweenPoseTo(target, duration, {
      arcZ: popFlipChange ? 72 : 16,
      envArcZ: envFlipChange ? 72 : 0,
    })
  }

  function flipCard() {
    if (phaseRef.current !== 'open') {
      advanceUnbox()
      return
    }
    if (viewRef.current === 'envelope') select('envBack')
    else if (viewRef.current === 'envBack') select('envelope')
    else if (viewRef.current === 'back') select('front')
    else select('back')
  }

  function magnify(ratio, smooth = true) {
    const old = (smooth && camMotion.current?.to) || camRef.current
    const zoom = clamp(old.zoom * ratio, 0.68, 2.85)
    moveCamTo({ ...old, zoom, x: zoom <= 1 ? 0 : old.x, y: zoom <= 1 ? 0 : old.y }, smooth ? 300 : 0)
  }

  function drag(dx, dy, pan) {
    const old = camRef.current
    if (pan || !model || phaseRef.current !== 'open') {
      const maxX = size.w * old.zoom * 0.46
      const maxY = size.h * old.zoom * 0.46
      moveCamTo({ ...old, x: clamp(old.x + dx, -maxX, maxX), y: clamp(old.y + dy, -maxY, maxY) })
    } else {
      moveCamTo({
        ...old,
        yaw: old.yaw - dx * 0.42,
        tilt: clamp(old.tilt - dy * 0.34, -19, 54),
      })
    }
  }

  function onPointerDown(e) {
    if (e.button && e.button !== 0) return
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.current.size === 1) {
      gesture.current = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        captured: false,
        mode: phaseRef.current === 'peek' ? 'pull' : phaseRef.current !== 'open' ? 'unbox' : 'camera',
      }
    } else if (fingers.current.size === 2) {
      e.currentTarget.setPointerCapture?.(e.pointerId)
      if (gesture.current) gesture.current.mode = 'pinch'
    }
  }

  function onPointerMove(e) {
    const pointers = fingers.current
    const old = pointers.get(e.pointerId)
    if (!old) {
      // Gentle desktop parallax sheen on the envelope before opening
      if (e.pointerType === 'mouse' && phaseRef.current !== 'open' && size.w > 0 && size.h > 0) {
        const rect = e.currentTarget.getBoundingClientRect()
        const nx = clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1)
        const ny = clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1)
        setHover({ x: nx, y: ny })
      }
      return
    }

    const before = pointers.size === 2 && gap(pointers)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (before) {
      magnify(gap(pointers) / before, false)
      return
    }

    const g = gesture.current
    if (!g || pointers.size !== 1) return
    const totalDx = e.clientX - g.startX
    const totalDy = e.clientY - g.startY
    const dist = Math.hypot(totalDx, totalDy)

    if (!g.captured && dist > 6) {
      g.captured = true
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }
    if (!g.captured) return

    if (g.mode === 'pull' && phaseRef.current === 'peek') {
      // Upward swipe directly slides the cards out of the envelope throat in real time!
      const progress = clamp(-totalDy / 190, -0.08, 1)
      setPullOffset(Math.max(0, progress))
      const peekPose = poseForState({ view: 'studio', phase: 'peek', portrait, mobile })
      const studioPose = poseForState({ view: 'studio', phase: 'open', portrait, mobile })
      if (progress >= 0) {
        commitPose(extractionPose(progress * 0.36, studioPose, peekPose))
      }
      if (progress >= 0.88) {
        g.mode = 'done'
        extractCards(progress, 'studio')
      }
      return
    }

    if (g.mode === 'unbox') {
      // Horizontal swipe flips the envelope between front and sealed back
      if (phaseRef.current === 'front' && Math.abs(totalDx) > 52) {
        g.mode = 'done'
        flipToSeal()
      } else if (phaseRef.current === 'sealed' && (totalDy < -48 || Math.abs(totalDx) > 64)) {
        g.mode = 'done'
        openWaxSeal()
      }
      return
    }

    if (g.mode === 'camera') {
      drag(e.clientX - old.x, e.clientY - old.y, e.shiftKey || camRef.current.zoom > 1.28)
    }
  }

  function release(e) {
    const g = gesture.current
    fingers.current.delete(e.pointerId)
    if (g && g.id === e.pointerId) {
      if (g.mode === 'pull' && phaseRef.current === 'peek' && g.captured) {
        const dy = e.clientY - g.startY
        const progress = clamp(-dy / 190, 0, 1)
        if (progress >= 0.2) {
          extractCards(progress, 'studio')
        } else {
          setPullOffset(0)
          tweenPoseTo(poseForState({ view: 'studio', phase: 'peek', portrait, mobile }), 300)
        }
      }
      gesture.current = null
    }
  }

  function onPointerLeave() {
    if (fingers.current.size === 0) setHover({ x: 0, y: 0 })
  }

  function onKeyDown(e) {
    if ((e.key === 'Enter' || e.key === ' ') && phaseRef.current !== 'open') {
      if (e.target === e.currentTarget) {
        e.preventDefault()
        advanceUnbox()
      }
      return
    }
    if (e.key === '+' || e.key === '=') magnify(1.2)
    else if (e.key === '-') magnify(1 / 1.2)
    else if (e.key === 'Home') reset()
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
      if (phaseRef.current === 'peek' && e.deltaY > 28) {
        extractCards(0.25, 'studio')
        return
      }
      magnify(Math.exp(-0.0015 * e.deltaY), false)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', wheel)
      camMotion.current?.cancel()
      poseMotion.current?.cancel()
    }
  }, [])

  const handlers = {
    ref: stage,
    onPointerDown,
    onPointerMove,
    onPointerLeave,
    onKeyDown,
    onLostPointerCapture: release,
    onPointerUp: release,
    onPointerCancel: release,
  }

  return {
    view,
    unboxPhase,
    pose,
    hover,
    pullOffset,
    camera: {
      ...camera,
      tilt: pose.camTilt + camera.tilt,
      yaw: pose.camYaw + camera.yaw,
      angle: pose.angle,
    },
    size,
    model,
    printStatus,
    handlers,
    select,
    reset,
    magnify,
    advanceUnbox,
    skipUnbox,
    replayUnbox,
    flipCard,
    openWaxSeal,
  }
}
