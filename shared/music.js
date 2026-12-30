export const maxTrackBytes = 16 * 1024 * 1024
export const maxTracks = 24
export const maxTitle = 80
export const musicFormats = 'MP3, M4A, OGG, WAV'

// Trust the container signature, not the file name or browser's MIME guess.
export function audioType(bytes) {
  if (bytes.length < 32) return null
  const tag = (pos, text) => [...text].every((ch, i) => bytes[pos + i] === ch.charCodeAt(0))
  if (tag(0, 'RIFF') && tag(8, 'WAVE')) return 'audio/wav'
  if (tag(4, 'ftyp') && ['M4A ', 'isom', 'mp41', 'mp42'].some(brand => tag(8, brand))) return 'audio/mp4'
  if (tag(0, 'OggS') && (tag(28, 'OpusHead') || tag(29, 'vorbis'))) return 'audio/ogg'
  let offset = 0
  if (tag(0, 'ID3')) {
    for (const value of bytes.subarray(6, 10)) {
      if (value > 127) return null
      offset = 128 * offset + value
    }
    offset += 10
  }
  if (offset + 4 <= bytes.length && bytes[offset] === 255 && (bytes[offset + 1] & 0xe6) === 0xe2 &&
      (bytes[offset + 2] & 0xf0) !== 0xf0 && (bytes[offset + 2] & 12) !== 12) return 'audio/mpeg'
  return null
}
