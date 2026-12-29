// The gallery: line-art designs drawn in the atelier, free to print or save.
// Grouped by use (coloring now; tracing pages can join as another group).
// Each page comes as a one-page A4 PDF (19 cm square, ready to print) and as a full-size image.
const base = `${import.meta.env.BASE_URL}assets/gallery/`

const designs = [
  { id: 2, level: 'かんたん', note: '大きな円が重なった、広めの形。さっと塗れます。', alt: '大きな円が重なり、丸としずくを散らした塗り絵の図案' },
  { id: 1, level: 'ふつう', note: 'しずく・ハス・葉っぱの輪。ほどよい大きさのパーツです。', alt: 'しずくとハスの花と葉っぱの輪を重ねた塗り絵の図案' },
  { id: 3, level: 'じっくり', note: '小さな花がたくさん。時間をかけて塗りたい人に。', alt: '小さな花の輪と細かい花びらを重ねた塗り絵の図案' },
] as const

// Opening a PDF in a new tab strands people on phones: the new tab has no way back, and an app added
// to the home screen shows the PDF with no back button at all. So a browser opens it in the same tab
// (the back button returns here), and the home-screen app downloads it instead of leaving the app.
const standalone = () => (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)
  || (navigator as Navigator & { standalone?: boolean }).standalone === true
const pdfLink = (file: string, name: string) => standalone() ? { href: base + file, download: name } : { href: base + file }

export default function GalleryRoom({ onHome }: { onHome: () => void }) {
  return <section className="gallery-room" aria-labelledby="gallery-title">
    <nav className="creator-nav" aria-label="ギャラリー">
      <button type="button" className="back-button" onClick={onHome}>← 館内マップへ戻る</button>
      <span>ギャラリー</span>
    </nav>
    <div className="gallery-intro">
      <p className="exhibit-number">GALLERY</p>
      <h1 id="gallery-title">印刷して楽しむ図案</h1>
      <p>曼荼羅paletteのアトリエでつくった線画です。<br />印刷やダウンロードをして、自由に使ってください。</p>
      <p className="hint">PDFはA4・19cm四方。家のプリンターで、そのまま印刷できます。</p>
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
            <a className="button-primary" {...pdfLink(`nurie-${design.id}.pdf`, `mandala-nurie-${design.id}.pdf`)}>印刷用PDFをひらく</a>
            <a className="gallery-secondary" href={`${base}nurie-${design.id}.png`} download={`mandala-nurie-${design.id}.png`}>画像を保存</a>
          </div>
        </div>
      </li>)}
    </ul>
    <p className="gallery-all"><a {...pdfLink('nurie-all.pdf', 'mandala-nurie-all.pdf')}>3つまとめたPDF（3ページ）をひらく</a></p>
    </section>
    <div className="creator-bottom"><button type="button" className="back-button" onClick={onHome}>館内マップへ戻る</button></div>
  </section>
}
