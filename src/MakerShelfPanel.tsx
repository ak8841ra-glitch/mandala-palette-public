import { useState } from 'react'
import type { MakerShelfState } from './makerShelf'
import './MakerShelf.css'

export default function MakerShelf({
  shelf, canStore, onSave, onNew, onOpen, onDelete, error, notice,
}: {
  shelf: MakerShelfState; canStore: boolean; onSave: () => void; onNew: () => void;
  onOpen: (id: number) => void; onDelete: (id: number) => boolean; error: string; notice: string;
}) {
  const [deleteId, setDeleteId] = useState<number | null>(null)
  return <div className="maker-shelf">
    <details onToggle={event => { if (!event.currentTarget.open) setDeleteId(null) }}>
      <summary>作りかけの棚 <span className="maker-shelf-count">{shelf.works.length}枚</span></summary>
      <div className="maker-shelf-body">
        <p className="hint">作りかけを何枚か置いて、あとから続きを編集できます。保存先はこのブラウザだけです。</p>
        <div className="maker-shelf-actions">
          {shelf.activeId === null
            ? <button type="button" className="button-quiet" onClick={onSave} disabled={!canStore}>今の作品を棚に置く</button>
            : <span className="maker-shelf-current">今は作品 {shelf.activeId} を編集中（自動保存）</span>}
          <button type="button" className="button-quiet" onClick={onNew} disabled={!canStore && shelf.activeId === null}>新しい一枚を作る</button>
        </div>
        {shelf.works.length ? <ul className="maker-shelf-list">
          {shelf.works.map(work => {
            const isCurrent = shelf.activeId === work.id
            const colors = [...new Set(work.maker.layers.map(layer => layer.color))].slice(0, 4)
            return <li className="maker-shelf-item" key={work.id}>
              <div className="maker-shelf-color" style={{ backgroundColor: work.maker.bg }} aria-hidden="true">
                {colors.map(color => <i key={color} style={{ backgroundColor: color }} />)}
              </div>
              <div className="maker-shelf-title">
                <strong>作品 {work.id}</strong>
                <span>パーツ {work.maker.layers.length} 個{isCurrent ? '・編集中' : ''}</span>
              </div>
              {!isCurrent && <div className="maker-shelf-row-actions">
                <button type="button" className="button-quiet" aria-label={`作品 ${work.id} の続きを開く`} onClick={() => onOpen(work.id)}>続きを開く</button>
                <button type="button" className="back-button" aria-label={`作品 ${work.id} を棚から削除`} onClick={() => setDeleteId(work.id)}>削除</button>
              </div>}
              {deleteId === work.id && <div className="maker-shelf-confirm">
                <p>作品 {work.id} を棚から削除しますか？ 元に戻せません。</p>
                <button type="button" className="danger" onClick={() => { if (onDelete(work.id)) setDeleteId(null) }}>削除する</button>
                <button type="button" className="button-quiet" onClick={() => setDeleteId(null)}>やめる</button>
              </div>}
            </li>
          })}
        </ul> : <p className="hint">まだ棚に作品はありません。</p>}
      </div>
    </details>
    {error ? <p className="maker-shelf-error" role="alert">{error}</p> : notice && <p className="hint maker-shelf-notice" role="status">{notice}</p>}
  </div>
}
