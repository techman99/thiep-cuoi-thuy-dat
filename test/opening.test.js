import assert from 'node:assert/strict'
import { test } from 'node:test'
import { closingDuration, closingPose, craneAngle, duration, framing, lotusAngle, openingPose, projectHinge } from '../src/opening.js'

test('Software projection keeps the upright print visible behind the couple as the camera turns', () => {
  for (const yaw of [0, 9, 75, -45]) {
    const camera = { tilt: 53, yaw }
    const closed = projectHinge(0, camera)
    assert.equal(closed.transform, 'matrix(1,0,0,1,0,0)')
    const { transform } = projectHinge(90, camera)
    const [, , x, y] = transform.slice(7, -1).split(',').map(Number)
    const r = yaw * Math.PI / 180
    const t = camera.tilt * Math.PI / 180
    assert.ok(Math.abs(x * Math.cos(r) - y * Math.sin(r)) < 1e-10)
    assert.ok(Math.abs((x * Math.sin(r) + y * Math.cos(r)) * Math.cos(t) + Math.sin(t)) < 1e-10)
    assert.ok(projectHinge(90, camera).zIndex < projectHinge(-90, camera).zIndex)
  }
})

test('Folding eases the cover down, stacks the sheets and seals the pocket before the final turn', () => {
  assert.ok(closingDuration < duration)
  for (const portrait of [false, true]) {
    let last = closingPose(0, portrait)
    let aligned = false
    assert.deepEqual(last, openingPose(duration, portrait))
    for (let t = 10; t <= closingDuration; t += 10) {
      const next = closingPose(t, portrait)
      const { sleeve, card, insert, angle, turn } = next
      // Limit the angular velocity of the cover and both 180 degree turns.
      assert.ok(angle <= last.angle && last.angle - angle < 1.2)
      assert.ok(turn <= last.turn && last.turn - turn < 4)
      assert.ok(sleeve.turn <= last.sleeve.turn && last.sleeve.turn - sleeve.turn < 4)
      if (angle > 0) assert.equal(card.x, 0)
      // In portrait the envelope starts below the card, then moves to its side.
      if (card.x - sleeve.x >= 335) aligned = true
      if (aligned && card.x - sleeve.x < 335) {
        assert.equal(card.x, insert.x)
        assert.equal(Math.abs(card.y) + Math.abs(insert.y) + Math.abs(sleeve.y), 0)
        assert.equal(next.empty, 0)
        if (card.x) assert.equal(sleeve.lid, 1)
      }
      if (turn < 0) {
        assert.equal(sleeve.lid, 0)
        assert.equal(card.x, 0)
      }
      last = next
    }
    assert.ok(aligned)
    assert.deepEqual(last, openingPose(0, portrait))
    assert.deepEqual(closingPose(closingDuration + 80, portrait), last)
  }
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
