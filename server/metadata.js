import { printDetails } from '../shared/content.js'

function escape(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

export function withMetadata(html, data, siteUrl, playlist) {
  const { couple, ceremony, date, envelopeDate, bride, groom, reception, party, invitation } = printDetails(data)
  const title = escape(`${couple} · ${ceremony.title}`)
  const description = escape(`Trân trọng kính mời bạn xem thiệp cưới 3D của ${bride.displayName} và ${groom.displayName}.`)
  const url = siteUrl && escape(siteUrl.replace(/\/?$/, '/'))
  const row = (tag, value) => value.trim() ? `<${tag}>${escape(value.trim())}</${tag}>` : ''
  const fallback = `
    <h1>${escape(couple)}</h1>
    ${row('p', [ceremony.title, date.short, ceremony.time].filter(Boolean).join(' · '))}
    ${row('p', ceremony.location)}
    ${row('h2', [invitation.greeting, invitation.guest].filter(Boolean).join(' '))}
    ${row('p', invitation.message)}
    ${row('strong', [reception.venue, party.short, reception.time].filter(Boolean).join(' · '))}
    ${row('p', [reception.hall, reception.address].filter(Boolean).join(' · '))}`
  return html.replace('<!--invitation-details-->', () => fallback).replace('<!--invitation-meta-->', () => `
    <title>${title}</title>
    <meta name="invitation-audio" content="${escape(JSON.stringify({ ...data.audio, playlist }))}">
    <meta name="description" content="${description}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="Thiệp cưới hoa sen · ${envelopeDate.short}">
    <meta property="og:image:alt" content="${title}">
    ${url ? `<meta property="og:url" content="${url}">
    <meta property="og:image" content="${url}art/couple.webp">
    <link rel="canonical" href="${url}">` : ''}`)
}
