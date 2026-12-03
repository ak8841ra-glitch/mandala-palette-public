import type { Layer } from './omakase'

/** Move a layer to its final back-to-front index without changing its ID or settings. */
export function moveLayer(layers: Layer[], id: number, toIndex: number): Layer[] {
  const from = layers.findIndex(layer => layer.id === id)
  if (from < 0 || !Number.isInteger(toIndex) || toIndex < 0 || toIndex >= layers.length || from === toIndex) return layers
  const next = layers.slice()
  const [moved] = next.splice(from, 1)
  next.splice(toIndex, 0, moved!)
  return next
}
