import assert from 'node:assert/strict'
import test from 'node:test'
import { MAKER_LIMITS, MOTIFS, RINGS, newLayer, partSize, placementAngle, scaleAtSize } from '../src/makerPlacement.ts'

test('all twelve parts can be picked directly, with familiar motif and ring defaults', () => {
  const keys = [...MOTIFS, ...RINGS]
  assert.equal(keys.length, 12)
  assert.equal(new Set(keys).size, 12)
  assert.ok(MOTIFS.includes('dot_hollow') && MOTIFS.includes('petal_hollow'))
  assert.ok(!keys.includes('ring_lotus') && !keys.includes('dot_ring'))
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
