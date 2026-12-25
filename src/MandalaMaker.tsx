import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import { FAMILIES } from './palette'
import { SavedResult, loadImage, saveCanvas, saveFile, shareCanvas, today } from './save'
import type { Saved } from './save'
import { NORMAL_SIZE, PRINT_SIZE, PRINT_DPI, canvasPrintPdf } from './makerPrint'
import { CHARCOAL, IVORY, omakase } from './omakase'
import type { Layer, Maker, PartKey, Preset } from './omakase'
import { emptyShuffle } from './makerHistory'
import type { MakerEdit, ShuffleHistory } from './makerHistory'
import MakerHue from './MakerHuePanel'
import { partPalette, distinctPartColors, topPartColors, VISIBLE_PART_COLOR_COUNT } from './makerPalette'
import MakerLayerList from './MakerLayerList'
import { moveLayer } from './makerLayers'
import { HOLLOW_DOT_ICON, strokeHollowDot } from './makerHollowDot'
import { fillHollowPetal, HOLLOW_PETAL_ICON } from './makerHollowPetal'
import { drawOutlinePart, isOutlinePart, outlinePartIcon } from './makerOutlineParts'
import { drawGeometricRing, isGeometricRing, ringIcon } from './makerRingGeometry'
import { drawTracedPart, isTracedPart, originalStrokeWidth, strokePixels, supportsStrokeWidth } from './makerStrokeParts'
import { MAKER_LIMITS, MOTIFS, RINGS, newLayer, partSize, placementAngle, scaleAtSize, snapRotation } from './makerPlacement'

// Parts come from the 楽描き曼荼羅 part artwork: single-color shapes on transparency, recolored on draw.
const PARTS: Record<PartKey, string> = {
  blossom_open_narrow: '花弁（開・細）', blossom_open: '花弁（開・太）',
  blossom_closed: '花弁（閉・細）', blossom_closed_wide: '花弁（閉・太）',
  semicircle: '半円', triangle: '三角', triangle_inverted: '逆三角', square: '四角',
  dot_hollow: '点（中抜き）', petal_hollow: 'しずく（中抜き）',
  dot: '点', spiral: '渦巻き', spiral_tail: '渦巻き（尾つき）', petal: 'しずく', lotus: '蓮', spark: 'きらめき',
  ring_center: '花紋', ring_petal: '花の輪', ring_lotus: '蓮の輪', ring_outer: '幾何学の輪', dot_ring: '点の輪', ring_plain: '二重輪',
}
const partUrl = (part: PartKey) => {
  if (part === 'dot_hollow') return HOLLOW_DOT_ICON
  if (part === 'petal_hollow') return HOLLOW_PETAL_ICON
  if (isOutlinePart(part)) return outlinePartIcon(part)
  if (isGeometricRing(part)) return ringIcon(part)
  return `${import.meta.env.BASE_URL}assets/parts/${part}.png`
}

export type { Maker }
export const emptyMaker = (): Maker => ({ bg: IVORY, layers: [], nextId: 1 })

// Every tone of every color, in color-wheel order.
const PART_PALETTE = partPalette(FAMILIES)
const BACKGROUNDS = [
  { color: IVORY, name: 'アイボリー' }, { color: '#FFFFFF', name: '白' }, { color: CHARCOAL, name: 'チャコール' },
  { color: '#14213D', name: '紺' }, { color: '#0A0A0A', name: '黒' },
  ...FAMILIES.slice(1).map(family => ({ color: family.colors[0]!.tiers[0]!.bg, name: `淡い${family.name}` })),
]

type Tinted = Map<string, HTMLCanvasElement>
async function tint(cache: Tinted, part: PartKey, color: string) {
  const key = `${part}|${color}`
  if (cache.has(key)) return cache.get(key)!
  const image = await loadImage(partUrl(part))
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = color; ctx.fillRect(0, 0, canvas.width, canvas.height)
  // Hue preview may render many one-off colors; keep transient canvases bounded.
  cache.set(key, canvas)
  if (cache.size > 64) cache.delete(cache.keys().next().value!)
  return canvas
}

