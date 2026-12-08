import test from 'node:test'
import assert from 'node:assert/strict'
import { FAMILIES } from '../src/palette.ts'
import { partPalette, distinctPartColors, topPartColors } from '../src/makerPalette.ts'

test('all 32 colors stay in four rows, with each family in one column', () => {
  const choices = partPalette(FAMILIES)
  assert.equal(choices.length, 32)
  assert.equal(new Set(choices.map(x => x.color)).size, 32)
  for (let row = 1; row <= 4; row++) assert.equal(choices.filter(x => x.row === row).length, 8)
  assert.deepEqual(choices.filter(x => x.column === 3).map(x => x.color), ['#B7CCE3', '#3E6CA8', '#163564', '#5E729B'])
  assert.deepEqual(choices.filter(x => x.column === 1).map(x => x.name), ['白', 'ライトグレー', 'ダークグレー', '黒'])
})

test('keep all distinct valid saved colors, including custom colors beyond the first nine', () => {
  assert.deepEqual(distinctPartColors(['#e41374', '#E41374', 'garbage', null, '#123ac8', '#FFFFFF', '#453D22', '#323232', '#222222', '#112233', '#19235A', '#743E11', '#E65409']),
    ['#E41374', '#123AC8', '#FFFFFF', '#453D22', '#323232', '#222222', '#112233', '#19235A', '#743E11', '#E65409'])
})

test('confirmed colors extend a full row without displacing or duplicating picked colors', () => {
  const chosen = Array.from({ length: 9 }, (_, i) => `#00000${i}`)
  assert.deepEqual(topPartColors(chosen, ['#e41374', '#000001']), [...chosen, '#E41374'])
  assert.deepEqual(topPartColors([], ['#206B40']), ['#206B40'])
})
