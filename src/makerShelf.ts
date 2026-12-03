import type { Maker, Preset } from './omakase'

export type ShelfWork = { id: number; maker: Maker; presets: Preset[] }
export type MakerShelfState = { activeId: number | null; nextId: number; works: ShelfWork[] }
export const emptyShelf = (): MakerShelfState => ({ activeId: null, nextId: 1, works: [] })

export function loadMakerShelf(value: unknown): MakerShelfState {
  if (!value || typeof value !== 'object' || !('works' in value) || !Array.isArray(value.works)) return emptyShelf()
  const works: ShelfWork[] = []
  for (const entry of value.works) {
    if (entry && Number.isSafeInteger(entry.id) && entry.id > 0 && !works.some(work => work.id === entry.id) &&
      typeof entry.maker?.bg === 'string' && Array.isArray(entry.maker.layers) && typeof entry.maker.nextId === 'number') {
      works.push({ id: entry.id, maker: entry.maker, presets: Array.isArray(entry.presets) ? entry.presets : [] })
    }
  }
  const maxId = works.reduce((max, work) => Math.max(max, work.id), 0)
  const nextId = 'nextId' in value && typeof value.nextId === 'number' &&
    Number.isSafeInteger(value.nextId) && value.nextId > maxId ? value.nextId : maxId + 1
  const candidateId = 'activeId' in value ? value.activeId : null
  const activeId = typeof candidateId === 'number' && works.some(work => work.id === candidateId) ? candidateId : null
  return { works, nextId, activeId }
}

// Keep the current editable artwork alongside older saved ones. The immutable
// maker snapshots can be safely shared with the editor's undo stack.
export function snapshotWork(shelf: MakerShelfState, maker: Maker, presets: Preset[], addUnshelved: boolean): MakerShelfState {
  if (shelf.activeId !== null && shelf.works.some(work => work.id === shelf.activeId)) {
    return { ...shelf, works: shelf.works.map(work => work.id === shelf.activeId ? { ...work, maker, presets } : work) }
  }
  if (!addUnshelved) return shelf
  const id = shelf.nextId
  return { activeId: id, nextId: id + 1, works: [{ id, maker, presets }, ...shelf.works] }
}

export function removeShelfWork(shelf: MakerShelfState, id: number): MakerShelfState {
  if (id === shelf.activeId) return shelf
  return { ...shelf, works: shelf.works.filter(work => work.id !== id) }
}
