import assert from 'node:assert/strict'
import test from 'node:test'
import { MAKER_LIMITS, MOTIFS, RINGS, newLayer, partSize, placementAngle, scaleAtSize, snapRotation } from '../src/makerPlacement.ts'

test('all sixteen individual parts and four hand-drawn rings can be picked directly', () => {
  const keys = [...MOTIFS, ...RINGS]
  assert.equal(keys.length, 20)
  assert.equal(new Set(keys).size, 20)
  assert.ok(MOTIFS.includes('dot_hollow') && MOTIFS.includes('petal_hollow'))
  assert.deepEqual(MOTIFS, [
    'dot', 'dot_hollow', 'petal', 'petal_hollow',
    'blossom_open_narrow', 'blossom_open', 'blossom_closed', 'blossom_closed_wide',
    'semicircle', 'triangle', 'triangle_inverted', 'square',
    'lotus', 'spiral', 'spiral_tail', 'spark',
  ])
  assert.ok(['ring_petal', 'ring_center', 'ring_plain', 'ring_outer'].every(part => RINGS.includes(part)))
  assert.ok(['ring_lotus', 'dot_ring'].every(part => !keys.includes(part)))
  for (const [i, part] of keys.entries()) {
    const layer = newLayer(i + 1, part, '#1244BC')
    assert.equal(layer.part, part)
    assert.equal(layer.id, i + 1)
    assert.equal(layer.color, '#1244BC')
    assert.equal(layer.count, i < MOTIFS.length ? 6 : 1)
    assert.equal(partSize(layer), i < MOTIFS.length ? 16 : 94)
  }
})

test('old work stays the same size, but every zone reaches the new size bounds', () => {
  for (const [zone, scale, originalSize] of [
    ['center', 1, 34], ['inner', .8, 16], ['outer', .5, 6.5], ['fill', 1, 94],
  ]) {
    assert.equal(partSize({ zone, scale }), originalSize)
    for (const bound of MAKER_LIMITS.size) {
      assert.ok(Math.abs(partSize({ zone, scale: scaleAtSize({ zone }, bound) }) - bound) < 1e-10)
    }
  }
})

test('one through 64 copies share the same placement geometry for every part', () => {
  assert.deepEqual(MAKER_LIMITS.spread, [0, 50])
  assert.deepEqual(MAKER_LIMITS.count, [1, 64])
  assert.equal(placementAngle({ count: 1, rotation: 30 }, 0), 30)
  assert.deepEqual(Array.from({ length: 4 }, (_, i) => placementAngle({ count: 4, rotation: 0 }, i)), [0, 90, 180, 270])
  const angles = Array.from({ length: 64 }, (_, i) => placementAngle({ count: 64, rotation: 0 }, i))
  assert.equal(new Set(angles).size, 64)
  assert.ok(angles[63] < 360)
})

test('magnetic angles catch nearby 15 degree stops but leave other angles free', () => {
  assert.equal(snapRotation(28.6, 1), 30)
  assert.equal(snapRotation(46.5, 6), 45)
  assert.equal(snapRotation(7.8, 1), 7.8)
  assert.equal(snapRotation(358.4, 1), 360)
  assert.equal(snapRotation(1.5, 1), 0)
})
test('the half step of a repeated pattern is exact, even when fractional', () => {
  assert.equal(snapRotation(19.2, 9), 20)
  assert.equal(snapRotation(39.4, 9), 40)
  assert.equal(snapRotation(16.4, 11), 180 / 11)
  assert.equal(snapRotation(53, 9), 53)
})
