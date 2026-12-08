// Keep the fixed palette geometry separate from the artwork's saved colors.
export const PART_TONE_NAMES = ['淡い', '鮮やか', '深い', 'くすみ'] as const
const GRAY_TONE_NAMES = ['白', 'ライトグレー', 'ダークグレー', '黒'] as const
export const VISIBLE_PART_COLOR_COUNT = 9

export function partPalette(families: readonly { name: string; colors: readonly { tiers: readonly { bg: string }[] }[] }[]) {
  const columns = families.map(family => family.colors.flatMap(color => color.tiers))
  return PART_TONE_NAMES.flatMap((tone, row) => columns.map((column, col) => ({
    color: column[row]!.bg,
    name: col === 0 ? GRAY_TONE_NAMES[row]! : `${families[col]!.name}（${tone}）`,
    row: row + 1, column: col + 1,
  })))
}

export function distinctPartColors(values: readonly unknown[]): string[] {
  return [...new Set(values.flatMap(value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
    ? [value.toUpperCase()] : []))]
}

// Keep the original color-and-word selections first, even when they already fill the row.
export function topPartColors(selected: readonly string[], confirmed: readonly string[]): string[] {
  return [...new Set([...selected, ...confirmed].map(color => color.toUpperCase()))]
}
