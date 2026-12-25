import type { PartKey } from './omakase'

// The four completed motifs keep their original design language, but are
// constructed from exact circles and repeated, mirrored curves. The old PNGs
// stay in the project. Both the picker and artwork use this same geometry.
const RING_RATIOS = {
  ring_plain: 3.472 / 899,
  ring_petal: 7 / 702,
  ring_outer: 3.472 / 900,
  ring_center: 7 / 374,
} as const

type RingPart = keyof typeof RING_RATIOS
type Point = readonly [number, number]
type Command = readonly ['M' | 'L' | 'C', ...Point[]] | readonly ['Z']
type Ink = { d: string; weight: number; fill: boolean }
const VIEW = 1000
const rad = (angle: number) => angle * Math.PI / 180
const rounded = (n: number) => Math.abs(n) < .00005 ? '0' : String(Number(n.toFixed(4)))
const xy = ([x, y]: Point) => rounded(x) + ' ' + rounded(y)
function rotated([x, y]: Point, angle: number): Point {
  const t = rad(angle)
  return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]
}
function path(commands: readonly Command[], angle: number) {
  return commands.map(([command, ...points]) => command + points.map(p => xy(rotated(p, angle))).join(' ')).join(' ')
}
function circle(center: Point, radius: number, angle: number) {
  const [x,y] = rotated(center, angle)
  const r = rounded(radius), right = xy([x + radius,y]), left = xy([x - radius,y])
  return `M${right} A${r} ${r} 0 1 0 ${left} A${r} ${r} 0 1 0 ${right} Z`
}
function cubic(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  const u = 1-t
  return [u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0], u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1]]
}
function halfwayBeads(): Point[] {
  // Sample the left half of the bead arch by arc length, then mirror it.
  // Its center and both ends are symmetric, even at a thin stroke width.
  const curves: [Point,Point,Point,Point][] = [
    [[0,-391],[-15,-378],[-82,-368],[-92,-311]],
    [[-92,-311],[-98,-282],[-88,-251],[-73,-233]],
  ]
  const samples: {p:Point; s:number}[] = [{p:curves[0]![0],s:0}]
  for (const c of curves) for (let i=1;i<=80;i++) {
    const p = cubic(...c, i/80)
    const prev = samples.at(-1)!
    samples.push({p,s:prev.s+Math.hypot(p[0]-prev.p[0],p[1]-prev.p[1])})
  }
  const length = samples.at(-1)!.s
  const intervals = Math.round(length / 18)
  const left: Point[] = []
  for (let i=1;i<=intervals;i++) {
    const at = length * i / intervals
    const index = samples.findIndex(s=>s.s>=at)
    const a=samples[index-1]!, b=samples[index]!
    const t=(at-a.s)/(b.s-a.s)
    left.push([a.p[0]+t*(b.p[0]-a.p[0]),a.p[1]+t*(b.p[1]-a.p[1])])
  }
  return [[0,-391],...left,...left.map(([x,y]): Point=>[-x,y])]
}

