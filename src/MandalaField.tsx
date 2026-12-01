import { useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction, PointerEvent } from 'react'
import type { Keyword } from './palette'
import { GUIDES, GUIDE_TEXT, TRIANGLE_SPOTS, comparisonAngles, comparisonLabelPosition, normalizeComparison } from './guide'
import type { Comparison, Guide, Theme } from './guide'
import Steps from './Steps'

export interface PlacedCard extends Keyword {
  instanceId: string
  colorId: string
  colorName: string
  x: number
  y: number
  size?: 'tiny' | 'small' | 'medium' | 'large'
  z: number
}

const sizes = { tiny: { label: '極小', diameter: .14 }, small: { label: '小', diameter: .20 }, medium: { label: '中', diameter: .28 }, large: { label: '大', diameter: .36 } } as const
// Reserve room for the largest size so resizing never moves the center.
const clamp = (value: number) => Math.max(.18, Math.min(.82, value))

// Placement guides are hints drawn over the field, never part of the saved artwork.
function FieldGuide({ guide, comparison }: { guide: Guide; comparison: Comparison }) {
  if (guide === 'none') return null
  if (guide === 'triangle') return <svg className="field-guide" viewBox="0 0 100 100" aria-hidden="true">
    {TRIANGLE_SPOTS.map(spot => <g key={spot.number}>
      <circle cx={spot.x * 100} cy={spot.y * 100} r="11" />
      <text x={spot.x * 100} y={spot.y > .5 ? spot.y * 100 + 16 : spot.y * 100 - 12.5}>{spot.number}</text>
    </g>)}
  </svg>
  if (guide === 'horizontal') return <svg className="field-guide" viewBox="0 0 100 100" aria-hidden="true">
    <path d="M8 50 H92 M89 48 L92 50 L89 52" />
    <text x="20" y="44">過去</text><text x="50" y="44">現在</text><text x="80" y="44">未来</text>
  </svg>
  if (guide === 'compare') {
    const geometry = comparisonAngles(comparison.count)
    const point = (angle: number, radius: number) => ({ x: 50 + Math.cos(angle) * radius, y: 50 + Math.sin(angle) * radius })
    return <svg className="field-guide comparison-guide" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="14" />
      {geometry.boundaries.map((angle, index) => {
        const inner = point(angle, 14), outer = point(angle, 47)
        return <line key={`line-${index}`} x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} />
      })}
    </svg>
  }
  return <svg className="field-guide" viewBox="0 0 100 100" aria-hidden="true">
    {[14, 28, 42].map(r => <circle key={r} cx="50" cy="50" r={r} />)}
    <text x="50" y="51.5">内側</text>
    <text x="50" y="97">外側</text>
  </svg>
}

// Comparison names stay above the movable circles, so they remain readable even in a crowded field.
function ComparisonLabels({ comparison }: { comparison: Comparison }) {
  const geometry = comparisonAngles(comparison.count)
  return <div className="comparison-field-labels" aria-hidden="true">
    {geometry.centers.map((angle, index) => {
      const { x, y } = comparisonLabelPosition(angle)
      return <span key={index} style={{
        left: `${x * 100}%`, top: `${y * 100}%`,
        translate: `${-x * 100}% ${-y * 100}%`,
      }}>{comparison.labels[index]?.trim() || String(index + 1)}</span>
    })}
    <span className="comparison-common-label" style={{ left: '50%', top: '38%' }}>共通</span>
  </div>
}

