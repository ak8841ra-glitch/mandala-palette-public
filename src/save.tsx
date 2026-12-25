import { useEffect } from 'react'
import { withPngDpi } from './makerPrint'

export function today(prefix = 'mandala-palette') {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return {
    label: `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`,
    file: `${prefix}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.png`,
  }
}

export interface Saved { url: string; file: File }

function artworkShareData(file: File, title: string): ShareData {
  return {
    files: [file],
    title,
    text: '#曼荼羅palette で作成\nhttps://ak8841ra-glitch.github.io/mandala-palette-public/',
  }
}

// A real PNG file (not a data: URL) opens reliably on phones and in-app browsers.
async function pngFile(canvas: HTMLCanvasElement, filename: string, dpi?: number) {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(result => result ? resolve(result) : reject(new Error('toBlob failed')), 'image/png'))
  return new File([dpi ? await withPngDpi(blob, dpi) : blob], filename, { type: 'image/png' })
}

export async function shareCanvas(canvas: HTMLCanvasElement, filename: string, title: string) {
  const file = await pngFile(canvas, filename)
  const data = artworkShareData(file, title)
  if (!navigator.canShare?.(data)) throw new Error('File sharing unavailable')
  try { await navigator.share(data) }
  catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) throw error
  }
}

export async function saveCanvas(canvas: HTMLCanvasElement, filename: string, dpi?: number): Promise<Saved> {
  return saveFile(await pngFile(canvas, filename, dpi))
}

export function saveFile(file: File): Saved {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url; link.download = file.name
  document.body.append(link); link.click(); link.remove()
  return { url, file }
}

export async function loadImage(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export function SavedResult({ saved, title, shareLabel = '写真に保存・共有' }: { saved: Saved; title: string; shareLabel?: string }) {
  useEffect(() => () => URL.revokeObjectURL(saved.url), [saved])
  const isPdf = saved.file.type === 'application/pdf'
  const shareData = isPdf ? { files: [saved.file], title } : artworkShareData(saved.file, title)
  const canShare = typeof navigator.share === 'function' && navigator.canShare?.(shareData)
  return <div className="saved-result" role="status">
    <p className="lead">保存しました。</p>
    {isPdf ? <p className="hint">A4の中央に19cm四方で配置したPDFです。印刷する場合は、PDFを開いて用紙をA4に設定してください。</p> : <>
      <p className="hint">開けないときは、下の画像を長押し（パソコンは右クリック）で保存できます。</p>
      <img src={saved.url} alt="保存した作品の画像" />
    </>}
    <div className="saved-actions">
      {isPdf && <a href={saved.url} target="_blank" rel="noopener">PDFを開く</a>}
      <a href={saved.url} download={saved.file.name}>もう一度ダウンロード</a>
      {canShare && <button type="button" className="button-quiet" onClick={() => navigator.share(shareData).catch(() => {})}>
        {isPdf ? 'ファイルに保存・印刷' : shareLabel}
      </button>}
    </div>
  </div>
}
