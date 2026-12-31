import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { readContent } from '../server/api.js'
import { withMetadata } from '../server/metadata.js'
import { fields, printDetails } from '../shared/content.js'
import { paperMetrics, prepareImages, preparePrint, setTexture, sheetTexture, textureLimit } from '../src/printAssets.js'

// Load the JSX without starting a listener or mounting the admin API.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { Stage, viewLabels } = await vite.ssrLoadModule('/src/Stage.jsx')
const { Guest, OpenButton } = await vite.ssrLoadModule('/src/Guest.jsx')
const { EditingField, fieldView } = await vite.ssrLoadModule('/src/fieldPreview.js')
const draft = readContent().data
const details = printDetails(draft)

function render(view, field = null, data = details, camera = {}, phase = 'closed') {
  const viewer = {
    view, phase, model: view === 'studio', size: { w: 960, h: 760 },
    camera: { zoom: 1, tilt: 53, yaw: 9, x: 0, y: 0, ...camera },
  }
  return renderToStaticMarkup(createElement(EditingField.Provider, { value: field },
    createElement(Stage, { viewer, data, preview: true })))
}

test('Every editable input has a visible target on its selected face, even when blank', () => {
  for (const [group, schema] of Object.entries(fields)) {
    for (const [key, spec] of Object.entries(schema)) {
      if (spec.choices) continue
      const id = `${group}-${key}`
      const empty = printDetails({ ...draft, [group]: { ...draft[group], [key]: '' } })
      for (const data of [details, empty]) {
        const view = fieldView(group, key, data, 'front')
        const html = render(view, id, data)
        const marks = html.match(/class="field-highlight"/g) || []
        assert.equal(marks.length, id === 'reception-date' ? 2 : 1, id)
      }
    }
  }
  assert.doesNotMatch(render('studio'), /field-highlight/)
  assert.doesNotMatch(render('vuquy'), /field-highlight/)
})

test('Guest names on the envelope and a ceremony title outside the announcement are reachable', () => {
  const data = printDetails({ ...draft, ceremony: { ...draft.ceremony, announcement: 'Báo tin' } })
  assert.equal(fieldView('invitation', 'guest', data, 'envelope'), 'envelope')
  assert.match(render('envelope', 'invitation-guest', data), /field-highlight/)
  assert.equal(fieldView('ceremony', 'title', data, 'vuquy'), 'studio')
  assert.equal(render('studio', 'ceremony-title', data).match(/field-highlight/g).length, 1)
})

test('The ceremony title prints in bold on the circle and at each {le} in the announcement', () => {
  const data = structuredClone(draft)
  data.ceremony.title = 'Lễ Thành Hôn'
  data.ceremony.announcement = 'Báo tin {le} của chúng tôi'
  const html = render('studio', null, printDetails(data))
  assert.match(html, /BÁO TIN <tspan font-weight="700">LỄ THÀNH HÔN<\/tspan> CỦA CHÚNG TÔI/)
  assert.match(html, /<text [^>]*font-weight="700"[^>]*><textPath [^>]*>Lễ Thành Hôn<\/textPath>/)
  data.ceremony.announcement = '{le} và {le}'
  assert.equal(render('vuquy', null, printDetails(data)).match(/<tspan font-weight="700">/g).length, 2)
  data.ceremony.announcement = 'Thông báo'
  assert.doesNotMatch(render('vuquy', null, printDetails(data)), /<tspan|LỄ THÀNH HÔN/)
})

test('Both crane hinges move with the cover and mirror one another throughout the replay', () => {
  let previous = 181
  for (const angle of [0, 10, 30, 45, 60, 80, 90]) {
    const html = render('studio', null, details, { angle })
    const [left, right] = [...html.matchAll(/class="wing"[^>]+rotateY\(([-.\d]+)deg\)/g)]
      .map(match => Number(match[1]))
    assert.equal(left + right, 0)
    assert.ok(left < previous && left >= 0)
    if (angle === 0) assert.equal(left, 180)
    if (angle === 90) assert.equal(left, 0)
    previous = left
  }
})

