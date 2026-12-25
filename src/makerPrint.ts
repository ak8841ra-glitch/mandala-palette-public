// Lossless printing exports, with no external service or runtime dependency.
export const NORMAL_SIZE = 1200
export const PRINT_SIZE = 2400
export const PRINT_DPI = 300
export const A4_WIDTH_MM = 210
export const A4_HEIGHT_MM = 297
export const PRINT_ART_MM = 190

const encoder = new TextEncoder()
const u32 = (value: number) => new Uint8Array([value >>> 24, value >>> 16 & 255, value >>> 8 & 255, value & 255])
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit=0; bit<8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

// Browsers commonly write PNG physical resolution as 96dpi. Keep all pixels
// unchanged, but label the print copy 300dpi so image-aware print apps can size it.
export async function withPngDpi(input: Blob, dpi = PRINT_DPI) {
  const bytes = new Uint8Array(await input.arrayBuffer())
  const signature = [137,80,78,71,13,10,26,10]
  if (bytes.length < 33 || signature.some((byte,i)=>bytes[i]!==byte)) throw new Error('Invalid PNG')
  const type = encoder.encode('pHYs')
  const pixelsPerMeter = Math.round(dpi / .0254)
  const content = new Uint8Array(13)
  content.set(type,0)
  content.set(u32(pixelsPerMeter),4)
  content.set(u32(pixelsPerMeter),8)
  content[12]=1
  const chunk = new Blob([u32(9), content, u32(crc32(content))])
  const parts: BlobPart[] = [bytes.slice(0,8)]
  let offset=8, foundHeader=false, foundEnd=false
  const view=new DataView(bytes.buffer)
  while (offset+12<=bytes.length) {
    const length=view.getUint32(offset), end=offset+length+12
    if (end>bytes.length) throw new Error('Invalid PNG chunk')
    const name=String.fromCharCode(...bytes.subarray(offset+4,offset+8))
    if (name !== 'pHYs') parts.push(bytes.slice(offset,end))
    if (name==='IHDR') {parts.push(chunk);foundHeader=true}
    if (name==='IEND') {foundEnd=true;break}
    offset=end
  }
  if (!foundHeader || !foundEnd) throw new Error('Incomplete PNG')
  return new Blob(parts,{type:'image/png'})
}

const mmToPt = (mm:number) => mm*72/25.4
const pt = (n:number) => n.toFixed(5)

// Small, standards-compatible PDF writer: a single opaque RGB image on an A4
// page, centered at 190 mm square. The image data is lossless (FlateDecode).
// If CompressionStream is unavailable, PDF permits an uncompressed image.
export async function makeA4Pdf(rgb: Uint8Array<ArrayBuffer>, width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1 || rgb.byteLength!==width*height*3) throw new Error('Invalid image dimensions')
  let image=rgb
  let filter=''
  if (typeof CompressionStream === 'function') {
    try {
      const compressed=await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()
      image=new Uint8Array(compressed)
      filter=' /Filter /FlateDecode'
    } catch { /* a valid uncompressed PDF remains available */ }
  }
  const pageW=mmToPt(A4_WIDTH_MM), pageH=mmToPt(A4_HEIGHT_MM)
  const fit=mmToPt(PRINT_ART_MM)/Math.max(width,height)
  const w=width*fit, h=height*fit, x=(pageW-w)/2, y=(pageH-h)/2
  const pageContent=encoder.encode(`q\n${pt(w)} 0 0 ${pt(h)} ${pt(x)} ${pt(y)} cm\n/Artwork Do\nQ\n`)
  const chunks: BlobPart[]=[]
  let length=0
  const offsets=[0]
  function push(data:string|Uint8Array<ArrayBuffer>) {
    const bytes=typeof data==='string'?encoder.encode(data):data
    chunks.push(bytes)
    length+=bytes.byteLength
  }
  function object(n:number, body:string) {
    offsets[n]=length
    push(`${n} 0 obj\n${body}\nendobj\n`)
  }
  function stream(n:number, dictionary:string, bytes:Uint8Array<ArrayBuffer>) {
    offsets[n]=length
    push(`${n} 0 obj\n<< ${dictionary} /Length ${bytes.byteLength} >>\nstream\n`)
    push(bytes)
    push('\nendstream\nendobj\n')
  }
  push('%PDF-1.7\n');push(new Uint8Array([37,226,227,207,211,10]))
  object(1,'<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>')
  object(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  object(3,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(pageW)} ${pt(pageH)}] /Resources << /XObject << /Artwork 4 0 R >> >> /Contents 5 0 R >>`)
  stream(4,`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8${filter}`,image)
  stream(5,'',pageContent)
  const xref=length
  push('xref\n0 6\n0000000000 65535 f \n')
  for(let i=1;i<=5;i++) push(String(offsets[i]).padStart(10,'0')+' 00000 n \n')
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(chunks,{type:'application/pdf'})
}

export async function canvasPrintPdf(canvas: HTMLCanvasElement, filename: string) {
  const ctx=canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  const {width,height}=canvas
  const rgba=ctx.getImageData(0,0,width,height).data
  const rgb=new Uint8Array(width*height*3)
  for(let i=0,j=0;i<rgba.length;i+=4,j+=3) {
    // The maker uses a solid background; the alpha fallback is white paper.
    const a=rgba[i+3]!/255
    rgb[j]=Math.round(rgba[i]!*a+255*(1-a))
    rgb[j+1]=Math.round(rgba[i+1]!*a+255*(1-a))
    rgb[j+2]=Math.round(rgba[i+2]!*a+255*(1-a))
  }
  const blob=await makeA4Pdf(rgb,width,height)
  return new File([blob],filename,{type:'application/pdf'})
}
