import { Fragment, memo, useContext, useId, useLayoutEffect, useRef } from 'react'
import { printLines } from '../shared/content.js'
import { base } from './api.js'
import { EditingField } from './fieldPreview.js'

export const sizes = {
  envelope: [138, 188], envBack: [138, 188], vuquy: [126, 176],
  front: [130, 180], back: [130, 180], bottom: [130, 180],
  top: [130, 180], moon: [130, 180], wide: [130, 108],
  reverse: [130, 108], lotus: [130, 49], lotusBack: [130, 49],
}

const wine = '#571422'
const red = '#681824'
const ink = '#292423'
const script = 'Great Vibes'
const upper = text => text.toLocaleUpperCase('vi')
const art = file => `${base}art/${file}`

// Centre the rows that actually print. Reserve a blank slot only while editing it.
function useLineCount() {
  const active = useContext(EditingField)
  return (field, value) => printLines(value).length || Number(active === field)
}

function stack(top, bottom, heights) {
  const total = Object.values(heights).reduce((sum, height) => sum + height, 0)
  let y = top + (bottom - top - total) / 2
  const positions = {}
  for (const [key, height] of Object.entries(heights)) {
    positions[key] = y
    y += height
  }
  return positions
}

// A field can own a whole printed block or a character range in a shared line.
function FieldArea({ field, x = 65, y, size, width = 112, font, scale = 1, extra = 0, children }) {
  const active = useContext(EditingField)
  if (!active || (typeof field === 'string' ? field !== active : !Object.hasOwn(field, active))) return children
  const range = typeof field === 'object' && field[active]
  return (
    <g className="field-area">
      <rect className="field-highlight" aria-hidden="true" rx="1.25"
        data-start={range?.[0]} data-end={range?.[1]} data-scale={scale}
        y={y - size} height={size * (font === script ? 1.44 : 1.34) + extra} data-center={x} data-width-limit={width} />
      <g>{children}</g>
    </g>
  )
}

function Line({ field, x = 65, y, size, width = 112, font = 'Tinos', bold = false, italic = false,
  color = ink, stroke, spacing, scale = 1, children }) {
  const value = typeof children === 'string' ? children.trim() : children
  const text = value && (
    <text transform={`translate(${x} ${y}) scale(${scale} 1)`}
      fill={color} fontFamily={font} fontSize={size} fontWeight={bold ? 700 : undefined}
      fontStyle={italic ? 'italic' : undefined} letterSpacing={spacing}
      stroke={stroke ? color : undefined} strokeWidth={stroke}
      data-width={width / scale} lengthAdjust="spacingAndGlyphs">
      {value}
    </text>
  )
  return field
    ? <FieldArea field={field} x={x} y={y} size={size} width={width} font={font} scale={scale}>{text}</FieldArea>
    : text
}

function Lines({ field, text, y, step, ...style }) {
  const lines = printLines(text).map((line, i) =>
    <Line key={i} {...style} y={y + step * i}>{line}</Line>)
  return field
    ? <FieldArea field={field} {...style} y={y} extra={step * Math.max(0, lines.length - 1)}>{lines}</FieldArea>
    : lines
}

function Picture({ file, ...props }) {
  return <image href={art(file)} preserveAspectRatio="none" {...props} />
}

// Chakra Petch has proportional figures and a very narrow, footless 1.
// Give it a base matching the other figures so even 11 fills both columns.
const columnCenter = .325, digitWidth = .5, stem = .085

function DateRows({ x, y, parts, step, size, font, weight, scale, stroke, columns }) {
  return (
    <g className="date-rows" transform={`translate(${x} ${y})`} fontFamily={font} fontWeight={weight}
      data-columns={columns || undefined}
      fontSize={size} textRendering="geometricPrecision" fill={wine} stroke={stroke && wine} strokeWidth={stroke}>
      {parts.map((part, i) => {
        const transform = `translate(0 ${(i - (parts.length - 1) / 2) * step}) scale(${scale} 1)`
        return <Fragment key={i}>
          <text y={size * .34} transform={transform} textAnchor={columns ? 'start' : undefined}>{part}</text>
          {columns && [...part].map((digit, j) => digit === '1' && (
            <rect key={j} transform={transform} x={size * ((j ? columnCenter : -columnCenter) - digitWidth / 2)}
              y={size * (.35 - stem)} width={size * digitWidth} height={size * stem} />
          ))}
        </Fragment>
      })}
    </g>
  )
}

