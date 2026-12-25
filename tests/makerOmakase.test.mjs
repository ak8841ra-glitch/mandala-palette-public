import assert from 'node:assert/strict'
import test from 'node:test'
import { registerHooks } from 'node:module'
import { MAKER_LIMITS, MOTIFS, RINGS, newLayer, partSize } from '../src/makerPlacement.ts'
import { emptyShelf, loadMakerShelf, snapshotWork } from '../src/makerShelf.ts'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith('/src/omakase.ts') && ['./palette', './makerPlacement'].includes(specifier)) {
      return next(specifier + '.ts', context)
    }
    return next(specifier, context)
  }
})
const { omakase, luminance } = await import('../src/omakase.ts')
hooks.deregister()

const seeded = seed => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}

test('shuffle only uses the available picker parts and produces meaningfully different results', () => {
  const rng = seeded(19)
  const works = Array.from({ length: 600 }, () => omakase([], rng))
  const foregrounds = new Set([...MOTIFS, ...RINGS])
  for (const work of works) {
    assert.equal(work.auto, true)
    assert.equal(work.layers.length, 6)
    assert.equal(new Set(work.layers.map(layer => layer.part)).size, 6)
    assert.equal(work.nextId, work.layers.length + 1)
    for (const [i, layer] of work.layers.entries()) {
      assert.ok(foregrounds.has(layer.part), layer.part)
      assert.equal(layer.id, i + 1)
      assert.ok(layer.count >= MAKER_LIMITS.count[0] && layer.count <= MAKER_LIMITS.count[1])
      assert.ok(layer.radius >= MAKER_LIMITS.spread[0] && layer.radius <= MAKER_LIMITS.spread[1])
      assert.ok(partSize(layer) >= MAKER_LIMITS.size[0] && partSize(layer) <= MAKER_LIMITS.size[1])
    }
  }
  const flat = works.flatMap(work => work.layers)
  assert.ok([...foregrounds].every(part => flat.some(layer => layer.part === part)))
  for (const part of MOTIFS) {
    const zones = new Set(flat.filter(layer => layer.part === part).map(layer => layer.zone))
    assert.ok(zones.size >= 2, part)
  }
  assert.ok(works.every(work => work.layers.every(layer => !['ring_lotus', 'dot_ring'].includes(layer.part))))
  const bg = new Set(works.map(work => work.bg))
  assert.ok(bg.size > 12)
  assert.ok([...bg].some(color => luminance(color) > .65))
  assert.ok([...bg].some(color => luminance(color) < .12))
  assert.ok(new Set(works.map(work => work.layers.map(layer => layer.radius).join(','))).size >= 6)
})

test('every recipe draws an enclosure, not just a set of isolated radial stamps', () => {
  const rng = seeded(557)
  const possibilities = new Set()
  let middle = false
  let outside = false
  const visibleWidth = { dot: .98, lotus: .84, spiral_tail: .70, spark: .84, triangle: .92, triangle_inverted: .92, square: .92 }
  for (let i = 0; i < 800; i++) {
    const work = omakase([], rng)
    const frame = work.layers.find(layer => {
      const size = partSize(layer)
      if (layer.count === 1 && layer.radius === 0 && size >= 28 - 1e-9 && (layer.part === 'dot_hollow' || RINGS.includes(layer.part))) return true
      const width = visibleWidth[layer.part]
      const chord = 2 * layer.radius * Math.sin(Math.PI / layer.count)
      return width && layer.count >= 12 && layer.radius >= 14 && Math.abs(size * width / chord - 1.01) < 1e-8
    })
    assert.ok(frame, JSON.stringify(work))
    possibilities.add(frame.count > 1 ? 'links' : 'outline')
    const frameRadius = frame.count > 1 ? frame.radius : partSize(frame) / 2
    if (frameRadius <= 23) middle = true
    if (frameRadius >= 38) outside = true
    assert.ok(work.layers.some(layer => layer.zone === 'center' && layer.count === 1))
  }
  assert.deepEqual([...possibilities].sort(), ['links', 'outline'])
  assert.ok(middle && outside)
})

