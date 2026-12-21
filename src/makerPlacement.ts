import type { Layer, PartKey, Zone } from './omakase'

// Preserve the exact scale of existing shelf works and おまかせ designs.
// The editor presents the same canvas-relative size range for every part.
const LEGACY_BOX: Record<Zone, number> = { center: 34, inner: 20, outer: 13, fill: 94 }

export const MOTIFS: PartKey[] = ['petal', 'petal_hollow', 'lotus', 'dot', 'dot_hollow', 'spiral', 'spiral_tail', 'spark']
export const RINGS: PartKey[] = ['ring_plain', 'ring_petal', 'ring_outer', 'ring_center']
// Keep legacy rings available to saved works without offering them to new designs.
const ALL_RINGS: PartKey[] = [...RINGS, 'ring_lotus', 'dot_ring']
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