// isCurrent lets a newer draw win when part images finish loading out of order.
// highlightId fades the other layers, so a chip tap shows which part it means.
async function draw(canvas: HTMLCanvasElement, maker: Maker, cache: Tinted, isCurrent = () => true, highlightId: number | null = null) {
  const images = await Promise.all(maker.layers.map(layer => (layer.part === 'dot_hollow' || layer.part === 'petal_hollow' || isOutlinePart(layer.part) || isGeometricRing(layer.part) || isTracedPart(layer.part)) ? null : tint(cache, layer.part, layer.color)))
  if (!isCurrent()) return
  const W = canvas.width
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, W, W)
  ctx.fillStyle = maker.bg; ctx.fillRect(0, 0, W, W)
  maker.layers.forEach((layer, index) => {
    const image = images[index]!
    const box = partSize(layer) / 100 * W
    const fixedPixels = strokePixels(layer.strokeWidth, W)
    const fit = image ? box / Math.max(image.width, image.height) : 0
    const w = (image?.width ?? 0) * fit, h = (image?.height ?? 0) * fit
    ctx.globalAlpha = highlightId === null || highlightId === layer.id ? 1 : .15
    for (let i = 0; i < layer.count; i++) {
      const angle = placementAngle(layer, i)
      const rad = angle * Math.PI / 180
      const r = layer.radius / 100 * W
      ctx.save()
      ctx.translate(W / 2 + r * Math.sin(rad), W / 2 - r * Math.cos(rad))
      ctx.rotate(rad)
      if (image) ctx.drawImage(image, -w / 2, -h / 2, w, h)
      else if (layer.part === 'dot_hollow') strokeHollowDot(ctx, box, layer.color, fixedPixels)
      else if (layer.part === 'petal_hollow' && fixedPixels === undefined) fillHollowPetal(ctx, box, layer.color)
      else if (isOutlinePart(layer.part)) drawOutlinePart(ctx, layer.part, box, layer.color, fixedPixels)
      else if (isGeometricRing(layer.part)) drawGeometricRing(ctx, layer.part, box, layer.color, fixedPixels)
      else if (isTracedPart(layer.part)) drawTracedPart(ctx, layer.part, box, layer.color, fixedPixels)
      ctx.restore()
    }
  })
  ctx.globalAlpha = 1
}

function Swatches({ colors, value, onPick, label, custom, partGrid = false, onCustomCommit }: {
  colors: string[]; value: string; onPick: (color: string, group?: symbol) => void; label: string; custom?: string
  partGrid?: boolean; onCustomCommit?: (color: string, group?: symbol) => void
}) {
  const gesture = useRef<symbol | undefined>(undefined)
  const pending = useRef<string | null>(null)
  const bindColorInput = useCallback((input: HTMLInputElement | null) => {
    if (!input || !onCustomCommit) return
    const commit = () => { pending.current = null; onCustomCommit(input.value, gesture.current) }
    input.addEventListener('change', commit)
    return () => input.removeEventListener('change', commit)
  }, [onCustomCommit])
  const choices = partGrid ? PART_PALETTE : colors.map(color => ({ color, name: color, row: undefined, column: undefined }))
  const known = choices.some(({ color }) => color.toLowerCase() === value.toLowerCase())
  return <div className={partGrid ? 'swatches part-tone-grid' : 'swatches'} role="group" aria-label={label}>
    {choices.map(({ color, name, row, column }) => <button key={color} type="button" className="swatch"
      style={{ background: color, gridRow: row, gridColumn: column }}
      aria-label={name} aria-pressed={color.toLowerCase() === value.toLowerCase()} onClick={() => onPick(color)} />)}
    {custom && <label className={`swatch swatch-custom${known ? '' : ' is-picked'}`} title="好きな色を選ぶ"
      style={partGrid || known ? undefined : { background: value }}>
      <span className="visually-hidden">{custom}</span>
      <input type="color" value={value} ref={bindColorInput}
        onClick={() => { gesture.current = Symbol() }}
        onBlur={() => {
          if (pending.current) onCustomCommit?.(pending.current, gesture.current)
          pending.current = null
          gesture.current = undefined
        }}
        onChange={event => {
          gesture.current ??= Symbol()
          if (event.nativeEvent.type === 'input') pending.current = event.target.value
          onPick(event.target.value, gesture.current)
        }} />
    </label>}
  </div>
}