// SVG text-anchor centres the advance width, including uneven margins around digits.
// Measure the visible ink at a fixed resolution, independent of the 3D projection.
function centerDigits(group, ctx) {
  const size = Number(group.getAttribute('font-size'))
  // Very large canvas fonts can use coarse glyph bounds in Chromium.
  const unit = size / 200
  ctx.font = `${group.getAttribute('font-weight')} 200px "${group.getAttribute('font-family')}"`
  if (group.hasAttribute('data-columns')) {
    // Align the outer ink edges. Centre the stem of each 1 on its base.
    ctx.textAlign = 'left'
    const edge = (columnCenter + digitWidth / 2) * size
    for (const line of group.querySelectorAll('text')) {
      const offsets = [...line.textContent].map((digit, i) => {
        const box = ctx.measureText(digit)
        if (digit === '1') return ((i ? columnCenter : -columnCenter) + stem / 2) * size - box.actualBoundingBoxRight * unit
        return i ? edge - box.actualBoundingBoxRight * unit : box.actualBoundingBoxLeft * unit - edge
      })
      line.setAttribute('x', offsets.join(' '))
      line.setAttribute('y', .35 * size)
    }
    return
  }
  ctx.textAlign = 'center'
  for (const line of group.children) {
    const box = ctx.measureText(line.textContent)
    line.setAttribute('x', (box.actualBoundingBoxLeft - box.actualBoundingBoxRight) * unit / 2)
    line.setAttribute('y', (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) * unit / 2)
  }
}

function Envelope({ data: { envelopeDate: date, couple, invitation } }) {
  const count = useLineCount()
  const rows = stack(156, 177, {
    label: count('invitation-envelope', invitation.envelope) * 9,
    guest: count('invitation-guest', invitation.guest) * 12,
  })
  return <>
    <rect width="138" height="188" fill="#f7f3e9" />
    <Picture file="medallion.webp" x="26.461" y="19.117" width="86.414" height="101.36" />
    <FieldArea field="invitation-envelopeDate" x={69} y={61} size={17.29} width={24} extra={27}>
      {/* The inside edges of the gold frame run from y=37.82 to y=99.79. */}
      <DateRows columns x={69.03} y={68.81} parts={[date.day, date.month, date.year.slice(-2)]}
        step={15.652} size={17.29} font="Chakra Petch" weight={500} scale={.68} stroke={.18} />
    </FieldArea>
    <Line x={69} y={125.5} color={wine} bold scale={1.05} size={5.27} spacing={0.23}>{upper(couple)}</Line>
    <Line field="invitation-envelope" x={69} y={rows.label + 6} size={4.15} spacing={0.47}>{invitation.envelope}</Line>
    <Line field="invitation-guest" x={69} y={rows.guest + 8} size={7.5} font={script} color={wine} width={104}>{invitation.guest}</Line>
    {invitation.guest.trim() && <path d={`M14 ${rows.guest + 10}H124`} stroke="#605144" strokeWidth=".22" />}
  </>
}

function Cover({ data: { bride, groom } }) {
  return <>
    <Picture file="medallion.webp" x="16.611" y="26.49" width="98.295" height="124.751" />
    <Line x={64.55} y={77.748} size={13.664} width={27} font={script} color={red} stroke={0.08}>{bride.short}</Line>
    <Line y={92.42} size={12.208} font={script} color="#ae8045">&amp;</Line>
    <Line x={64.55} y={106.532} size={13.664} width={27} font={script} color={red} stroke={0.08}>{groom.short}</Line>
  </>
}

function Thanks({ data: { initials, thankYou, thanks } }) {
  const count = useLineCount()
  const lines = count('thanks-message', thankYou)
  const rows = stack(20, 104, {
    initials: 18,
    message: lines ? 8 * lines + 8 : 0,
    closing: count('thanks-closing', thanks.closing) * 26,
  })
  return <>
    <rect width="130" height="180" fill="#f7f3e9" />
    <Line y={rows.initials + 10} color={wine} size={7.8} spacing={0.83} bold>{initials}</Line>
    <Lines field="thanks-message" text={thankYou} y={rows.message + 11} step={8} width={114} size={5.85} font={script} stroke={0.04} />
    <Line field="thanks-closing" y={rows.closing + 19} size={11.9} font={script} color={wine} stroke={0.14}>{thanks.closing}</Line>
    <Picture file="lotus.webp" x="-6.722" y="127.008" width="151.562" height="58.447" />
  </>
}