test('The initial card stays hidden until every image is decoded and fonts have settled', async () => {
  const html = renderToStaticMarkup(createElement(Guest, { data: draft }))
  assert.match(html, /class="guest" inert=/)
  assert.match(html, /class="loading" role="status"/)

  for (const last of ['picture', 'font', 'layout']) {
    const delayed = Promise.withResolvers()
    const wait = name => name === last ? delayed.promise : Promise.resolve()
    const stage = {
      querySelectorAll(selector) {
        assert.equal(selector, 'svg image')
        return [{ decode: () => wait('background') }, { decode: () => wait('picture') }]
      },
    }
    const fonts = [{ load: () => wait('font') }]
    fonts.ready = wait('layout')
    let shown = false
    const ready = preparePrint(stage, fonts).then(() => { shown = true })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(shown, false, last)
    delayed.resolve()
    await ready
    assert.equal(shown, true)
  }
})

test('Browsers without SVG decode wait for load and surface broken artwork', async () => {
  const image = new EventTarget()
  const stage = { querySelectorAll: () => [image] }
  const loaded = preparePrint(stage, [])
  image.dispatchEvent(new Event('load'))
  await loaded
  const broken = preparePrint(stage, [])
  image.dispatchEvent(new Event('error'))
  await assert.rejects(broken, error => error.type === 'error')
})

test('A newly selected face stays hidden until all of its pictures are decoded', async () => {
  assert.match(render('studio'), /class="viewport-3d"[^>]* data-pending="true"/)
  assert.match(render('bottom'), /id="reader" data-pending="true"/)
  const slow = Promise.withResolvers()
  const face = { querySelectorAll: () => [{ decode: () => Promise.resolve() }, { decode: () => slow.promise }] }
  let decoded = false
  const ready = prepareImages(face).then(() => { decoded = true })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(decoded, false)
  slow.resolve()
  await ready
  assert.equal(decoded, true)
})

test('A broken image cannot reveal the page while another image is decoding', async () => {
  const slow = Promise.withResolvers()
  const face = { querySelectorAll: () => [{ decode: () => Promise.reject(new Error('broken')) }, { decode: () => slow.promise }] }
  let settled = false
  const ready = assert.rejects(prepareImages(face), /broken/).then(() => { settled = true })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(settled, false)
  slow.resolve()
  await ready
})

test('Sheet changes keep the outgoing print behind one accessible reader and pair the two sides', () => {
  const camera = { zoom: 1, tilt: 53, yaw: 9, x: 0, y: 0 }
  const transition = (from, to) => renderToStaticMarkup(createElement(Stage, {
    data: details, viewer: {
      view: to, model: to === 'studio', camera, phase: 'open', size: { w: 960, h: 760 },
      previous: { view: from, model: from === 'studio', camera, phase: 'open' },
    },
  }))
  const turn = transition('bottom', 'back')
  assert.equal(turn.match(/id="reader"/g).length, 1)
  assert.match(turn, /aria-hidden="true" class="reader"/)
  assert.match(turn, /id="reader".*data-panel="back".*class="sheet-reverse".*data-panel="bottom"/)
  for (const cover of [transition('studio', 'front'), transition('front', 'studio')]) {
    assert.equal(cover.match(/data-panel="moon"/g).length, 1)
    assert.equal(cover.match(/data-panel="top"/g).length, 1)
    assert.doesNotMatch(cover, /sheet-reverse/)
  }
  // Out of the envelope the folded card turns over, so the cover is behind the thank-you print.
  const behind = html => html.match(/class="sheet-reverse"[^>]*><svg[^>]*data-panel="(\w+)"/)?.[1]
  assert.equal(behind(transition('studio', 'back')), 'front')
  assert.equal(behind(transition('back', 'studio')), 'front')
  const sealed = renderToStaticMarkup(createElement(Stage, {
    data: details, viewer: {
      view: 'back', model: false, camera, phase: 'closed', size: { w: 960, h: 760 },
      previous: { view: 'studio', model: true, camera, phase: 'closed' },
    },
  }))
  assert.equal(behind(sealed), 'bottom')
  assert.doesNotMatch(transition('vuquy', 'front'), /sheet-reverse/)
  assert.doesNotMatch(render('back'), /sheet-reverse|viewport-3d/)
})

