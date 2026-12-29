import { useEffect, useRef, useState } from 'react'
import { KEYWORDS } from './palette'
import WordPicker from './WordPicker'
import Home from './Home'
import Steps from './Steps'
import type { RoomId } from './Home'
import MandalaField from './MandalaField'
import Reflection from './Reflection'
import MandalaMaker, { emptyMaker } from './MandalaMaker'
import type { Maker } from './MandalaMaker'
import type { Preset } from './omakase'
import { createMakerHistory, editMaker, emptyShuffle, undoMaker } from './makerHistory'
import type { MakerEdit } from './makerHistory'
import MakerShelf from './MakerShelfPanel'
import { loadMakerShelf, removeShelfWork, snapshotWork } from './makerShelf'
import type { MakerShelfState } from './makerShelf'
import type { PlacedCard } from './MandalaField'
import { GUIDES, THEMES, emptyComparison, emptyNotes, normalizeComparison } from './guide'
import type { Comparison, Guide, Notes, Theme } from './guide'
import CreatorRoom from './CreatorRoom'
import GalleryRoom from './GalleryRoom'

const artwork = `${import.meta.env.BASE_URL}assets/field-mandala.svg`
const logo = `${import.meta.env.BASE_URL}assets/logo-palette.jpg`

type Screen = 'home' | 'theme' | 'pick' | 'field' | 'reflection' | 'make' | 'creator' | 'gallery'
const SCREENS: readonly Screen[] = ['home', 'theme', 'pick', 'field', 'reflection', 'make']

// The draft lives only in this browser, so an interrupted session can resume after a reload.
const DRAFT_KEY = 'mandala-palette:draft'
interface Draft {
  screen: Screen; themeId: string | null; themeLabel?: string; guide: Guide; cards: PlacedCard[]; picked: string[]
  open: string[]; notes: Notes; showWords: boolean; maker: Maker; comparison: Comparison
  makerShelf?: MakerShelfState; makerPresets?: Preset[]
}
function loadDraft(): Partial<Draft> {
  try { return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Partial<Draft> } catch { return {} }
}

// Each card's color counts by its size, so larger cards lead the おまかせ design.
const SIZE_WEIGHT = { tiny: .5, small: 1, medium: 2, large: 3 } as const
function presetsFrom(cards: PlacedCard[]): Preset[] {
  const weights = new Map<string, number>()
  for (const card of cards) weights.set(card.bg, (weights.get(card.bg) ?? 0) + SIZE_WEIGHT[card.size ?? 'medium'])
  return [...weights].map(([color, weight]) => ({ color, weight })).sort((a, b) => b.weight - a.weight)
}

const hasNotes = (notes: Notes) => Boolean(notes.title.trim() || Object.values(notes.answers).some(answer => answer.trim()) || Object.keys(notes.reactions ?? {}).length)

// New cards start on a ring around the center, so each one can be seen and grabbed.
function ring(count: number, index: number) {
  if (count === 1) return { x: .5, y: .5 }
  const angle = -Math.PI / 2 + index * 2 * Math.PI / count
  const radius = count > 4 ? .28 : .22
  return { x: .5 + Math.cos(angle) * radius, y: .5 + Math.sin(angle) * radius }
}