function familyRows(group, person, count) {
  const father = count(`${group}-father`, person.father) * 5.6
  const mother = count(`${group}-mother`, person.mother) * 5.6
  const address = count(`${group}-address`, person.address) * 4.8
  return { group, person, father, mother, height: father + mother + address }
}

function Family({ group, person, father, mother, x, y }) {
  return <>
    <Line field={`${group}-father`} x={x} y={y + 3.5} size={3.49} spacing={0.05} width={56} bold>
      {person.father.trim() && `ÔNG: ${upper(person.father)}`}
    </Line>
    <Line field={`${group}-mother`} x={x} y={y + father + 3.5} size={3.49} spacing={0.05} width={56} bold>
      {person.mother.trim() && `BÀ: ${upper(person.mother)}`}
    </Line>
    <Lines field={`${group}-address`} text={person.address} x={x} y={y + father + mother + 3.3} step={4.8} width={56} size={3.14} spacing={0.01} />
  </>
}

function nameFields(group, person) {
  const length = value => value.trim().replace(/\s+/g, ' ').length
  return {
    [`${group}-surname`]: [0, length(person.surname)],
    [`${group}-name`]: [person.full.length - length(person.name), person.full.length],
  }
}

function Ceremony({ data: { bride, groom, ceremony, date, announcement } }) {
  const count = useLineCount()
  const time = ceremony.time && `VÀO LÚC ${ceremony.time.replace(':', 'H')}`
  const when = [time, date.long].filter(Boolean).join(' - ')
  const notice = upper(announcement.trim())
  const brideFamily = familyRows('bride', bride, count)
  const groomFamily = familyRows('groom', groom, count)
  const familyHeight = Math.max(brideFamily.height, groomFamily.height)
  const rows = stack(14, 127.6, {
    family: familyHeight ? familyHeight + 6 : 0,
    notice: count('ceremony-announcement', notice) * 10,
    bride: 22, roles: 10, groom: 25,
    location: count('ceremony-location', ceremony.location) * 7,
    schedule: 6.5,
    lunar: count('ceremony-lunar', ceremony.lunar) * 6.3,
  })
  const title = upper(ceremony.title.trim())
  const parts = ceremony.announcement.trim().split(/(\{le\})/).map((part, i) =>
    part === '{le}' ? <tspan key={i} fontWeight={700}>{title}</tspan> : upper(part))
  const start = parts[0].length
  const noticeFields = parts.length > 1 ? {
    'ceremony-announcement': null,
    'ceremony-title': parts.length === 3 ? [start, start + title.length] : null,
  } : 'ceremony-announcement'
  const scheduleFields = { 'ceremony-time': [0, time.length], 'ceremony-date': [when.length - date.long.length, when.length] }
  return <>
    <rect width="126" height="176" fill="#fffefa" />
    <Picture file="lotus.webp" x="-7.509" y="122.826" width="139.705" height="57.916" opacity=".35" />
    <Family {...brideFamily} x={groomFamily.height ? 32.8 : 63} y={rows.family} />
    <Family {...groomFamily} x={brideFamily.height ? 93.2 : 63} y={rows.family} />
    <Line field={noticeFields} x={63} y={rows.notice + 4.2} size={3.59} spacing={0.13}>{notice && parts}</Line>
    <Line field={nameFields('bride', bride)} x={63} y={rows.bride + 14.2} size={13.7} font={script} color={wine} stroke={0.105}>{bride.full}</Line>
    <Line field="bride-role" x={44} y={rows.roles + 5.8} size={4.1} spacing={0.1} width={27}>{bride.role}</Line>
    <Line x={63} y={rows.roles + 7.1} size={9} font={script} color={wine}>&amp;</Line>
    <Line field="groom-role" x={82} y={rows.roles + 5.8} size={4.1} spacing={0.1} width={27}>{groom.role}</Line>
    <Line field={nameFields('groom', groom)} x={63} y={rows.groom + 14.2} size={12.8} font={script} color={wine} stroke={0.1}>{groom.full}</Line>
    <Line field="ceremony-location" x={63} y={rows.location + 5.9} size={3.72} spacing={0.2}>{upper(ceremony.location)}</Line>
    <Line field={scheduleFields} x={63} y={rows.schedule + 5.8} size={3.8} spacing={0.11}>{when}</Line>
    <Line field="ceremony-lunar" x={63} y={rows.lunar + 5.7} size={3.96} italic spacing={0.04}>{ceremony.lunar.trim() && `(${ceremony.lunar})`}</Line>
  </>
}

