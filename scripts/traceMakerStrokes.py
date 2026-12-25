"""Trace existing owner-supplied motif artwork into smooth, scalable paths.
Offline build tool, no runtime dependencies. Requires numpy, scipy, Pillow, contourpy.
The original png files remain unchanged.
"""
from pathlib import Path
from collections import defaultdict
import json, math
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import contourpy

ROOT = Path(__file__).resolve().parents[1]
PARTS = {'lotus':'lotus','spark':'spark','spiral':'spiral','spiral_tail':'spiral_tail','petal_hollow':'petal_hollow_thin'}
# Contour smoothing and path simplification in original artwork pixel coordinates.
def simplify(p, eps=.65):
    if len(p)<=2: return p
    v=p[-1]-p[0]; length=np.linalg.norm(v)
    if length<1e-10: distances=np.linalg.norm(p-p[0],axis=1)
    else: distances=np.abs(v[0]*(p[:,1]-p[0,1])-v[1]*(p[:,0]-p[0,0]))/length
    i=int(np.argmax(distances))
    if distances[i]>eps:
        return np.concatenate([simplify(p[:i+1],eps)[:-1],simplify(p[i:],eps)])
    return p[[0,-1]]

def fmt(v):
    return f'{v:.2f}'.rstrip('0').rstrip('.') or '0'
def xy(p): return fmt(p[0])+' '+fmt(p[1])

def curve(points,closed=False,eps=.5):
    p=np.asarray(points,dtype=float)
    if len(p)<2: return ''
    if closed:
        if np.linalg.norm(p[0]-p[-1])<.01: p=p[:-1]
        if len(p)<3: return ''
        # Simplify a loop in two halves, then keep a genuine closed curve.
        mid=len(p)//2
        p=np.concatenate([simplify(p[:mid+1],eps)[:-1],simplify(np.vstack([p[mid:],p[0]]),eps)[:-1]])
    else:
        p=simplify(p,eps)
    if len(p)<2: return ''
    n=len(p)
    # Round tiny raster steps with cubics, but retain deliberate sharp corners.
    sharp=[]
    for i in range(n):
        if not closed and i in (0,n-1): sharp.append(True);continue
        a=p[i]-p[(i-1)%n]; b=p[(i+1)%n]-p[i]
        sharp.append(np.dot(a,b) < .30*np.linalg.norm(a)*np.linalg.norm(b))
    # A short tangent along adjacent segments keeps curves in the hand-drawn outline.
    out=['M'+xy(p[0])]
    for i in range(n if closed else n-1):
        j=(i+1)%n;a,b=p[i],p[j];length=np.linalg.norm(b-a)
        if length<.01: continue
        def tangent(k, toward):
            if sharp[k]: return (b-a)/3
            v=p[(k+1)%n]-p[(k-1)%n]
            d=np.linalg.norm(v)
            return (v/d)*min(length/3, np.linalg.norm(p[k]-p[(k-1)%n])*.42, np.linalg.norm(p[(k+1)%n]-p[k])*.42) if d else (b-a)/3
        c=a+tangent(i,1);d=b-tangent(j,-1)
        if sharp[i] and sharp[j]: out.append('L'+xy(b))
        else: out.append('C'+xy(c)+' '+xy(d)+' '+xy(b))
    if closed: out.append('Z')
    return ''.join(out)

def filled_contour(field, level=.5):
    generator=contourpy.contour_generator(z=np.pad(field,2), line_type='Separate')
    result=[]
    for pts in generator.lines(level):
        pts=pts-2
        if len(pts)<5: continue
        result.append(curve(pts,True,.52))
    return ''.join(result)

def thin(mask):
    # Zhang-Suen thinning (8-connected), preserving loops and junctions.
    p=np.pad(mask.astype(np.uint8),1)
    while True:
        changed=0
        for phase in range(2):
            c=p[1:-1,1:-1]
            n=[p[:-2,1:-1],p[:-2,2:],p[1:-1,2:],p[2:,2:],p[2:,1:-1],p[2:,:-2],p[1:-1,:-2],p[:-2,:-2]]
            count=sum(n); transition=sum((n[i]==0)&(n[(i+1)%8]==1) for i in range(8))
            remove=(c==1)&(count>=2)&(count<=6)&(transition==1)
            if phase==0: remove&=(n[0]*n[2]*n[4]==0)&(n[2]*n[4]*n[6]==0)
            else: remove&=(n[0]*n[2]*n[6]==0)&(n[0]*n[4]*n[6]==0)
            changed+=np.count_nonzero(remove);c[remove]=0
        if changed==0: return p[1:-1,1:-1].astype(bool)

