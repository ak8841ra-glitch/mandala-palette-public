import { COLORS } from './palette'
import { MOTIFS, RINGS, scaleAtSize } from './makerPlacement'

// おまかせ uses distinct compositions, not one fixed frame.
// Picked colors are ordered by card weight; stronger colors lead the design.

export type PartKey = 'dot' | 'spiral' | 'spiral_tail' | 'petal' | 'lotus' | 'spark'
  | 'dot_hollow' | 'petal_hollow'
  | 'blossom_open' | 'blossom_open_narrow' | 'blossom_closed' | 'blossom_closed_wide'
  | 'semicircle' | 'triangle' | 'triangle_inverted' | 'square'
  | 'ring_center' | 'ring_petal' | 'ring_lotus' | 'ring_outer' | 'dot_ring' | 'ring_plain'
export type Zone = 'center' | 'inner' | 'outer' | 'fill'
export interface Layer { id: number; zone: Zone; part: PartKey; count: number; scale: number; radius: number; rotation: number; color: string; strokeWidth?: number }
export interface Maker { bg: string; layers: Layer[]; nextId: number; auto?: boolean; confirmedPartColors?: string[] }
export interface Preset { color: string; weight: number }

export const IVORY = '#FFFDF8'
export const CHARCOAL = '#3A3639'

export function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
  })
  return .2126 * r! + .7152 * g! + .0722 * b!
}

const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high! + .05) / (low! + .05)
}

function tonesOf(hex: string) {
  return COLORS.find(color => color.tiers.some(tier => tier.bg.toLowerCase() === hex.toLowerCase()))?.tiers.map(tier => tier.bg) ?? [hex]
}

function mix(hex: string, other: string, amount: number) {
  const channel = (value: string, i: number) => parseInt(value.slice(i, i + 2), 16)
  return '#' + [1, 3, 5].map(i => Math.round(channel(hex, i) * (1 - amount) + channel(other, i) * amount).toString(16).padStart(2, '0')).join('')
}

function readable(hex: string, bg: string) {
  if (contrast(hex, bg) >= 3) return hex
  const tones = [...tonesOf(hex)].filter(tone => contrast(tone, bg) >= 3)
  if (tones.length) return tones.sort((a, b) => Math.abs(luminance(a) - luminance(hex)) - Math.abs(luminance(b) - luminance(hex)))[0]!
  // Custom colors may not have another tone in the picker. Keep their hue where possible.
  const ink = contrast('#FFFFFF', bg) > contrast('#0A0A0A', bg) ? '#FFFFFF' : '#0A0A0A'
  for (const amount of [.15, .3, .45, .6, .75, .9, 1]) {
    const adjusted = mix(hex, ink, amount)
    if (contrast(adjusted, bg) >= 3) return adjusted
  }
  return ink
}

const pick = <T,>(items: readonly T[], random: () => number) => items[Math.floor(random() * items.length)]!
const LIGHT_BACKGROUNDS = [IVORY, '#FFF2DF', '#F8E5EB', '#EDF0FF', '#E1F0E7', '#E2F3F9', '#F9EACF']
const DARK_BACKGROUNDS = [CHARCOAL, '#14213D', '#2D2350', '#15392F', '#432138', '#143C4B', '#452C22']
// Effective tangential width in a repeated circle, relative to the part's box.
// Use a little overlap for the thin/irregular shapes, instead of equally spaced stamps.
const LINK_WIDTH = { dot: .98, lotus: .84, spiral_tail: .70, spark: .84, triangle: .92, triangle_inverted: .92, square: .92 } as const
type LinkPart = keyof typeof LINK_WIDTH
const LINK_PARTS = Object.keys(LINK_WIDTH) as LinkPart[]
type Slot = { zone: Zone; size: number; radius: number; count: number; role: number; phase?: number; frame?: true; lightAccent?: true; density?: number }
type Recipe = { repeats: readonly number[]; slots: (n: number) => Slot[] }
const motif = (zone: Zone, size: number, radius: number, count: number, role: number, phase = 0, lightAccent?: true): Slot =>
  ({ zone, size, radius, count, role, phase, lightAccent })
const frame = (radius: number, role: number, count: number): Slot =>
  ({ zone: radius > 30 ? 'outer' : 'inner', size: 2 * radius, radius, count, role, frame: true })

