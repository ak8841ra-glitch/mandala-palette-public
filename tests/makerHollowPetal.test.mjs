import assert from 'node:assert/strict'
import test from 'node:test'
import { HOLLOW_PETAL_ICON, fillHollowPetal } from '../src/makerHollowPetal.ts'

test('the hollow petal uses the same smooth two-contour path in the picker and on the canvas', () => {
  const svg = decodeURIComponent(HOLLOW_PETAL_ICON.split(',')[1])
  const d = svg.match(/fill-rule="evenodd" d="([^"]+)"/)[1]
  assert.equal((d.match(/M/g) || []).length, 2)
  assert.equal((d.match(/Z/g) || []).length, 2)
  assert.match(d, /C/)
  const prev = globalThis.Path2D
  globalThis.Path2D = class { constructor(path) { this.path = path } }
  try {
    const calls = []
    const ctx = { scale: (...v) => calls.push(v), translate: (...v) => calls.push(v), fill: (...v) => calls.push(v) }
    fillHollowPetal(ctx, 1200, '#3869A4')
    assert.deepEqual(calls[0], [1200/434, 1200/434])
    assert.deepEqual(calls[1], [-121, -217])
    assert.deepEqual([calls[2][0].path, calls[2][1]], [d, 'evenodd'])
    assert.equal(ctx.fillStyle, '#3869A4')
  } finally {
    if (prev === undefined) delete globalThis.Path2D
    else globalThis.Path2D = prev
  }
})