export default function MandalaField({ cards, setCards, onAdd, artwork, onComplete, guide, onGuide, comparison, onComparison, theme }: {
  guide: Guide
  onGuide: (guide: Guide) => void
  comparison: Comparison
  onComparison: (comparison: Comparison) => void
  theme: Theme | null
  onComplete: () => void
  artwork: string
  cards: PlacedCard[]
  setCards: Dispatch<SetStateAction<PlacedCard[]>>
  onAdd: () => void
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [guidesOpen, setGuidesOpen] = useState(false)
  const [deleted, setDeleted] = useState<{ card: PlacedCard; index: number } | null>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const selected = cards.find(card => card.instanceId === selectedId)
  const [rewrite, setRewrite] = useState<{ id: string; text: string } | null>(null)
  const editing = rewrite && rewrite.id === selectedId ? rewrite : null
  const field = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: string; pointer: number; dx: number; dy: number } | null>(null)
  // A tap on the card that is already selected lets go of it; a drag never does.
  const tap = useRef<{ id: string; wasSelected: boolean; x: number; y: number; moved: boolean } | null>(null)

  // A tap anywhere away from the cards and their controls lets go of the selection.
  useEffect(() => {
    const release = (event: globalThis.PointerEvent) => {
      if (!(event.target as HTMLElement).closest?.('.placed-card, .card-size-controls, .delete-feedback')) setSelectedId(null)
    }
    document.addEventListener('pointerdown', release)
    return () => document.removeEventListener('pointerdown', release)
  }, [])

  const stack = [...cards].sort((a, b) => a.z - b.z)
  const depth = selected ? stack.indexOf(selected) : -1

  // Swap with the neighbouring card in stacking order, so one tap moves exactly one layer.
  function shift(id: string, step: 1 | -1) {
    setCards(previous => {
      const order = [...previous].sort((a, b) => a.z - b.z)
      const index = order.findIndex(card => card.instanceId === id)
      const other = order[index + step]
      if (index < 0 || !other) return previous
      const mine = order[index]!
      return previous.map(card => card.instanceId === id ? { ...card, z: other.z }
        : card.instanceId === other.instanceId ? { ...card, z: mine.z } : card)
    })
  }

  function start(event: PointerEvent<HTMLButtonElement>, card: PlacedCard) {
    if (event.button !== 0 || drag.current) return
    tap.current = { id: card.instanceId, wasSelected: selectedId === card.instanceId, x: event.clientX, y: event.clientY, moved: false }
    setSelectedId(card.instanceId)
    const rect = field.current!.getBoundingClientRect()
    drag.current = { id: card.instanceId, pointer: event.pointerId,
      dx: (event.clientX - rect.left) / rect.width - card.x,
      dy: (event.clientY - rect.top) / rect.height - card.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId) return
    if (tap.current && Math.hypot(event.clientX - tap.current.x, event.clientY - tap.current.y) > 6) tap.current.moved = true
    const rect = field.current!.getBoundingClientRect()
    const x = clamp((event.clientX - rect.left) / rect.width - active.dx)
    const y = clamp((event.clientY - rect.top) / rect.height - active.dy)
    setCards(previous => previous.map(card => card.instanceId === active.id ? { ...card, x, y } : card))
  }

  return <section className="selection field-section" aria-labelledby="field-title"
    onKeyDown={event => { if (event.key === 'Escape') setSelectedId(null) }}>
    <Steps at={3} />
    <h1 id="field-title" tabIndex={-1}>心のままに、置いてみる。</h1>
    {theme && theme.id !== 'free' && <p className="theme-badge">テーマ：{theme.label}</p>}
    {/* Start on ①②③; the other guides wait behind one small button. */}
    <div className="guide-picker">
      {guidesOpen ? <div className="layout-switch" role="group" aria-label="配置ガイド">
        {GUIDES.map(item => <button key={item} type="button" aria-pressed={guide === item} onClick={() => { onGuide(item); setGuidesOpen(false) }}>
          {GUIDE_TEXT[item].label}
        </button>)}
      </div> : <button type="button" className="back-button" aria-expanded="false" onClick={() => setGuidesOpen(true)}>
        ガイド：{GUIDE_TEXT[guide].label}<span aria-hidden="true">▾</span>
      </button>}
    </div>
    <p className="lead" id="field-help">{GUIDE_TEXT[guide].lead}</p>
    {guide === 'compare' && <div className="comparison-settings" aria-label="比較する領域の設定">
      <div className="comparison-count">
        <span>分ける数</span>
        <button type="button" aria-label="分割数を1つ減らす" disabled={comparison.count <= 2}
          onClick={() => onComparison(normalizeComparison({ ...comparison, count: comparison.count - 1 }))}>−</button>
        <strong aria-live="polite">{comparison.count}</strong>
        <button type="button" aria-label="分割数を1つ増やす" disabled={comparison.count >= 12}
          onClick={() => onComparison(normalizeComparison({ ...comparison, count: comparison.count + 1 }))}>＋</button>
      </div>
      <div className="comparison-labels">
        {Array.from({ length: comparison.count }, (_, index) => <label key={index}>
          <span>{index + 1}</span>
          <input value={comparison.labels[index] ?? ''} maxLength={20} placeholder={`領域${index + 1}の名前`}
            onChange={event => {
              const labels = [...comparison.labels]
              labels[index] = event.target.value
              onComparison({ ...comparison, labels })
            }} />
        </label>)}
      </div>
      <p>中央は、みんなに共通して感じるものを置く場所です。</p>
    </div>}
    <div ref={field} className="mandala-field" role="group" aria-label="曼荼羅フィールド" aria-describedby="field-help">
      <img className="field-art" src={artwork} alt="" draggable={false} />
      <FieldGuide guide={guide} comparison={comparison} />
      {cards.map(card => <button key={card.instanceId} id={`card-${card.instanceId}`} type="button" className="placed-card"
        aria-pressed={selectedId === card.instanceId}
        aria-label={`${card.word}（${card.colorName}・${cards.indexOf(card) + 1}枚目）を移動`}
        style={{ width: `${sizes[card.size ?? 'medium'].diameter * 100}%`, fontSize: `clamp(10px, ${card.size === 'tiny' ? 1.9 : card.size === 'small' ? 2.4 : card.size === 'large' ? 3.6 : 3}cqw, 24px)`, left: `${card.x * 100}%`, top: `${card.y * 100}%`, zIndex: card.z, background: card.bg, color: card.ink }}
        onPointerDown={event => start(event, card)} onPointerMove={move}
        onPointerUp={() => { drag.current = null }}
        onPointerCancel={() => { drag.current = null }}
        onLostPointerCapture={() => { drag.current = null }}
        onClick={() => {
          const touched = tap.current
          tap.current = null
          setSelectedId(touched?.id === card.instanceId && touched.wasSelected && !touched.moved ? null : card.instanceId)
        }}
        onFocus={() => setSelectedId(card.instanceId)}
        onKeyDown={event => {
          const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
          if (!direction) return
          event.preventDefault()
          const step = event.shiftKey ? .05 : .01
          setCards(previous => previous.map(item => item.instanceId === card.instanceId
            ? { ...item, x: clamp(item.x + direction[0]! * step), y: clamp(item.y + direction[1]! * step) } : item))
        }}><span>{card.word}</span></button>)}
      {guide === 'compare' && <ComparisonLabels comparison={comparison} />}
    </div>
    <div className="card-size-space">
      {selected && <div className="card-size-controls" role="group" aria-label={`「${selected.word}」の操作`}>
        <div className="control-row">
          <span>大きさ</span>
          {(Object.keys(sizes) as Array<keyof typeof sizes>).map(size => <button type="button" key={size}
            aria-pressed={(selected.size ?? 'medium') === size}
            onClick={() => setCards(previous => previous.map(card => card.instanceId === selectedId ? { ...card, size } : card))}>
            {sizes[size].label}
          </button>)}
        </div>
        <div className="control-row">
          <span>重なり</span>
          <button type="button" disabled={depth >= stack.length - 1} onClick={() => shift(selected.instanceId, 1)}>手前へ</button>
          <button type="button" disabled={depth <= 0} onClick={() => shift(selected.instanceId, -1)}>奥へ</button>
        </div>
        {editing ? <form className="control-row word-rewrite" onSubmit={event => {
          event.preventDefault()
          const word = editing.text.trim()
          if (!word) return
          setCards(previous => previous.map(card => card.instanceId === editing.id ? { ...card, word } : card))
          setRewrite(null)
        }}>
          <label htmlFor="card-word">言葉</label>
          <input id="card-word" value={editing.text} maxLength={20} autoFocus
            onChange={event => setRewrite({ id: editing.id, text: event.target.value })}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) { if (event.key === 'Enter') event.preventDefault(); return }
              if (event.key === 'Escape') { event.preventDefault(); setRewrite(null) }
            }} />
          <button type="submit" disabled={!editing.text.trim()}>決定</button>
          <button type="button" onClick={() => setRewrite(null)}>やめる</button>
        </form> : <div className="control-row">
          <span>言葉</span>
          <button type="button" onClick={() => setRewrite({ id: selected.instanceId, text: selected.word })}>書き換える</button>
        <button type="button" className="delete-card" aria-label={`「${selected.word}」を削除`} onClick={() => {
          setDeleted({ card: selected, index: cards.findIndex(card => card.instanceId === selected.instanceId) })
          setCards(previous => previous.filter(card => card.instanceId !== selected.instanceId))
          setSelectedId(null)
          drag.current = null
          requestAnimationFrame(() => undoButton.current?.focus({ preventScroll: true }))
        }}>削除</button>
        </div>}
      </div>}
    </div>
    <div className="delete-feedback" role="status">
      {deleted && <><span>「{deleted.card.word}」を削除しました。</span>
        <button ref={undoButton} type="button" className="back-button" onClick={() => {
          const restored = deleted.card
          setCards(previous => {
            if (previous.some(card => card.instanceId === restored.instanceId)) return previous
            const next = [...previous]
            next.splice(Math.min(deleted.index, next.length), 0, restored)
            return next
          })
          setDeleted(null)
          setSelectedId(restored.instanceId)
          requestAnimationFrame(() => document.getElementById(`card-${restored.instanceId}`)?.focus({ preventScroll: true }))
        }}>元に戻す</button></>}
    </div>
    <details className="tips">
      <summary>置き方のヒント</summary>
      <ul>
        <li>大きさ＝大切さ、色＝感覚。置く場所にも意味をこめられます（決まりではありません）</li>
        <li>カードを選ぶと、大きさ・重なり・言葉の書き換え・削除ができます</li>
        <li>重ねても、何度動かしても大丈夫です</li>
        <li>キーボードでは、カードを選んで矢印キーで移動できます</li>
      </ul>
    </details>
    <div className="field-actions"><button type="button" onClick={onAdd}>言葉を追加 <span aria-hidden="true">＋</span></button>
</div>
    <div className="place-action"><button type="button" disabled={!cards.length} onClick={onComplete}>完成 →</button></div>
  </section>
}
