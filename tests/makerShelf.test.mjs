import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyShelf, loadMakerShelf, removeShelfWork, snapshotWork } from '../src/makerShelf.ts'

const blank = { bg: '#FFFDF8', layers: [], nextId: 1 }
const blueWork = { ...blank, bg: '#122F62' }
const redWork = { ...blank, bg: '#92203A' }
const presets = [{ color: '#F0CACA', weight: 2 }]

test('empty and legacy data do not require a shelf or reserve a slot', () => {
  assert.deepEqual(loadMakerShelf(undefined), emptyShelf())
  assert.deepEqual(snapshotWork(emptyShelf(), blank, [], false), emptyShelf())
  assert.deepEqual(loadMakerShelf({ activeId: 3, nextId: 2, works: [{ id: 3, maker: null }] }), { ...emptyShelf(), nextId: 2 })
})

test('editing an active item updates only that item; switching repeatedly preserves both artworks', () => {
  const first = snapshotWork(emptyShelf(), blueWork, presets, true)
  assert.equal(first.activeId, 1)
  const second = snapshotWork({ ...first, activeId: null }, redWork, [], true)
  assert.equal(second.activeId, 2)
  const revised = { ...redWork, bg: '#CC3F59' }
  const editedSecond = snapshotWork(second, revised, [], false)
  const backToFirst = { ...editedSecond, activeId: 1 }
  const editedFirst = snapshotWork(backToFirst, blueWork, presets, false)
  assert.deepEqual(editedFirst.works.map(item => item.maker), [revised, blueWork])
  assert.deepEqual(editedFirst.works.map(item => item.presets), [[], presets])
  assert.equal(editedFirst.nextId, 3)
  assert.deepEqual(first.works[0].maker, blueWork)
  assert.deepEqual(second.works[0].maker, redWork)
})

test('a saved shelf survives JSON round-trips with active work and next id', () => {
  const stored = snapshotWork(emptyShelf(), blueWork, presets, true)
  assert.deepEqual(loadMakerShelf(JSON.parse(JSON.stringify(stored))), stored)
  const patched = loadMakerShelf({ activeId: 4, nextId: 1, works: [{ ...stored.works[0], id: 4 }] })
  assert.equal(patched.activeId, 4)
  assert.equal(patched.nextId, 5)
})

test('shelf deletion cannot remove the open work or recycle old ids', () => {
  const a = snapshotWork(emptyShelf(), blueWork, [], true)
  const b = snapshotWork({ ...a, activeId: null }, redWork, [], true)
  assert.equal(removeShelfWork(b, 2), b)
  const remaining = removeShelfWork(b, 1)
  assert.deepEqual(remaining.works.map(item => item.id), [2])
  const newest = snapshotWork({ ...remaining, activeId: null }, blueWork, [], true)
  assert.equal(newest.activeId, 3)
})

test('each shelved artwork keeps only its own recently used part colors', () => {
  const one = { bg: '#FFFDF8', layers: [], nextId: 1, confirmedPartColors: ['#E41374'] }
  const two = { ...one, confirmedPartColors: ['#206B40'] }
  const firstShelf = snapshotWork(emptyShelf(), one, [], true)
  const both = snapshotWork({ ...firstShelf, activeId: null }, two, [], true)
  const reopened = loadMakerShelf(JSON.parse(JSON.stringify(both)))
  assert.deepEqual(reopened.works.find(work => work.id === 1).maker.confirmedPartColors, ['#E41374'])
  assert.deepEqual(reopened.works.find(work => work.id === 2).maker.confirmedPartColors, ['#206B40'])
})

test('retired rings and hollow parts reopen with their original layer data', () => {
  const layers = ['ring_lotus', 'dot_ring', 'dot_hollow', 'petal_hollow'].map((part, i) => ({
    id: i + 1, part, zone: i < 2 ? 'fill' : 'inner', color: '#EC922E',
    scale: .66, count: i < 2 ? 1 : 12, radius: i < 2 ? 0 : 28, rotation: 22,
  }))
  const art = { ...blueWork, layers, nextId: layers.length + 1 }
  const stored = snapshotWork(emptyShelf(), art, [], true)
  assert.deepEqual(loadMakerShelf(JSON.parse(JSON.stringify(stored))).works[0].maker, art)
})
