// SPDX-License-Identifier: GPL-3.0-only
// Only the dedicated extension worker can load the packaged runtime and weights.
import * as ort from './ort.mjs';
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths={wasm:new URL('./ort-wasm-simd-threaded.wasm',import.meta.url).href};
let models;

async function bytes(file){
  const response=await fetch(new URL(file,import.meta.url));
  if(!response.ok)throw new Error('本地 OCR 组件缺失，请重新安装扩展。');
  return new Uint8Array(await response.arrayBuffer());
}
async function loadModels(){
  const options={executionProviders:['wasm']};
  const detector=await ort.InferenceSession.create(await bytes('PP-OCRv6_det_small.onnx'),options);
  const data=await bytes('PP-OCRv6_rec_small.onnx');
  // Exact offset of the ONNX "character" metadata value in the hash-pinned recognizer.
  const dictionary=['',...new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(21159437)).split('\n'),' '];
  if(dictionary.length!==18710)throw new Error('本地 OCR 字典与模型不匹配。');
  const reader=await ort.InferenceSession.create(data,options);
  return {detector,reader,dictionary};
}
function canvas(w,h){
  return new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
}
async function infer(session,ctx){
  const {width:w,height:h}=ctx.canvas,n=w*h;
  const rgba=ctx.getImageData(0,0,w,h).data;
  const chw=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    chw[i]=rgba[4*i+2]/127.5-1;
    chw[n+i]=rgba[4*i+1]/127.5-1;
    chw[2*n+i]=rgba[4*i]/127.5-1;
  }
  const tensor=new ort.Tensor('float32',chw,[1,3,h,w]);
  try{
    const output=await session.run({[session.inputNames[0]]:tensor});
    return output[session.outputNames[0]];
  }finally{tensor.dispose();}
}
// Connected components of the probability map, expanded to include glyph edges.
function rectangles(output,width,height){
  const [,,h,w]=output.dims,prob=output.data;
  const seen=new Uint8Array(w*h),queue=new Int32Array(w*h),boxes=[];
  function visit(i,n){
    if(!seen[i]&&prob[i]>=.3){seen[i]=1;queue[n++]=i;}
    return n;
  }
  for(let start=0;start<w*h;start++){
    if(seen[start]||prob[start]<.3)continue;
    let left=w,top=h,right=0,bottom=0,total=0,length=visit(start,0);
    for(let j=0;j<length;j++){
      const i=queue[j], x=i%w, y=Math.floor(i/w);
      left=Math.min(x,left);right=Math.max(x,right);
      top=Math.min(y,top);bottom=Math.max(y,bottom);
      total+=prob[i];
      if(x>0)length=visit(i-1,length);
      if(x+1<w)length=visit(i+1,length);
      if(y>0)length=visit(i-w,length);
      if(y+1<h)length=visit(i+w,length);
    }
    const dx=right-left,dy=bottom-top;
    if(Math.min(dx,dy)<2||total/length<.6)continue;
    const pad=dx*dy*.75/(dx+dy);
    const rect=[Math.max(0,left-pad)*width/w,Math.max(0,top-pad)*height/h,
      Math.min(w,right+pad+1)*width/w,Math.min(h,bottom+pad+1)*height/h].map(Math.round);
    if(rect[2]>rect[0]&&rect[3]>rect[1])boxes.push(rect);
    if(boxes.length>120)throw new Error('文字行过多，请分次框选。');
  }
  return boxes;
}
function lineImage(image,[x,y,x2,y2]){
  const w=x2-x,h=y2-y,vertical=h>=w*1.5;
  const width=Math.min(1536,Math.ceil(48*(vertical?h/w:w/h)));
  const ctx=canvas(Math.max(128,32*Math.ceil(width/32)),48);
  ctx.fillStyle='#808080';ctx.fillRect(0,0,ctx.canvas.width,48);
  if(vertical){ctx.translate(0,48);ctx.rotate(-Math.PI/2);}
  ctx.drawImage(image,x,y,w,h,0,0,vertical?48:width,vertical?width:48);
  return ctx;
}
function decode(output,dictionary){
  const [,steps,classes]=output.dims,data=output.data;
  if(classes!==dictionary.length)throw new Error('本地 OCR 字典与模型不匹配。');
  let last=0,text='';
  for(let t=0;t<steps;t++){
    const base=t*classes;
    let best=0;
    for(let j=1;j<classes;j++)if(data[base+j]>data[base+best])best=j;
    if(best&&best!==last)text+=dictionary[best];
    last=best;
  }
  return text.trim();
}
async function recognize(image){
  const {width,height}=image;
  if(!width||!height||Math.max(width,height)>1280)throw new Error('图片尺寸无效，请重新框选。');
  models??=await loadModels();
  const {detector,reader,dictionary}=models;
  const factor=Math.min(1,960/Math.max(width,height));
  const align=n=>Math.max(32,Math.round(n*factor/32)*32);
  const ctx=canvas(align(width),align(height));
  ctx.drawImage(image,0,0,ctx.canvas.width,ctx.canvas.height);
  const map=await infer(detector,ctx);
  let boxes;
  try{boxes=rectangles(map,width,height);}finally{map.dispose();}
  const lines=[];
  for(const rect of boxes){
    const output=await infer(reader,lineImage(image,rect));
    try{
      const text=decode(output,dictionary);
      if(text)lines.push({text,rect});
    }finally{output.dispose();}
  }
  return {width,height,lines};
}
self.onmessage=async({data})=>{
  try{
    const payload=data.slice(data.indexOf(',')+1);
    const binary=atob(payload);
    const blob=new Blob([Uint8Array.from(binary,c=>c.charCodeAt(0))],{type:data.slice(5,data.indexOf(';'))});
    const image=await createImageBitmap(blob);
    try{postMessage({ok:true,data:await recognize(image)});}finally{image.close();}
  }catch(e){
    const error=/^(文字行过多|图片尺寸无效|本地 OCR)/.test(e?.message)?e.message:'本地 OCR 运行失败，请缩小选区或检查浏览器的 WebAssembly 支持。';
    postMessage({ok:false,error});
  }
};