function LotusHeader({ height }) {
  const id = useId()
  return (
    <g className="reception-lotus">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffefa" stopOpacity="0" />
          <stop offset=".88" stopColor="#fffefa" />
        </linearGradient>
      </defs>
      <Picture file="lotus.webp" x="-3" y="-2" width="132" height={height + 2} opacity=".76" />
      <rect y={height * .45} width="130" height={height * .55 + .2} fill={`url(#${id})`} />
    </g>
  )
}

function ReceptionTime({ time, y }) {
  return <>
    <g transform={`translate(60 ${y - 1.7})`} color={ink}>
      <path d="M-4 2.6 V-1.9 H-1.6 L-1 -3 H1 L1.6 -1.9 H4 V2.6 Z" fill="none" stroke="currentColor" strokeWidth="0.28"/>
      <path d="M-4 -0.8 L-1.7 -0.8" fill="none" stroke="currentColor" strokeWidth="0.18"/>
      <path d="M1.7 -0.8 L4 -0.8" fill="none" stroke="currentColor" strokeWidth="0.18"/>
      <path d="M-1.8 0.2 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0Z" fill="none" stroke="currentColor" strokeWidth="0.21"/>
      <path d="M-1.26 0.2 a1.26 1.26 0 1 0 2.52 0 a1.26 1.26 0 1 0 -2.52 0Z" fill="none" stroke="currentColor" strokeWidth="0.21"/>
      <path d="M-3.6 -2.5h1v0.45h-1Z" fill="currentColor"/>
      <path d="M2.81 -1.3 a0.19 0.19 0 1 0 0.38 0 a0.19 0.19 0 1 0 -0.38 0Z" fill="currentColor"/>
    </g>
    <Line x={74.7} y={y - .3} size={3.8}>Vào lúc:</Line>
    <Line field="reception-time" x={91} y={y} size={5.5} color={red} bold spacing={0.16} width={24}>{time}</Line>
  </>
}

function PartyDate({ data: { party, partyLunar, reception }, y }) {
  const count = useLineCount()
  const withTime = count('reception-time', reception.time) > 0
  const withLunar = count('reception-lunar', partyLunar) > 0
  const dateY = y + (withTime ? 4.6 : 11.3) + (withLunar ? 0 : 3)
  const ruleY = y + (withLunar ? 14 : 11.5)
  return <>
    <path d={`M40.8 ${y}v22.7`} stroke={red} strokeWidth=".33" />
    <FieldArea field="reception-date" x={26} y={y + 4.2} size={3.72} width={30} extra={17.5}>
      <Line x={26} y={y + 4.2} size={3.72} spacing={0.12}>{`THÁNG ${party.month}`}</Line>
      <Line x={26} y={y + 16} size={14.25} color={wine}>{party.day}</Line>
      <Line x={26} y={y + 21.7} size={3.62} spacing={0.07}>{`NĂM ${party.year}`}</Line>
    </FieldArea>
    <Line field="reception-date" x={79} y={dateY} size={4.25} spacing={0.14} color={red} bold width={70}>{party.long}</Line>
    <Line field="reception-lunar" x={79} y={dateY + 6.5} size={3.98} spacing={0.05} width={70}>{partyLunar}</Line>
    {withTime && <>
      <path d={`M44.2 ${ruleY}H114.5`} stroke={red} strokeWidth=".24" />
      <ReceptionTime time={reception.time} y={ruleY + (withLunar ? 7.3 : 8.1)} />
    </>}
  </>
}

