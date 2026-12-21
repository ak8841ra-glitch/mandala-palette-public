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
  assert.ok(works.some(work => work.layers.every(layer => !RINGS.includes(layer.part))))
  assert.ok(works.some(work => work.layers.some(layer => RINGS.includes(layer.part))))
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
  const visibleWidth = { dot: .98, lotus: .84, spiral_tail: .70, spark: .84 }
  for (let i = 0; i < 800; i++) {
    const work = omakase([], rng)
    const frame = work.layers.find(layer => {
      const size = partSize(layer)
      if (layer.count === 1 && layer.radius === 0 && size >= 28 - 1e-9 && (RINGS.includes(layer.part) || layer.part === 'dot_hollow')) return true
      const width = visibleWidth[layer.part]
      const chord = 2 * layer.radius * Math.sin(Math.PI / layer.count)
      return width && layer.count >= 12 && layer.radius >= 14 && Math.abs(size * width / chord - 1.01) < 1e-8
    })
    assert.ok(frame, JSON.stringify(work))
    possibilities.add(frame.count > 1 ? 'links' : frame.part === 'dot_hollow' ? 'outline' : 'ring')
    const frameRadius = frame.count > 1 ? frame.radius : partSize(frame) / 2
    if (frameRadius <= 23) middle = true
    if (frameRadius >= 38) outside = true
    assert.ok(work.layers.some(layer => layer.zone === 'center' && layer.count === 1))
  }
  assert.deepEqual([...possibilities].sort(), ['links', 'outline', 'ring'])
  assert.ok(middle && outside)
})

test('a primary motif band fills the tangential gaps even when the enclosure is a single outline', () => {
  const widths = {
    dot: .98, dot_hollow: .98, lotus: .84, petal: .53, petal_hollow: .53,
    spiral: .68, spiral_tail: .70, spark: .84,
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
  assert.ok(acceptedShapes.size === 8 && radii.size >= 4)
})

test('only the seven approved motifs can appear as a single centerpiece', () => {
  const allowed = ['lotus', 'dot', 'dot_hollow', 'spark', 'ring_plain', 'ring_petal', 'ring_center']
  const solo = new Set()
  const rng = seeded(21180)
  let outerRingSeen = false
  const repeated = new Set()
  for (let i = 0; i < 1600; i++) {
    const w = omakase([], rng)
    const focus = w.layers.filter(layer => layer.zone === 'center')
    assert.equal(focus.length, 1)
    assert.equal(focus[0].count, 1)
    assert.equal(focus[0].radius, 0)
    solo.add(focus[0].part)
    for (const layer of w.layers) {
      if (layer.part === 'ring_outer') {
        outerRingSeen = true
        assert.ok(partSize(layer) >= 76 - 1e-9)
      }
      if (layer.count > 1) repeated.add(layer.part)
    }
  }
  assert.deepEqual([...solo].sort(), allowed.sort())
  assert.ok(outerRingSeen)
  assert.ok(['petal', 'petal_hollow', 'spiral', 'spiral_tail'].every(part => repeated.has(part)))
})

test('the outer ring is common enough to see, but no-ring arrangements still draw often', () => {
  const rng = seeded(17283)
  const total = 6000
  let outer = 0, noRing = 0, outerPlain = 0
  for (let i = 0; i < total; i++) {
    const w = omakase([], rng)
    const rim = w.layers.find(layer => layer.part === 'ring_outer')
    if (rim) {
      outer++
      assert.ok(rim.count === 1 && partSize(rim) >= 76 - 1e-9)
    }
    if (w.layers.every(layer => !RINGS.includes(layer.part))) noRing++
    if (w.layers.some(layer => layer.part === 'ring_plain' && partSize(layer) >= 76 - 1e-9)) outerPlain++
  }
  assert.ok(outer / total > .105 && outer / total < .145, outer)
  assert.ok(noRing / total > .28, noRing)
  assert.ok(outerPlain / total > .02, outerPlain)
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

test('previous lotus-ring and dot-ring shelf designs are not migrated or stripped', () => {
  const layers = ['ring_lotus', 'dot_ring'].map((part, i) => newLayer(i + 1, part, '#333333'))
  const shelf = snapshotWork(emptyShelf(), { bg: '#FFFFFF', layers, nextId: 3 }, [], true)
  assert.deepEqual(loadMakerShelf(JSON.parse(JSON.stringify(shelf))), shelf)
})
