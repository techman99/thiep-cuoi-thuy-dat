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

// The longest side of a layer in device pixels. The reader shows one flat
// sheet. The 3D set keeps some twenty layers at once, so each one is smaller.
export const sheetTexture = 4096
export const setTexture = 2048

// A layer is rasterised at its layout size times the display density. A sheet
// enlarged 3.5 times on a 3x phone gets a texture 10.5 times longer on each side.
export function textureLimit(height, texture, dpr = globalThis.devicePixelRatio || 1) {
  return Math.max(1, Math.floor(texture / (height * dpr) * 2) / 2)
}

// All faces use the same 2.5 CSS px/mm master both on the table and in
// the reader. Choose the sampling density before a turn, not from its
// first (often edge-on) frame. Keep textures bounded on dense screens.
export function paperMetrics([mmWidth, mmHeight], size, controls, mobile, zoom,
  dpr = globalThis.devicePixelRatio || 1, texture = sheetTexture) {
  const width = mmWidth * 2.5
  const height = mmHeight * 2.5
  const margin = mobile ? 12 : 16
  const fit = Math.max(.01, Math.min(
    (size.w - controls.side - 2 * margin) / width,
    (size.h - controls.bottom - 28) / height,
  ))
  // The browser already multiplies the layer by the display density. Sample
  // twice per pixel on a 1x screen and leave a fifth to spare on a denser one.
  const sampling = Math.max(1.2, 2 / dpr, zoom * 1.2)
  const scale = Math.min(textureLimit(height, texture, dpr), Math.max(1, Math.ceil(fit * sampling * 2) / 2))
  return { width, height, fit, scale }
}