function Reception({ data }) {
  const { invitation, reception } = data
  const count = useLineCount()
  const lines = count('invitation-message', invitation.message)
  const welcome = count('invitation-welcome', invitation.welcome)
  const rows = stack(36, 146, {
    greeting: count('invitation-greeting', invitation.greeting) * 10.5,
    guest: count('invitation-guest', invitation.guest) * 12.8,
    message: lines ? 6.1 * lines + 2.7 : 0,
    venueType: count('reception-venueType', reception.venueType) * 6.1,
    venue: count('reception-venue', reception.venue) * 10.5,
    hall: count('reception-hall', reception.hall) * 6.1,
    address: count('reception-address', reception.address) * 6.4,
    date: 29.5,
    welcome: welcome ? 6.1 * welcome + 1 : 0,
  })
  return <>
    <LotusHeader height={Math.min(50, rows.greeting + 2)} />
    <Line field="invitation-greeting" y={rows.greeting + 8} font={script} size={8} stroke={0.04}>{invitation.greeting}</Line>
    <Line field="invitation-guest" y={rows.guest + 7.2} width={99} font={script} size={7} color={wine}>{invitation.guest}</Line>
    {invitation.guest.trim() && <path d={`M14 ${rows.guest + 9.2}H116`} stroke="#726259" strokeWidth=".18" strokeDasharray=".24 .65" />}
    <Lines field="invitation-message" text={upper(invitation.message)} y={rows.message + 4.1} step={6.1} size={3.75} spacing={0.19} />
    <Line field="reception-venueType" y={rows.venueType + 4.1} size={3.98} spacing={0.15}>{upper(reception.venueType)}</Line>
    <Line field="reception-venue" y={rows.venue + 8.45} scale={1.18} size={9.15} color={wine} bold spacing={0.45}>{upper(reception.venue)}</Line>
    <Line field="reception-hall" y={rows.hall + 4} size={3.97} bold spacing={0.23}>{upper(reception.hall)}</Line>
    <Line field="reception-address" y={rows.address + 4} size={3.8} spacing={0.015}>{reception.address}</Line>
    <PartyDate data={data} y={rows.date + 3.3} />
    <Lines field="invitation-welcome" text={upper(invitation.welcome)} y={rows.welcome + 4.8} step={6.1} size={3.86} spacing={0.1} />
    <Picture file="procession.webp" x="3.76" y="143.353" width="121.64" height="38.105" />
  </>
}

function Moon({ data: { ceremony, envelopeDate: date } }) {
  const id = useId()
  return <>
    <defs><path id={id} d="M42.6 40a22.4 22.4 0 0 1 44.8 0" /></defs>
    <FieldArea field="ceremony-title" y={18} size={7} width={55} extra={4.5}>
      <text fontFamily="Chakra Petch" fontWeight="700" fontSize="6.8"
        data-width="50" lengthAdjust="spacingAndGlyphs" fill={red} stroke={red} strokeWidth=".12">
        <textPath href={`#${id}`} startOffset="50%">{ceremony.title}</textPath>
      </text>
    </FieldArea>
    <DateRows x={65} y={40} parts={[`${date.day}.${date.month}`, date.year]}
      step={13.4} size={14.4} font="Tinos" weight={700} scale={.99} />
  </>
}

function Couple({ data: { bride, groom } }) {
  return <>
    {[groom, bride].map((person, i) => {
      const tall = person.prefix.includes(' ')
      const prefix = person.prefix.replace(/ (\S+)$/, '\n$1')
      return (
        <g key={i} fontWeight="850">
          <Picture file="crane.webp" x="-12.389" y="14.346" width="32.559" height="21.837"
            transform={i ? 'translate(130 0) scale(-1 1)' : undefined} />
          <Lines text={prefix ? `${prefix}\n${person.short}` : person.short}
            x={i ? 123.05 : 6.95} y={tall ? 39 : prefix ? 41.15 : 44.7} step={tall ? 5.1 : 6.95}
            font="Playfair Display" width={21} size={tall ? 5.05 : 6.7} color={red} />
        </g>
      )
    })}
    <Picture file="couple.webp" x="9.96" y="1.314" width="112.046" height="105.005" />
  </>
}

