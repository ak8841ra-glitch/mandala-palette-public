import type { PartKey } from './omakase'

// Smooth geometry inspired by the owner's two sketches. All are transparent outlines.
const PATHS = {
  // Width variants use distinct curves, not a scaled stroke. Existing paths stay unchanged.
  blossom_open_narrow: 'M30.16 94 C23.96 82 21.48 68 21.48 53 C21.48 29 40.7 26 50 6 C59.3 26 78.52 29 78.52 53 C78.52 68 76.04 82 69.84 94',
  blossom_closed_wide: 'M50 4 C39.25 19 7 35 7 56 C7 72 25.4 85 50 96 C74.6 85 93 72 93 56 C93 35 60.75 19 50 4 Z',
  blossom_open: 'M18 94 C8 82 4 68 4 53 C4 29 35 26 50 6 C65 26 96 29 96 53 C96 68 92 82 82 94',
  blossom_closed: 'M50 4 C43 19 22 35 22 56 C22 72 34 85 50 96 C66 85 78 72 78 56 C78 35 57 19 50 4 Z',
  semicircle: 'M4 73 A46 46 0 0 1 96 73',
  triangle: 'M50 10.16 L96 89.84 H4 Z',
  triangle_inverted: 'M50 89.84 L96 10.16 H4 Z',
  square: 'M4 4 H96 V96 H4 Z',
} as const

type OutlinePart = keyof typeof PATHS
export function isOutlinePart(part: PartKey): part is OutlinePart {
  return Object.hasOwn(PATHS, part)
}
const STROKE = 2.5
const paths = new Map<OutlinePart, Path2D>()
export function outlinePartIcon(part: OutlinePart) {
  return 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="${PATHS[part]}" fill="none" stroke="black" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  )
}
export function drawOutlinePart(ctx: CanvasRenderingContext2D, part: OutlinePart, box: number, color: string, fixedPixels?: number) {
  ctx.scale(box / 100, box / 100)
  ctx.translate(-50, -50)
  ctx.strokeStyle = color
  ctx.lineWidth = fixedPixels === undefined ? STROKE : fixedPixels / (box / 100)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  let path = paths.get(part)
  if (!path) { path = new Path2D(PATHS[part]); paths.set(part, path) }
  ctx.stroke(path)
}
