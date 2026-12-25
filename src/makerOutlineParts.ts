import type { PartKey } from './omakase'

// Smooth geometry inspired by the owner's two sketches. All are transparent outlines.
const PATHS = {
  blossom_open: 'M18 94 C8 82 4 68 4 53 C4 29 35 26 50 6 C65 26 96 29 96 53 C96 68 92 82 82 94',
  blossom_closed: 'M50 4 C43 19 22 35 22 56 C22 72 34 85 50 96 C66 85 78 72 78 56 C78 35 57 19 50 4 Z',
  semicircle: 'M4 73 A46 46 0 0 1 96 73',
  triangle: 'M50 10.16 L96 89.84 H4 Z',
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
export function drawOutlinePart(ctx: CanvasRenderingContext2D, part: OutlinePart, box: number, color: string) {
  ctx.scale(box / 100, box / 100)
  ctx.translate(-50, -50)
  ctx.strokeStyle = color
  ctx.lineWidth = STROKE
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  let path = paths.get(part)
  if (!path) { path = new Path2D(PATHS[part]); paths.set(part, path) }
  ctx.stroke(path)
}
