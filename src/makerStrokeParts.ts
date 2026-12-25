import type { PartKey } from './omakase'
import { isOutlinePart } from './makerOutlineParts'
import { isGeometricRing, ringStrokeRatio } from './makerRingGeometry'
import { STROKE_DATA } from './makerStrokeData'

type TracedPart = keyof typeof STROKE_DATA
export const STROKE_REFERENCE = 1200

export function isTracedPart(part: PartKey): part is TracedPart {
  return Object.hasOwn(STROKE_DATA, part)
}

export function supportsStrokeWidth(part: PartKey) {
  return part === 'dot_hollow' || isOutlinePart(part) || isGeometricRing(part) || isTracedPart(part)
}

// The value is in pixels at a 1200px export. It does not depend on motif size.
export function originalStrokeWidth(part: PartKey, size: number) {
  const ratio = part === 'dot_hollow' ? 5.5 / 316
    : isOutlinePart(part) ? .025
    : isGeometricRing(part) ? ringStrokeRatio(part)
    : isTracedPart(part) ? STROKE_DATA[part].nominal / Math.max(STROKE_DATA[part].width, STROKE_DATA[part].height)
    : 0
  return Math.max(.3, Math.round(size / 100 * STROKE_REFERENCE * ratio * 10) / 10)
}

export function strokePixels(width: number | undefined, canvasWidth: number) {
  return typeof width === 'number' && Number.isFinite(width) && width > 0
    ? width * canvasWidth / STROKE_REFERENCE
    : undefined
}

type TracedPaths = { fill: Path2D; solid: Path2D | undefined; strokes: Array<{weight: number; path: Path2D}> }
const pathCache = new Map<TracedPart, TracedPaths>()

function getPaths(part: TracedPart): TracedPaths {
  const prior = pathCache.get(part)
  if (prior) return prior
  const data = STROKE_DATA[part]
  const paths = {
    fill: new Path2D(data.fill),
    solid: data.solid ? new Path2D(data.solid) : undefined,
    strokes: data.strokes.map(([weight, d]) => ({weight, path: new Path2D(d)})),
  }
  pathCache.set(part, paths)
  return paths
}

// A smooth filled contour preserves older proportional artwork. New or adjusted
// strokes use the traced centerlines, with fixed export-relative ink thickness.
// Solid decorative details retain their own shape and scale with the motif.
export function drawTracedPart(ctx: CanvasRenderingContext2D, part: TracedPart, box: number, color: string, fixedPixels?: number) {
  const data = STROKE_DATA[part]
  const paths = getPaths(part)
  const scale = box / Math.max(data.width, data.height)
  if (!(scale > 0)) return
  ctx.scale(scale, scale)
  ctx.translate(-data.width / 2, -data.height / 2)
  ctx.fillStyle = color
  if (fixedPixels === undefined) {
    ctx.fill(paths.fill, 'evenodd')
    return
  }
  if (paths.solid) ctx.fill(paths.solid, 'evenodd')
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const {weight, path} of paths.strokes) {
    ctx.lineWidth = fixedPixels / scale * weight
    ctx.stroke(path)
  }
}