const partIcon = (part: PartKey, color = 'currentColor') => <span className="part-icon" aria-hidden="true"
  style={{ background: color, maskImage: `url(${partUrl(part)})`, WebkitMaskImage: `url(${partUrl(part)})` }} />

function Slider({ id, label, min, max, step, value, onChange, unit, snap }: {
  id: string; label: string; min: number; max: number; step: number; value: number; unit?: string; snap?: (value: number) => number; onChange: (value: number, group?: symbol) => void
}) {
  const gesture = useRef<symbol | undefined>(undefined)
  const activePointer = useRef<number | null>(null)
  const keyboard = useRef(false)
  function endGesture() { gesture.current = undefined; activePointer.current = null; keyboard.current = false }
  useEffect(() => {
    const release = (event: PointerEvent) => { if (event.pointerId === activePointer.current) endGesture() }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('blur', endGesture)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', endGesture)
    }
  }, [])
  return <div className="slider-row">
    <label htmlFor={id}>{label}</label>
    <input id={id} type="range" min={min} max={max} step={step} value={value}
      onPointerDown={event => {
        if (event.button === 0) { keyboard.current = false; activePointer.current = event.pointerId; gesture.current = Symbol() }
      }}
      onKeyDown={event => {
        if (/^(Arrow(Up|Down|Left|Right)|PageUp|PageDown|Home|End)$/.test(event.key)) {
          keyboard.current = true
          if (!event.repeat) gesture.current = Symbol()
        }
      }}
      onKeyUp={endGesture} onBlur={endGesture}
      onChange={event => {
        const raw = Number(event.target.value)
        onChange(snap && !keyboard.current ? snap(raw) : raw, gesture.current)
      }} />
    {unit !== undefined && <span className="slider-value" aria-hidden="true">{Number(value.toFixed(1))}{unit}</span>}
  </div>
}

