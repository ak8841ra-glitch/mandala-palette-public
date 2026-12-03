import assert from 'node:assert/strict'
import test from 'node:test'
import { moveLayer } from '../src/makerLayers.ts'

const layers = [1, 2, 3, 4].map(id => ({
  id, part: 'dot', zone: 'inner', count: 6, scale: .8, radius: 22, rotation: 0, color: '#d04f79',
}))
const ids = result => result.map(layer => layer.id)

test('moves directly across the stack in both directions, preserving each layer and source order', () => {
  const front = moveLayer(layers, 1, 3)
  assert.deepEqual(ids(front), [2, 3, 4, 1])
  assert.equal(front[3], layers[0])
  const back = moveLayer(front, 1, 0)
  assert.deepEqual(ids(back), ids(layers))
  assert.deepEqual(ids(layers), [1, 2, 3, 4])
})

test('can insert a layer at an interior index', () => {
  assert.deepEqual(ids(moveLayer(layers, 4, 1)), [1, 4, 2, 3])
  assert.deepEqual(ids(moveLayer(layers, 1, 2)), [2, 3, 1, 4])
})

test('returns the same array for no-op and invalid moves', () => {
  for (const [id, index] of [[2, 1], [99, 1], [2, -1], [2, 1.2], [2, 4]]) {
    assert.equal(moveLayer(layers, id, index), layers)
  }
})