def skeleton_paths(mask):
    skel=thin(mask)
    pts=set(map(tuple,np.argwhere(skel)))
    # Avoid superfluous diagonal shortcuts around orthogonal corners.
    graph={}
    for y,x in pts:
        adj=[]
        for dy,dx in [(0,1),(1,0),(0,-1),(-1,0),(1,1),(1,-1),(-1,1),(-1,-1)]:
            q=(y+dy,x+dx)
            if q not in pts: continue
            if dy and dx and ((y+dy,x) in pts or (y,x+dx) in pts):continue
            adj.append(q)
        graph[(y,x)]=adj
    seen=set()
    paths=[]
    def edge(a,b):return tuple(sorted((a,b)))
    def walk(start,nxt):
        line=[start,nxt];seen.add(edge(start,nxt))
        while len(graph[line[-1]])==2:
            choices=[q for q in graph[line[-1]] if edge(line[-1],q) not in seen]
            if not choices:break
            q=choices[0];seen.add(edge(line[-1],q));line.append(q)
            if q==start:break
        return line
    for pt in sorted(pts):
        if len(graph[pt])==2:continue
        for q in graph[pt]:
            if edge(pt,q) not in seen: paths.append(walk(pt,q))
    for pt in sorted(pts):
        for q in graph[pt]:
            if edge(pt,q) not in seen:paths.append(walk(pt,q))
    return skel,graph,paths

def trace(part,source):
    raw=np.asarray(Image.open(ROOT/'public/assets/parts'/f'{source}.png').convert('RGBA'))[:,:,3]/255.
    field=ndi.gaussian_filter(raw,.46)
    mask=field>=.5;h,w=mask.shape
    fill=filled_contour(field)
    labels,count=ndi.label(mask,np.ones((3,3),dtype=int))
    # Compact solid ornament components (dots and triangles) are artwork fills,
    # not strokes. Keep their shape and transparent surroundings intact.
    solid=np.zeros_like(mask)
    for i,obj in enumerate(ndi.find_objects(labels),start=1):
        if obj is None:continue
        comp=labels[obj]==i
        hh,ww=comp.shape
        if max(hh,ww)<=min(w,h)*.10 and comp.sum()/(hh*ww)>.36 and min(hh,ww)/max(hh,ww)>.45:
            solid[obj]|=comp
    line_mask=mask & ~solid
    dist=ndi.distance_transform_edt(np.pad(line_mask,1))[1:-1,1:-1]
    skel,graph,lines=skeleton_paths(line_mask)
    widths=np.maximum(1,2*dist[skel]-1)
    nominal=float(np.median(widths)) if len(widths) else 1
    groups=defaultdict(list)
    # Keep relative ink weight from the source. Quarter-step groups prevent
    # hundreds of draw calls while preserving the hand-drawn ornament details.
    def ratio(width):return round(max(.35,min(6,width/nominal))*4)/4
    for chain in lines:
        y,x=np.array(chain).T
        points=np.column_stack((x,y)).astype(float)
        widths=np.maximum(1,2*dist[y,x]-1)
        closed=chain[0]==chain[-1]
        if len(chain)<2:continue
        # Smooth tiny one-pixel stair steps, retaining intentional corners.
        if len(chain)>4:
            if closed:
                points=np.vstack([ndi.gaussian_filter1d(points[:-1],.75,axis=0,mode='wrap'),ndi.gaussian_filter1d(points[:-1],.75,axis=0,mode='wrap')[0]])
            else:
                points[1:-1]=ndi.gaussian_filter1d(points,.75,axis=0,mode='nearest')[1:-1]
        # Long strokes with an intentional varying brush weight (the spirals)
        # are split into smooth adjoining bands. Short detail lines stay intact.
        if part in ('spiral','spiral_tail') and len(chain)>20:
            weights=ndi.gaussian_filter1d(widths,2)
            start=0
            for j in range(12,len(chain),12):
                end=min(j+1,len(chain))
                groups[ratio(float(np.median(weights[start:end])))].append(curve(points[start:end],False,.45))
                start=j
            if start<len(chain)-1:groups[ratio(float(np.median(weights[start:])))].append(curve(points[start:],False,.45))
        else:
            groups[ratio(float(np.median(widths)))].append(curve(points,closed,.45))
    # Solid beads connected to a stroke (e.g. the tips of きらめき) have
    # more ink than the median line. Retain that character at the same fixed width.
    for pt,adj in graph.items():
        if len(adj)==0:
            y,x=pt;r=ratio(max(1,2*dist[y,x]-1))
            groups[r].append('M'+xy((x,y))+'l.01 0')
        elif part=='spark' and len(adj)==1:
            y,x=pt
            r=ratio(max(1,2*dist[y,x]-1))
            if r>1.4: groups[r].append('M'+xy((x,y))+'l.01 0')
    print(part,'source',w,h,'nominal',round(nominal,2),'chains',len(lines),'groups',len(groups),'outline chars',len(fill))
    return dict(width=w,height=h,nominal=round(nominal,3),fill=fill,solid=filled_contour(ndi.gaussian_filter(solid.astype(float),.45)),strokes=[[r,''.join(paths)] for r,paths in sorted(groups.items()) if any(paths)])

data={name:trace(name,source) for name,source in PARTS.items()}
out=ROOT/'src/makerStrokeData.ts'
out.write_text('// Generated from the original motif PNGs by scripts/traceMakerStrokes.py.\nexport const STROKE_DATA = '+json.dumps(data,ensure_ascii=False,separators=(',',':'))+' as const\n')
