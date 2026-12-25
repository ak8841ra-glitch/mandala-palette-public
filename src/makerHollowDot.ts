// Preserve the previous dot's 310/316 diameter, but halve its 11px outline.
// Draw at the final canvas size instead of scaling up a raster outline.
const VIEW = 316
const OUTER_RADIUS = 155
const STROKE = 5.5
const RADIUS = OUTER_RADIUS - STROKE / 2

export const HOLLOW_DOT_ICON = 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}"><circle cx="${VIEW / 2}" cy="${VIEW / 2}" r="${RADIUS}" fill="none" stroke="black" stroke-width="${STROKE}"/></svg>`,
)

export function strokeHollowDot(ctx: CanvasRenderingContext2D, box: number, color: string, fixedPixels?: number) {
  const scale = box / VIEW
  ctx.beginPath()
  ctx.arc(0, 0, RADIUS * scale, 0, 2 * Math.PI)
  ctx.lineWidth = fixedPixels ?? STROKE * scale
  ctx.strokeStyle = color
  ctx.stroke()
}
