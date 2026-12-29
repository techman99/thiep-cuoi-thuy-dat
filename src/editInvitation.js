import { SolarDate } from '@nghiavuive/lunar_date_vi'

const twoDigits = number => String(number).padStart(2, '0')

export function lunarDate(iso) {
  if (!iso) return ''
  // Pass the calendar components directly so the browser's time zone cannot shift the day.
  const [year, month, day] = iso.split('-').map(Number)
  try {
    const lunar = new SolarDate({ year, month, day }).toLunarDate().get()
    const leap = lunar.leap_month ? ' nhuận' : ''
    return `Nhằm ngày ${twoDigits(lunar.day)} tháng ${twoDigits(lunar.month)}${leap} năm ${lunar.year_name}`
  } catch {
    // Partially typed dates and years outside the supported range can still be edited.
    return ''
  }
}

export function editInvitation(draft, group, key, value) {
  const next = { ...draft[group], [key]: value }
  if (group === 'reception' && key === 'date') next.lunar = lunarDate(value)
  return { ...draft, [group]: next }
}
