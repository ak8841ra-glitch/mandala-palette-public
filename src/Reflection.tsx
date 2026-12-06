import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { PlacedCard } from './MandalaField'
import { AREAS, REACTIONS, TRIANGLE_SPOTS, comparisonAngles, comparisonLabelPosition, hitokoto, placeOf } from './guide'
import type { Comparison, Guide, Notes, Reaction, ReactionKey, Theme } from './guide'
import { SavedResult, loadImage, saveCanvas, shareCanvas, today } from './save'
import type { Saved } from './save'
import Steps from './Steps'
import { makeDeepPrompt, makeReadingPrompt } from './deepPrompt'

// Match the site fonts and the ivory / charcoal palette in style.css.
const font = '"Zen Kaku Gothic New", "Hiragino Sans", "Yu Gothic", sans-serif'
const serif = '"Zen Old Mincho", "Yu Mincho", "Hiragino Mincho ProN", serif'
// Card diameters as a share of the field, matching MandalaField.
const DIAMETER = { tiny: .14, small: .20, medium: .28, large: .36 } as const
const PAPER = '#FFFDF8', INK = '#3A3639', INK_SOFT = '#6E6868', LINE = '#E6DED2'

function lines(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const result: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const char of Array.from(paragraph)) {
      if (line && ctx.measureText(line + char).width > width) { result.push(line); line = '' }
      line += char
    }
    result.push(line)
  }
  return result
}

// Cards whose center sits near a triangle vertex count as placed in that spot.
function wordsAt(cards: PlacedCard[], spot: typeof TRIANGLE_SPOTS[number]) {
  return cards.filter(card => Math.hypot(card.x - spot.x, card.y - spot.y) < .16).map(card => card.word)
}

function drawComparisonGuide(ctx: CanvasRenderingContext2D, comparison: Comparison, labelsOnly = false) {
  const center = 600, inner = 168, outer = 564
  const geometry = comparisonAngles(comparison.count)
  ctx.save()
  if (!labelsOnly) {
    ctx.strokeStyle = '#8A7F9570'; ctx.lineWidth = 2; ctx.setLineDash([6, 8])
    ctx.beginPath(); ctx.arc(center, center, inner, 0, Math.PI * 2); ctx.stroke()
    for (const angle of geometry.boundaries) {
      ctx.beginPath()
      ctx.moveTo(center + Math.cos(angle) * inner, center + Math.sin(angle) * inner)
      ctx.lineTo(center + Math.cos(angle) * outer, center + Math.sin(angle) * outer)
      ctx.stroke()
    }
    ctx.restore()
    return
  }
  ctx.setLineDash([]); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const fontSize = comparison.count > 8 ? 20 : comparison.count > 5 ? 23 : 27
  ctx.font = `${fontSize}px ${font}`
  geometry.centers.forEach((angle, index) => {
    const label = comparison.labels[index]?.trim() || `領域${index + 1}`
    const rows = lines(ctx, label, 188)
    const lineHeight = fontSize * 1.35
    const width = Math.max(...rows.map(row => ctx.measureText(row).width)) + 28
    const height = rows.length * lineHeight + 8
    const { x, y } = comparisonLabelPosition(angle)
    const left = x * (1200 - width), top = y * (1200 - height)
    ctx.fillStyle = '#FFFDF8E8'; ctx.beginPath()
    ctx.roundRect(left, top, width, height, 16); ctx.fill()
    ctx.fillStyle = INK_SOFT
    rows.forEach((row, rowIndex) => {
      ctx.fillText(row, left + width / 2, top + 4 + (rowIndex + .5) * lineHeight)
    })
  })
  ctx.font = `24px ${font}`
  const commonWidth = ctx.measureText('共通').width + 26
  const commonY = center - inner + 24
  ctx.fillStyle = '#FFFDF8E8'; ctx.beginPath(); ctx.roundRect(center - commonWidth / 2, commonY - 19, commonWidth, 38, 19); ctx.fill()
  ctx.fillStyle = INK_SOFT; ctx.fillText('共通', center, commonY)
  ctx.restore()
}