test('The guest starts on the folded 3D card and uses the envelope date for the header and link', () => {
  const data = structuredClone(draft)
  data.ceremony.date = '2025-06-05'
  for (const [envelope, expected] of [['2028-11-11', '11.11.2028'], ['', '05.06.2025']]) {
    data.invitation.envelopeDate = envelope
    const html = renderToStaticMarkup(createElement(Guest, { data }))
    assert.match(html, /data-view="studio" aria-pressed="true"/)
    assert.match(html, /data-phase="closed"/)
    assert.match(html, /id="replay" aria-label="Mở thiệp"/)
    assert.doesNotMatch(html, /open-guide|Giữ để dừng|Kéo sang phải để rút/)
    assert.match(html, /class="upper-flap-3d"[^>]*rotateX\(0deg\)/)
    assert.ok(html.split('</header>')[0].includes(expected))
    assert.ok(withMetadata('<!--invitation-meta-->', data).includes(expected))
    assert.ok(html.includes('NGÀY 05 THÁNG 06 NĂM 2025'))
  }
})

test('Audio starts while artwork loads only in autoplay mode, and is absent when disabled', () => {
  const loading = renderToStaticMarkup(createElement(Guest, { initialAudio: { music: 'auto' } }))
  assert.match(loading, /<audio[^>]*autoPlay=""[^>]*preload="auto"/i)
  assert.doesNotMatch(loading, /stage-3d-wrap/)
  const manual = renderToStaticMarkup(createElement(Guest, { initialAudio: { music: 'manual' } }))
  assert.match(manual, /<audio[^>]*preload="none"/)
  assert.doesNotMatch(manual, /autoPlay/i)
  const off = renderToStaticMarkup(createElement(Guest, { data: { ...draft, audio: { music: 'off' } } }))
  assert.doesNotMatch(off, /<audio|music-controls/)
  const admin = renderToStaticMarkup(createElement(Guest, { data: draft, silent: true }))
  assert.doesNotMatch(admin, /<audio|music-controls/)
})

test('Only an open 3D view offers replay, and returning to it renders the unfolded card', () => {
  function action(phase, model) {
    const viewer = { phase, model, printStatus: 'ready' }
    const html = renderToStaticMarkup(createElement(OpenButton, { viewer }))
    return html.match(/aria-label="([^"]+)"/)[1]
  }
  assert.equal(action('closed', true), 'Mở thiệp')
  assert.equal(action('closed', false), 'Mở thiệp')
  assert.equal(action('opening', true), 'Mở ngay')
  assert.equal(action('paused', true), 'Tiếp tục')
  assert.equal(action('open', true), 'Mở lại thiệp')
  assert.equal(action('closing', true), 'Gấp ngay')
  for (const phase of ['opening', 'closing']) {
    const button = renderToStaticMarkup(createElement(OpenButton, { viewer: { phase, model: true } }))
    assert.doesNotMatch(button, /disabled/)
  }
  for (const phase of ['opening', 'paused', 'open', 'closing']) assert.equal(action(phase, false), 'Xem thiệp 3D')
  const open = render('studio', null, details, {}, 'open')
  assert.match(open, /class="upper-flap-3d"[^>]*rotateX\(90deg\)/)
  assert.match(open, /class="paper-bundle"[^>]*rotateY\(0deg\)/)
})

test('The open and fold button waits for the camera to return to the standard view', () => {
  for (const phase of ['closed', 'open']) {
    const viewer = { model: true, phase, printStatus: 'ready', camera: { centering: true } }
    const html = renderToStaticMarkup(createElement(OpenButton, { viewer }))
    assert.match(html, /aria-label="Căn giữa…" disabled/)
    assert.doesNotMatch(html, /open-guide/)
  }
})

const layerScale = (html, name) => Number(html.split(`--${name}-scale:`)[1].match(/^[\d.]+/)[0])

