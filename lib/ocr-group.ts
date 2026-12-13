// SPDX-License-Identifier: GPL-3.0-only
// Column adjacency adapted from JHenTai-Babel's combineOcrLines (v8.0.18-babel.1).
type Rect = [number,number,number,number]; // pixel [left,top,right,bottom]
export interface Recognition {width:number;height:number;lines:{text:string;rect:Rect}[]}
export interface OcrBlock {original:string;bbox:Rect} // overlay [top,left,bottom,right], thousandths

function line({text,rect:[left,top,right,bottom]}:Recognition['lines'][number]){
  const width=right-left,height=bottom-top;
  return {text,left,top,right,bottom,width,height,x:(left+right)/2,vertical:height>width*1.5};
}
type Line=ReturnType<typeof line>;
function duplicate(a:Line,b:Line){
  const overlap=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*
    Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  const one=a.text.replace(/\s/g,''),two=b.text.replace(/\s/g,'');
  return overlap>.65*Math.min(a.width*a.height,b.width*b.height)&&(one.includes(two)||two.includes(one));
}
function adjacent(a:Line,b:Line){
  if(a.vertical!==b.vertical)return false;
  const w=Math.min(a.width,b.width),h=Math.min(a.height,b.height);
  const dx=Math.max(a.left,b.left)-Math.min(a.right,b.right);
  const dy=Math.max(a.top,b.top)-Math.min(a.bottom,b.bottom);
  if(a.vertical)return Math.max(a.width,b.width)<=1.62*w && -dy>.75*h && dx>=-.4*w && dx<.65*w;
  // The detector pads each line to include the glyph edges. In small leading
  // that padding overlaps the next row by much more than two pixels.
  return -dx>.75*w && dy>=-.45*h && dy<.65*h && Math.max(a.height,b.height)<=1.7*h;
}
function joinWords(lines:Line[]){
  // A detached "I" can be taller than it is wide. Join only close Latin
  // fragments on the same baseline, before classifying vertical columns.
  const rows:Line[]=[];
  for(const b of lines.sort((a,b)=>a.left-b.left)){
    const a=rows.find(a=>{
      if(!/[a-z0-9]$/i.test(a.text)||!/^[a-z0-9]/i.test(b.text))return false;
      if(a.vertical&&b.vertical)return false;
      const h=Math.min(a.height,b.height), gap=b.left-a.right;
      return Math.max(a.height,b.height)<=1.4*h && Math.abs(a.bottom-b.bottom)<=.25*h &&
        gap>=-.35*Math.min(a.width,b.width) && gap<=.45*h;
    });
    if(!a)rows.push(b);
    else Object.assign(a,line({text:a.text+' '+b.text,
      rect:[a.left,Math.min(a.top,b.top),b.right,Math.max(a.bottom,b.bottom)]}));
  }
  return rows;
}
export function groupOcr({width,height,lines}:Recognition):OcrBlock[]{
  if(![width,height].every(n=>Number.isInteger(n)&&n>0&&n<=1280)||lines.length>120)throw new Error('识别范围无效，请缩小选区。');
  const unique:Line[]=[],groups:Line[][]=[];
  for(const item of lines.map(line).sort((a,b)=>b.text.length-a.text.length)){
    if(!item.text.trim()||item.width<=0||item.height<=0||item.left<0||item.top<0||item.right>width||item.bottom>height)continue;
    if(!unique.some(other=>duplicate(item,other)))unique.push(item);
  }
  const rows=joinWords(unique);
  rows.sort((a,b)=>a.vertical===b.vertical?(a.vertical?b.x-a.x:a.top-b.top):a.vertical?-1:1);
  for(const item of rows){
    const target=groups.find(g=>g.some(other=>adjacent(item,other)));
    if(target)target.push(item);else groups.push([item]);
  }
  if(groups.length>60)throw new Error('文字区域超过 60 个，请分次框选。');
  const blocks=groups.map((group):OcrBlock=>{
    const first=group[0]!;
    group.sort((a,b)=>first.vertical?b.left-a.left:a.top-b.top);
    const original=group.map(l=>l.text).join('\n');
    if(original.length>1200)throw new Error('单个文字区域太长，请缩小选区。');
    const cut=first.vertical&&group.length===1&&original.length>1?first.width*.11:0;
    const left=Math.min(...group.map(l=>l.left))+cut, right=Math.max(...group.map(l=>l.right))-cut;
    const top=Math.min(...group.map(l=>l.top)),bottom=Math.max(...group.map(l=>l.bottom));
    return {original,bbox:[Math.floor(top*1000/height),Math.floor(left*1000/width),
      Math.ceil(bottom*1000/height),Math.ceil(right*1000/width)]};
  });
  return blocks.sort((a,b)=>a.bbox[0]-b.bbox[0]||b.bbox[1]-a.bbox[1]);
}
