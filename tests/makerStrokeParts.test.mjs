import assert from 'node:assert/strict'
import test from 'node:test'
import { registerHooks } from 'node:module'
import { strokeHollowDot } from '../src/makerHollowDot.ts'
import { drawOutlinePart } from '../src/makerOutlineParts.ts'
import { drawGeometricRing, isGeometricRing, ringGeometry, ringIcon } from '../src/makerRingGeometry.ts'
import { createMakerHistory, editMaker, undoMaker } from '../src/makerHistory.ts'
import { emptyShelf, snapshotWork, loadMakerShelf } from '../src/makerShelf.ts'
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith('/src/makerStrokeParts.ts') && ['./makerOutlineParts', './makerStrokeData', './makerRingGeometry'].includes(specifier)) return next(specifier + '.ts', context)
    return next(specifier, context)
  }
})
const { drawTracedPart, isTracedPart, supportsStrokeWidth, strokePixels, originalStrokeWidth } = await import('../src/makerStrokeParts.ts')
hooks.deregister()
test('line-width choices are present on stroke motifs but not solid stamps', () => {
  for (const part of ['ring_plain','ring_petal','ring_outer','ring_center','lotus','spark','spiral','spiral_tail','petal_hollow']) {
    assert.ok(isTracedPart(part) || isGeometricRing(part))
    assert.ok(supportsStrokeWidth(part))
    assert.ok(originalStrokeWidth(part,16)>0)
  }
  for (const part of ['dot_hollow','semicircle','triangle','triangle_inverted','blossom_open_narrow','blossom_closed_wide']) assert.ok(supportsStrokeWidth(part))
  for (const part of ['dot','petal']) assert.equal(supportsStrokeWidth(part),false)
})
test('outline and traced strokes keep the same visual width as motifs enlarge', () => {
  const previous = globalThis.Path2D
  globalThis.Path2D = class { constructor(d) { this.d=d } }
  try {
    const calls = (part, box, width, exportWidth) => {
      let scale=1
      const values=[]
      const ctx={scale:(x)=>{scale*=x},translate:()=>{},beginPath:()=>{},arc:()=>{},fill:()=>{},stroke:()=>values.push(ctx.lineWidth*scale)}
      const px=strokePixels(width,exportWidth)
      if (part==='dot_hollow') strokeHollowDot(ctx,box,'#334466',px)
      else if (part==='triangle') drawOutlinePart(ctx,part,box,'#334466',px)
      else if (isGeometricRing(part)) drawGeometricRing(ctx,part,box,'#334466',px)
      else drawTracedPart(ctx,part,box,'#334466',px)
      return values
    }
    for (const part of ['dot_hollow','triangle','ring_plain','ring_petal','ring_outer','ring_center','lotus','spark','spiral','spiral_tail','petal_hollow']) {
      const small=calls(part,150,4,1200), large=calls(part,1800,4,1200), onScreen=calls(part,1350,4,900)
      assert.ok(small.length>0,part)
      small.forEach((w,i)=>{
        assert.ok(Math.abs(w-large[i]) < 1e-9,part)
        assert.ok(Math.abs(w*.75-onScreen[i]) < 1e-9,part)
      })
    }
  } finally {
    if (previous===undefined) delete globalThis.Path2D
    else globalThis.Path2D=previous
  }
})
test('independent stroke width is undoable and survives shelf storage', () => {
  const layer={id:1,part:'ring_center',zone:'fill',count:1,scale:1,radius:0,rotation:0,color:'#334466',strokeWidth:5}
  const before={bg:'#FFFFFF',layers:[layer],nextId:2}
  const after={...before,layers:[{...layer,strokeWidth:2}]}
  const h=editMaker(createMakerHistory(before),after)
  assert.equal(h.current.maker.layers[0].strokeWidth,2)
  assert.equal(undoMaker(h).current.maker.layers[0].strokeWidth,5)
  const saved=snapshotWork(emptyShelf(),after,[],true)
  assert.deepEqual(loadMakerShelf(JSON.parse(JSON.stringify(saved))),saved)
})

test('geometric rings share exactly the same icon and display geometry', () => {
  for (const part of ['ring_plain','ring_petal','ring_outer','ring_center']) {
    const geometry=ringGeometry(part)
    const icon=decodeURIComponent(ringIcon(part).split(',')[1])
    assert.match(icon,/viewBox="-500 -500 1000 1000"/)
    for (const group of geometry) assert.ok(icon.includes(group.d))
    assert.ok(geometry.some(group=>!group.fill && /A[0-9.]+ [0-9.]+ 0 1 0/.test(group.d)))
  }
  const flower=ringGeometry('ring_center')
  const petals=flower.find(g=>g.weight===1 && !g.fill).d
  // Eight matching inner and outer petals around one center circle.
  assert.equal((petals.match(/M/g)||[]).length,17)
  assert.equal((petals.match(/C/g)||[]).length,8*8)
  assert.equal((petals.match(/Z/g)||[]).length,17)
  const beads=ringGeometry('ring_petal')
  const dots=beads.find(g=>g.fill).d
  assert.equal((dots.match(/M/g)||[]).length,8)
})
test('restored two rings retain their original repeated decorative elements', () => {
  const plain=ringGeometry('ring_plain')
  const rails=plain.find(g=>g.weight===1.3 && !g.fill).d
  assert.equal((rails.match(/M/g)||[]).length,380)
  assert.equal(plain.filter(g=>!g.fill).length,3)
  const outer=ringGeometry('ring_outer')
  const zigzag=outer.find(g=>g.weight===1.1 && !g.fill).d
  assert.equal((zigzag.match(/M/g)||[]).length,8)
  assert.equal((zigzag.match(/L/g)||[]).length,32)
  const panels=outer.find(g=>g.weight===1 && !g.fill).d
  assert.equal((panels.match(/C/g)||[]).length,32)
  assert.equal((outer.find(g=>g.fill).d.match(/M/g)||[]).length,16)
})