const faces = {
  envelope: Envelope, front: Cover, back: Thanks, vuquy: Ceremony, bottom: Reception,
  moon: Moon, wide: Couple,
  envBack: ({ data, sideLid }) => <Line x={sideLid ? 116 : 69} y={sideLid ? 96 : 23}
    size={5.3} color={wine} spacing={0.45} bold>{data.initials}</Line>,
  lotus: () => <Picture file="lotus.webp" x="4.644" y="0.249" width="120.012" height="48.458" />,
}

// Measure after textLength is applied, in the same units as the artwork.
// Keep an empty field visible so the editor can show where text will appear.
function outlineFields(root, detail) {
  const marks = [...root.querySelectorAll('.field-highlight')]
  if (!marks.length) return
  const boxes = marks.map(mark => {
    const content = mark.nextElementSibling
    const bounds = content.getBBox()
    const width = (bounds.width || Math.min(66, Number(mark.dataset.widthLimit))) + 4
    const center = Number(mark.dataset.center)
    const x = bounds.width ? bounds.x - 2 : center - width / 2
    const start = Number(mark.dataset.start)
    const end = Number(mark.dataset.end)
    const line = content.firstElementChild
    let left = x
    let right = x + width
    if (start >= 0 && end > start && line && end <= line.getNumberOfChars()) {
      const scale = Number(mark.dataset.scale)
      if (start > 0) left = center + scale * line.getStartPositionOfChar(start).x - 1
      if (end < line.getNumberOfChars()) right = center + scale * line.getEndPositionOfChar(end - 1).x + 1
    }
    return { x, y: mark.y.baseVal.value, width, height: mark.height.baseVal.value, left, right }
  })
  marks.forEach((mark, i) => {
    mark.setAttribute('x', boxes[i].left)
    mark.setAttribute('width', boxes[i].right - boxes[i].left)
  })
  if (detail) {
    const left = Math.min(...boxes.map(b => b.x))
    const right = Math.max(...boxes.map(b => b.x + b.width))
    const top = Math.min(...boxes.map(b => b.y))
    const bottom = Math.max(...boxes.map(b => b.y + b.height))
    const width = Math.max(68, right - left + 6)
    root.setAttribute('viewBox', `${(left + right - width) / 2} ${top - 2} ${width} ${bottom - top + 4}`)
  }
}

export const Panel = memo(function Panel({ name, data, box, detail = false, sideLid = false }) {
  const ref = useRef(null)
  const editingField = useContext(EditingField)
  const [w, h] = sizes[name]
  const Face = faces[name]
  const hasBackground = !['envelope', 'vuquy', 'back'].includes(name)
  const wide = name === 'wide' || name === 'reverse'

  // Fit longer names and addresses after the local typefaces finish loading.
  useLayoutEffect(() => {
    const root = ref.current
    const lines = [...root.querySelectorAll('[data-width]')]
    const date = root.querySelector('.date-rows')
    const ctx = date && document.createElement('canvas').getContext('2d')
    if (!lines.length && !date && !editingField) return
    function fit() {
      if (ctx) centerDigits(date, ctx)
      for (const line of lines) line.removeAttribute('textLength')
      const overflow = lines.filter(line => line.getComputedTextLength() > Number(line.dataset.width))
      for (const line of overflow) line.setAttribute('textLength', line.dataset.width)
      if (editingField) outlineFields(root, detail)
    }
    fit()
    // On phones the editor may initially mount the preview under display:none.
    const observer = new ResizeObserver(fit)
    observer.observe(root)
    document.fonts.addEventListener('loadingdone', fit)
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', fit)
    }
  }, [name, data, editingField, detail])

  return (
    <svg ref={ref} viewBox={box || `0 0 ${w} ${h}`} xmlns="http://www.w3.org/2000/svg"
      strokeLinecap="round" strokeLinejoin="round" textAnchor="middle" data-panel={name}>
      {hasBackground && <Picture file={`${name === 'lotusBack' ? 'lotus' : name}.svg`}
        transform={sideLid ? `translate(${w} 0) rotate(90) scale(${h / w} 1)` : undefined}
        x={wide ? -14 : 0} width={wide ? 158 : w} height={h} />}
      {Face && <Face data={data} sideLid={sideLid} />}
    </svg>
  )
})
