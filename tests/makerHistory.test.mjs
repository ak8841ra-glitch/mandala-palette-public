import assert from 'node:assert/strict'
import test from 'node:test'
import { createMakerHistory, editMaker, emptyShuffle, undoMaker } from '../src/makerHistory.ts'

const blank = { bg: '#FFFDF8', layers: [], nextId: 1 }
const lotus = { id: 1, zone: 'inner', part: 'lotus', count: 6, scale: .8, radius: 22, rotation: 0, color: '#3E6CA8' }
const dot = { ...lotus, id: 2, part: 'dot' }
const single = { ...blank, layers: [lotus], nextId: 2 }
const two = { ...single, layers: [lotus, dot], nextId: 3 }

test('addition, layer color, reorder, deletion and background undo one at a time', () => {
  const colored = { ...two, layers: [lotus, { ...dot, color: '#111111' }] }
  const reordered = { ...colored, layers: [...colored.layers].reverse() }
  const deleted = { ...reordered, layers: [lotus] }
  const states = [blank, single, two, colored, reordered, deleted, { ...deleted, bg: '#14213D' }]
  let history = states.slice(1).reduce((h, next) => editMaker(h, next), createMakerHistory(blank))
  for (const expected of states.slice(0, -1).reverse()) {
    history = undoMaker(history)
    assert.deepEqual(history.current.maker, expected)
  }
  assert.equal(undoMaker(history), history)
})

test('intermediate slider values form one step; separate gestures stay separate', () => {
  let history = createMakerHistory(single)
  const gesture = Symbol()
  for (const count of [7, 10, 13]) {
    history = editMaker(history, { ...single, layers: [{ ...lotus, count }] }, { group: gesture })
  }
  history = editMaker(history, { ...single, layers: [{ ...lotus, count: 15 }] }, { group: Symbol() })
  assert.equal(history.past.length, 2)
  history = undoMaker(history)
  assert.equal(history.current.maker.layers[0].count, 13)
  assert.deepEqual(undoMaker(history).current.maker, single)
})

test('unchanged color and a drag returning to its starting value add no steps', () => {
  const initial = createMakerHistory(single)
  assert.equal(editMaker(initial, { ...single, bg: '#fffdf8' }), initial)
  const group = Symbol()
  const changed = editMaker(initial, { ...single, layers: [{ ...lotus, count: 10 }] }, { group })
  const back = editMaker(changed, single, { group })
  assert.deepEqual(back, initial)
})

test('undoing reset, shuffle, and switching from reflection restores the right draft and settings', () => {
  const initial = createMakerHistory(single)
  const auto = { ...two, auto: true }
  const shuffle = { list: [auto], pos: 0 }
  const generated = editMaker(initial, auto, { shuffle })
  const reset = editMaker(generated, blank, { shuffle: emptyShuffle() })
  assert.deepEqual(undoMaker(reset).current, generated.current)
  assert.deepEqual(undoMaker(generated).current, initial.current)
  const newArt = editMaker(initial, blank, { presets: [{ color: '#3E6CA8', weight: 2 }] })
  assert.deepEqual(undoMaker(newArt).current, initial.current)
})

test('history retains the latest 100 operations and can branch from an undo', () => {
  let history = createMakerHistory(blank)
  for (let i = 1; i <= 105; i++) {
    history = editMaker(history, { ...blank, bg: '#' + i.toString(16).padStart(6, '0') })
  }
  assert.equal(history.past.length, 100)
  const previous = undoMaker(history)
  const updated = editMaker(previous, { ...blank, bg: '#127700' })
  assert.deepEqual(undoMaker(updated).current, previous.current)
})

test('reset clears part colors and selected presets, and undo restores them', () => {
  const withColors = { ...single, confirmedPartColors: ['#E41374', '#206B40'] }
  const edited = editMaker(createMakerHistory(single), withColors)
  assert.equal(edited.past.length, 1)
  const presets = [{ color: '#E41374', weight: 1 }]
  const selectedColors = editMaker(edited, withColors, { presets })
  const reset = editMaker(selectedColors, blank, { presets: [], shuffle: emptyShuffle() })
  assert.equal(reset.current.maker.confirmedPartColors, undefined)
  assert.deepEqual(reset.current.presets, [])
  assert.deepEqual(undoMaker(reset).current, selectedColors.current)
})
