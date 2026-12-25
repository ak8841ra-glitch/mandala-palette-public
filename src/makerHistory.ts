import type { Maker, Preset } from './omakase'

export type ShuffleHistory = { list: Maker[]; pos: number }
export const emptyShuffle = (): ShuffleHistory => ({ list: [], pos: -1 })

type Snapshot = { maker: Maker; shuffle: ShuffleHistory; presets: Preset[] }
export type MakerHistory = { current: Snapshot; past: Snapshot[]; group?: symbol }
export type MakerEdit = { group?: symbol; shuffle?: ShuffleHistory; presets?: Preset[] }
const UNDO_LIMIT = 100

export const createMakerHistory = (maker: Maker): MakerHistory => ({
  current: { maker, shuffle: emptyShuffle(), presets: [] }, past: [],
})

// Compare the editable artwork, not the auto/manual flag (which controls confirmation).
function sameArtwork(a: Maker, b: Maker) {
  const recentA = a.confirmedPartColors ?? []
  const recentB = b.confirmedPartColors ?? []
  return recentA.length === recentB.length && recentA.every((color, index) => color === recentB[index]) &&
    a.bg.toLowerCase() === b.bg.toLowerCase() && a.nextId === b.nextId &&
    a.layers.length === b.layers.length && a.layers.every((layer, index) => {
      const other = b.layers[index]!
      return layer.id === other.id && layer.zone === other.zone && layer.part === other.part &&
        layer.count === other.count && layer.scale === other.scale && layer.radius === other.radius &&
        layer.rotation === other.rotation && layer.strokeWidth === other.strokeWidth && layer.color.toLowerCase() === other.color.toLowerCase()
    })
}

export function editMaker(history: MakerHistory, maker: Maker, { group, shuffle, presets }: MakerEdit = {}): MakerHistory {
  const { current, past } = history
  const next = { maker, shuffle: shuffle ?? current.shuffle, presets: presets ?? current.presets }
  if (sameArtwork(current.maker, maker) && next.shuffle === current.shuffle && next.presets === current.presets) return history
  if (group !== undefined && group === history.group && past.length) {
    const before = past[past.length - 1]!
    if (sameArtwork(before.maker, maker) && before.shuffle === next.shuffle && before.presets === next.presets) {
      return { current: before, past: past.slice(0, -1) }
    }
    return { current: next, past, group }
  }
  return { current: next, past: [...past, current].slice(-UNDO_LIMIT), group }
}

export function undoMaker(history: MakerHistory): MakerHistory {
  const previous = history.past[history.past.length - 1]
  return previous ? { current: previous, past: history.past.slice(0, -1) } : history
}
