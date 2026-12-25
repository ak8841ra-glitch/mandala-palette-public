import type { Layer, PartKey, Zone } from './omakase'

// Preserve the exact scale of existing shelf works and おまかせ designs.
// The editor presents the same canvas-relative size range for every part.
const LEGACY_BOX: Record<Zone, number> = { center: 34, inner: 20, outer: 13, fill: 94 }

// Four groups of four; the completed motifs have their own fifth row.
export const MOTIFS: PartKey[] = [
  'dot', 'dot_hollow', 'petal', 'petal_hollow',
  'blossom_open_narrow', 'blossom_open', 'blossom_closed', 'blossom_closed_wide',
  'semicircle', 'triangle', 'triangle_inverted', 'square',
  'lotus', 'spiral', 'spiral_tail', 'spark',
]
export const RINGS: PartKey[] = ['ring_plain', 'ring_petal', 'ring_outer', 'ring_center']
// Preserve older ring artwork, including two retired shapes for existing shelf works.
const ALL_RINGS: PartKey[] = ['ring_plain', 'ring_outer', 'ring_lotus', 'dot_ring', 'ring_petal', 'ring_center']
export const MAKER_LIMITS = { count: [1, 64], spread: [0, 50], size: [2, 180] } as const

export function partSize(layer: Pick<Layer, 'zone' | 'scale'>) {
  return LEGACY_BOX[layer.zone] * layer.scale
}

export function scaleAtSize(layer: Pick<Layer, 'zone'>, size: number) {
  return size / LEGACY_BOX[layer.zone]
}

export function newLayer(id: number, part: PartKey, color: string): Layer {
  if (ALL_RINGS.includes(part)) return { id, part, color, zone: 'fill', count: 1, radius: 0, scale: 1, rotation: 0 }
  return { id, part, color, zone: 'inner', count: 6, radius: 22, scale: .8, rotation: 0 }
}

export function placementAngle(layer: Pick<Layer, 'count' | 'rotation'>, index: number) {
  return 360 / layer.count * index + layer.rotation
}

// A light magnetic stop, not a quantized slider: ordinary angles remain selectable.
// Also catch exact half-intervals of the current repeated pattern (e.g. 9 -> 20°).
export function snapRotation(raw: number, count: number) {
  const fixed = Math.min(360, Math.max(0, Math.round(raw / 15) * 15))
  const fixedDistance = Math.abs(raw - fixed)
  let best = fixedDistance <= 2 ? fixed : raw
  let distance = fixedDistance <= 2 ? fixedDistance : Infinity
  if (count > 1) {
    const pitch = 180 / count
    const repeated = Math.min(360, Math.max(0, Math.round(raw / pitch) * pitch))
    const gap = Math.abs(raw - repeated)
    if (gap <= Math.min(2, pitch / 4) && gap < distance) {
      best = repeated
      distance = gap
    }
  }
  return best
}
