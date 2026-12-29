import { createContext } from 'react'

export const EditingField = createContext(null)

// Pick a face that actually prints this value, even after a manual view change.
export function fieldView(group, name, data, current) {
  if (group === 'invitation') {
    if (name === 'envelopeDate' || name === 'envelope' || (name === 'guest' && current === 'envelope')) return 'envelope'
    return 'bottom'
  }
  if (group === 'reception') return 'bottom'
  if (group === 'thanks') return 'back'
  if (group === 'ceremony' && name === 'title' && !data.ceremony.announcement.includes('{le}')) return 'studio'
  return 'vuquy'
}
