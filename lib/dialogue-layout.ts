// SPDX-License-Identifier: GPL-3.0-only
// Grouping adapted from JHenTai-Babel's dialogue_groups.dart (v8.0.18-babel.2).
import type { Bubble } from './image-api';
import type { BubbleBox } from './overlay-style';

type Rect=Bubble['bbox']; // [top, left, bottom, right], in thousandths
export interface Dialogue { parts:Bubble[]; joined:Bubble }
const width=(r:Rect)=>r[3]-r[1], height=(r:Rect)=>r[2]-r[0];
function bounds(parts:Bubble[]):Rect{
  const boxes=parts.map(p=>p.bbox);
  return [Math.min(...boxes.map(r=>r[0])),Math.min(...boxes.map(r=>r[1])),
    Math.max(...boxes.map(r=>r[2])),Math.max(...boxes.map(r=>r[3]))];
}
function overlap(a:Rect,b:Rect){
  const x=Math.min(a[3],b[3])-Math.max(a[1],b[1]),y=Math.min(a[2],b[2])-Math.max(a[0],b[0]);
  const cover=Math.max(0,x)*Math.max(0,y)/Math.min(width(a)*height(a),width(b)*height(b));
  return {x,y,cover};
}
function related(a:Rect,b:Rect){
  const {x,y,cover}=overlap(a,b);
  const w=Math.min(width(a),width(b)),h=Math.min(height(a),height(b));
  if(cover>=.38 || (cover>=.13 && (x>=.67*w || y>=.67*h)))return true;
  // Tiny gaps are common after rounding. Require a shared row or column
  // and comparable sizes; a grazing corner alone is not a dialogue.
  return (x>=.85*w && w>=.62*Math.max(width(a),width(b)) && -y<=Math.min(5,.07*h)) ||
    (y>=.85*h && h>=.62*Math.max(height(a),height(b)) && -x<=Math.min(5,.07*w));
}
function compact(parts:Bubble[]){
  if(parts.length<3)return true;
  const r=bounds(parts);
  return width(r)<=1.65*Math.max(...parts.map(p=>width(p.bbox))) ||
    height(r)<=1.65*Math.max(...parts.map(p=>height(p.bbox)));
}
function join(parts:Bubble[]):Dialogue{
  if(parts.length===1)return {parts,joined:parts[0]!};
  const keep:Bubble[]=[];
  for(const p of parts){
    if(!keep.some(q=>p.original.trim()===q.original.trim() && p.translated.trim()===q.translated.trim() &&
      overlap(p.bbox,q.bbox).cover>=.75))keep.push(p);
  }
  return {parts,joined:{bbox:bounds(parts),original:keep.map(p=>p.original).join('\n'),
    translated:keep.map(p=>p.translated.trim()).join('\n')}};
}

/** Keep input order and the original pieces for editing, re-selection and cache hits. */
export function groupDialogue(pieces:Bubble[]):Dialogue[]{
  const groups:number[][]=[];
  pieces.forEach((piece,i)=>{
    let indices=[i];
    for(let j=groups.length-1;j>=0;j--){
      const group=groups[j]!;
      // Always test actual pieces, never the empty corners of their union.
      if(!group.some(k=>related(piece.bbox,pieces[k]!.bbox)))continue;
      const candidate=indices.concat(group);
      if(!compact(candidate.map(k=>pieces[k]!)))continue;
      indices=candidate;
      groups.splice(j,1);
    }
    groups.push(indices.sort((a,b)=>a-b));
  });
  return groups.sort((a,b)=>a[0]!-b[0]!).map(indices=>join(indices.map(i=>pieces[i]!)));
}

/** Resolve residual corner collisions and enlarged boxes without moving a
 * manually positioned box. Only trim inward so previous gaps stay clear. */
export function separateBoxes(boxes:BubbleBox[],fixed:boolean[],w:number,h:number){
  const out=boxes.map(b=>({...b}));
  for(let i=0;i<out.length;i++)for(let j=0;j<i;j++){
    const a=out[i]!,b=out[j]!;
    if(fixed[i]&&fixed[j] || a.left+a.width<=b.left || b.left+b.width<=a.left ||
      a.top+a.height<=b.top || b.top+b.height<=a.top)continue;
    let best=Infinity,apply:(()=>void)|undefined;
    for(const [start,length,pixels] of [['left','width',w],['top','height',h]] as const){
      const first=a[start]+a[length]/2<=b[start]+b[length]/2;
      const [u,v,lockU,lockV]=first?[a,b,fixed[i],fixed[j]]:[b,a,fixed[j],fixed[i]];
      const delta=u[start]+u[length]-v[start]+100/pixels;
      const trimU=lockU?0:lockV?delta:delta*u[length]/(u[length]+v[length]);
      const trimV=delta-trimU;
      const remaining=Math.min(u[length]-trimU,v[length]-trimV)*pixels/100;
      if(remaining<4)continue;
      const loss=Math.max(trimU/u[length],trimV/v[length])+Math.max(0,16-remaining)/16;
      if(loss<best){
        best=loss;
        apply=()=>{u[length]-=trimU;v[start]+=trimV;v[length]-=trimV;};
      }
    }
    apply?.();
  }
  return out;
}
