import assert from 'node:assert/strict'
import test from 'node:test'
import { outlinePartIcon, drawOutlinePart, isOutlinePart } from '../src/makerOutlineParts.ts'
import { newLayer, partSize, scaleAtSize } from '../src/makerPlacement.ts'
import { emptyShelf, snapshotWork, loadMakerShelf } from '../src/makerShelf.ts'

test('new petal and arc icons share smooth transparent vector paths with saved/exported art', () => {
  const previous = globalThis.Path2D
  globalThis.Path2D = class { constructor(d) { this.d = d } }
  try {
    const parts = ['blossom_open', 'blossom_closed', 'semicircle', 'triangle', 'square', 'blossom_open_narrow', 'blossom_closed_wide', 'triangle_inverted']
    const paths = parts.map(part => {
      assert.ok(isOutlinePart(part))
      const svg = decodeURIComponent(outlinePartIcon(part).split(',')[1])
      const d = svg.match(/<path d="([^"]+)"/)[1]
      assert.match(svg, /fill="none" stroke="black"/)
      const calls = []
      const ctx = {scale: (...v) => calls.push(v), translate: (...v) => calls.push(v), stroke: path => calls.push(path.d)}
      drawOutlinePart(ctx, part, 2160, '#203080')
      assert.deepEqual(calls, [[21.6, 21.6], [-50,-50], d])
      assert.equal(ctx.strokeStyle, '#203080')
      assert.equal(ctx.lineWidth, 2.5)
      return d
    })
    assert.ok(!paths[0].endsWith('Z') && paths[1].endsWith('Z') && !paths[2].endsWith('Z'))
    assert.match(paths[2], /A46 46/)
    assert.ok(paths[3].endsWith('Z') && paths[4].endsWith('Z'))
    assert.ok(!paths[5].endsWith('Z') && paths[6].endsWith('Z') && paths[7].endsWith('Z'))
    assert.notEqual(paths[5], paths[0])
    assert.notEqual(paths[6], paths[1])
    assert.equal(paths[7], 'M50 89.84 L96 10.16 H4 Z')
    assert.equal(paths[3], 'M50 10.16 L96 89.84 H4 Z')
    const layers = parts.map((part, i) => ({...newLayer(i+1, part, '#000000'), count: 24, rotation: 41, radius: 20, scale: scaleAtSize({zone:'inner'}, 38)}))
    assert.ok(layers.every(layer => partSize(layer) === 38))
    const shelf = snapshotWork(emptyShelf(), {bg: '#FFFFFF', layers, nextId: layers.length+1}, [], true)
    assert.deepEqual(loadMakerShelf(JSON.parse(JSON.stringify(shelf))), shelf)
  } finally {
    if (previous === undefined) delete globalThis.Path2D
    else globalThis.Path2D = previous
  }
})