function enclosingLayer(slot: Slot, random: () => number) {
  // Use the hand-drawn rings as one of several possible enclosing designs.
  const kind = slot.zone === 'outer'
    ? pick(['outer_ring', 'outer_ring', 'outer_ring', 'geometry', 'geometry', 'outline', 'links', 'links'] as const, random)
    : pick(['ring', 'outline', 'links', 'links'] as const, random)
  if (kind === 'outline' || kind === 'outer_ring' || kind === 'ring') {
    const part: PartKey = kind === 'outer_ring' ? 'ring_outer'
      : kind === 'ring' ? pick(RINGS.filter(part => part !== 'ring_outer'), random) : 'dot_hollow'
    return { part, zone: 'fill' as const, size: slot.size, count: 1, radius: 0 }
  }
  const part = kind === 'geometry' ? pick(['triangle', 'triangle_inverted', 'square'] as const, random) : pick(LINK_PARTS, random)
  const chord = 2 * slot.radius * Math.sin(Math.PI / slot.count)
  const size = Math.max(2, chord / LINK_WIDTH[part] * 1.01)
  return { part, zone: slot.zone, size, count: slot.count, radius: slot.radius }
}

// Every design has both an enclosure and a principal band whose motifs are close
// enough to read together. Leave breathing room in lighter accent bands instead.
const BODY_WIDTH: Record<string, number> = {
  dot: .98, dot_hollow: .98, lotus: .84, petal: .53, petal_hollow: .53,
  spiral: .68, spiral_tail: .70, spark: .84,
  blossom_open: .92, blossom_open_narrow: .57, blossom_closed: .56, blossom_closed_wide: .86, semicircle: .92, triangle: .92, triangle_inverted: .92, square: .92,
}
const body = (radius: number, count: number, role: number, density = 1.06, phase = 0): Slot =>
  ({ ...motif(radius > 30 ? 'outer' : 'inner', 0, radius, count, role, phase), density })

function bodyGeometry(slot: Slot, part: PartKey) {
  const width = BODY_WIDTH[part] ?? .65
  const limit = Math.min(29, 2 * (48 - slot.radius))
  const countUnit = slot.count
  const density = slot.density!
  const minimum = part === 'dot' || part === 'dot_hollow' ? 16 : 12
  const safeCount = Math.ceil(Math.PI / Math.asin(Math.min(1, limit * width / (2 * slot.radius * density))))
  const count = Math.min(64, Math.ceil(Math.max(countUnit, minimum, safeCount) / countUnit) * countUnit)
  return { count, size: 2 * slot.radius * Math.sin(Math.PI / count) * density / width }
}

// Single centerpieces approved for automatic placement, independent of the manual picker.
const CENTERPIECES: readonly PartKey[] = [
  'lotus', 'dot', 'dot_hollow', 'spark', 'ring_plain', 'ring_petal', 'ring_center',
]

// Six distinct parts per recipe (one layer per part, not per repeat).
const RECIPES: Recipe[] = [
  // Two clearly drawn bands, with small offset accents at the outer edge.
  { repeats: [8, 10, 12], slots: n => [frame(38, 0, n * 3), motif('outer', 4.5, 45, n * 2, 2, 1), body(26, n * 2, 1, 1.08, 1), motif('inner', 5.5, 16, n, 4), motif('outer', 5, 34, n * 2, 5), motif('center', 25, 0, 1, 3)] },
  // A compact bloom with a largely open outer edge.
  { repeats: [6, 8, 10], slots: n => [body(24, n, 0, 1.19), motif('outer', 6, 39, n * 2, 3, 1), frame(14, 1, n * 2 + 2), motif('outer', 7, 32, n * 2, 4), motif('inner', 4, 10, n, 5, 1), motif('center', 16, 0, 1, 2)] },
  // Alternating spokes in a dense mid-to-outer band, no isolated large dots.
  { repeats: [8, 10, 12], slots: n => [body(34, n * 2, 0, 1.025), motif('inner', 9, 23, n * 2, 1, 1, true), motif('outer', 5, 44, n * 2, 2, 1), frame(14, 3, n * 2), motif('inner', 4.5, 10, n, 5, 1), motif('center', 18, 0, 1, 4)] },
  // A lighter outer spray, with the density concentrated around the center.
  { repeats: [8, 12, 16], slots: n => [motif('outer', 4, 44, n * 2, 2), body(34, n * 2, 1, 1.035, 1), frame(23, 3, n * 2), motif('inner', 6, 19, n, 4), motif('outer', 4, 43, n * 2, 5, 1), motif('center', 33, 0, 1, 0)] },
  // A large enclosing edge and a fuller, overlapping inner crown.
  { repeats: [6, 8, 12], slots: n => [frame(44, 1, n * 3 + 4), motif('outer', 7, 36, n * 2, 2, 1), body(21, n, 0, 1.21), motif('inner', 5, 30, n * 2, 3, 1), motif('inner', 4, 11, n, 5), motif('center', 16, 0, 1, 4)] },
  // A decorated medallion with a close ring of petals or ornaments around it.
  { repeats: [6, 8, 10], slots: n => [body(32, n * 2, 0, 1.12, 1), motif('outer', 7, 42, n * 2, 2), motif('inner', 5, 25, n * 2, 3), frame(18, 1, n * 2 + 4), motif('inner', 4, 13, n, 5, 1), motif('center', 20, 0, 1, 4)] },
]