const OUTER_PETAL: Command[] = [
  ['M',[0,-22]], ['C',[-22,-75],[-78,-165],[-82,-220]],
  ['C',[-89,-282],[-42,-330],[0,-365]],
  ['C',[42,-330],[89,-282],[82,-220]],
  ['C',[78,-165],[22,-75],[0,-22]], ['Z'],
]
const INNER_PETAL: Command[] = [
  ['M',[0,-110]], ['C',[-22,-146],[-41,-183],[-41,-222]],
  ['C',[-41,-252],[-19,-273],[0,-290]],
  ['C',[19,-273],[41,-252],[41,-222]],
  ['C',[41,-183],[22,-146],[0,-110]], ['Z'],
]
const OPEN_BLOSSOM: Command[] = [
  ['M',[-103,-230]], ['C',[-125,-286],[-133,-338],[-77,-378]],
  ['C',[-45,-401],[-18,-404],[0,-422]],
  ['C',[18,-404],[45,-401],[77,-378]],
  ['C',[133,-338],[125,-286],[103,-230]],
]
function build(part: RingPart): Ink[] {
  const groups = new Map<string, Ink>()
  function add(d: string, weight=1, fill=false) {
    const key = fill ? 'fill' : String(weight)
    const g = groups.get(key)
    if (g) g.d += ' ' + d
    else groups.set(key, {d,weight,fill})
  }
  if (part === 'ring_plain') {
    // Original: a separate outer hairline, then a thick inner band with 380
    // tiny rectangular openings. Radii and pitch are measured from the PNG.
    add(circle([0,0],495,0),1.25)
    add(circle([0,0],484.5,0),.88)
    add(circle([0,0],472.5,0),.88)
    for (let i=0;i<380;i++) add(path([['M',[0,-472.5]],['L',[0,-484.5]]], i*360/380),1.3)
  } else if (part === 'ring_center') {
    add(circle([0,0],483,0),1.04)
    add(circle([0,0],22,0))
    for (let i=0;i<8;i++) {
      add(path(OUTER_PETAL,i*45))
      add(path(INNER_PETAL,i*45))
    }
  } else if (part === 'ring_petal') {
    add(circle([0,0],484,0),.7)
    const beads=halfwayBeads()
    for (let i=0;i<8;i++) {
      const angle=i*45
      add(path(OPEN_BLOSSOM,angle),.9)
      add(circle([0,-274],26,angle),1,true)
      for (const bead of beads) add(circle(bead,8.7,angle),.64)
    }
  } else {
    // Faithful reconstruction from the original PNG: the main zigzag joins
    // the outer circle, each panel contains a curved quadrilateral AND a
    // triangle, and the halfway diamond sits between two crossing rails.
    add(circle([0,0],493.5,0),1.12)
    const outerPanel: Command[] = [
      ['M',[28,-477.5]], ['C',[66,-476],[107,-469],[141,-458.5]],
      ['L',[118,-442.5]], ['C',[93,-449],[65,-454],[41,-455]], ['Z'],
    ]
    const innerTriangle: Command[] = [['M',[43,-443]],['L',[100,-434]],['L',[65,-403]],['Z']]
    const mirrored = (commands: Command[]): Command[] => commands.map(([c,...points]) =>
      c==='Z'?['Z']:[c,...points.map(([x,y]):Point=>[-x,y])])
    const polar = (angle:number): Point => rotated([0,-493.5],angle)
    for (let i=0;i<8;i++) {
      const a=i*45
      // One contiguous path: triangular outlines share their vertices with
      // the main ring instead of appearing as detached triangles.
      add(path([['M',polar(-20)],['L',[-59,-389]],['L',[0,-493.5]],['L',[59,-389]],['L',polar(20)]],a),1.1)
      add(path([['M',[-38,-391]],['L',[0,-457]],['L',[38,-391]]],a),1.04)
      add(path([['M',[0,-412]],['L',[-15,-392]],['L',[15,-392]],['Z']],a),1,true)
      for (const commands of [outerPanel,innerTriangle,mirrored(outerPanel),mirrored(innerTriangle)]) add(path(commands,a))
      const half=a+22.5
      add(path([['M',polar(-2.5)],['L',[55,-383]]],half),1.05)
      add(path([['M',polar(2.5)],['L',[-55,-383]]],half),1.05)
      add(path([['M',[-3,-464]],['L',[38,-387]]],half))
      add(path([['M',[3,-464]],['L',[-38,-387]]],half))
      add(path([['M',[0,-432]],['L',[16,-416]],['L',[0,-400]],['L',[-16,-416]],['Z']],half),1,true)
    }
  }
  return [...groups.values()]
}
const geometries = new Map<RingPart,Ink[]>()
export function ringGeometry(part: RingPart) {
  let g=geometries.get(part)
  if (!g) { g=build(part); geometries.set(part,g) }
  return g
}
export function isGeometricRing(part: PartKey): part is RingPart {return Object.hasOwn(RING_RATIOS,part)}
export function ringStrokeRatio(part: RingPart) {return RING_RATIOS[part]}
export function ringIcon(part: RingPart) {
  const paths=ringGeometry(part).map(({d,weight,fill})=>fill
    ? `<path d="${d}" fill="black"/>`
    : `<path d="${d}" fill="none" stroke="black" stroke-linecap="round" stroke-linejoin="round" stroke-width="${RING_RATIOS[part]*VIEW*weight}"/>`).join('')
  return 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-500 -500 1000 1000">${paths}</svg>`)
}
const cache=new Map<RingPart,Array<Ink & {path:Path2D}>>()
export function drawGeometricRing(ctx: CanvasRenderingContext2D, part: RingPart, box: number, color: string, fixedPixels?: number) {
  const scale=box/VIEW
  if (!(scale>0)) return
  ctx.scale(scale,scale)
  ctx.strokeStyle=color
  ctx.fillStyle=color
  ctx.lineCap='round'
  ctx.lineJoin='round'
  let paths=cache.get(part)
  if (!paths) {paths=ringGeometry(part).map(g=>({...g,path:new Path2D(g.d)}));cache.set(part,paths)}
  for (const g of paths) {
    if (g.fill) ctx.fill(g.path)
    else {ctx.lineWidth=(fixedPixels===undefined?RING_RATIOS[part]*VIEW:fixedPixels/scale)*g.weight;ctx.stroke(g.path)}
  }
}