export default function Reflection({ cards, artwork, guide, comparison, theme, notes, onNotes, showWords, onShowWords, onBack, onHome, onMake }: {
  cards: PlacedCard[]; artwork: string; guide: Guide; comparison: Comparison; theme: Theme | null; notes: Notes; onNotes: (notes: Notes) => void
  showWords: boolean; onShowWords: (show: boolean) => void; onBack: () => void; onHome: () => void; onMake: () => void
}) {
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<Saved | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [copyStatus, setCopyStatus] = useState('')

  useEffect(() => {
    let cancelled = false
    setPreview(''); setError('')
    async function render() {
      await document.fonts.ready
      const art = await loadImage(artwork)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1200
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, 1200, 1200)
      ctx.drawImage(art, 0, 0, 1200, 1200)
      if (guide === 'compare') drawComparisonGuide(ctx, comparison)
      for (const card of [...cards].sort((a, b) => a.z - b.z)) {
        const diameter = { tiny: 168, small: 240, medium: 336, large: 432 }[card.size ?? 'medium']
        const x = card.x * 1200, y = card.y * 1200
        ctx.save()
        ctx.shadowColor = '#00000030'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4
        ctx.fillStyle = card.bg; ctx.beginPath(); ctx.arc(x, y, diameter / 2, 0, Math.PI * 2); ctx.fill()
        ctx.restore()
        if (showWords) {
          const size = { tiny: 22, small: 29, medium: 36, large: 43 }[card.size ?? 'medium']
          ctx.font = `${size}px ${font}`; ctx.fillStyle = card.ink
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
          const wrapped = lines(ctx, card.word, diameter * .72)
          wrapped.forEach((line, i) => ctx.fillText(line, x, y + (i - (wrapped.length - 1) / 2) * size * 1.3))
        }
      }
      if (guide === 'compare') drawComparisonGuide(ctx, comparison, true)
      if (!cancelled) setPreview(canvas.toDataURL('image/png'))
    }
    render().catch(() => { if (!cancelled) setError('作品を表示できませんでした。配置に戻って、もう一度お試しください。') })
    return () => { cancelled = true }
  }, [cards, artwork, guide, comparison, showWords])

  // Any edit makes the previously saved image stale.
  useEffect(() => { setSaved(null) }, [notes, preview])

  const reactions = notes.reactions ?? {}
  const focused = cards.find(card => card.instanceId === focusId)
  const focusedReaction: Reaction = focused ? reactions[focused.instanceId] ?? {} : {}
  // Today's lines: one for each card that got at least one tap, in the order they were placed.
  const todayLines = cards.filter(card => Object.keys(reactions[card.instanceId] ?? {}).length)
    .map(card => hitokoto(card.word, placeOf(guide, card, comparison), reactions[card.instanceId]!))
  const memo = notes.answers.memo ?? ''

  function react(key: ReactionKey, id: string) {
    if (!focused) return
    const next = { ...focusedReaction, [key]: focusedReaction[key] === id ? undefined : id }
    for (const k of Object.keys(next) as ReactionKey[]) if (!next[k]) delete next[k]
    const all = { ...reactions, [focused.instanceId]: next }
    if (!Object.keys(next).length) delete all[focused.instanceId]
    onNotes({ ...notes, reactions: all })
  }

  // Under the guide-free field, the center label moves aside when a card already sits there.
  const areas = (AREAS[guide] ?? []).map(area => area.name === 'まん中' && cards.some(card => Math.hypot(card.x - .5, card.y - .5) < .3) ? { ...area, y: .95 } : area)
  // Each row appears once the row above has been touched.
  const shownRows = REACTIONS.filter((_, i) => i === 0 || REACTIONS.slice(0, i).every(row => focusedReaction[row.key]))
  const done = REACTIONS.every(row => focusedReaction[row.key])

  async function exportImage(share: boolean) {
    if (!preview || busy) return
    setBusy(true); setError('')
    try {
      const date = today()
      const measure = document.createElement('canvas').getContext('2d')!
      measure.font = `44px ${serif}`
      const titleLines = notes.title.trim() ? lines(measure, notes.title.trim(), 1200) : []
      measure.font = `25px ${font}`
      const spots = guide === 'triangle' ? [{
        asked: ['三角形の3つの場所'],
        answer: TRIANGLE_SPOTS.map(spot => {
          const words = wordsAt(cards, spot)
          return `${spot.number} ${spot.name}${words.length ? `：${words.join('、')}` : ''}`
        }).flatMap(line => { measure.font = `28px ${font}`; return lines(measure, line, 1080) }),
      }] : []
      measure.font = `28px ${font}`
      const blocks = [...spots,
        ...(!share && todayLines.length ? [{ asked: ['今日のひとこと'], answer: todayLines.flatMap(line => lines(measure, line, 1080)) }] : []),
        ...(!share && memo.trim() ? [{ asked: ['メモ'], answer: lines(measure, memo.trim(), 1080) }] : [])]
      const artTop = 100 + titleLines.length * 60 + (titleLines.length ? 20 : 0)
      const textTop = artTop + 1200 + 40
      const textHeight = (theme && theme.id !== 'free' ? 50 : 0)
        + blocks.reduce((sum, block) => sum + block.asked.length * 36 + 16 + block.answer.length * 44 + 36, 0)
      const canvas = document.createElement('canvas')
      canvas.width = 1320; canvas.height = textTop + (textHeight ? textHeight + 40 : 20)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = INK_SOFT; ctx.font = `26px ${font}`
      ctx.fillText('曼荼羅palette', 60, 56)
      ctx.textAlign = 'right'; ctx.fillText(date.label, 1260, 56); ctx.textAlign = 'left'
      ctx.fillStyle = INK; ctx.font = `44px ${serif}`
      titleLines.forEach((line, i) => ctx.fillText(line, 60, 130 + i * 60))
      ctx.drawImage(await loadImage(preview), 60, artTop, 1200, 1200)
      if (guide === 'triangle') {
        ctx.save()
        ctx.font = `32px ${font}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        for (const spot of TRIANGLE_SPOTS) {
          const x = 60 + spot.x * 1200
          const y = artTop + (spot.y + (spot.y > .5 ? .15 : -.15)) * 1200
          ctx.fillStyle = PAPER
          ctx.beginPath()
          ctx.arc(x, y, 25, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = INK
          ctx.fillText(spot.number, x, y)
        }
        ctx.restore()
      }
      let y = textTop
      if (textHeight) { ctx.strokeStyle = LINE; ctx.beginPath(); ctx.moveTo(120, y); ctx.lineTo(1200, y); ctx.stroke() }
      y += 55
      if (theme && theme.id !== 'free') {
        ctx.fillStyle = INK_SOFT; ctx.font = `25px ${font}`; ctx.fillText(`テーマ：${theme.label}`, 120, y); y += 50
      }
      for (const block of blocks) {
        ctx.fillStyle = INK_SOFT; ctx.font = `25px ${font}`
        block.asked.forEach(line => { ctx.fillText(line, 120, y); y += 36 })
        y += 16
        ctx.fillStyle = INK; ctx.font = `28px ${font}`
        block.answer.forEach(line => { ctx.fillText(line, 120, y); y += 44 })
        y += 36
      }
      if (share) await shareCanvas(canvas, date.file, notes.title.trim() || '曼荼羅palette')
      else setSaved(await saveCanvas(canvas, date.file))
    } catch { setError(share ? '画像を共有できませんでした。「作品を画像で保存」から投稿できます。' : '画像を保存できませんでした。もう一度お試しください。') }
    finally { setBusy(false) }
  }

  async function copyAiPrompt(kind: 'deep' | 'reading') {
    setCopyStatus('')
    try {
      const prompt = kind === 'deep' ? makeDeepPrompt(cards, guide, theme, comparison) : makeReadingPrompt(cards, guide, theme, comparison)
      await navigator.clipboard.writeText(prompt)
      setCopyStatus(kind === 'deep'
        ? '「AIと一緒に言葉を探す」の文章をコピーしました。'
        : '「AIに読み解いてもらう」の文章をコピーしました。')
    } catch {
      setCopyStatus('コピーできませんでした。ブラウザのクリップボード設定をご確認ください。')
    }
  }

  return <section className="selection reflection" aria-labelledby="reflection-title">
    <nav className="selection-nav" aria-label="画面の移動">
      <button className="back-button" type="button" onClick={onBack}>← 配置を調整する</button>
      <Steps at={4} />
    </nav>
    <h1 id="reflection-title" tabIndex={-1}>できあがった、今日のpalette。</h1>
    {theme && theme.id !== 'free' && <p className="theme-badge">テーマ：{theme.label}</p>}
    {/* The artwork comes first; the guide's names rest lightly on it, and the rest follows a moment later.
        Tapping a card brings it forward and lets the others fade, like a finger pointing at it in a session. */}
    <div className={`completed-art${focusId || todayLines.length ? '' : ' is-inviting'}`} aria-busy={!preview && !error}
      onClick={event => { if (!(event.target as HTMLElement).closest('.card-hit')) setFocusId(null) }}>
      {preview ? <img src={preview} alt={showWords ? 'キーワードを表示した完成した曼荼羅' : '色と配置だけを表示した完成した曼荼羅'} /> : <p>作品を準備しています…</p>}
      {preview && focused && <span className="focus-veil" aria-hidden="true"
        style={{ '--x': `${focused.x * 100}%`, '--y': `${focused.y * 100}%`, '--r': DIAMETER[focused.size ?? 'medium'] * 50 } as CSSProperties} />}
      {preview && guide === 'triangle' && TRIANGLE_SPOTS.map(spot => <span key={spot.number} className="spot-name"
        style={{ left: `${spot.x * 100}%`, top: `${(spot.y > .5 ? spot.y + .15 : spot.y - .15) * 100}%` }}>
        {spot.number} {spot.name}
      </span>)}
      {preview && areas.map(area => <span key={area.name} className="spot-name" style={{ left: `${area.x * 100}%`, top: `${area.y * 100}%` }}>
        {area.name}{area.note && <small>：{area.note}</small>}
      </span>)}
      {preview && [...cards].sort((a, b) => a.z - b.z).map(card => {
        const size = DIAMETER[card.size ?? 'medium'] * 100
        return <button key={card.instanceId} type="button" className="card-hit" aria-pressed={card.instanceId === focusId}
          aria-label={`「${card.word}」を見る`} style={{ left: `${card.x * 100}%`, top: `${card.y * 100}%`, width: `${size}%` }}
          onClick={() => setFocusId(card.instanceId === focusId ? null : card.instanceId)} />
      })}
    </div>
    <div className="after-art">
    <button type="button" className="back-button words-toggle" aria-pressed={!showWords} onClick={() => onShowWords(!showWords)}>
      {showWords ? 'キーワードを隠す' : 'キーワードを表示する'}
    </button>
    <div className="focus" aria-live="polite">
      <p className="focus-ask">{!focused ? 'どれが気になる？' : done ? 'ほかに気になるのは？' : `「${focused.word}」は、どう？`}</p>
      {focused && shownRows.map(row => <div key={row.key} className="reaction-row" role="group">
        {row.options.map(option => <button key={option.id} type="button" aria-pressed={focusedReaction[row.key] === option.id}
          onClick={() => react(row.key, option.id)}>{option.label}</button>)}
      </div>)}
    </div>
    {todayLines.length > 0 && <div className="hitokoto">
      <h2>今日のひとこと</h2>
      {todayLines.map(line => <p key={line}>{line}</p>)}
    </div>}

    <div className="story-editor">
      <details className="more-questions" open={Boolean(memo)}>
        <summary>ひとこと書く</summary>
        <div className="answer">
          <textarea id="memo" aria-label="ひとこと" rows={3} maxLength={2000} value={memo} placeholder="浮かんだことを、そのままに。"
            onChange={event => onNotes({ ...notes, answers: { ...notes.answers, memo: event.target.value } })} />
        </div>
      </details>
      <div className="answer">
        <label htmlFor="art-title">タイトルをつけるなら？</label>
        <input id="art-title" maxLength={30} value={notes.title} placeholder="たとえば「静かな朝の決意」"
          onChange={event => onNotes({ ...notes, title: event.target.value })} />
      </div>
    </div>
    <div className="reflection-export-actions">
      <button type="button" className="button-primary" disabled={!preview || busy} onClick={() => exportImage(false)}>{busy ? '画像を作っています…' : '作品を画像で保存'}</button>
      <button type="button" className="button-quiet" disabled={!preview || busy} onClick={() => exportImage(true)}>シェア（メモなし）</button>
    </div>
    {saved && <SavedResult saved={saved} title={notes.title.trim() || '曼荼羅palette'}
      shareLabel={memo.trim() || todayLines.length ? 'メモ・ひとこと付きで共有' : undefined} />}
    <div className="next-step"><button type="button" className="atelier-link" onClick={onMake}>この色で曼荼羅をつくる<span aria-hidden="true">→</span></button></div>
    <details className="ai-followup">
      <summary>いつもの生成AIと、もう少し眺める</summary>
      <div className="ai-followup-content">
      <ol className="ai-use-steps">
        <li><span>1</span><p><strong>上のボタンで作品を画像保存</strong><small>スマホやパソコンの写真・ダウンロード先に入ります。</small></p></li>
        <li><span>2</span><p><strong>下から、やってみたい方をコピー</strong><small>選んだ色・言葉・配置も、文章に入っています。</small></p></li>
        <li><span>3</span><p><strong>いつもの生成AIへ、画像と文章を送る</strong><small>ChatGPTやGeminiなどで、画像を添付して文章を貼り付けます。</small></p></li>
      </ol>
      <div className="ai-prompt-choices">
        <button type="button" onClick={() => copyAiPrompt('deep')}>
          <strong>AIと一緒に言葉を探す</strong>
          <span>会話しながら、自分にしっくりくる言葉を深掘りします。</span>
          <small>このプロンプトをコピー</small>
        </button>
        <button type="button" onClick={() => copyAiPrompt('reading')}>
          <strong>AIに読み解いてもらう</strong>
          <span>色・言葉・配置から、AIが感じた全体像や物語を聞きます。</span>
          <small>このプロンプトをコピー</small>
        </button>
      </div>
      <p className="export-hint">画像を添付できない場合は、コピーした文章だけでも使えます。</p>
      <p className="copy-status" role="status" aria-live="polite">{copyStatus}</p>
      </div>
    </details>
    <div className="return-home-action"><button type="button" className="back-button" onClick={onHome}>トップへ戻る</button></div>
    </div>
    {error && <p role="alert">{error}</p>}
  </section>
}