test('Each piece keeps its reading resolution at rest, and a zoomed 3D set stays within its own texture', () => {
  const faces = { envelope: 'envelope', envBack: 'envelope', vuquy: 'insert', front: 'print', bottom: 'print', back: 'print' }
  const heights = { envelope: 470, insert: 440, print: 450 }
  for (const zoom of [1, 2.85]) {
    const closed = render('studio', null, details, { zoom })
    const open = render('studio', null, details, { zoom }, 'open')
    for (const [view, layer] of Object.entries(faces)) {
      const reading = layerScale(render(view, null, details, { zoom }), 'reader')
      assert.equal(layerScale(closed, layer), Math.min(reading, textureLimit(heights[layer], setTexture, 1)), view)
      assert.equal(layerScale(open, layer), layerScale(closed, layer), view)
      if (zoom === 1) assert.equal(layerScale(closed, layer), reading, view)
    }
  }
  const zoomed = layerScale(render('studio', null, details, { zoom: 2 }), 'envelope')
  assert.ok(zoomed > layerScale(render('studio'), 'envelope'))
})

test('A dense phone screen gets every device pixel of a sheet without an oversized texture', () => {
  for (const size of [[130, 180], [126, 176], [138, 188]]) {
    const metrics = (dpr, texture) => paperMetrics(size, { w: 393, h: 640 }, { side: 0, bottom: 58 }, true, 1, dpr, texture)
    for (const dpr of [1, 2, 3]) {
      const sheet = metrics(dpr)
      assert.equal(sheet.fit, metrics(1).fit)
      // The browser multiplies a layer by the display density, so the fitted size covers the screen.
      assert.ok(sheet.scale >= sheet.fit)
      assert.ok(sheet.height * sheet.scale * dpr <= sheetTexture)
      const piece = metrics(dpr, setTexture)
      assert.ok(piece.height * piece.scale * dpr <= setTexture)
      assert.ok(piece.scale <= sheet.scale)
    }
    assert.ok(metrics(3).scale <= metrics(1).scale)
  }
})

test('No layer of the 3D set outgrows its texture on a 3x phone, at rest or zoomed', t => {
  const density = globalThis.devicePixelRatio
  globalThis.devicePixelRatio = 3
  t.after(() => { globalThis.devicePixelRatio = density })
  const heights = { print: 450, envelope: 470, insert: 440, art: 270, moon: 450, wing: 270 }
  for (const zoom of [1, 2.85]) {
    const viewer = {
      view: 'studio', phase: 'open', model: true, size: { w: 393, h: 640 },
      camera: { zoom, tilt: 53, yaw: 9, x: 0, y: 0 },
    }
    const html = renderToStaticMarkup(createElement(Stage, { viewer, data: details, mobile: true }))
    for (const [layer, height] of Object.entries(heights)) {
      assert.ok(height * layerScale(html, layer) * 3 <= setTexture, `${layer} at zoom ${zoom}`)
    }
  }
})

test('The envelope opens on its long side while the pop-up still hinges at the top', () => {
  const html = render('studio', null, details, { angle: 0 })
  assert.match(html, /class="envelope-lid"[^>]*rotateY\(0deg\)/)
  assert.match(html, /class="paper-edge head"/)
  assert.doesNotMatch(html, /class="paper-edge right"/)
  assert.match(html, /class="upper-flap-3d"[^>]*rotateX\(0deg\)/)
})

test('Only the admin preview offers the back of the envelope', () => {
  const views = viewLabels('Hôn lễ')
  assert.deepEqual(Object.keys(views), ['studio', 'vuquy', 'bottom', 'back', 'front', 'envelope'])
  assert.deepEqual(viewLabels('Hôn lễ', true), { ...views, envBack: 'Lưng bao' })
  const guest = renderToStaticMarkup(createElement(Guest, { data: draft }))
  assert.doesNotMatch(guest, /data-view="envBack"/)
  assert.match(render('envBack'), /data-panel="envBack"/)
})