export function omakase(presets: Preset[], random = Math.random): Maker {
  const sorted = [...presets].sort((a, b) => b.weight - a.weight)
  const colors = [...new Set(sorted.map(preset => preset.color.toUpperCase()))]
  if (!colors.length) {
    const first = pick(COLORS, random)
    const second = pick(COLORS.filter(family => family.key !== first.key), random)
    colors.push(pick(first.tiers, random).bg, pick(second.tiers, random).bg)
  }
  for (const tone of colors.flatMap(tonesOf)) if (colors.length < 3 && !colors.includes(tone)) colors.push(tone)
  const main = colors[0]!
  const dark = random() < (luminance(main) > .35 ? .58 : .42)
  const backgrounds = dark ? DARK_BACKGROUNDS : LIGHT_BACKGROUNDS
  // Sometimes echo the most important selected color without making the foreground disappear.
  const bg = pick([...backgrounds, mix(dark ? '#12131B' : IVORY, main, .23)], random)
  const palette = colors.map(color => readable(color, bg))
  const recipe = pick(RECIPES, random)
  const repeats = pick(recipe.repeats, random)
  const slots = recipe.slots(repeats)
  // Preserve room for additional starting colors without using retired parts.
  for (let role = slots.length; role < palette.length; role++) {
    slots.splice(-1, 0, motif('inner', 4.5, 13 + ((role - 4) % 4) * 6, repeats, role, 1))
  }

  const frameSlot = slots.find(slot => slot.frame)!
  const enclosure = enclosingLayer(frameSlot, random)
  const centerpiece = pick(CENTERPIECES.filter(part => part !== enclosure.part), random)
  const accentParts = MOTIFS.filter(part => part !== enclosure.part && part !== centerpiece)
  let options = [...accentParts]
  const globalRotation = pick([0, 0, 180 / repeats], random)
  const layers = slots.map((slot, index): Layer => {
    if (!options.length) options = [...accentParts]
    const part = slot.frame ? enclosure.part : slot.zone === 'center' ? centerpiece : pick(options, random)
    if (!slot.frame && slot.zone !== 'center') options = options.filter(option => option !== part)
    const zone = slot.frame ? enclosure.zone : slot.zone
    const principal = slot.density ? bodyGeometry(slot, part) : null
    const count = slot.frame ? enclosure.count : (principal?.count ?? slot.count)
    const radius = slot.frame ? enclosure.radius : slot.radius
    const accentSize = slot.lightAccent && (part === 'dot' || part === 'dot_hollow') ? Math.min(slot.size, 6) : slot.size
    const size = slot.frame ? enclosure.size : (principal?.size ?? accentSize * (.93 + random() * .14))
    return {
      id: index + 1,
      zone,
      part,
      color: palette[slot.role % palette.length]!,
      count,
      radius,
      scale: scaleAtSize({ zone }, size),
      rotation: globalRotation + (slot.phase ?? 0) * (180 / count),
    }
  })
  return { bg, layers, nextId: layers.length + 1, auto: true }
}
