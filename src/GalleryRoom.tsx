import { useEffect, useState } from 'react'

// The gallery: line-art designs drawn in the atelier, free to print or save.
// Grouped by use (coloring now; tracing pages can join as another group).
// Each page comes as a one-page A4 PDF (19 cm square, ready to print) and as a full-size image.
const base = `${import.meta.env.BASE_URL}assets/gallery/`

const designs = [
  { id: 2, level: 'かんたん', note: '大きな円が重なった、広めの形。さっと塗れます。', alt: '大きな円が重なり、丸としずくを散らした塗り絵の図案' },
  { id: 1, level: 'ふつう', note: 'しずく・ハス・葉っぱの輪。ほどよい大きさのパーツです。', alt: 'しずくとハスの花と葉っぱの輪を重ねた塗り絵の図案' },
  { id: 3, level: 'じっくり', note: '小さな花がたくさん。時間をかけて塗りたい人に。', alt: '小さな花の輪と細かい花びらを重ねた塗り絵の図案' },
] as const
type Design = typeof designs[number]

// People never leave the site to print or save: following a link to a PDF strands them on phones
// (a new tab has no way back, and the home-screen app has no back button at all).
// So a design opens in a print view inside the site. Printing uses the browser's own print, and
// saving hands the file to the phone's share sheet (which offers Print and Save to Files too).
// The files are fetched as soon as the view opens, so the share can start straight from the tap.
async function saveFile(blob: Blob | undefined, url: string, name: string) {
  const link = document.createElement('a')
  link.download = name
  if (blob) {
    const file = new File([blob], name, { type: blob.type })
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }) } catch { /* closed the sheet */ }
      return
    }
    link.href = URL.createObjectURL(blob)
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    return
  }
  link.href = url
  link.click()
}

function PrintView({ design, onClose }: { design: Design; onClose: () => void }) {
  const pdf = `${base}nurie-${design.id}.pdf`
  const png = `${base}nurie-${design.id}.png`
  const [files, setFiles] = useState<{ pdf?: Blob; png?: Blob }>({})
  useEffect(() => {
    let live = true
    for (const [key, url] of [['pdf', pdf], ['png', png]] as const)
      fetch(url).then(response => response.ok ? response.blob() : undefined)
        .then(blob => { if (live && blob) setFiles(old => ({ ...old, [key]: blob })) }).catch(() => {})
    document.body.classList.add('gallery-printing')
    window.scrollTo({ top: 0, behavior: 'instant' })
    return () => { live = false; document.body.classList.remove('gallery-printing') }
  }, [pdf, png])

  return <section className="gallery-print" aria-labelledby="gallery-print-title">
    <div className="gallery-print-inner">
      <button type="button" className="back-button" onClick={onClose}>← 図案の一覧へ戻る</button>
      <h2 id="gallery-print-title">{design.level}の図案</h2>
      <img src={png} alt={design.alt} width="2000" height="2000" />
      <div className="gallery-actions">
        <button type="button" className="button-primary" onClick={() => window.print()}>印刷する</button>
        <button type="button" className="gallery-secondary" onClick={() => saveFile(files.pdf, pdf, `mandala-nurie-${design.id}.pdf`)}>PDFを保存</button>
        <button type="button" className="gallery-secondary" onClick={() => saveFile(files.png, png, `mandala-nurie-${design.id}.png`)}>画像を保存</button>
      </div>
      <p className="hint">印刷すると、A4の紙に19cm四方で出ます。</p>
    </div>
    <div className="gallery-print-page" aria-hidden="true"><img src={png} alt="" /></div>
  </section>
}

export default function GalleryRoom({ onHome }: { onHome: () => void }) {
  const [open, setOpen] = useState<Design | null>(null)
  if (open) return <PrintView design={open} onClose={() => setOpen(null)} />

  return <section className="gallery-room" aria-labelledby="gallery-title">
    <nav className="creator-nav" aria-label="ギャラリー">
      <button type="button" className="back-button" onClick={onHome}>← 館内マップへ戻る</button>
      <span>ギャラリー</span>
    </nav>
    <div className="gallery-intro">
      <p className="exhibit-number">GALLERY</p>
      <h1 id="gallery-title">印刷して楽しむ図案</h1>
      <p>曼荼羅paletteのアトリエでつくった線画です。<br />印刷やダウンロードをして、自由に使ってください。</p>
      <p className="hint">A4の紙に19cm四方。家のプリンターで、そのまま印刷できます。</p>
    </div>
    <section className="gallery-group" aria-labelledby="gallery-nurie">
    <div className="exhibit-heading"><p>COLORING</p><h2 id="gallery-nurie">塗り絵</h2><span>好きな色で塗ってみてください。</span></div>
    <ul className="gallery-list">
      {designs.map(design => <li key={design.id}>
        <img src={`${base}nurie-${design.id}-thumb.jpg`} alt={design.alt} width="640" height="640" loading="lazy" />
        <div>
          <p className="gallery-level">{design.level}</p>
          <p className="gallery-note">{design.note}</p>
          <div className="gallery-actions">
            <button type="button" className="button-primary" onClick={() => setOpen(design)}>印刷・保存する</button>
          </div>
        </div>
      </li>)}
    </ul>
    </section>
    <div className="creator-bottom"><button type="button" className="back-button" onClick={onHome}>館内マップへ戻る</button></div>
  </section>
}
