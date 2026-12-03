import { useEffect, useId, useRef, useState } from 'react'
import type { Maker } from './omakase'
import { shiftMakerHue } from './makerHue'
import './MakerHue.css'

type Adjustment = { maker: Maker; degrees: number; includeBackground: boolean }

export default function MakerHue({ maker, onPreview, onApply }: {
  maker: Maker; onPreview: (maker: Maker | null) => void; onApply: (maker: Maker) => void
}) {
  const id = useId()
  const [adjustment, setAdjustment] = useState<Adjustment | null>(null)
  const openedFrom = useRef<Maker | null>(null)
  const lastIncludeBackground = useRef(false)
  const current = adjustment?.maker === maker ? adjustment : null
  const proposed = current ? shiftMakerHue(maker, current.degrees, current.includeBackground) : maker

  useEffect(() => {
    if (openedFrom.current !== null && openedFrom.current !== maker) {
      openedFrom.current = null
      onPreview(null)
    }
  }, [maker, onPreview])

  function preview(next: Adjustment) {
    setAdjustment(next)
    const shifted = shiftMakerHue(maker, next.degrees, next.includeBackground)
    onPreview(shifted === maker ? null : shifted)
  }

  function close() {
    openedFrom.current = null
    setAdjustment(null)
    onPreview(null)
  }

  if (!current) {
    return <div className="maker-hue-trigger">
      <button type="button" className="button-quiet" disabled={!maker.layers.length} onClick={() => {
        openedFrom.current = maker
        setAdjustment({ maker, degrees: 0, includeBackground: lastIncludeBackground.current })
      }}>色相チェンジ</button>
    </div>
  }

  return <section className="maker-panel maker-hue" aria-labelledby={id + '-heading'}>
    <h2 id={id + '-heading'}>色相チェンジ</h2>
    <p className="hint">模様と配置はそのまま、色味だけを変えます。</p>
    <div className="maker-hue-range">
      <label htmlFor={id + '-range'}>色相</label>
      <input id={id + '-range'} type="range" min={-180} max={180} step={1} value={current.degrees}
        aria-valuetext={current.degrees + '度'}
        onChange={event => preview({ ...current, degrees: Number(event.target.value) })} />
      <output htmlFor={id + '-range'}>{current.degrees}°</output>
    </div>
    <label className="maker-hue-option">
      <input type="checkbox" checked={current.includeBackground} onChange={event => {
        lastIncludeBackground.current = event.target.checked
        preview({ ...current, includeBackground: event.target.checked })
      }} />
      背景も一緒に変える
    </label>
    <div className="maker-hue-actions">
      <button type="button" className="button-quiet" onClick={close}>キャンセル</button>
      <button type="button" className="button-primary" disabled={proposed === maker} onClick={() => {
        close()
        onApply(proposed)
      }}>変更を適用</button>
    </div>
  </section>
}
