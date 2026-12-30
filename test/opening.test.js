import assert from 'node:assert/strict'
import { test } from 'node:test'
import { craneAngle, duration, framing, openingPose } from '../src/opening.js'

test('Both prints stay inside the envelope until the lid opens and clear the pocket before spreading', () => {
  for (const portrait of [false, true]) {
    const start = openingPose(0, portrait)
    assert.equal(start.turn, -180)
    assert.equal(start.sleeve.lid, 0)
    let cleared = false
    for (let t = 0; t <= duration; t += 10) {
      const { sleeve, card, insert, angle, empty } = openingPose(t, portrait)
      const gap = sleeve.y - card.y
      // The 450 px card must clear the 470 px pocket at their nearest edges.
      if (gap >= (450 + 470) / 2) cleared = true
      if (!cleared) {
        assert.equal(Math.abs(sleeve.x) + insert.x, 0)
        assert.equal(card.y, insert.y)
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

test('The cover opens continuously and the cranes stay tucked until they clear the lotus', () => {
  let last = 0
  for (let t = 0; t <= duration; t += 10) {
    const { angle } = openingPose(t)
    assert.ok(angle >= last && angle - last < 2)
    if (angle <= 76) assert.ok(craneAngle(angle) >= 165)
    last = angle
  }
  assert.equal(last, 90)
  assert.equal(craneAngle(last), 0)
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
    assert.deepEqual([card.y, camera.tilt, camera.yaw, camera.y],
      portrait ? [75, 53, 0, -24] : [75, 53, 9, 119])
    const w = portrait ? 375 : 1280
    const h = portrait ? 640 : 760
    assert.equal(framing(camera, w, h, portrait, true),
      portrait ? Math.min(w / 665, h / 1100) : Math.min(w / 1280, h / 835))
  }
})
