function prepareImage(image) {
  if (image.decode) return image.decode()
  // Older browsers can load SVG <image> elements but lack SVGImageElement.decode().
  return new Promise((resolve, reject) => {
    image.addEventListener('load', resolve, { once: true })
    image.addEventListener('error', reject, { once: true })
  })
}

export async function preparePrint(stage, fonts) {
  // Wait on the actual SVG nodes. A detached Image can trigger a second download
  // when the visible artwork is mounted with the browser cache disabled.
  await Promise.all([
    ...Array.from(stage.querySelectorAll('svg image'), prepareImage),
    ...Array.from(fonts, face => face.load()),
  ])
  await fonts.ready
}