export default function App() {
  const [draft] = useState(loadDraft)
  const [screen, setScreen] = useState<Screen>(() => window.location.hash === '#creator' ? 'creator' : window.location.hash === '#gallery' ? 'gallery' : 'home')
  // Drafts from older versions may name screens that no longer exist.
  const [resumeScreen, setResumeScreen] = useState<Screen | null>(draft.screen && draft.screen !== 'home'
    ? SCREENS.includes(draft.screen) ? draft.screen : draft.cards?.length ? 'field' : 'pick' : null)
  function goHome() {
    if (screen !== 'home' && screen !== 'creator' && screen !== 'gallery') setResumeScreen(screen)
    setScreen('home')
  }
  const [theme, setTheme] = useState<Theme | null>(() => THEMES.find(item => item.id === draft.themeId)
    ?? (draft.themeId === 'custom' && draft.themeLabel ? { id: 'custom', label: draft.themeLabel, prompt: `「${draft.themeLabel}」について思い浮かべて` } : null))
  const [customTheme, setCustomTheme] = useState(theme?.id === 'custom' ? theme.label : '')
  const [guide, setGuide] = useState<Guide>(GUIDES.includes(draft.guide as Guide) ? draft.guide! : 'triangle')
  const [comparison, setComparison] = useState<Comparison>(() => normalizeComparison(draft.comparison))
  const [notes, setNotes] = useState<Notes>(draft.notes ?? emptyNotes())
  const [showWords, setShowWords] = useState(draft.showWords ?? true)
  const [cards, setCards] = useState<PlacedCard[]>(draft.cards ?? [])
  const [picked, setPicked] = useState<string[]>((draft.picked ?? []).filter(id => KEYWORDS.has(id)))
  const [open, setOpen] = useState<string[]>(draft.open ?? [])
  const [shelf, setShelf] = useState(() => loadMakerShelf(draft.makerShelf))
  const [shelfError, setShelfError] = useState('')
  const [shelfNotice, setShelfNotice] = useState('')
  const [workRevision, setWorkRevision] = useState(0)
  const handoffLinks = useRef(new Map<Maker, number>())
  const [makerHistory, setMakerHistory] = useState(() => {
    const active = shelf.works.find(work => work.id === shelf.activeId)
    const history = createMakerHistory(draft.maker?.layers ? draft.maker : active?.maker ?? emptyMaker())
    history.current.presets = draft.makerPresets ?? active?.presets ?? []
    return history
  })
  const { maker, shuffle, presets } = makerHistory.current
  const canStoreMaker = maker.layers.length > 0 || maker.bg.toLowerCase() !== emptyMaker().bg.toLowerCase()
  function applyMaker(next: Maker, edit?: MakerEdit) {
    setMakerHistory(previous => editMaker(previous, next, edit))
  }

  function storeInShelf() {
    if (!canStoreMaker) return
    const nextShelf = snapshotWork(shelf, maker, presets, true)
    if (writeDraft(maker, presets, nextShelf, 'make')) {
      setShelf(nextShelf)
      setShelfNotice(`作品 ${nextShelf.activeId} を棚に置きました。`)
    }
  }

  function switchShelfWork(id: number | null) {
    if (id !== null && id === shelf.activeId) return
    const saved = snapshotWork(shelf, maker, presets, canStoreMaker)
    const work = id === null ? undefined : saved.works.find(item => item.id === id)
    if (id !== null && !work) return
    const nextShelf = { ...saved, activeId: id }
    const nextMaker = work?.maker ?? emptyMaker()
    const nextPresets = work?.presets ?? []
    if (!writeDraft(nextMaker, nextPresets, nextShelf, 'make')) return
    const nextHistory = createMakerHistory(nextMaker)
    nextHistory.current.presets = nextPresets
    setMakerHistory(nextHistory)
    setShelf(nextShelf)
    setShelfNotice(work ? `作品 ${work.id} の続きを開きました。` : '新しい一枚を開きました。')
    setWorkRevision(previous => previous + 1)
    handoffLinks.current.clear()
  }

  function deleteFromShelf(id: number) {
    const nextShelf = removeShelfWork(snapshotWork(shelf, maker, presets, false), id)
    if (!writeDraft(maker, presets, nextShelf, 'make')) return false
    setShelf(nextShelf)
    setShelfNotice(`作品 ${id} を棚から削除しました。`)
    return true
  }

  function undoMakerEdit() {
    const previous = undoMaker(makerHistory)
    if (previous === makerHistory) return
    const restoredId = handoffLinks.current.get(previous.current.maker)
    if (restoredId !== undefined && restoredId !== shelf.activeId && shelf.works.some(work => work.id === restoredId)) {
      const nextShelf = { ...snapshotWork(shelf, maker, presets, false), activeId: restoredId }
      const restored = snapshotWork(nextShelf, previous.current.maker, previous.current.presets, false)
      if (!writeDraft(previous.current.maker, previous.current.presets, restored, 'make')) return
      setShelf(restored)
      setShelfNotice(`作りかけの作品 ${restoredId} に戻りました。`)
    }
    setMakerHistory(previous)
  }

  function startMakerWithPresets(nextPresets: Preset[], requireSave = false) {
    const blank = emptyMaker()
    const nextShuffle = shuffle.list.length ? emptyShuffle() : shuffle
    const stashed = snapshotWork(shelf, maker, presets, canStoreMaker)
    const nextShelf = { ...stashed, activeId: null }
    if ((requireSave || stashed.activeId !== null) && !writeDraft(blank, nextPresets, nextShelf, 'make')) return false
    if (stashed.activeId !== null) {
      setShelf(nextShelf)
      handoffLinks.current.set(maker, stashed.activeId)
      setShelfNotice(`前の作りかけは作品 ${stashed.activeId} として棚に残しました。`)
    }
    setMakerHistory(previous => {
      // Entering with colors on an untouched canvas doesn't need an undo step.
      if (!maker.layers.length && !maker.confirmedPartColors?.length && maker.bg === blank.bg && maker.nextId === blank.nextId && nextShuffle === shuffle) {
        return { ...previous, current: { ...previous.current, presets: nextPresets }, group: undefined }
      }
      return editMaker(previous, blank, { shuffle: nextShuffle, presets: nextPresets })
    })
    setScreen('make')
    return true
  }
  const [confirmFresh, setConfirmFresh] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const initialRender = useRef(true)

  useEffect(() => {
    if (initialRender.current) { initialRender.current = false; return }
    heading.current?.focus({ preventScroll: true })
    if (screen === 'field') document.getElementById('field-title')?.focus({ preventScroll: true })
    if (screen === 'reflection') document.getElementById('reflection-title')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [screen])

  useEffect(() => {
    const next = screen === 'creator' ? '#creator' : screen === 'gallery' ? '#gallery' : ['#creator', '#gallery'].includes(window.location.hash) ? '' : window.location.hash
    if (next !== window.location.hash) history.replaceState(null, '', `${location.pathname}${location.search}${next}`)
  }, [screen])

  function writeDraft(nextMaker: Maker, nextPresets: Preset[], nextShelf: MakerShelfState, nextScreen?: Screen) {
    const savedScreen = nextScreen ?? (screen === 'creator' || screen === 'gallery' || screen === 'home' ? resumeScreen ?? 'home' : screen)
    const saved: Draft = { screen: savedScreen, themeId: theme?.id ?? null, themeLabel: theme?.id === 'custom' ? theme.label : undefined,
      guide, cards, picked, open, notes, showWords, maker: nextMaker, makerPresets: nextPresets, makerShelf: nextShelf, comparison }
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(saved))
      setShelfError('')
      return true
    } catch {
      setShelfError('このブラウザに保存できませんでした。今の作品は開いたままです。ページを閉じる前に、画像として保存するか、棚の不要な作品を削除してください。')
      return false
    }
  }

  useEffect(() => {
    writeDraft(maker, presets, snapshotWork(shelf, maker, presets, false))
  }, [screen, resumeScreen, theme, guide, cards, picked, open, notes, showWords, maker, presets, shelf, comparison])

  const hasProgress = cards.length > 0 || picked.length > 0 || hasNotes(notes)

  function enter(room: RoomId) {
    if (room === 'make') {
      setScreen('make')
    } else if (hasProgress) { setConfirmFresh(true); window.scrollTo({ top: 0 }) } else startFresh()
  }

  function startFresh() {
    setCards([])
    setPicked([])
    setOpen([])
    setNotes(emptyNotes())
    setTheme(null)
    setCustomTheme('')
    setGuide('triangle')
    setComparison(emptyComparison())
    setShowWords(true)
    setConfirmFresh(false)
    setResumeScreen(null)
    setScreen('theme')
  }

  function chooseCustomTheme() {
    const label = customTheme.trim().replace(/\s+/g, ' ')
    if (!label) return
    setCustomTheme(label)
    setTheme({ id: 'custom', label, prompt: `「${label}」について思い浮かべて` })
    setScreen(cards.length ? 'field' : 'pick')
  }

  function placePicked() {
    setCards(previous => {
      const top = Math.max(0, ...previous.map(card => card.z))
      return [...previous, ...picked.map((id, index) => ({
        ...KEYWORDS.get(id)!, instanceId: crypto.randomUUID(), ...ring(picked.length, index),
        size: picked.length > 4 ? 'small' as const : 'medium' as const, z: top + index + 1,
      }))]
    })
    setPicked([])
    setOpen([])
  }

  return (
    <main className="page">
      <header><button type="button" className="brand brand-home" aria-label="曼荼羅palette：トップへ戻る" onClick={goHome}>曼荼羅<span>palette</span></button></header>
      {screen === 'reflection' && shelfError && <p role="alert" className="maker-shelf-error">{shelfError}</p>}
      {screen === 'home' ? <Home heading={heading} logo={logo} tour={`${import.meta.env.BASE_URL}assets/tour/`} onEnter={enter} onCreator={() => setScreen('creator')} onGallery={() => setScreen('gallery')}
        notice={confirmFresh ? <div className="confirm-fresh" role="alertdialog" aria-labelledby="confirm-fresh-text">
          <p id="confirm-fresh-text" className="lead">前回の途中の作品があります。</p>
          <p className="hint">はじめからにすると、途中の作品は消えます。</p>
          <div className="home-actions">
            <button type="button" className="button-primary" onClick={() => { setConfirmFresh(false); setScreen(resumeScreen && resumeScreen !== 'make' ? resumeScreen : cards.length ? 'field' : 'pick') }}>つづきから</button>
            <button type="button" className="danger" onClick={startFresh}>消して、はじめから</button>
          </div>
          <button type="button" className="back-button" onClick={() => setConfirmFresh(false)}>やめる</button>
        </div> : resumeScreen && <button type="button" className="back-button resume" onClick={() => setScreen(resumeScreen)}>
          前回のつづきから<span aria-hidden="true">→</span>
        </button>} />
      : screen === 'creator' ? <CreatorRoom onHome={goHome} />
      : screen === 'gallery' ? <GalleryRoom onHome={goHome} />
      : screen === 'reflection' ? <Reflection cards={cards} artwork={artwork} guide={guide} comparison={comparison} theme={theme} notes={notes} onNotes={setNotes} showWords={showWords} onShowWords={setShowWords} onBack={() => setScreen('field')} onHome={goHome}
        onMake={() => startMakerWithPresets(presetsFrom(cards))} /> : screen === 'make'
        ? <MandalaMaker key={workRevision} maker={maker} onMaker={applyMaker} presets={presets} shuffle={shuffle}
          shelf={<MakerShelf shelf={snapshotWork(shelf, maker, presets, false)} canStore={canStoreMaker}
            onSave={storeInShelf} onNew={() => switchShelfWork(null)} onOpen={switchShelfWork} onDelete={deleteFromShelf}
            error={shelfError} notice={shelfNotice} />}
          canUndo={makerHistory.past.length > 0} onUndo={undoMakerEdit}
          canStartNew={canStoreMaker || presets.length > 0 || !!maker.confirmedPartColors?.length} savesCurrentOnNew={canStoreMaker || shelf.activeId !== null}
          onNew={() => startMakerWithPresets([], true)} newError={shelfError} heading={heading} onHome={goHome} /> : screen === 'field' ? <MandalaField guide={guide} onGuide={setGuide} comparison={comparison} onComparison={setComparison} theme={theme} onComplete={() => setScreen('reflection')} artwork={artwork} cards={cards} setCards={setCards} onAdd={() => setScreen('pick')} /> : screen === 'theme' ? <section className="selection" aria-labelledby="theme-title">
        <nav className="selection-nav" aria-label="画面の移動">
          <button className="back-button" type="button" onClick={() => setScreen(cards.length ? 'field' : 'home')}>
            ← {cards.length ? '配置に戻る' : 'トップへ戻る'}
          </button>
          <Steps at={1} />
        </nav>
        <h1 ref={heading} tabIndex={-1} id="theme-title">今日は、何について<br />眺めてみる？</h1>
        <div className="theme-grid" role="group" aria-label="テーマを1つ選ぶ">
          {THEMES.map(item => <button key={item.id} type="button" className="theme-choice"
            aria-pressed={theme?.id === item.id}
            onClick={() => { setTheme(item); setScreen(cards.length ? 'field' : 'pick') }}>
            {item.label}
          </button>)}
        </div>
        <form className="custom-theme" onSubmit={(event) => { event.preventDefault(); chooseCustomTheme() }}>
          <label htmlFor="custom-theme-input">ほかのテーマを自分で入力</label>
          <div>
            <input id="custom-theme-input" type="text" value={customTheme} maxLength={40}
              placeholder="例：新しく始めたいこと" onChange={(event) => setCustomTheme(event.target.value)} />
            <button type="submit" className="button-primary" disabled={!customTheme.trim()}>このテーマで眺める</button>
          </div>
        </form>
      </section> : <WordPicker heading={heading} theme={theme} picked={picked} onPicked={setPicked} open={open} onOpen={setOpen}
        backLabel={cards.length ? '配置に戻る' : 'テーマを選び直す'} onBack={() => setScreen(cards.length ? 'field' : 'theme')}
        wheel={logo} doneLabel={cards.length ? '追加する' : '並べる'} onDone={() => { placePicked(); setScreen('field') }} />}
      <footer><span>曼荼羅palette</span><span>色を選ぶ。言葉を置く。自分を眺める。</span></footer>
    </main>
  )
}
