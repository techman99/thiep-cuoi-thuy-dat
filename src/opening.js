// Paper dimensions in the studio's coordinates: 2.5 px per mm.
// All pieces share a centre while packed. The hinge of the card is 225 px above it.
export const duration = 6800
const lerp = (a, b, p) => a + (b - a) * p
const clamp = x => Math.max(0, Math.min(1, x))
const smooth = x => x * x * (3 - 2 * x)
const arc = x => 4 * x * (1 - x)
const sine = degrees => Math.sin(degrees * Math.PI / 180)

export function craneAngle(angle) {
  // The tips reach 38 mm from the hinges. Keep them folded past the 49 mm
  // lotus until there is clearance, then release the last two folds together.
  const catchUp = smooth(clamp((angle - 76) / 14))
  return 180 * (.08 * (1 - smooth(clamp(angle / 90))) + .92 * (1 - catchUp))
}

export function openingPose(time, portrait = false) {
  const track = (start, end) => smooth(clamp((time - start) / (end - start)))
  const turn = track(470, 1480)
  const lid = track(1460, 2150) - track(3890, 4500)
  const pull = track(2150, 3390)
  const release = track(3250, 4120)
  const returnTurn = track(4240, 4930)
  const layDown = track(3880, 4840)
  const spread = track(3320, 4680)
  const opening = clamp((time - 4680) / (duration - 4680))
  const angle = 90 * smooth(opening + .52 * opening * (1 - opening))
  const extended = track(1770, 3180) - track(3870, 5100)
  const frame = track(2920, 4660)
  const lift = arc(turn)
  const cardLift = track(3240, 3750) - track(4290, 4840)

  // The outer face is at z=-4 and the pocket at z=8. The insert rests under
  // the folded card. Pull both past the lip before moving either sideways.
  return {
    turn: -180 * (1 - turn),
    lift: 8 - 4 * turn + 181 * sine(180 * turn) + 16 * lift,
    angle,
    empty: track(3290, 3670),
    sleeve: {
      x: (portrait ? -133.5 : -391.5) * release,
      y: 275 * pull + (portrait ? 230 * release : -235 * track(3940, 4880)),
      z: 174 * sine(180 * returnTurn) + 13 * arc(returnTurn) - 7 * returnTurn,
      yaw: -6 * returnTurn,
      turn: 180 * returnTurn,
      size: portrait ? 1 - .35 * release : 1,
      lid,
    },
    card: {
      y: -210 * pull + 285 * layDown,
      z: 54 * cardLift - 4 * layDown,
      pitch: -5 * cardLift,
      yaw: 2 * arc(layDown),
    },
    insert: {
      // On narrow screens slide right before descending past the closing lid.
      x: portrait ? 135.5 * track(3320, 4350) : 374.5 * spread,
      y: -210 * pull + (portrait ? 715 : 250) * spread,
      z: -2.4 + 17 * arc(spread) - .6 * spread,
      yaw: 7 * spread + 3 * arc(spread),
      size: portrait ? 1 - .35 * spread : 1,
    },
    // The camera tracks the centre of the pull, then eases down to the
    // established view. User orbit/zoom are applied on top of this motion.
    camera: {
      frame, extended, lift, opening,
      yaw: lerp(-5 + 6 * turn, portrait ? 0 : 9, frame) + 4 * lift + (portrait ? -1.5 : 6) * arc(opening),
      tilt: 15 + 6 * lift + 9 * frame + 29 * track(4640, 6670),
      y: 76 * lift + 24 * track(1310, 2190) - 60 * pull
        + (portrait
          ? -128 * frame + 140 * track(4970, 6650)
          : -24 * frame + 179 * track(4740, 6790)),
    },
  }
}

export function framing({ frame, extended, lift = 0, opening = 1 }, width, height, portrait, mobile) {
  // Zoom out early enough to see the raised edge of the turning envelope,
  // then ease in as the card settles into the original three-piece layout.
  const settled = smooth(opening)
  const setWidth = portrait ? (mobile ? 665 : 700) : lerp(1380, 1280, settled)
  const setHeight = portrait ? lerp(1220, 1100, settled) : lerp(965, 835, settled)
  const w = lerp(525, setWidth, frame)
  const h = lerp(lerp(656 + 135 * lift, setHeight, frame), 1110, extended)
  return Math.max(.01, Math.min(width / w, height / h))
}