test('a primary motif band fills the tangential gaps even when the enclosure is a single outline', () => {
  const widths = {
    dot: .98, dot_hollow: .98, lotus: .84, petal: .53, petal_hollow: .53,
    spiral: .68, spiral_tail: .70, spark: .84,
    blossom_open: .92, blossom_open_narrow: .57, blossom_closed: .56, blossom_closed_wide: .86, semicircle: .92, triangle: .92, triangle_inverted: .92, square: .92,
  }
  const targetDensities = [1.06, 1.08, 1.19, 1.025, 1.035, 1.21, 1.12]
  const acceptedShapes = new Set()
  const radii = new Set()
  const rng = seeded(2081)
  for (let i = 0; i < 1400; i++) {
    const w = omakase([], rng)
    const body = w.layers.find(layer => {
      if (!widths[layer.part] || layer.count < 12 || layer.radius < 21) return false
      const chord = 2 * layer.radius * Math.sin(Math.PI / layer.count)
      const density = widths[layer.part] * partSize(layer) / chord
      return targetDensities.some(target => Math.abs(density - target) < 1e-8)
    })
    assert.ok(body, JSON.stringify(w))
    assert.ok(body.radius + partSize(body) / 2 <= 48 + 1e-9)
    assert.ok(body.count >= (body.part === 'dot' || body.part === 'dot_hollow' ? 16 : 12))
    acceptedShapes.add(body.part)
    radii.add(body.radius)
    assert.ok(w.layers.some(layer => layer.id !== body.id && layer.count >= 12 && layer.radius > 0))
  }
  assert.ok(acceptedShapes.size === MOTIFS.length && radii.size >= 4)
})

test('only approved motifs and center rings can appear as a single centerpiece', () => {
  const allowed = ['lotus', 'dot', 'dot_hollow', 'spark', 'ring_plain', 'ring_petal', 'ring_center']
  const solo = new Set()
  const rng = seeded(21180)
  const repeated = new Set()
  for (let i = 0; i < 1600; i++) {
    const w = omakase([], rng)
    const focus = w.layers.filter(layer => layer.zone === 'center')
    assert.equal(focus.length, 1)
    assert.equal(focus[0].count, 1)
    assert.equal(focus[0].radius, 0)
    solo.add(focus[0].part)
    for (const layer of w.layers) {
      if (layer.count > 1) repeated.add(layer.part)
    }
  }
  assert.deepEqual([...solo].sort(), allowed.sort())
  assert.ok(['petal', 'petal_hollow', 'spiral', 'spiral_tail', 'blossom_open', 'blossom_open_narrow', 'blossom_closed', 'blossom_closed_wide', 'semicircle', 'triangle', 'triangle_inverted', 'square'].every(part => repeated.has(part)))
})

test('hand-drawn rings, geometric outer enclosures, hollow-dot enclosures, and linked alternatives appear', () => {
  const rng = seeded(17283)
  const total = 6000
  let geometric = 0, circular = 0, other = 0, outerRing = 0
  for (let i = 0; i < total; i++) {
    const w = omakase([], rng)
    const rim = w.layers.find(layer => {
      if (layer.radius < 38 || layer.count < 12) return false
      if (!['triangle', 'triangle_inverted', 'square'].includes(layer.part)) return false
      const chord = 2 * layer.radius * Math.sin(Math.PI / layer.count)
      return Math.abs(partSize(layer) * .92 / chord - 1.01) < 1e-8
    })
    if (w.layers.some(layer => layer.part === 'ring_outer')) outerRing++
    else if (rim) geometric++
    else if (w.layers.some(layer => layer.part === 'dot_hollow' && layer.count === 1 && partSize(layer) >= 28)) circular++
    else other++
    assert.ok(w.layers.every(layer => MOTIFS.includes(layer.part) || RINGS.includes(layer.part)))
  }
  assert.ok(geometric / total > .055 && geometric / total < .20, geometric)
  assert.ok(outerRing / total > .10 && outerRing / total < .16, outerRing)
  assert.ok(circular / total > .16, circular)
  assert.ok(other / total > .20, other)
})

test('picked colors are preserved when readable, with contrast even for custom colors', () => {
  const presets = ['#FF0000', '#71A532', '#002540', '#21B0CC', '#803FC3', '#FBCB07', '#ED81AE', '#333333'].map((color, i) => ({ color, weight: 8 - i }))
  const rng = seeded(32)
  for (let i = 0; i < 200; i++) {
    const w = omakase(presets, rng)
    assert.equal(w.layers.length, presets.length)
    assert.ok(w.layers.every(layer => MOTIFS.includes(layer.part) || RINGS.includes(layer.part)))
    assert.ok(new Set(w.layers.map(layer => layer.part)).size >= 6)
    for (const { color } of presets) {
      const a = luminance(color), b = luminance(w.bg)
      if ((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 3) assert.ok(w.layers.some(layer => layer.color === color), color)
    }
    for (const layer of w.layers) {
      const a = luminance(layer.color), b = luminance(w.bg)
      assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 3, layer.color)
    }
  }
})

test('previous retired ring shelf designs are not migrated or stripped', () => {
  const layers = ['ring_lotus', 'dot_ring', 'ring_petal', 'ring_center', 'ring_plain', 'ring_outer'].map((part, i) => newLayer(i + 1, part, '#333333'))
  const shelf = snapshotWork(emptyShelf(), { bg: '#FFFFFF', layers, nextId: layers.length + 1 }, [], true)
  assert.deepEqual(loadMakerShelf(JSON.parse(JSON.stringify(shelf))), shelf)
})
