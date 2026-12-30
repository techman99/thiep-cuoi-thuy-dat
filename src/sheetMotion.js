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
  } else if (view === 'back') {
    pose = pose.multiply(matrix(piece.querySelector('.lower-back-face')))
  } else if (view === 'bottom') {
    pose = pose.multiply(matrix(piece.querySelector('.lower-inside-face')))
  } else if (view === 'envelope') {
    pose = pose.multiply(matrix(piece.querySelector('.envelope-front')))
  }
  const scale = piece.offsetWidth / parseFloat(print.style.width) * (packed ? .91 : 1)
  return { origin: pose.scale(scale), piece, packed, edge }
}

const lift = 'cubic-bezier(.36,0,.66,.52)'
const land = 'cubic-bezier(.3,.47,.26,1)'
export const reverseFace = { back: 'bottom', bottom: 'back', envelope: 'envBack', envBack: 'envelope' }

// After the hinge closes, the print and cover follow the same camera path.
// Hand over while the card is still lifting, before it reaches reading size.
function focusCover(studio, reader, play, foldEnd) {
  const print = reader.querySelector('.print')
  const table = studio.querySelector('.turntable-3d')
  const card = studio.querySelector('.popup-card-3d')
  const base = matrix(studio.querySelector('.paper-bundle')).multiply(matrix(card))
  const face = matrix(card.querySelector('.upper-front-cover'))
  const folded = base.translate(0, 0, 4.9).multiply(face)
  const paper = folded.scale(card.offsetWidth / parseFloat(print.style.width))
  const target = matrix(print).multiply(paper.inverse())
  const start = matrix(table).toString()
  const path = [
    { transform: start },
    { transform: start, offset: foldEnd * .68, easing: 'cubic-bezier(.37,0,.2,1)' },
    { transform: target.toString() },
  ]
  reader.style.perspective = studio.style.perspective
  play(print, path.map(frame => ({ ...frame, transform: frame.transform + ' ' + paper })))
  play(table, path)
  play(reader, [
    { opacity: 0 }, { opacity: 0, offset: foldEnd + .025 },
    { opacity: 1, offset: foldEnd + .12 }, { opacity: 1 },
  ])
  play(studio, [
    { opacity: 1 }, { opacity: 1, offset: foldEnd + .1 },
    { opacity: 0, offset: foldEnd + .2 }, { opacity: 0 },
  ])
  // Fading the envelope container would flatten its 3D layers and cull the
  // front face before the card even begins to close.
  for (const node of studio.querySelectorAll('.env-3d > .envelope-front, .env-3d > .paper-edge, .vuquy-3d')) {
    play(node, [{ opacity: 1, offset: foldEnd * .76 }, { opacity: 0, offset: .92 }, { opacity: 0 }])
  }
}

// Play the same hand-off backwards when the reader puts a sheet back.
function liftSheet(studio, reader, view, play) {
  const print = reader.querySelector('.print')
  const { origin, piece, packed, edge } = sheetOrigin(studio, print, view)
  const rest = print.style.transform
  const width = Math.min(print.offsetWidth, reader.clientWidth)
  const narrow = reader.clientWidth < width * 1.65
  const side = view === 'vuquy' || view === 'back' ? 1 : -1
  const distance = parseFloat(studio.style.perspective)
  reader.style.perspective = studio.style.perspective
  let reach
  if (packed) {
    // Slide the sleeve away while the sheet is still behind its edge.
    const draw = edge * width * (narrow ? .32 : .48)
    const scale = narrow ? .7 : 1
    reach = new DOMMatrix().translate(draw, -width * .05).scale(scale).multiply(origin).rotate(edge * 5)
    play(reader, [{ zIndex: -1 }, { zIndex: -1, offset: .38 }, { zIndex: 1, offset: .39 }])
    play(studio, [
      { transform: 'none', opacity: 1, easing: 'ease-in-out' },
      { transform: `translateX(${-draw * 1.13}px) scale(${scale}) rotate(${-edge * 6}deg)`, opacity: 1, offset: .38 },
      { transform: `translateX(${-draw * 1.55}px) scale(${scale}) rotate(${-edge * 8}deg)`, opacity: 0, offset: .67 },
      { opacity: 0 },
    ])
  } else {
    // Remove loose pieces from the table as the reader picks them up. The
    // attached pages lift clear of the pop-up before coming into full view.
    if (view === 'vuquy' || view === 'envelope' || view === 'envBack') {
      const source = studio.hasAttribute('data-packed') ? studio.querySelector('.paper-bundle') : piece
      play(source, [{ visibility: 'hidden' }, { visibility: 'hidden' }])
    } else {
      const attached = piece.querySelector('.lower-inside-face > svg')
      play(attached, [{ visibility: 'visible', offset: .09 }, { visibility: 'hidden', offset: .1 }, { visibility: 'hidden' }])
      play(reader, [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1 }])
    }
    const dx = side * (narrow ? -.07 : .04)
    const dy = view === 'bottom' || view === 'back' ? .08 : -.1
    reach = new DOMMatrix().translate(dx * width, dy * width, distance * .06)
      .multiply(origin).rotate(-12, side * 7, side * 5)
    play(studio, [
      { opacity: 1, transform: 'none', offset: .09 },
      { opacity: 0, transform: 'scale(.92) translateY(3%)', offset: .78 },
      { opacity: 0 },
    ])
  }
  play(print, [
    { transform: origin.toString(), easing: lift },
    { transform: reach.toString(), offset: packed ? .38 : .25, easing: land },
    { transform: `${rest} translate3d(0,-3px,5px) rotateX(-1deg) rotateZ(${-side * .7}deg)`, offset: .85, easing: 'ease-in-out' },
    { transform: rest },
  ])
}

const order = ['vuquy', 'bottom', 'front', 'back', 'envelope', 'envBack']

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
  const narrow = incoming.clientWidth < newPage.offsetWidth * 1.65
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
  const cover = studio && view === 'front' && !studio.hasAttribute('data-packed')
  const angle = cover ? Number(studio.dataset.hingeAngle) : 0
  const foldTime = 1050 * angle / 90
  const readers = [outgoing, incoming].filter(node => node.classList.contains('reader'))
  for (const reader of readers) {
    reader.classList.add('moving')
    reader.style.perspective = '1350px'
  }
  const animations = []
  const options = { duration: (studio ? 820 : 660) + foldTime * .7, direction: returning ? 'reverse' : 'normal', fill: 'both' }
  const foldEnd = foldTime / options.duration
  const play = (node, frames) => animations.push(node.animate(frames, options))
  if (cover) focusCover(studio, sheet, play, foldEnd)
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
  if (foldTime) {
    function syncHinge() {
      const t = Math.min(1, animations[0].effect.getComputedTiming().progress / foldEnd)
      setFold(t * t * (3 - 2 * t))
      frame = requestAnimationFrame(syncHinge)
    }
    syncHinge()
  } else if (reverse) {
    // Some WebKit compositors flatten the two SVG layers. Keep the visible
    // side on top even when the turn starts from a tilted or rotated camera.
    function syncSide() {
      reverse.style.zIndex = matrix(reverse.parentElement).m33 < 0 ? '2' : ''
      frame = requestAnimationFrame(syncSide)
    }
    syncSide()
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
