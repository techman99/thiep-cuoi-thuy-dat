// Paper dimensions in the studio's coordinates: 2.5 px per mm.
// All pieces share a centre while packed. The hinge of the card is 225 px above it.
export const duration = 6800
export const closingDuration = 2600
export function advancePaper(time, delta, closing) {
  return closing
    ? Math.max(0, time - delta * duration / closingDuration)
    : Math.min(duration, time + delta)
}

const pullEnd = 3390
const lerp = (a, b, p) => a + (b - a) * p
const clamp = x => Math.max(0, Math.min(1, x))
const smooth = x => x * x * (3 - 2 * x)
const arc = x => 4 * x * (1 - x)
const sine = degrees => Math.sin(degrees * Math.PI / 180)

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
  const track = (start, end) => smooth(clamp((time - start) / (end - start)))
  const turn = track(470, 1480)
  const lid = track(1460, 2150) - track(3890, 4500)
  const pull = track(2150, pullEnd)
  const release = track(3250, 4120)
  const returnTurn = track(4240, 4930)
  const layDown = track(3880, 4840)
  const spread = track(3320, 4680)
  const opening = clamp((time - 4680) / (duration - 4680))
  const angle = 90 * smooth(opening + .52 * opening * (1 - opening))
  const extended = track(1540, 3220) - track(3510, 4680)
  const frame = track(3030, 4350)
  const draw = 182 * pull
  const lift = arc(turn)
  const cardLift = track(3240, 3750) - track(4290, 4840)

  // The outer face is at z=-4 and the pocket at z=8. The insert rests under
  // the folded card. Slide them together through the open right edge, along
  // the short axis. Leave room for the lid to close before laying them down.
  return {
    turn: -180 * (1 - turn),
    lift: 8 - 4 * turn + 181 * sine(180 * turn) + 16 * lift,
    angle,
    empty: track(3290, 3670),
    sleeve: {
      x: -draw + (portrait ? 48.5 * track(4080, 4680) : -209.5 * release),
      y: (portrait ? 505 : 40) * release,
      z: 174 * sine(180 * returnTurn) + 13 * arc(returnTurn) - 7 * returnTurn,
      yaw: -6 * returnTurn,
      turn: 180 * returnTurn,
      size: portrait ? 1 - .35 * release : 1,
      lid,
    },
    card: {
      x: draw * (1 - track(3510, 4640)),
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
      frame, extended, lift, opening, closeup: 1 - track(0, 860),
      yaw: lerp(-5 + 6 * turn, portrait ? 0 : 9, frame) + 4 * lift + (portrait ? -1.5 : 6) * arc(opening),
      tilt: 15 + 6 * lift + 9 * frame + 29 * track(4640, 6670),
      x: -35 * (track(1510, 2130) - track(2150, 2860)),
      y: 76 * lift + (portrait
        ? -164 * frame + 140 * track(4970, 6650)
        : -60 * track(4530, 5150) + 179 * track(4740, 6790)),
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
