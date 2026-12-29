import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { readContent } from '../server/api.js'
import { fields, printDetails } from '../shared/content.js'

// Load the JSX without starting a listener or mounting the admin API.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { Stage, viewLabels } = await vite.ssrLoadModule('/src/Stage.jsx')
const { EditingField, fieldView } = await vite.ssrLoadModule('/src/fieldPreview.js')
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

test('The only 3D view shows the complete set and increases cutout resolution on zoom', () => {
  const views = viewLabels('Hôn lễ')
  assert.equal(Object.keys(views).length, 7)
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

test('The outer envelope and the circular insert print the same date', () => {
  const data = structuredClone(draft)
  data.invitation.envelopeDate = '2028-10-24'
  const html = render('studio', null, printDetails(data))
  const parts = name => [...html.split(`data-panel="${name}"`)[1].split('</svg>')[0]
    .matchAll(/<text [^>]*>([^<]+)<\/text>/g)].map(match => match[1])
  assert.deepEqual(parts('envelope').slice(0, 3), ['24', '10', '28'])
  assert.deepEqual(parts('moon'), ['24.10', '2028'])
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