test('The only 3D view shows the complete set and increases cutout resolution on zoom', () => {
  const views = viewLabels('Hôn lễ')
  assert.equal(views.studio, 'Thiệp 3D')
  assert.ok(!Object.hasOwn(views, 'popup'))
  const scales = [1, 1.6, 2.85].map(zoom => {
    const html = render('studio', null, details, { zoom })
    assert.match(html, /id="couple-print"><svg viewBox="25 0 80 108"/)
    assert.match(html, /data-panel="envelope"/)
    assert.match(html, /data-panel="vuquy"/)
    return Number(html.match(/--art-scale:([\d.]+)/)[1])
  })
  assert.ok(scales[0] < scales[1] && scales[1] < scales[2])
  const moving = render('studio', null, details, { zoom: 1.1, renderZoom: 2.85 })
  assert.equal(Number(moving.match(/--art-scale:([\d.]+)/)[1]), scales[2])
})

test('Empty guest lines, separators and the time label disappear together', () => {
  const data = structuredClone(draft)
  data.invitation.guest = '   '
  data.invitation.message = 'Lời mời\n\n  \nDòng hai'
  data.reception.time = ''
  const html = render('bottom', null, printDetails(data))
  assert.match(html, /reception-lotus/)
  assert.doesNotMatch(html, /stroke-dasharray|Vào lúc:/)
  assert.match(html, /LỜI MỜI/)
  assert.match(html, /DÒNG HAI/)
  assert.doesNotMatch(render('envelope', null, printDetails(data)), /M14 [\d.]+H124/)
})

test('The outer envelope and the circular insert centre the same date inside their ornaments', () => {
  const data = structuredClone(draft)
  data.invitation.envelopeDate = '2028-10-24'
  const html = render('studio', null, printDetails(data))
  const panel = name => html.split(`data-panel="${name}"`)[1].split('</svg>')[0]
  assert.match(panel('envelope'), /aria-label="24\.10\.2028"/)
  assert.deepEqual([...panel('moon').matchAll(/<text [^>]*>([^<]+)<\/text>/g)].map(match => match[1]),
    ['24.10', '2028'])
  for (const [name, center, count] of [['envelope', '69.03 68.81', 3], ['moon', '65 40', 2]]) {
    const date = panel(name).split('class="date-rows"')[1].split('</g></g>')[0]
    assert.ok(date.startsWith(` transform="translate(${center})"`))
    const offsets = [...date.matchAll(/translate\(0 ([-.\d]+)\) scale/g)].map(match => Number(match[1]))
    assert.equal(offsets.length, count)
    assert.equal(offsets[0] + offsets.at(-1), 0)
  }
})

test('Envelope dates use one self-contained outline per digit in two fixed columns, including 1 and 11', () => {
  const data = structuredClone(draft)
  const figures = new Map()
  for (const date of ['2027-02-21', '2021-11-10', '2011-11-11', '2045-03-16', '2089-12-31']) {
    data.invitation.envelopeDate = date
    const group = render('envelope', null, printDetails(data)).split('class="date-rows"')[1].split('</g></g>')[0]
    assert.doesNotMatch(group, /<(?:rect|text)\b/)
    const paths = [...group.matchAll(/<path transform="translate\((-?\d+) 0\)" d="([^"]+)"/g)]
    assert.deepEqual(paths.map(match => +match[1]), [-325, 325, -325, 325, -325, 325])
    const [year, month, day] = date.split('-')
    const digits = day + month + year.slice(-2)
    paths.forEach(([, , d], index) => {
      const digit = digits[index]
      if (figures.has(digit)) assert.equal(d, figures.get(digit))
      figures.set(digit, d)
    })
  }
  assert.equal(new Set(figures.values()).size, 10)
  assert.match(figures.get('1'), /^M[^M]+Z$/)
})

test('Removing the hall reduces the distance between the venue and address', () => {
  function gap(hall) {
    const data = structuredClone(draft)
    Object.assign(data.reception, { venue: 'VENUE', hall, address: 'ADDRESS' })
    const html = render('bottom', null, printDetails(data))
    const positions = [...html.matchAll(/translate\(65 ([\d.]+)\)[^>]+>(?:VENUE|ADDRESS)<\/text>/g)]
    assert.equal(positions.length, 2)
    return Number(positions[1][1]) - Number(positions[0][1])
  }
  assert.ok(gap('Sảnh hoa') - gap('   ') > 6)
})
