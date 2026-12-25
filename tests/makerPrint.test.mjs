import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { A4_WIDTH_MM,A4_HEIGHT_MM,PRINT_ART_MM,PRINT_SIZE,PRINT_DPI,NORMAL_SIZE,makeA4Pdf,withPngDpi } from '../src/makerPrint.ts'
function chunks(bytes) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const result=[]
  for(let off=8;off+12<=bytes.length;) {
    const len=view.getUint32(off)
    const type=String.fromCharCode(...bytes.slice(off+4,off+8))
    result.push({type,data:bytes.slice(off+8,off+8+len)})
    off+=len+12
    if(type==='IEND')break
  }
  return result
}
test('the print copy preserves PNG pixels, adding one correct 300dpi marker',async()=>{
  const original=new Uint8Array(readFileSync(new URL('../public/assets/parts/dot.png',import.meta.url)))
  const once=await withPngDpi(new Blob([original],{type:'image/png'}),PRINT_DPI)
  const twice=await withPngDpi(once,PRINT_DPI)
  const before=chunks(original), after=chunks(new Uint8Array(await twice.arrayBuffer()))
  assert.deepEqual(after.filter(c=>c.type!=='pHYs'),before.filter(c=>c.type!=='pHYs'))
  const density=after.filter(c=>c.type==='pHYs')
  assert.equal(density.length,1)
  const d=new DataView(density[0].data.buffer)
  assert.equal(d.getUint32(0),11811);assert.equal(d.getUint32(4),11811);assert.equal(d.getUint8(8),1)
  assert.equal(after[1].type,'pHYs')
})
test('A4 PDF has correct page size, actual print dimensions and exact RGB data',async()=>{
  const rgb=new Uint8Array([0,255,0,255,255,255,255,0,0,0,0,255])
  const pdf=await makeA4Pdf(rgb,2,2)
  const bytes=Buffer.from(await pdf.arrayBuffer())
  const s=bytes.toString('latin1')
  assert.equal(pdf.type,'application/pdf')
  assert.equal(NORMAL_SIZE,1200);assert.equal(PRINT_SIZE,2400)
  assert.equal(A4_WIDTH_MM,210);assert.equal(A4_HEIGHT_MM,297);assert.equal(PRINT_ART_MM,190)
  assert.match(s,/MediaBox \[0 0 595\.27559 841\.88976\]/)
  assert.match(s,/538\.58268 0 0 538\.58268 28\.34646 151\.65354 cm/)
  assert.match(s,/Width 2 \/Height 2/)
  assert.match(s,/PrintScaling \/None/)
  const start=s.indexOf('stream\n',s.indexOf('4 0 obj'))+7
  const len=Number(s.slice(s.indexOf('4 0 obj'),start).match(/\/Length (\d+)/)[1])
  assert.deepEqual(new Uint8Array(inflateSync(bytes.subarray(start,start+len))),rgb)
  const xref=Number(s.match(/startxref\n(\d+)/)[1])
  assert.equal(s.slice(xref,xref+4),'xref')
  const entries=s.slice(xref).split('\n').slice(3,8)
  for(let i=0;i<5;i++) assert.ok(s.slice(Number(entries[i].slice(0,10))).startsWith((i+1)+' 0 obj'))
})
