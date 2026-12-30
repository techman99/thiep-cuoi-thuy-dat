import assert from 'node:assert/strict'
import { test } from 'node:test'
import { soundtrack } from '../src/soundtrack.js'

const list = [{ id: 'a', title: 'Sen' }, { id: 'b', title: 'Vũ điệu' }]

function fixture(previous = null, random = () => 0) {
  const samples = []
  const states = []
  const player = {
    dataset: {}, paused: true, currentTime: 0,
    async play() { this.paused = false; this.onplaying() },
    pause() { this.paused = true; this.onpause?.() },
    load() {}, removeAttribute() {},
  }
  const effect = { prepare() {}, stop() {}, dispose() {}, play(name) { samples.push(name) } }
  const music = soundtrack(player, effect, state => states.push(state), id => '/' + id,
    { get: () => previous, set: id => { previous = id } }, random)
  return { music, player, samples, state: () => states.at(-1), last: () => previous }
}

test('Each load starts at a random song, skips the previous one and keeps the admin order', () => {
  const tracks = [...list, { id: 'c', title: 'Guitar' }]
  for (const [draw, id] of [[0, 'a'], [.45, 'b'], [.99, 'c']]) {
    const first = fixture(null, () => draw)
    first.music.setTracks(tracks)
    assert.equal(first.last(), id)
    assert.equal(first.state().state, 'playing')
    first.music.toggle()
    const reload = fixture(first.last(), () => draw)
    reload.music.setTracks(tracks)
    assert.notEqual(reload.last(), id)
    assert.equal(reload.state().state, 'playing')
    const selected = tracks.findIndex(t => t.id === reload.last())
    reload.player.onended()
    assert.equal(reload.last(), tracks[(selected + 1) % tracks.length].id)
  }
  const single = fixture('a')
  single.music.setTracks(list.slice(0, 1))
  assert.equal(single.state().canShuffle, false)
  single.music.shuffle()
  assert.equal(single.player.src, '/a')
  single.player.onended()
  assert.equal(single.state().state, 'playing')
})

test('Shuffle plays a different song even from mute and continues in the original order', () => {
  const { player, music, state, last, samples } = fixture(null, () => .99)
  const tracks = [...list, { id: 'c', title: 'Guitar' }]
  music.setTracks(tracks)
  assert.equal(last(), 'c')
  assert.equal(state().canShuffle, true)
  music.shuffle()
  assert.equal(last(), 'b')
  assert.equal(state().title, 'Vũ điệu')
  music.toggle()
  assert.ok(player.paused)
  music.shuffle()
  assert.equal(last(), 'c')
  assert.equal(state().state, 'playing')
  assert.ok(!player.paused)
  music.effect('turn')
  assert.deepEqual(samples, [])
  player.onended()
  assert.equal(last(), 'a')
  music.dispose()
  music.shuffle()
  assert.equal(last(), 'a')
})

test('Music loops in order, excludes paper sounds and stays muted until explicitly resumed', () => {
  const { player, music, samples, state } = fixture()
  music.setTracks(list)
  assert.equal(player.paused, false)
  assert.deepEqual(state(), { title: 'Sen', state: 'playing', canShuffle: true })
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
  music.interact()
  assert.ok(state().state === 'muted' && player.paused)
  music.tick('opening', 0, 2500)
  music.tick('opening', 2500, 6700)
  assert.deepEqual(samples, ['turn', 'flick', 'slide', 'fold', 'turn'])
  music.toggle()
  assert.equal(player.currentTime, 11)
  assert.ok(!player.paused && state().state === 'playing')
  music.tick('closing', 0, 5000)
  assert.equal(samples.length, 5)
  music.dispose()
  assert.equal(player.paused, true)
})

test('Muted music, missing playlist, and late load keep the controls usable', () => {
  const { player, music, state, samples } = fixture()
  music.interact()
  music.setTracks(list)
  music.toggle()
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
  empty.music.shuffle()
  assert.equal(empty.state().canShuffle, false)
  empty.music.interact()
  empty.music.effect('turn')
  assert.deepEqual(empty.samples, ['turn'])
  assert.ok(empty.player.paused)
})

test('Blocked autoplay retries the same song on the first tap and never rerolls on interactions', async () => {
  const { player, music, state } = fixture(null, () => .9)
  const play = player.play
  player.play = async () => { throw new DOMException('Autoplay disabled', 'NotAllowedError') }
  music.setTracks(list)
  await Promise.resolve()
  assert.deepEqual(state(), { title: 'Vũ điệu', state: 'blocked', canShuffle: true })
  player.play = play
  music.interact()
  assert.deepEqual(state(), { title: 'Vũ điệu', state: 'playing', canShuffle: true })
  music.toggle()
  music.interact()
  assert.equal(state().state, 'muted')
})

test('Manual music does not load a track or react to ordinary invitation gestures', () => {
  const { player, music, state, last } = fixture()
  music.setTracks(list, false)
  music.interact()
  music.interact()
  assert.equal(last(), null)
  assert.equal(player.src, undefined)
  assert.deepEqual(state(), { title: 'Sen', state: 'ready', canShuffle: true })
  music.toggle()
  assert.equal(player.src, '/a')
  assert.equal(state().state, 'playing')
})

test('Paper effects can be disabled or played alongside music without restarting it', () => {
  const { player, music, samples } = fixture()
  music.setTracks(list)
  player.currentTime = 18
  music.setEffects('always')
  music.effect('slide')
  music.tick('opening', 0, 570)
  assert.equal(player.currentTime, 18)
  assert.equal(player.paused, false)
  music.setEffects('off')
  music.toggle()
  music.interact()
  music.effect('turn')
  music.tick('closing', 0, 5000)
  assert.deepEqual(samples, ['slide', 'turn'])
})

test('A page without the player can play paper sounds alone or remain silent', () => {
  const calls = []
  const paper = { prepare: () => calls.push('prepare'), play: name => calls.push(name), stop() {}, dispose() {} }
  const music = soundtrack(null, paper, () => assert.fail('no player'))
  music.setTracks(list)
  music.interact()
  music.effect('fold')
  music.setEffects('off')
  music.interact()
  music.tick('opening', 0, 6000)
  assert.deepEqual(calls, ['prepare', 'fold'])
  music.dispose()
})

test('Unavailable tracks are skipped at most once each and can be retried', () => {
  const { player, music, state, samples } = fixture()
  player.play = async () => {}
  music.setTracks(list)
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