export default function MandalaMaker({ maker, onMaker: setMaker, presets, shuffle, canUndo, onUndo, canStartNew, savesCurrentOnNew, onNew, newError, heading, onHome, shelf }: {
  maker: Maker; onMaker: (maker: Maker, edit?: MakerEdit) => void; presets: Preset[]
  shuffle: ShuffleHistory; canUndo: boolean; onUndo: () => void
  canStartNew: boolean; savesCurrentOnNew: boolean; onNew: () => boolean; newError: string
  heading: Ref<HTMLHeadingElement>; onHome: () => void; shelf?: ReactNode
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const cache = useRef<Tinted>(new Map())
  const drawId = useRef(0)
  const [huePreview, setHuePreview] = useState<{ original: Maker; shifted: Maker } | null>(null)
  const updateHuePreview = useCallback((shifted: Maker | null) => {
    setHuePreview(shifted ? { original: maker, shifted } : null)
  }, [maker])
  const preview = huePreview?.original === maker ? huePreview.shifted : null
  const visibleMaker = preview ?? maker
  const [angleSnap, setAngleSnap] = useState(true)
  const [selectedId, setSelectedId] = useState<number | null>(maker.layers.at(-1)?.id ?? null)
  const [confirm, setConfirm] = useState<'reset' | 'omakase' | null>(null)
  // What a confirmed おまかせ replacement will do: a fresh design, or a step through the history.
  const [pending, setPending] = useState<() => void>(() => () => {})
  const [highlightId, setHighlightId] = useState<number | null>(null)
  const presetColors = presets.map(preset => preset.color)
  // Do not import recents from older previews: they include colors merely tried.
  const quickColors = distinctPartColors(maker.confirmedPartColors ?? [])
  const topColors = topPartColors(presetColors, quickColors)
  const topHeading = presetColors.length ? '選んだ色' : '使った色'
  const topOverflow = topColors.length > VISIBLE_PART_COLOR_COUNT
  const topRow = useRef<HTMLDivElement>(null)
  const revealColor = useRef<string | null>(null)
  useEffect(() => {
    if (revealColor.current === null) return
    const index = topColors.indexOf(revealColor.current)
    const row = topRow.current
    const swatch = row?.children[index]
    if (row && swatch && topOverflow) {
      const rowRect = row.getBoundingClientRect()
      const swatchRect = swatch.getBoundingClientRect()
      if (swatchRect.right > rowRect.right - 4 || swatchRect.left < rowRect.left + 4) {
        row.scrollLeft += (swatchRect.left + swatchRect.right - rowRect.left - rowRect.right) / 2
      }
    }
    revealColor.current = null
  }, [topColors, topOverflow])
  // Any hand edit ends the おまかせ state, so a new おまかせ then asks before replacing the work.
  const onMaker = (next: Maker, group?: symbol) => setMaker({ ...next, auto: false }, { group })
  const [saved, setSaved] = useState<Saved | null>(null)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [newResult, setNewResult] = useState<'saved' | 'failed' | null>(null)

  function startNew() {
    if (!onNew()) { setNewResult('failed'); return }
    setNewResult(savesCurrentOnNew ? 'saved' : null)
    setSelectedId(null)
    setHighlightId(null)
    setHuePreview(null)
    setSaved(null)
    setError('')
  }
  const selected = maker.layers.find(layer => layer.id === selectedId)
    ?? (selectedId === null ? undefined : maker.layers.at(-1))
  const lastColor = selected?.color ?? maker.layers.at(-1)?.color ?? presetColors[0] ?? '#3E6CA8'

  useEffect(() => {
    if (!canvas.current) return
    const id = ++drawId.current
    draw(canvas.current, visibleMaker, cache.current, () => id === drawId.current, preview ? null : highlightId).catch(() => setError('パーツを表示できませんでした。再読み込みしてお試しください。'))
  }, [visibleMaker, preview, highlightId])
  useEffect(() => setSaved(null), [maker])
  useEffect(() => {
    if (highlightId === null) return
    const timer = setTimeout(() => setHighlightId(null), 900)
    return () => clearTimeout(timer)
  }, [highlightId])

  function show(next: Maker, history: ShuffleHistory, reset = false) {
    setMaker(next, { shuffle: history, presets: reset ? [] : undefined }); setSelectedId(null); setConfirm(null); setHighlightId(null)
  }
  function runOmakase() {
    const next = omakase(presets)
    const list = [...shuffle.list.slice(0, shuffle.pos + 1), next].slice(-20)
    show(next, { list, pos: list.length - 1 })
  }
  function step(by: -1 | 1) {
    const pos = shuffle.pos + by
    const next = shuffle.list[pos]
    if (next) show({ ...next, auto: true }, { ...shuffle, pos })
  }
  // Hand-edited work is never replaced without asking.
  const guarded = (action: () => void) => () => {
    if (maker.auto) action()
    else { setPending(() => action); setConfirm('omakase') }
  }

  function update(patch: Partial<Layer>, group?: symbol) {
    if (!selected) return
    // Freeze proportional line width on the first resize of a pre-existing work.
    if (patch.scale !== undefined && patch.scale !== selected.scale && supportsStrokeWidth(selected.part) && selected.strokeWidth === undefined) {
      patch = { ...patch, strokeWidth: originalStrokeWidth(selected.part, partSize(selected)) }
    }
    onMaker({ ...maker, layers: maker.layers.map(layer => layer.id === selected.id ? { ...layer, ...patch } : layer) }, group)
  }

  function pickPartColor(color: string, group?: symbol) {
    update({ color }, group)
  }

  function confirmPartColor() {
    if (!selected || topColors.includes(selected.color.toUpperCase())) return
    revealColor.current = selected.color.toUpperCase()
    setMaker({ ...maker, confirmedPartColors: distinctPartColors([selected.color, ...quickColors]) })
  }

  function add(part: PartKey) {
    const layer = newLayer(maker.nextId, part, lastColor)
    if (supportsStrokeWidth(part)) layer.strokeWidth = originalStrokeWidth(part, partSize(layer))
    onMaker({ ...maker, layers: [...maker.layers, layer], nextId: maker.nextId + 1 })
    setSelectedId(layer.id)
  }

  function move(id: number, target: number) {
    const layers = moveLayer(maker.layers, id, target)
    if (layers !== maker.layers) {
      onMaker({ ...maker, layers })
      setSelectedId(id)
      setHighlightId(null)
    }
  }

  function duplicate() {
    if (!selected) return
    const copy = { ...selected, id: maker.nextId }
    const layers = [...maker.layers]
    layers.splice(index + 1, 0, copy)
    onMaker({ ...maker, layers, nextId: maker.nextId + 1 })
    setSelectedId(copy.id)
    setHighlightId(null)
  }

  async function exportImage(mode: 'normal' | 'share' | 'print-png' | 'print-pdf') {
    if (!maker.layers.length || preview || exporting) return
    setExporting(true)
    setError('')
    const print = mode === 'print-png' || mode === 'print-pdf'
    // Render directly at the chosen final resolution, not an enlarged preview.
    const out = document.createElement('canvas')
    out.width = out.height = print ? PRINT_SIZE : NORMAL_SIZE
    try {
      await draw(out, maker, cache.current)
      const { file } = today(print ? 'mandala-art-print' : 'mandala-art')
      if (mode === 'share') await shareCanvas(out, file, '曼荼羅palette')
      else if (mode === 'print-pdf') setSaved(saveFile(await canvasPrintPdf(out, file.replace(/\.png$/, '-A4.pdf'))))
      else setSaved(await saveCanvas(out, file, print ? PRINT_DPI : undefined))
    } catch { setError(mode === 'share' ? '画像を共有できませんでした。「画像で保存」から投稿できます。' : '保存できませんでした。もう一度お試しください。') }
    finally {
      out.width = out.height = 1
      setExporting(false)
    }
  }

  const index = maker.layers.findIndex(layer => layer.id === selected?.id)

  return <section className="selection maker" aria-labelledby="maker-title">
    <nav className="selection-nav" aria-label="画面の移動">
      <button className="back-button" type="button" onClick={onHome}>← トップへ戻る</button>
      <span className="step-label">曼荼羅をつくる</span>
    </nav>
    <h1 ref={heading} tabIndex={-1} id="maker-title">パーツを選んで、<br />曼荼羅をつくる。</h1>

    <div className="maker-stage">
      <div className="maker-artwork">
        <canvas ref={canvas} width={900} height={900} className="maker-canvas" role="img"
          aria-label={maker.layers.length ? `パーツ${maker.layers.length}つの曼荼羅` : 'まだ何も置いていない曼荼羅'} />
        {maker.layers.length === 0 && <div className="maker-empty">
          <p>{presets.length ? '選んだ色と大きさから、ひとつ作ってみる？' : 'パーツを選ぶか、おまかせで。'}</p>
          <button type="button" className="button-primary" onClick={runOmakase}>おまかせで作る</button>
        </div>}
      </div>
      <div className="maker-undo">
        <button type="button" className="maker-start-new"
          disabled={!canStartNew || !!preview || confirm !== null || exporting} onClick={startNew}>
          <span aria-hidden="true">＋</span> 新しくつくる
        </button>
        <button type="button" disabled={!canUndo || !!preview || confirm !== null}
          onClick={() => { onUndo(); setHighlightId(null); setNewResult(null) }}><span aria-hidden="true">↶</span> 元に戻す</button>
      </div>
      {newResult === 'failed' && newError && <p className="maker-new-feedback maker-shelf-error" role="alert">{newError}</p>}
      {newResult === 'saved' && !canStartNew && <p className="maker-new-feedback hint" role="status">前の作品は「作りかけの棚」に残しました。</p>}
    </div>
    <div className="maker-panel">
      <h2>1. パーツを置く</h2>
      <p className="hint">好きな模様を選んで、置いたあとに大きさ・広がり・数を調整できます。</p>
      <div className="part-grid" role="group" aria-label="パーツ一覧">
        {MOTIFS.map(part => <button key={part} type="button" className="part-button" onClick={() => add(part)}>
          {partIcon(part)}
          <span>{PARTS[part]}</span>
        </button>)}
      </div>
      <h3 className="maker-ring-heading">輪</h3>
      <div className="part-grid maker-ring-grid" role="group" aria-label="輪">
        {RINGS.map(part => <button key={part} type="button" className="part-button" onClick={() => add(part)}>
          {partIcon(part)}
          <span>{PARTS[part]}</span>
        </button>)}
      </div>
    </div>

    {maker.layers.length > 0 && (confirm === 'omakase' ? <div className="confirm-fresh" role="alertdialog" aria-labelledby="omakase-text">
      <p id="omakase-text" className="lead">今の作品を、別のおまかせに置き換えますか？</p>
      <div className="home-actions">
        <button type="button" className="danger" onClick={() => pending()}>置き換える</button>
        <button type="button" className="button-quiet" onClick={() => setConfirm(null)}>やめる</button>
      </div>
    </div> : <div className="maker-shuffle">
      <div className="shuffle-row">
        <button type="button" className="button-quiet" disabled={shuffle.pos <= 0} onClick={guarded(() => step(-1))} aria-label="ひとつ前のおまかせに戻る">←</button>
        <button type="button" className="button-quiet" onClick={guarded(runOmakase)}>別のおまかせ</button>
        <button type="button" className="button-quiet" disabled={shuffle.pos >= shuffle.list.length - 1} onClick={guarded(() => step(1))} aria-label="次のおまかせへ">→</button>
      </div>
    </div>)}

    {maker.layers.length > 0 && <div className="maker-panel">
      <h2>2. 選んで、整える</h2>
      <MakerLayerList layers={maker.layers} selectedId={selected?.id} onMove={move}
        onSelect={id => { setSelectedId(id); setHighlightId(id) }}
        renderThumb={layer => <span className="layer-thumb" style={{ background: maker.bg }}>{partIcon(layer.part, layer.color)}</span>}
        describe={layer => ({ name: PARTS[layer.part], details: `${layer.count}こ` })} />
      {selected && <div className="layer-editor">
        <div className="part-recent-header">
          <p className="hint part-color-heading" id="part-recent-heading">{topHeading}{topOverflow && <span className="part-palette-scroll-hint">（横にスライド）</span>}</p>
          <button type="button" className="button-quiet" disabled={topColors.includes(selected.color.toUpperCase())}
            onClick={confirmPartColor}>この色を残す</button>
        </div>
        <div ref={topRow} className={`part-recent-colors${topOverflow ? ' part-recent-scroll' : ''}`}
          role="group" aria-labelledby="part-recent-heading">
          {topColors.map(color => <button key={color} type="button" className="swatch" style={{ background: color }}
            aria-label={`${presetColors.some(preset => preset.toUpperCase() === color) ? '選んだ色' : '使った色'} ${color}`}
            aria-pressed={color === selected.color.toUpperCase()} onClick={() => pickPartColor(color)} />)}
        </div>
        <Swatches colors={[]} partGrid value={selected.color} onPick={pickPartColor} onCustomCommit={pickPartColor} label="パーツの色" custom="好きな色を選ぶ" />
        <Slider id="layer-scale" label="大きさ" min={MAKER_LIMITS.size[0]} max={MAKER_LIMITS.size[1]} step={.1}
          value={Number(partSize(selected).toFixed(1))} unit="%" onChange={(size, group) => update({ scale: scaleAtSize(selected, size) }, group)} />
        {supportsStrokeWidth(selected.part) && <Slider id="layer-stroke" label="線の太さ" min={.3} max={Math.max(36, Math.ceil(selected.strokeWidth ?? originalStrokeWidth(selected.part, partSize(selected))))}
          step={.1} value={selected.strokeWidth ?? originalStrokeWidth(selected.part, partSize(selected))} unit="px"
          onChange={(strokeWidth, group) => update({ strokeWidth }, group)} />}
        <Slider id="layer-radius" label="広がり" min={MAKER_LIMITS.spread[0]} max={MAKER_LIMITS.spread[1]} step={1}
          value={selected.radius} unit="%" onChange={(radius, group) => update({ radius }, group)} />
        <Slider id="layer-count" label="数" min={MAKER_LIMITS.count[0]} max={MAKER_LIMITS.count[1]} step={1}
          value={selected.count} unit="こ" onChange={(count, group) => update({ count }, group)} />
        <p className="hint">広がりが0%だと中心に重なり、50%だと模様の中心が画面のふちまで届きます。</p>
        <Slider id="layer-rotation" label="向き" min={0} max={360} step={.1} value={selected.rotation} unit="°"
          snap={angleSnap ? raw => snapRotation(raw, selected.count) : undefined}
          onChange={(rotation, group) => update({ rotation }, group)} />
        <label className="maker-angle-snap"><input type="checkbox" checked={angleSnap} onChange={event => setAngleSnap(event.target.checked)} /> 角度を吸着させる</label>
        <p className="hint maker-angle-hint">15°刻みや、数に応じた半コマの角度に近づくとピタッと揃います。細かく調整したいときは吸着をオフに。</p>
        <div className="control-row">
          <button type="button" onClick={duplicate}>このパーツを複製</button>
          <button type="button" className="delete-card" onClick={() => {
            onMaker({ ...maker, layers: maker.layers.filter(layer => layer.id !== selected.id) })
            setSelectedId(maker.layers[index - 1]?.id ?? maker.layers[index + 1]?.id ?? null)
          }}>削除</button>
        </div>
      </div>}
    </div>}

    <div className="maker-panel">
      <h2>3. 背景の色</h2>
      <Swatches colors={BACKGROUNDS.map(item => item.color)} value={maker.bg} onPick={(bg, group) => onMaker({ ...maker, bg }, group)} label="背景の色" custom="好きな背景色を選ぶ" />
    </div>

    <div className="maker-actions">
      <MakerHue maker={maker} onPreview={updateHuePreview} onApply={next => {
        setHuePreview(null); setHighlightId(null); onMaker(next)
      }} />
      <div className="image-export-actions">
        <button type="button" className="button-primary" disabled={!maker.layers.length || !!preview || exporting} onClick={() => exportImage('normal')}>画像で保存</button>
        <button type="button" className="button-quiet" disabled={!maker.layers.length || !!preview || exporting} onClick={() => exportImage('share')}>シェア</button>
      </div>
      <div className="maker-print-actions">
        <p className="hint">印刷したいときは</p>
        <div className="image-export-actions">
          <button type="button" className="button-quiet" disabled={!maker.layers.length || !!preview || exporting} onClick={() => exportImage('print-png')}>印刷用画像（2400px）</button>
          <button type="button" className="button-quiet" disabled={!maker.layers.length || !!preview || exporting} onClick={() => exportImage('print-pdf')}>A4 PDFで保存</button>
        </div>
        <p className="hint">通常画像は1200px。印刷用は2400px、A4 PDFは19cm四方・余白つき。</p>
      </div>
      {exporting && <p className="hint" role="status">保存用の画像を準備しています…</p>}
      {saved && <SavedResult saved={saved} title="曼荼羅palette" />}
      {error && <p role="alert">{error}</p>}
      {confirm === 'reset' ? <div className="confirm-fresh" role="alertdialog" aria-labelledby="reset-text">
        <p id="reset-text" className="lead">今の作品を消して、はじめから？</p>
        <div className="home-actions">
          <button type="button" className="danger" onClick={() => show(emptyMaker(), emptyShuffle(), true)}>消して、はじめから</button>
          <button type="button" className="button-quiet" onClick={() => setConfirm(null)}>やめる</button>
        </div>
      </div> : maker.layers.length > 0 && <button type="button" className="back-button" onClick={() => setConfirm('reset')}>はじめから作り直す</button>}
      <p className="hint">作りかけの作品は、このブラウザの中に自動で残ります。</p>
    </div>
    {shelf}
  </section>
}
