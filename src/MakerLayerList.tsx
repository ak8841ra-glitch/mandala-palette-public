import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Layer } from './omakase'
import './MakerLayerList.css'

interface LayerListProps {
  layers: Layer[]
  selectedId?: number | null
  onSelect: (id: number) => void
  onMove: (id: number, toIndex: number) => void
  renderThumb: (layer: Layer) => ReactNode
  describe: (layer: Layer) => { name: string; details: string }
}

function LayerPosition({ layers, index, describe, onMove }: Pick<LayerListProps, 'layers' | 'describe'> & {
  index: number
  onMove: (toIndex: number) => void
}) {
  const selectId = useId()
  const selector = useRef<HTMLSelectElement>(null)
  const order = layers.map(layer => layer.id).join(',')
  const [target, setTarget] = useState({ position: index, order })
  const position = target.order === order ? target.position : index
  return <div className="maker-layer-position">
    <label htmlFor={selectId}>重なり順を変える</label>
    <div className="maker-layer-position-controls">
      <select id={selectId} ref={selector} value={position}
        onChange={event => setTarget({ position: Number(event.target.value), order })}>
        {layers.map((layer, target) => {
          const edge = target === 0 ? '一番奥' : target === layers.length - 1 ? '一番手前' : ''
          const targetDescription = target === index ? '今の位置'
            : edge || `${describe(layer).name}の${target < index ? '奥' : '手前'}`
          return <option key={layer.id} value={target}>{target + 1}. {targetDescription}</option>
        })}
      </select>
      <button type="button" className="button-quiet" disabled={position === index}
        onClick={() => { setTarget({ position: index, order }); onMove(position); selector.current?.focus() }}>移動</button>
    </div>
  </div>
}

export default function MakerLayerList({ layers, selectedId, onSelect, onMove, renderThumb, describe }: LayerListProps) {
  const selectedIndex = layers.findIndex(layer => layer.id === selectedId)
  return <>
    <p className="hint maker-layer-order-hint">重なり順は、1番が一番奥です。</p>
    <div className="layer-chips" role="group" aria-label="置いたパーツ（1番が一番奥）">
      {layers.map((layer, index) => {
        const { name, details } = describe(layer)
        return <button key={layer.id} type="button" className="layer-chip" aria-pressed={layer.id === selectedId}
          onClick={() => onSelect(layer.id)}>
          {renderThumb(layer)}
          <span className="layer-name">{index + 1}. {name}<small>{details}</small></span>
        </button>
      })}
    </div>
    {layers.length > 1 && selectedIndex >= 0 && selectedId != null &&
      <LayerPosition key={selectedId} layers={layers}
        index={selectedIndex} describe={describe} onMove={position => onMove(selectedId, position)} />}
  </>
}
