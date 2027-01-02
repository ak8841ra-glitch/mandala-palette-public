import { useEffect, useState } from 'react'

// The gallery: line-art designs drawn in the atelier, free to print or save.
// Grouped by use: coloring pages and tracing pages.
// Each page comes as a one-page A4 PDF (19 cm square, ready to print) and as a full-size image.
const base = `${import.meta.env.BASE_URL}assets/gallery/`

const groups = [
  {
    key: 'nurie', label: 'COLORING', title: '塗り絵', lead: '好きな色で塗ってみてください。', kind: '塗り絵',
    designs: [
      { id: 2, level: 'かんたん', note: '大きな円が重なった、広めの形。さっと塗れます。', alt: '大きな円が重なり、丸としずくを散らした塗り絵の図案' },
      { id: 1, level: 'ふつう', note: 'しずく・ハス・葉っぱの輪。ほどよい大きさのパーツです。', alt: 'しずくとハスの花と葉っぱの輪を重ねた塗り絵の図案' },
      { id: 3, level: 'じっくり', note: '小さな花がたくさん。時間をかけて塗りたい人に。', alt: '小さな花の輪と細かい花びらを重ねた塗り絵の図案' },
    ],
  },
  {
    key: 'nazori', label: 'TRACING', title: 'なぞり描き', lead: 'ペンで線をなぞって、すき間に好きな模様を描き足してみてください。濃い色の円は、なぞらずにそのまま使えます。', kind: 'なぞり描き',
    designs: [
      { id: 1, level: 'ハスの花', note: '花びらが重なったハスの図案。太い線も細い線も、好きなところをなぞって。', alt: 'ハスの花びらを重ね、しずくを散らしたなぞり描きの図案' },
      { id: 2, level: 'いろんな形', note: 'しずく・うず巻き・花びら。いろんな形の線と、模様を描き足せる帯があります。', alt: '薄い色の花びらの輪と、細い帯を重ねたなぞり描きの図案' },
      { id: 3, level: '自由に描く', note: '下書きの円だけ。どんな模様にするかは、あなたしだい。', alt: '重なった円の下書き線と、2本の太い円だけのなぞり描きの図案' },
      { id: 4, level: '花びらの練習', note: '花びらをたくさん描きたい人に。本物の花も左右対称ではないので、形がそろわなくても大丈夫。', alt: '3つの輪に薄い色の花びらが並んだ、花びらの練習用の図案' },
    ],
  },
] as const
type Group = typeof groups[number]
type Design = Group['designs'][number] & { group: Group }


// People never leave the site to print or save: following a link to a PDF strands them on phones
// (a new tab has no way back, and the home-screen app has no back button at all).
// So a design opens in a view inside the site, and the A4 PDF goes to the phone's share sheet,
// whose Print prints it at the right size. (The page's own print is not offered: the home-screen
// app on iPhone ignores it, and Safari splits the page and adds margins.)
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
  const name = `${design.group.key}-${design.id}`
  const pdf = `${base}${name}.pdf`
  const png = `${base}${name}.png`
  const [files, setFiles] = useState<{ pdf?: Blob; png?: Blob }>({})
  useEffect(() => {
    let live = true
    for (const [key, url] of [['pdf', pdf], ['png', png]] as const)
      fetch(url).then(response => response.ok ? response.blob() : undefined)
        .then(blob => { if (live && blob) setFiles(old => ({ ...old, [key]: blob })) }).catch(() => {})
    window.scrollTo({ top: 0, behavior: 'instant' })
    return () => { live = false }
  }, [pdf, png])

  return <section className="gallery-print" aria-labelledby="gallery-print-title">
    <div className="gallery-print-inner">
      <button type="button" className="back-button" onClick={onClose}>← 図案の一覧へ戻る</button>
      <h2 id="gallery-print-title">{design.group.kind}・{design.level}</h2>
      <img src={png} alt={design.alt} width="2000" height="2000" />
      <div className="gallery-actions">
        <button type="button" className="button-primary" onClick={() => saveFile(files.pdf, pdf, `mandala-${name}.pdf`)}>PDFで印刷・保存</button>
        <button type="button" className="gallery-secondary" onClick={() => saveFile(files.png, png, `mandala-${name}.png`)}>画像を保存</button>
      </div>
      <p className="hint">スマホでは、開いたメニューの「プリント」から印刷できます。<br />A4の紙に19cm四方で出ます。</p>
    </div>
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
    {groups.map(group => <section key={group.key} className="gallery-group" aria-labelledby={`gallery-${group.key}`}>
      <div className="exhibit-heading"><p>{group.label}</p><h2 id={`gallery-${group.key}`}>{group.title}</h2><span>{group.lead}</span></div>
      <ul className="gallery-list">
        {group.designs.map(design => <li key={design.id}>
          <img src={`${base}${group.key}-${design.id}-thumb.jpg`} alt={design.alt} width="640" height="640" loading="lazy" />
          <div>
            <p className="gallery-level">{design.level}</p>
            <p className="gallery-note">{design.note}</p>
            <div className="gallery-actions">
              <button type="button" className="button-primary" onClick={() => setOpen({ ...design, group })}>印刷・保存する</button>
            </div>
          </div>
        </li>)}
      </ul>
    </section>)}
    <div className="creator-bottom"><button type="button" className="back-button" onClick={onHome}>館内マップへ戻る</button></div>
  </section>
}
