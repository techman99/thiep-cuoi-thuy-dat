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
export function prepareImages(root) {
  return Promise.all(Array.from(root.querySelectorAll('svg image'), prepareImage))
}

export async function preparePrint(stage, fonts) {
  await Promise.all([prepareImages(stage), ...Array.from(fonts, face => face.load())])
  await fonts.ready
}
