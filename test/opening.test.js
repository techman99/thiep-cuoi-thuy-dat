import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advancePaper, closingDuration, craneAngle, duration, framing, lotusAngle, openingPose } from '../src/opening.js'

test('Folding retraces the same hinges and pocket faster and stops at the sealed envelope', () => {
  assert.ok(closingDuration > 0 && closingDuration < duration)
  for (const portrait of [false, true]) {
    for (const fraction of [0, .25, .5, .75, 1]) {
      const opening = advancePaper(0, fraction * duration, false)
      const closing = advancePaper(duration, (1 - fraction) * closingDuration, true)
      assert.deepEqual(openingPose(closing, portrait), openingPose(opening, portrait))
    }
  }
  assert.equal(advancePaper(duration, closingDuration + 10, true), 0)
  assert.equal(advancePaper(0, 80, true), 0)
  assert.equal(advancePaper(duration - 5, 10, false), duration)
})

test('Both prints stay inside the envelope until the lid opens and clear the pocket before spreading', () => {
  for (const portrait of [false, true]) {
    const start = openingPose(0, portrait)
    assert.equal(start.turn, -180)
    assert.equal(start.sleeve.lid, 0)
    let cleared = false
    for (let t = 0; t <= duration; t += 10) {
      const { sleeve, card, insert, angle, empty } = openingPose(t, portrait)
      const gap = card.x - sleeve.x
      // The 325 px card exits through the 470 px right side of the pocket.
      if (gap >= (325 + 345) / 2) cleared = true
      if (!cleared) {
        assert.equal(card.x, insert.x)
        assert.equal(Math.abs(sleeve.y) + Math.abs(card.y) + Math.abs(insert.y), 0)
        assert.equal(empty, 0)
        if (gap > 0) assert.equal(sleeve.lid, 1)
      }
      if (angle > 0) {
        assert.equal(empty, 1)
        assert.equal(sleeve.lid, 0)
        assert.equal(insert.x, portrait ? 135.5 : 374.5)
      }
    }
    assert.ok(cleared)
  }
})

test('The cranes unfold with the cover and all folds finish together', () => {
  let last = 0, lastWing = 180, lastLotus = 0
  for (let t = 0; t <= duration; t += 10) {
    const { angle } = openingPose(t)
    const wing = craneAngle(angle)
    const lotus = lotusAngle(angle)
    assert.ok(angle >= last && angle - last < 2)
    assert.ok(wing <= lastWing && lastWing - wing < 5)
    assert.ok(lotus >= lastLotus && lotus <= angle + 1e-10)
    if (angle === 0) assert.equal(wing, 180)
    last = angle
    lastWing = wing
    lastLotus = lotus
  }
  assert.ok(craneAngle(45) < 130)
  assert.ok(craneAngle(75) < 25)
  assert.ok(craneAngle(85) < 4)
  assert.deepEqual([last, lastWing, lastLotus], [90, 0, 90])
})

test('The moving crane tips clear the lotus throughout their sweep', () => {
  const rad = Math.PI / 180
  for (let step = 0; step <= 900; step++) {
    const angle = step / 10
    const lotus = lotusAngle(angle) * rad
    const wing = craneAngle(angle) * rad
    const delta = angle * rad - lotus
    // Conservative dimensions in mm from the cut lines. The cranes start
    // 53 mm above the fold and extend at most 38 mm from either hinge.
    const reach = 38 * Math.sin(wing) + .08 * wing / Math.PI
    const gap = 18 * Math.sin(lotus) + .1 * Math.cos(lotus)
      + 53 * Math.sin(delta) - reach * Math.cos(delta)
    assert.ok(gap > 0, `Crane intersects lotus at ${angle}°`)
  }
})

test('Skipping or playing to the end restores the original three-piece layout', () => {
  for (const portrait of [false, true]) {
    const end = openingPose(duration, portrait)
    const { sleeve, insert, card, camera } = end
    assert.deepEqual(openingPose(duration + 1, portrait), end)
    assert.deepEqual([sleeve.x, sleeve.y, sleeve.size, sleeve.turn],
      portrait ? [-133.5, 505, .65, 180] : [-391.5, 40, 1, 180])
    assert.deepEqual([insert.x, insert.y, insert.size],
      portrait ? [135.5, 505, .65] : [374.5, 40, 1])
    assert.deepEqual([card.x, card.y, camera.tilt, camera.yaw, camera.y],
      portrait ? [0, 75, 53, 0, -24] : [0, 75, 53, 9, 119])
    const w = portrait ? 375 : 1280
    const h = portrait ? 640 : 760
    assert.equal(framing(camera, w, h, portrait, true),
      portrait ? Math.min(w / 665, h / 1100) : Math.min(w / 1280, h / 835))
  }
})
