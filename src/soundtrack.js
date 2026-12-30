// Start positions and lengths of the five separate gestures in paper.wav.
const samples = {
  flick: [0, .34], turn: [.34, .762], slide: [1.102, .95],
  fold: [2.052, .93], close: [2.982, .62],
}
const cues = {
  opening: [[540, 'turn'], [1540, 'flick'], [2190, 'slide'], [3650, 'fold'], [4780, 'turn']],
  closing: [[260, 'fold'], [1430, 'turn'], [2610, 'slide'], [3510, 'close'], [4110, 'turn']],
}

export function paperSounds(url) {
  let context, loading, active, revision = 0
  function prepare() {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return
    try {
      context ??= new Context()
      if (context.state !== 'running') context.resume().catch(() => {})
      loading ??= fetch(url).then(res => res.arrayBuffer())
        .then(bytes => context.decodeAudioData(bytes)).catch(() => { loading = null })
    } catch { /* Silent fallback when Web Audio is unavailable. */ }
  }
  function stop() {
    revision++
    active?.stop()
    active = null
  }
  async function play(name) {
    if (!loading) return
    stop()
    const current = revision
    const buffer = await loading
    if (!buffer || revision !== current || context.state !== 'running') return
    const source = context.createBufferSource()
    const gain = context.createGain()
    gain.gain.value = name === 'flick' ? .42 : .72
    source.buffer = buffer
    source.connect(gain).connect(context.destination)
    source.start(0, ...samples[name])
    active = source
    source.onended = () => { if (active === source) active = null }
  }
  function dispose() {
    stop()
    context?.close().catch(() => {})
  }
  return { prepare, play, stop, dispose }
}

// One player survives every sheet change. Pause instead of silencing the output
// so unmuting resumes the same phrase, even on phones with fixed media volume.
export function soundtrack(player, paper, publish, trackUrl, lastTrack, random = Math.random) {
  let tracks = [], index = 0, failures = 0
  let wanted = false, waitingForGesture = false, disposed = false
  let effects = 'alone'
  const allowPaper = () => !disposed && (effects === 'always' || (effects === 'alone' && !wanted))
  function report(state) {
    publish({ title: tracks[index]?.title, state, canShuffle: tracks.length > 1 })
  }
  function idle(state = 'ready') {
    wanted = false
    report(state)
  }
  function start() {
    if (disposed || !tracks.length) return
    waitingForGesture = false
    wanted = true
    if (!allowPaper()) paper.stop()
    const id = tracks[index].id
    if (player.dataset.track !== id) {
      player.dataset.track = id
      player.src = trackUrl(id)
      lastTrack.set(id)
    }
    report('loading')
    player.play().catch(err => {
      // A new source aborts the old play request. Media errors advance via onerror.
      if (disposed || !wanted || player.dataset.track !== id || err.name === 'AbortError' || player.error) return
      waitingForGesture = err.name === 'NotAllowedError'
      idle(waitingForGesture ? 'blocked' : 'ready')
    })
  }
  function next() {
    index = (index + 1) % tracks.length
    start()
  }
  function playRandom(previous, autoplay = true) {
    // Only the chosen song changes. The next song follows the admin's order.
    const choices = tracks.length > 1 ? tracks.filter(track => track.id !== previous) : tracks
    index = tracks.indexOf(choices[Math.floor(random() * choices.length)])
    failures = 0
    if (autoplay) start()
    else idle()
  }
  if (player) {
    player.onplaying = () => {
      if (!wanted) return player.pause()
      failures = 0
      if (!allowPaper()) paper.stop()
      report('playing')
    }
    player.onpause = () => {
      if (!player.ended && !player.error && player.paused && wanted) idle()
    }
    player.onended = () => { if (wanted) next() }
    player.onerror = () => {
      if (!wanted) return
      if (++failures < tracks.length) next()
      else {
        wanted = false
        delete player.dataset.track
        report('error')
      }
    }
  }

  function effect(name) {
    if (allowPaper()) paper.play(name)
  }
  return {
    setEffects(mode) {
      effects = mode
      if (!allowPaper()) paper.stop()
    },
    setTracks(list, autoplay = true) {
      if (disposed || !player) return
      tracks = list
      waitingForGesture = false
      if (!tracks.length) return idle()
      playRandom(lastTrack.get(), autoplay)
    },
    shuffle() {
      if (!disposed && tracks.length > 1) playRandom(tracks[index].id)
    },
    interact() {
      if (waitingForGesture) start()
      if (allowPaper()) paper.prepare()
    },
    toggle() {
      if (wanted) {
        idle('muted')
        player.pause()
        if (allowPaper()) paper.prepare()
      } else {
        failures = 0
        start()
      }
    },
    effect,
    tick(phase, before, after) {
      if (!allowPaper()) return
      for (const [at, sample] of cues[phase]) {
        if (before < at && after >= at) effect(sample)
      }
    },
    dispose() {
      disposed = true
      wanted = false
      if (player) {
        player.onplaying = player.onpause = player.onended = player.onerror = null
        player.pause()
        player.removeAttribute('src')
        player.load()
      }
      paper.dispose()
    },
  }
}
