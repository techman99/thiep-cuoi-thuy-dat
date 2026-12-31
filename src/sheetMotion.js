import { flapDepth } from './opening.js'

const matrix = node => new DOMMatrix(getComputedStyle(node).transform)

// The turntable, bundle and each piece share their centre. Compose the current
// CSS transforms so the first frame also matches a panned or half-open set.
function sheetOrigin(studio, print, view) {
  const envelope = view === 'envelope' || view === 'envBack'
  const packed = !envelope && studio.hasAttribute('data-packed')
  const selector = packed || envelope ? '.env-3d' : view === 'vuquy' ? '.vuquy-3d' : '.popup-card-3d'
  const piece = studio.querySelector(selector)
  let pose = matrix(studio.querySelector('.turntable-3d'))
    .multiply(matrix(studio.querySelector('.paper-bundle')))
    .multiply(matrix(piece))
  const edge = pose.m33 < 0 ? -1 : 1
  if (packed) {
    // With the outer face towards us, the long open edge is on the left.
    if (edge < 0) pose = pose.rotate(0, 180)
  } else if (view === 'front') {
    pose = pose.translate(0, 0, flapDepth(0)).multiply(matrix(piece.querySelector('.upper-front-cover')))
  } else if (view === 'bottom') {
    // Start at the visible page, including its depth.
    pose = pose.multiply(matrix(piece.querySelector('.lower-inside-face')))
  } else if (view === 'envelope') {
    pose = pose.multiply(matrix(piece.querySelector('.envelope-front')))
  }
  const scale = packed ? .91 * piece.offsetWidth / print.offsetWidth : 1
  return { origin: pose.scale(scale), piece, packed, edge }
}

const lift = 'cubic-bezier(.36,0,.66,.52)'
const land = 'cubic-bezier(.3,.47,.26,1)'
export const reverseFace = { back: 'bottom', bottom: 'back', envelope: 'envBack', envBack: 'envelope' }

// Close the real hinge first. At the exact folded position a single,
// equally detailed sheet lifts all the way to its final reading plane.
// For the thank-you side the folded card also turns over on its way up.
function focusCover(studio, reader, play, foldEnd, turned) {
  const print = reader.querySelector('.print')
  const cover = studio.querySelector('.upper-front-cover')
  const origin = sheetOrigin(studio, print, 'front').origin
  const rest = print.style.transform
  reader.style.perspective = studio.style.perspective
  if (turned) {
    // The back of this print carries the cover, so it starts face down on the
    // folded card. Pass through the edge-on position to turn by the short way.
    const closed = origin.rotate(0, 180).toString()
    play(print, [
      { transform: closed },
      { transform: closed, offset: foldEnd, easing: lift },
      { transform: `${rest} translateZ(35px) scale(.86) rotateY(90deg)`, offset: foldEnd + (1 - foldEnd) * .55, easing: land },
      { transform: rest },
    ])
  } else {
    play(print, [
      { transform: origin.toString() },
      { transform: origin.toString(), offset: foldEnd, easing: 'cubic-bezier(.37,0,.2,1)' },
      { transform: rest },
    ])
  }
  play(reader, [
    { visibility: 'hidden', easing: 'steps(1, end)' },
    { visibility: 'visible', offset: foldEnd },
    { visibility: 'visible' },
  ])
  // The cover alone lifts off the card. A turn takes the whole folded card and its shadow.
  const lifted = turned ? [studio.querySelector('.popup-card-3d'), studio.querySelector('.card-contact')] : [cover]
  for (const node of lifted) {
    play(node, [
      { visibility: 'visible' },
      { visibility: 'hidden', offset: foldEnd },
      { visibility: 'hidden' },
    ])
  }
  play(studio, [
    { opacity: 1, offset: foldEnd },
    { opacity: 0, offset: .94 },
    { opacity: 0 },
  ])
}

// Play the same hand-off backwards when the reader puts a sheet back.
function liftSheet(studio, reader, view, play) {
  const print = reader.querySelector('.print')
  const { origin, piece, packed, edge } = sheetOrigin(studio, print, view)
  const rest = print.style.transform
  reader.style.perspective = studio.style.perspective
  if (packed) {
    // Slide the sleeve away while the sheet is still behind its edge.
    const width = Math.min(print.getBoundingClientRect().width, reader.clientWidth)
    const narrow = reader.clientWidth < width * 1.65
    const draw = edge * width * (narrow ? .32 : .48)
    const scale = narrow ? .7 : 1
    const reach = new DOMMatrix().translate(draw, 0).scale(scale).multiply(origin)
    play(reader, [{ zIndex: -1 }, { zIndex: -1, offset: .38 }, { zIndex: 1, offset: .39 }])
    play(studio, [
      { transform: 'none', opacity: 1, easing: 'ease-in-out' },
      { transform: `translateX(${-draw * 1.13}px) scale(${scale})`, opacity: 1, offset: .38 },
      { transform: `translateX(${-draw * 1.55}px) scale(${scale})`, opacity: 0, offset: .67 },
      { opacity: 0 },
    ])
    play(print, [
      { transform: origin.toString(), easing: lift },
      { transform: reach.toString(), offset: .38, easing: land },
      { transform: rest },
    ])
  } else {
    // Interpolate directly between the two planes. No extra roll or
    // overshoot at either end, including when the animation runs in reverse.
    const attached = view === 'bottom'
    const hide = node => play(node, [{ visibility: 'hidden' }, { visibility: 'hidden' }])
    if (attached) {
      // The cutouts stand in front of the lower page. Keep them above it
      // until the sheet clears the pop-up, including on a reverse turn.
      hide(piece.querySelector('.lower-inside-face'))
      hide(piece.querySelector('.lower-back-face'))
      play(studio, [{ zIndex: 2 }, { zIndex: 2 }])
    } else {
      hide(studio.hasAttribute('data-packed') ? studio.querySelector('.paper-bundle') : piece)
    }
    play(studio, [
      { opacity: 1, offset: attached ? 0 : .09 },
      { opacity: 0, offset: attached ? .32 : .78 },
      { opacity: 0 },
    ])
    play(print, [
      { transform: origin.toString(), easing: 'cubic-bezier(.42,0,.24,1)' },
      { transform: rest },
    ])
  }
}

