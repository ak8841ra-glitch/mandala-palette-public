import assert from 'node:assert/strict'
import test from 'node:test'
import { HOLLOW_DOT_ICON, strokeHollowDot } from '../src/makerHollowDot.ts'

test('the dot keeps the same diameter at editor and export resolution while its stroke is half as thick', () => {
  for (const box of [18, 316, 900, 1200 * 1.8]) {
    const calls = []
    const ctx = { beginPath: () => calls.push('path'), arc: (...args) => calls.push(args), stroke: () => calls.push('stroke') }
    strokeHollowDot(ctx, box, '#3869A4')
    const [x, y, radius, start, end] = calls[1]
    assert.deepEqual(calls.map(c => Array.isArray(c) ? 'arc' : c), ['path', 'arc', 'stroke'])
    assert.deepEqual([x, y, start, end], [0, 0, 0, 2 * Math.PI])
    assert.ok(Math.abs(ctx.lineWidth / box - 5.5 / 316) < 1e-12)
    assert.ok(Math.abs((radius + ctx.lineWidth / 2) / box - 155 / 316) < 1e-12)
    assert.ok(radius > ctx.lineWidth / 2)
    assert.equal(ctx.strokeStyle, '#3869A4')
  }
})

test('the picker and layer masks use the same unfilled vector circle', () => {
  const svg = decodeURIComponent(HOLLOW_DOT_ICON.split(',')[1])
  assert.match(svg, /viewBox="0 0 316 316"/)
  assert.match(svg, /<circle cx="158" cy="158" r="152.25" fill="none" stroke="black" stroke-width="5.5"/)
})
