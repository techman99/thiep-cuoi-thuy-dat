export const nameStyles = {
  name: 'Tên đã nhập',
  middle: 'Đệm + tên',
  family: 'Họ + tên',
}

export const audioOptions = {
  music: { auto: 'Tự phát', manual: 'Khách tự bật', off: 'Tắt hẳn' },
  effects: { always: 'Luôn bật', alone: 'Khi tắt nhạc', off: 'Tắt' },
}

// The editor and the write endpoint use the same limits as the printed panels.
const person = {
  name: { label: 'Tên', max: 30, required: true },
  surname: { label: 'Họ và tên đệm', max: 35 },
  nameStyle: { label: 'Cách ghi tên', choices: Object.keys(nameStyles), default: 'name' },
  role: { label: 'Thứ bậc', max: 18 },
  father: { label: 'Họ tên cha', max: 36 },
  mother: { label: 'Họ tên mẹ', max: 36 },
  address: { label: 'Địa chỉ gia đình', lines: 2, max: 104 },
}

export const fields = {
  bride: person,
  groom: person,
  ceremony: {
    title: { label: 'Tên buổi lễ', max: 24, required: true },
    date: { label: 'Ngày lễ', type: 'date', required: true },
    time: { label: 'Giờ làm lễ', type: 'time' },
    lunar: { label: 'Ngày âm lịch', max: 70 },
    announcement: { label: 'Lời báo tin', max: 90, hint: 'Dùng {le} để chèn tên buổi lễ.' },
    location: { label: 'Địa điểm và lời cử hành lễ', max: 85 },
  },
  reception: {
    date: { label: 'Ngày đãi tiệc', type: 'date', hint: 'Để trống nếu cùng ngày lễ.' },
    time: { label: 'Giờ đãi tiệc', type: 'time' },
    lunar: { label: 'Ngày âm lịch của tiệc', max: 65, hint: 'Tự điền theo ngày đãi tiệc. Bạn có thể sửa lại hoặc xóa dòng này.' },
    venueType: { label: 'Loại địa điểm', max: 62 },
    venue: { label: 'Tên địa điểm', max: 48 },
    hall: { label: 'Tên sảnh', max: 52 },
    address: { label: 'Địa chỉ đãi tiệc', max: 96 },
  },
  invitation: {
    envelopeDate: { label: 'Ngày trên bao và vòng tròn 3D', type: 'date', default: '' },
    envelope: { label: 'Lời mời trên bao', max: 55 },
    greeting: { label: 'Lời mở đầu trên thiệp', max: 52 },
    guest: { label: 'Tên khách mời', max: 65, hint: 'Nếu điền, tất cả người xem thiệp sẽ thấy tên này.' },
    message: { label: 'Lời mời dự tiệc', lines: 2, max: 130 },
    welcome: { label: 'Lời đón tiếp', lines: 2, max: 130 },
  },
  thanks: {
    message: { label: 'Lời cảm ơn', lines: 4, max: 320, hint: 'Dùng {coDau} và {chuRe} để chèn tên ngắn của cô dâu và chú rể.' },
    closing: { label: 'Lời kết', max: 36 },
  },
  audio: {
    music: { label: 'Nhạc nền', choices: Object.keys(audioOptions.music), default: 'auto' },
    effects: { label: 'Âm thanh thao tác thiệp', choices: Object.keys(audioOptions.effects), default: 'alone' },
  },
}

export function validate(data) {
  if (data?.audio !== undefined && (!data.audio || typeof data.audio !== 'object' || Array.isArray(data.audio))) {
    return { section: 'audio', key: 'music', message: 'Cài đặt âm thanh không hợp lệ.' }
  }
  for (const [section, group] of Object.entries(fields)) {
    for (const [key, field] of Object.entries(group)) {
      const value = data?.[section]?.[key]
      if (value === undefined && field.default !== undefined) continue
      const problem = message => ({ section, key, message: `${field.label} ${message}` })
      if (typeof value !== 'string') return problem('không hợp lệ.')
      if (field.choices && !field.choices.includes(value)) return problem('không hợp lệ.')
      if (field.required && !value.trim()) return problem('không được để trống.')
      if (value.length > (field.max ?? 10)) return problem('quá dài.')
      if (field.lines ? printLines(value).length > field.lines : value.includes('\n')) {
        return problem(`chỉ được có tối đa ${field.lines ?? 1} dòng.`)
      }
      if (/[\u0000-\u0009\u000b-\u001f]/u.test(value)) return problem('chứa ký tự không hợp lệ.')
      if (value && field.type === 'date' && !isDate(value)) return problem('không hợp lệ.')
      if (value && field.type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return problem('không hợp lệ.')
    }
  }
  return null
}

export function printLines(value) {
  return value.split('\n').map(line => line.trim()).filter(Boolean)
}

function isDate(value) {
  if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value
}

export function cleanContent(data) {
  // Whitelist the editable fields before writing to the public file.
  return Object.fromEntries(Object.entries(fields).map(([group, definitions]) => [
    group,
    Object.fromEntries(Object.entries(definitions).map(([key, field]) => [
      key, (data[group]?.[key] ?? field.default).trim().normalize('NFC'),
    ])),
  ]))
}

export function formatDate(iso) {
  const [year = '', month = '', day = ''] = iso.split('-')
  return {
    year, month, day,
    short: iso ? `${day}.${month}.${year}` : '',
    long: iso ? `NGÀY ${day} THÁNG ${month} NĂM ${year}` : '',
  }
}

function personDetails(person) {
  const full = [person.surname, person.name].join(' ').trim().replace(/\s+/g, ' ')
  const words = full.split(' ')
  const short = person.name.trim().split(/\s+/).at(-1)
  const nameOptions = {
    name: person.name.trim(),
    middle: words.length >= 3 && short ? words.slice(-2).join(' ') : '',
    family: words.length >= 2 && short ? `${words[0]} ${short}` : '',
  }
  const nameStyle = nameOptions[person.nameStyle] ? person.nameStyle : 'name'
  const displayName = nameOptions[nameStyle]
  return {
    ...person, short, full, nameStyle, nameOptions, displayName,
    prefix: displayName.split(/\s+/).slice(0, -1).join(' '),
    initial: short.slice(0, 1).toUpperCase(),
  }
}

export function printDetails(data) {
  const { ceremony, reception, thanks } = data
  const bride = personDetails(data.bride)
  const groom = personDetails(data.groom)
  const date = formatDate(ceremony.date)
  const party = formatDate(reception.date || ceremony.date)
  return {
    ...data, bride, groom, date, party,
    envelopeDate: formatDate(data.invitation.envelopeDate || ceremony.date),
    partyLunar: reception.lunar.trim() || (!reception.date ? ceremony.lunar.trim() : ''),
    couple: `${bride.displayName} & ${groom.displayName}`,
    initials: `${bride.initial} & ${groom.initial}`,
    announcement: ceremony.announcement.replaceAll('{le}', () => ceremony.title),
    thankYou: thanks.message.replace(/\{(coDau|chuRe)\}/g,
      (_, key) => key === 'coDau' ? bride.short : groom.short),
  }
}
