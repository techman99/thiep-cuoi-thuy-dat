// Paper dimensions in the studio's coordinates: 2.5 px per mm.
// All pieces share a centre while packed. The hinge of the card is 225 px above it.
export const duration = 6800
export const closingDuration = 5000

const pullEnd = 3390
const lerp = (a, b, p) => a + (b - a) * p
const clamp = x => Math.max(0, Math.min(1, x))
const smooth = x => x * x * (3 - 2 * x)
const arc = x => 4 * x * (1 - x)
const sine = degrees => Math.sin(degrees * Math.PI / 180)

export function flapDepth(angle) {
  return 1.6 + (1 - Math.min(1, angle / 15)) * 3.3
}

// Without a 3D compositor each nested rotation is flattened before the
// camera is applied. Project the raised edge back into the table plane.
export function projectHinge(angle, { tilt, yaw }) {
  const rise = sine(angle) * Math.tan(tilt * Math.PI / 180)
  const x = -sine(yaw) * rise
  const y = sine(90 - angle) - sine(90 - yaw) * rise
  return { transform: `matrix(1,0,${x},${y},0,0)`, zIndex: y < 0 ? -1 : 0 }
}

export function craneAngle(angle) {
  // Use the cover hinge as the only clock for both wings.
  // The tips start moving with the cover and settle as it approaches upright.
  return 180 * (1 - smooth(clamp(angle / 90) ** 1.4))
}

export function lotusAngle(angle) {
  // Leave room in front of the couple for the 38 mm wings to sweep past.
  // Rejoin the cover once the tips have swung out to the sides.
  const opened = clamp(angle / 90)
  return 90 * lerp(opened ** 2.7, opened, smooth(clamp((angle - 56) / 28)))
}

export function openingPose(time, portrait = false) {
  return paperPose(time, portrait, false)
}

export function closingPose(time, portrait = false) {
  return paperPose(time, portrait, true)
}

function paperPose(time, portrait, closing) {
  // Each motion shares the same physical endpoints. The first pair of times
  // is measured from opening, the second from the start of the fold.
  const progress = (start, end, foldStart, foldEnd) => closing
    ? clamp((foldEnd - time) / (foldEnd - foldStart))
    : clamp((time - start) / (end - start))
  const track = (start, end, foldStart, foldEnd) => smooth(progress(start, end, foldStart, foldEnd))

  // Ease the cranes and the cover down together. Leave a beat at the hinge
  // before stacking the two prints and sliding them into the pocket.
  const opening = progress(4680, duration, 0, 1340)
  const angle = 90 * smooth(opening + (closing ? -.14 : .52) * opening * (1 - opening))
  const returnTurn = track(4240, 4930, 1260, 1950)
  const layDown = track(3880, 4840, 1360, 2080)
  const spread = track(3320, 4680, 1410, 2540)
  const release = track(3250, 4120, 1930, 2540)
  const cardLift = track(3240, 3750, 2180, 2550) - track(4290, 4840, 1360, 1770)
  const pull = track(2150, pullEnd, 2600, 3470)
  const lid = track(1460, 2150, 3510, 3990) - track(3890, 4500, 1680, 2180)
  const turn = track(470, 1480, 4000, 4770)
  const extended = track(1540, 3220, 2720, 3920) - track(3510, 4680, 1410, 2430)
  const frame = track(3030, 4350, 1780, 2770)
  const draw = 182 * pull
  const lift = arc(turn)

  // The outer face is at z=-4 and the pocket at z=8. The insert rests under
  // the folded card. Slide them together through the open right edge, along
  // the short axis. Leave room for the lid to close before laying them down.
  return {
    turn: -180 * (1 - turn),
    lift: 8 - 4 * turn + 181 * sine(180 * turn) + 16 * lift,
    angle,
    empty: track(3290, 3670, 2210, 2540),
    sleeve: {
      x: -draw + (portrait ? 48.5 * track(4080, 4680, 1410, 1960) : -209.5 * release),
      y: (portrait ? 505 : 40) * release,
      z: 174 * sine(180 * returnTurn) + 13 * arc(returnTurn) - 7 * returnTurn,
      yaw: -6 * returnTurn,
      turn: 180 * returnTurn,
      size: portrait ? 1 - .35 * release : 1,
      lid,
    },
    card: {
      x: draw * (1 - track(3510, 4640, 1420, 2430)),
      y: 75 * layDown,
      z: 54 * cardLift - 4 * layDown,
      pitch: -5 * cardLift,
      yaw: 2 * arc(layDown),
    },
    insert: {
      x: draw + (portrait ? -46.5 : 192.5) * spread,
      y: (portrait ? 505 : 40) * spread,
      z: -2.4 + 17 * arc(spread) - .6 * spread,
      yaw: 7 * spread + 3 * arc(spread),
      size: portrait ? 1 - .35 * spread : 1,
    },
    // The camera tracks the centre of the pull, then eases down to the
    // established view. User orbit/zoom are applied on top of this motion.
    camera: {
      frame, extended, lift, opening, closeup: 1 - track(0, 860, 4450, closingDuration),
      yaw: lerp(-5 + 6 * turn, portrait ? 0 : 9, frame) + 4 * lift + (closing ? 0 : (portrait ? -1.5 : 6) * arc(opening)),
      tilt: 15 + 6 * lift + 9 * frame + 29 * track(4640, 6670, 40, 1400),
      x: -35 * (track(1510, 2130, 3480, 3950) - track(2150, 2860, 2960, 3470)),
      y: 76 * lift + (portrait
        ? -164 * frame + 140 * track(4970, 6650, 50, 1250)
        : closing ? 119 * smooth(opening) : -60 * track(4530, 5150) + 179 * track(4740, 6790)),
    },
  }
}

export function framing({ frame, extended, lift = 0, opening = 1, closeup = 0 }, width, height, portrait, mobile) {
  // Zoom out early enough to see the raised edge of the turning envelope,
  // then ease in as the card settles into the original three-piece layout.
  const settled = smooth(opening)
  const setWidth = portrait ? lerp(710, mobile ? 665 : 700, settled) : lerp(1380, 1280, settled)
  const setHeight = portrait ? lerp(1220, 1100, settled) : lerp(965, 835, settled)
  const w = lerp(525 - 80 * closeup + 285 * extended, setWidth, frame)
  const h = lerp(656 + 135 * lift, setHeight, frame)
  return Math.max(.01, Math.min(width / w, height / h))
}
