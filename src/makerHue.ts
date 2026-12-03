import type { Maker } from './omakase'

function channel(value: number) {
  return Math.max(0, Math.min(255, Math.round(value * 255)))
}

function wrap(degrees: number) {
  return ((degrees % 360) + 360) % 360
}

export function shiftHexHue(color: string, degrees: number): string {
  if (!Number.isFinite(degrees) || wrap(degrees) === 0 || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color)) return color

  const hex = color.length === 4 ? color.slice(1).replace(/./g, c => c + c) : color.slice(1)
  const original = [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16))
  const [r, g, b] = original.map(c => c / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const chroma = max - min
  if (!chroma) return color

  const hue = max === r ? (g - b) / chroma : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4
  const sector = wrap(hue * 60 + degrees) / 60
  // Holding chroma and the minimum channel constant preserves HSL saturation and lightness.
  const intermediate = chroma * (1 - Math.abs(sector % 2 - 1))
  const components = sector < 1 ? [chroma, intermediate, 0]
    : sector < 2 ? [intermediate, chroma, 0]
      : sector < 3 ? [0, chroma, intermediate]
        : sector < 4 ? [0, intermediate, chroma]
          : sector < 5 ? [intermediate, 0, chroma]
            : [chroma, 0, intermediate]
  const shifted = components.map(c => channel(c + min))
  return shifted.every((value, i) => value === original[i])
    ? color
    : '#' + shifted.map(c => c.toString(16).padStart(2, '0')).join('')
}

export function shiftMakerHue(maker: Maker, degrees: number, includeBackground: boolean): Maker {
  if (!Number.isFinite(degrees) || wrap(degrees) === 0) return maker
  const bg = includeBackground ? shiftHexHue(maker.bg, degrees) : maker.bg
  let changed = bg !== maker.bg
  const layers = maker.layers.map(layer => {
    const color = shiftHexHue(layer.color, degrees)
    if (color === layer.color) return layer
    changed = true
    return { ...layer, color }
  })
  return changed ? { ...maker, bg, layers } : maker
}
