import assert from 'node:assert/strict'
import test from 'node:test'
import { shiftHexHue, shiftMakerHue } from '../src/makerHue.ts'

const base = { id: 1, zone: 'inner', part: 'lotus', count: 6, radius: 22, scale: .8, rotation: 23, color: '#FF0000' }
const gray = { ...base, id: 2, color: '#454545' }
const maker = { bg: '#ff0000', layers: [base, gray], nextId: 3 }

test('hue rotates primaries in both directions and preserves saturation and lightness', () => {
  assert.equal(shiftHexHue('#FF0000', 120), '#00ff00')
  assert.equal(shiftHexHue('#FF0000', -120), '#0000ff')
  assert.equal(shiftHexHue('#ff8080', 120), '#80ff80')
  assert.equal(shiftHexHue('#aa2222', -120), '#2222aa')
  assert.equal(shiftHexHue('#f00', 120), '#00ff00')
})

test('neutrals, invalid values and whole turns are unchanged', () => {
  for (const color of ['#000000', '#888888', '#FFFFFF', '#333', 'currentColor']) {
    assert.equal(shiftHexHue(color, 127), color)
  }
  assert.equal(shiftHexHue('#fA520F', 360), '#fA520F')
  assert.equal(shiftHexHue('#fA520F', NaN), '#fA520F')
  assert.equal(shiftMakerHue(maker, 0, true), maker)
})

test('background can stay fixed or follow the matching layer, with no change to geometry', () => {
  const fixed = shiftMakerHue(maker, 120, false)
  const linked = shiftMakerHue(maker, 120, true)
  assert.equal(fixed.bg, maker.bg)
  assert.equal(linked.bg, linked.layers[0].color)
  assert.deepEqual(fixed.layers[0], { ...base, color: '#00ff00' })
  assert.deepEqual(linked.layers, fixed.layers)
  assert.equal(linked.layers[1], gray)
  assert.equal(linked.nextId, maker.nextId)
  assert.equal(maker.layers[0].color, '#FF0000')
})

test('part-only hue is a no-op when all layers are neutral', () => {
  const neutralParts = { ...maker, layers: [gray] }
  assert.equal(shiftMakerHue(neutralParts, 135, false), neutralParts)
  assert.notEqual(shiftMakerHue(neutralParts, 135, true), neutralParts)
})
