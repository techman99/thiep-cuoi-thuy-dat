import assert from 'node:assert/strict'
import { test } from 'node:test'
import { soundtrack } from '../src/soundtrack.js'

const list = [{ id: 'a', title: 'Sen' }, { id: 'b', title: 'Vũ điệu' }]

function fixture(muted = false) {
  const samples = []
  let prefs = muted
  const states = []
  const player = {
    dataset: {}, paused: true, currentTime: 0,
    async play() { this.paused = false; this.onplaying() },
    pause() { this.paused = true; this.onpause?.() },
    load() {}, removeAttribute() {},
  }
  const effect = { prepare() {}, stop() {}, dispose() {}, play(name) { samples.push(name) } }
  const music = soundtrack(player, effect, state => states.push(state), id => '/' + id,
    { get: () => prefs, set: value => { prefs = value } })
  return { music, player, samples, state: () => states.at(-1), muted: () => prefs }
}

test('Music starts with an interaction, loops in order and excludes paper sounds', () => {
  const { player, music, samples, state, muted } = fixture()
  music.setTracks(list)
  assert.equal(player.paused, true)
  music.interact()
  assert.deepEqual(state(), { title: 'Sen', state: 'playing' })
  music.tick('opening', 200, 6000)
  music.effect('turn')
  assert.deepEqual(samples, [])
  player.onended()
  assert.equal(player.src, '/b')
  assert.equal(state().title, 'Vũ điệu')
  player.onended()
  assert.equal(player.src, '/a')
  player.currentTime = 11
  music.toggle()
  assert.ok(muted() && player.paused)
  music.interact()
  music.tick('opening', 0, 2500)
  music.tick('opening', 2500, 6700)
  assert.deepEqual(samples, ['turn', 'flick', 'slide', 'fold', 'turn'])
  music.toggle()
  assert.equal(player.currentTime, 11)
  assert.ok(!player.paused && !muted())
  music.tick('closing', 0, 5000)
  assert.equal(samples.length, 5)
  music.dispose()
  assert.equal(player.paused, true)
})

test('Remembered mute, missing playlist, and late load keep the controls usable', () => {
  const { player, music, state, samples } = fixture(true)
  music.interact()
  music.setTracks(list)
  assert.ok(player.paused)
  assert.equal(state().state, 'muted')
  music.tick('closing', 0, 5000)
  assert.deepEqual(samples, ['fold', 'turn', 'slide', 'close', 'turn'])
  music.toggle()
  assert.equal(state().state, 'playing')
  const slow = fixture()
  slow.music.interact()
  slow.music.setTracks(list)
  assert.equal(slow.state().state, 'playing')
  const empty = fixture()
  empty.music.setTracks([])
  empty.music.interact()
  empty.music.effect('turn')
  assert.deepEqual(empty.samples, ['turn'])
  assert.ok(empty.player.paused)
})

test('Unavailable tracks are skipped at most once each and a blocked play can be retried', async () => {
  const { player, music, state, samples } = fixture()
  player.play = async () => { throw new Error('Autoplay disabled') }
  music.setTracks(list)
  music.interact()
  await Promise.resolve()
  assert.equal(state().state, 'ready')
  player.play = async () => {}
  music.toggle()
  player.onerror()
  assert.equal(player.src, '/b')
  player.onerror()
  assert.equal(state().state, 'error')
  music.effect('turn')
  assert.deepEqual(samples, ['turn'])
  music.toggle()
  player.onplaying()
  assert.equal(state().state, 'playing')
})
