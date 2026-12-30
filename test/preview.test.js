import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { readContent } from '../server/api.js'
import { withMetadata } from '../server/metadata.js'
import { fields, printDetails } from '../shared/content.js'
import { prepareImages, preparePrint } from '../src/printAssets.js'

// Load the JSX without starting a listener or mounting the admin API.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { Stage, viewLabels } = await vite.ssrLoadModule('/src/Stage.jsx')
const { Guest } = await vite.ssrLoadModule('/src/Guest.jsx')
const { EditingField, fieldView } = await vite.ssrLoadModule('/src/fieldPreview.js')
const { extractionPose, poseForState } = await vite.ssrLoadModule('/src/useViewer.js')
const draft = readContent().data
const details = printDetails(draft)

function render(view, field = null, data = details, camera = {}) {
  const viewer = {
    view, model: view === 'studio', size: { w: 960, h: 760 },
    camera: { zoom: 1, tilt: 53, yaw: 9, angle: 90, x: 0, y: 0, ...camera },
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
  assert.match(render('bottom'), /class="viewport-3d"[^>]* data-focus="bottom"[^>]* data-pending="true"/)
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

test('The guest starts on the folded 3D card and uses the envelope date for the header and link', () => {
  const data = structuredClone(draft)
  data.ceremony.date = '2025-06-05'
  for (const [envelope, expected] of [['2028-11-11', '11.11.2028'], ['', '05.06.2025']]) {
    data.invitation.envelopeDate = envelope
    const html = renderToStaticMarkup(createElement(Guest, { data }))
    assert.match(html, /data-view="studio" aria-pressed="true"/)
    assert.match(html, /class="upper-flap-3d"[^>]*rotateX\(0deg\)/)
    assert.ok(html.split('</header>')[0].includes(expected))
    assert.ok(withMetadata('<!--invitation-meta-->', data).includes(expected))
    assert.ok(html.includes('NGÀY 05 THÁNG 06 NĂM 2025'))
  }
})

test('Only the admin preview offers the back of the envelope', () => {
  const views = viewLabels('Hôn lễ')
  assert.deepEqual(Object.keys(views), ['studio', 'vuquy', 'bottom', 'front', 'back', 'envelope'])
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
  const parts = name => [...html.split(`data-panel="${name}"`)[1].split('</svg>')[0]
    .matchAll(/<text [^>]*>([^<]+)<\/text>/g)].map(match => match[1])
  assert.deepEqual(parts('envelope').slice(0, 3), ['24', '10', '28'])
  assert.deepEqual(parts('moon'), ['24.10', '2028'])
  const groups = [...html.matchAll(/class="date-rows" transform="translate\(([^)]+)\)"[^>]*>(.*?)<\/g>/g)]
  assert.deepEqual(groups.map(match => match[1]), ['69.03 68.81', '65 40'])
  for (const [, , rows] of groups) {
    const offsets = [...rows.matchAll(/translate\(0 ([-.\d]+)\)/g)].map(match => Number(match[1]))
    assert.equal(offsets[0] + offsets.at(-1), 0)
  }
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

test('The tactile unboxing choreography flips to the wax seal, opens the flap, clears the pocket throat and unfolds in 3D', () => {
  const guestHtml = renderToStaticMarkup(createElement(Guest, { data: draft }))
  assert.match(guestHtml, /data-phase="front"/)
  assert.match(guestHtml, /id="unbox-action"/)
  assert.match(guestHtml, /class="wax-seal-3d"/)

  const front = poseForState({ view: 'studio', phase: 'front' })
  const sealed = poseForState({ view: 'studio', phase: 'sealed' })
  const peek = poseForState({ view: 'studio', phase: 'peek' })
  const studio = poseForState({ view: 'studio', phase: 'open' })

  assert.equal(front.envFlip, 0)
  assert.equal(front.flapAngle, 0)
  assert.equal(front.angle, 0)

  assert.equal(sealed.envFlip, 180)
  assert.equal(sealed.flapAngle, 0)
  assert.equal(sealed.sealRelease, 0)

  assert.equal(peek.envFlip, 180)
  assert.ok(peek.flapAngle > 160)
  assert.equal(peek.sealRelease, 1)
  // Inside the pocket, folded cards stay strictly behind the 11.8px back pocket wall
  assert.ok(peek.popZ + 6 < 11.8 && peek.cerZ < peek.popZ)
  assert.ok(peek.popY < peek.envY && peek.cerY < peek.envY)

  // At the extraction apex (u = 0.44), cards clear the top edge of the envelope pocket before rising in Z
  const apex = extractionPose(0.44, studio, peek)
  const cardBottomEdge = apex.popY + 225
  const envelopeTopEdge = apex.envY - 235
  assert.ok(cardBottomEdge < envelopeTopEdge)
  assert.equal(apex.angle, 0)

  const settled = extractionPose(1, studio, peek)
  assert.equal(settled.angle, 90)
  assert.equal(settled.envFlip, 0)

  // Focused reading poses fold and flip the physical pieces cleanly
  const back = poseForState({ view: 'back', phase: 'open' })
  assert.equal(back.angle, 0)
  assert.equal(back.popFlip, 180)

  const envBack = poseForState({ view: 'envBack', phase: 'open' })
  assert.equal(envBack.envFlip, 180)
})

