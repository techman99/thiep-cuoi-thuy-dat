function prepareImage(image) {
  if (image.decode) return image.decode()
  // Older browsers can load SVG <image> elements but lack SVGImageElement.decode().
  return new Promise((resolve, reject) => {
    image.addEventListener('load', resolve, { once: true })
    image.addEventListener('error', reject, { once: true })
  })
}

// Wait on the actual SVG nodes. A detached Image can trigger a second download
// when the visible artwork is mounted with the browser cache disabled.
export async function prepareImages(root) {
  const results = await Promise.allSettled(Array.from(root.querySelectorAll('svg image'), prepareImage))
  const failure = results.find(item => item.status === 'rejected')
  if (failure) throw failure.reason
}

export async function preparePrint(stage, fonts) {
  await Promise.all([prepareImages(stage), ...Array.from(fonts, face => face.load())])
  await fonts.ready
}

// All faces use the same 2.5 CSS px/mm master both on the table and in
// the reader. Choose the sampling density before a turn, not from its
// first (often edge-on) frame. Keep textures bounded on dense screens.
export function paperMetrics([mmWidth, mmHeight], size, controls, mobile, zoom, dpr = globalThis.devicePixelRatio || 1) {
  const width = mmWidth * 2.5
  const height = mmHeight * 2.5
  const margin = mobile ? 12 : 16
  const fit = Math.max(.01, Math.min(
    (size.w - controls.side - 2 * margin) / width,
    (size.h - controls.bottom - 28) / height,
  ))
  // A moving SVG can be sampled at one pixel per layout pixel, even on
  // high-DPI phones. Cover the projected device pixels before compositing.
  const limit = Math.max(1, Math.floor(4096 / (height * Math.min(dpr, 2)) * 2) / 2)
  const scale = Math.min(limit, Math.max(1, Math.ceil(fit * Math.max(2, dpr, zoom * 1.2) * 2) / 2))
  return { width, height, fit, scale }
}