const order = ['vuquy', 'bottom', 'back', 'front', 'envelope', 'envBack']

function exchangeSheets(outgoing, incoming, from, to, play) {
  const sign = order.indexOf(to) > order.indexOf(from) ? 1 : -1
  const oldPage = outgoing.querySelector('.print')
  const newPage = incoming.querySelector('.print')
  const start = oldPage.style.transform
  const end = newPage.style.transform
  if (reverseFace[to] === from) {
    // Two sides of the same sheet turn together around a single axis.
    play(outgoing, [{ visibility: 'hidden' }, { visibility: 'hidden' }])
    play(newPage, [
      { transform: `${start} rotateY(${sign * 180}deg)`, easing: lift },
      { transform: `${end} translateZ(35px) rotateZ(${sign * 4}deg) scale(.86) rotateY(${sign * 90}deg)`, offset: .5, easing: land },
      { transform: end },
    ])
    return
  }
  // Change the stacking order while the sheets are apart.
  play(incoming, [{ zIndex: 0 }, { zIndex: 0, offset: .49 }, { zIndex: 2, offset: .51 }, { zIndex: 2 }])
  const narrow = incoming.clientWidth < newPage.getBoundingClientRect().width * 1.65
  const fan = side => `${end} translate3d(${side * (narrow ? 38 : 54)}%, -2%, 20px) rotateX(12deg) rotateY(${side * 15}deg) rotateZ(${side * 8}deg) scale(${narrow ? .62 : .84})`
  const stack = side => `${end} translate3d(${side * 5}%, 3%, -65px) rotateZ(${side * 4}deg) scale(.88)`
  play(oldPage, [
    { transform: start, easing: 'ease-in-out' },
    { transform: fan(-sign), offset: .5, easing: 'ease-in-out' },
    { transform: stack(-sign) },
  ])
  play(newPage, [
    { transform: stack(sign), easing: 'ease-in-out' },
    { transform: fan(sign), offset: .5, easing: 'ease-in-out' },
    { transform: end },
  ])
  play(outgoing, [{ opacity: 1, offset: .54 }, { opacity: 0, offset: .92 }, { opacity: 0 }])
  play(incoming, [{ opacity: 0 }, { opacity: 1, offset: .24 }, { opacity: 1 }])
}

export function moveSheet(outgoing, incoming, { view: from, progress }, to, finish, setFold) {
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  if (media.matches || !incoming.animate || !window.DOMMatrix || !incoming.clientWidth || !incoming.clientHeight) {
    finish()
    return
  }
  const returning = to === 'studio'
  const studio = returning ? incoming : from === 'studio' ? outgoing : null
  const sheet = returning ? outgoing : incoming
  const view = returning ? from : to
  // Out of its envelope, the card closes before showing either of its covers.
  const cover = studio && (view === 'front' || view === 'back') && !studio.hasAttribute('data-packed')
  const turned = cover && view === 'back'
  const angle = cover ? Number(studio.dataset.hingeAngle) : 0
  const foldTime = 1050 * angle / 90
  const readers = [outgoing, incoming].filter(node => node.classList.contains('reader'))
  for (const reader of readers) {
    reader.classList.add('moving')
    reader.style.perspective = '1350px'
  }
  const animations = []
  // Turning the folded card over takes a little longer than lifting it.
  const options = {
    duration: (studio ? 820 : 660) + (turned ? 260 : 0) + foldTime * .7,
    direction: returning ? 'reverse' : 'normal', fill: 'both',
  }
  const foldEnd = foldTime / options.duration
  const play = (node, frames) => animations.push(node.animate(frames, options))
  if (cover) focusCover(studio, sheet, play, foldEnd, turned)
  else if (studio) liftSheet(studio, sheet, view, play)
  else exchangeSheets(outgoing, incoming, from, to, play)
  if (progress != null) {
    const time = options.duration * (returning ? 1 - progress : progress)
    for (const animation of animations) animation.currentTime = time
  }
  // Drive the real cranes, struts and lotus from the same clock as the camera,
  // including when the user reverses the motion by tapping the previous tab.
  const reverse = sheet.querySelector('.sheet-reverse')
  let frame
  if (foldTime || reverse) {
    function sync() {
      if (foldTime) {
        const t = Math.min(1, animations[0].effect.getComputedTiming().progress / foldEnd)
        setFold(t * t * (3 - 2 * t))
      }
      // Some WebKit compositors flatten the two SVG layers. Keep the visible
      // side on top even when the turn starts from a tilted or rotated camera.
      if (reverse) reverse.style.zIndex = matrix(reverse.parentElement).m33 < 0 ? '2' : ''
      frame = requestAnimationFrame(sync)
    }
    sync()
  }
  animations[0].onfinish = finish
  media.addEventListener?.('change', finish)
  return () => {
    media.removeEventListener?.('change', finish)
    animations[0].onfinish = null
    if (frame != null) cancelAnimationFrame(frame)
    if (foldTime) setFold(0)
    if (reverse) reverse.style.zIndex = ''
    for (const animation of animations) animation.cancel()
    for (const reader of readers) {
      reader.classList.remove('moving')
      reader.style.perspective = ''
    }
  }
}
