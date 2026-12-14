// SPDX-License-Identifier: GPL-3.0-only
export type ImageMode='local'|'vision';
export interface Reader {id:string; page:number} // zero is the index, never an image
export interface Catalog {media:string;host:string;types:string}
export interface GalleryState {
  mode:ImageMode;threads:number;running:boolean;total:number;done:number;failed:number;error:string;
  media?:string;result?:import('./image-api').Bubble[];
}
const formats:Record<string,string>={j:'jpg',p:'png',w:'webp',g:'gif',a:'avif'};
export function reader(url:string):Reader|undefined{
  let u:URL;
  try{u=new URL(url);}catch{return;}
  if(u.origin!=='https://nhentai.net'||u.username||u.password)return;
  const m=u.pathname.match(/^\/g\/([1-9]\d{0,11})(?:\/([1-9]\d{0,4}))?\/?$/);
  if(m)return {id:m[1]!,page:Number(m[2]??0)};
}
export function validCatalog(c:Catalog):boolean{
  return !!c&&typeof c.host==='string'&&/^i\d*\.nhentai\.net$/.test(c.host)&&
    typeof c.media==='string'&&/^[1-9]\d{0,11}$/.test(c.media)&&
    typeof c.types==='string'&&/^[jpwga?]{1,5000}$/.test(c.types);
}
export function imageUrl(c:Catalog,page:number){
  const format=formats[c.types[page-1]!];
  if(!validCatalog(c)||!Number.isInteger(page)||!format)throw Error('缺少该页的图片地址。');
  return 'https://'+c.host+'/galleries/'+c.media+'/'+page+'.'+format;
}
export function pageImage(src:string){
  const m=src.match(/^https:\/\/([it]\d*\.nhentai\.net)\/galleries\/([1-9]\d{0,11})\/([1-9]\d{0,4})(t?)\.(jpg|webp|png|gif|avif)(?:[?#].*)?$/);
  if(!m)return;
  return {host:m[1]!.replace(/^t/,'i'),media:m[2]!,page:Number(m[3]),thumb:!!m[4]||m[1]![0]==='t',type:m[5]![0]!};
}
export function currentImage(doc:Document,page:number,media?:string){
  return Array.from(doc.querySelectorAll<HTMLImageElement>('#image-container img, #page-container img, img[src*="/galleries/"]')).find(img=>{
    const info=pageImage(img.currentSrc||img.src);
    return info&&!info.thumb&&info.page===page&&(!media||info.media===media);
  });
}
// Read inert JSON, never execute site scripts or import remote code.
function metadata(doc:Document,id:string){
  for(const script of doc.querySelectorAll<HTMLScriptElement>('script:not([src])')){
    const raw=script.textContent??'';
    if(raw.length>2000000)continue;
    try{
      const encoded=raw.match(/(?:_gallery|N\.gallery)\s*=\s*(?:new\s+N\.gallery\(\s*)?JSON\.parse\(\s*("(?:[^"\\]|\\.)*")\s*\)/)?.[1];
      const quoted=raw.match(/_gallery\s*=\s*JSON\.parse\(\s*'((?:[^'\\]|\\.)*)'\s*\)/)?.[1];
      const literal=raw.match(/(?:_gallery|N\.gallery)\s*=\s*(\{[^\n]*\})\s*;?\s*$/m)?.[1];
      const data=JSON.parse(encoded?JSON.parse(encoded):quoted?JSON.parse('"'+quoted.replace(/\\'/g,"'").replace(/"/g,'\\"')+'"'):literal??(script.type==='application/json'?raw:'null'));
      if(String(data?.id)!==id||!Array.isArray(data?.images?.pages))continue;
      const types=data.images.pages.map((p:{t:string})=>Object.hasOwn(formats,p.t)?p.t:'?').join('');
      if(types.length&&types.length===Number(data.num_pages??types.length))return {media:String(data.media_id),types};
    }catch{/* Unsupported markup. Try page links below. */}
  }
}
export function catalog(doc:Document,route:Reader):Catalog|undefined{
  const data=metadata(doc,route.id);
  const img=currentImage(doc,route.page);
  const active=img&&pageImage(img.currentSrc||img.src);
  const thumbs=Array.from(doc.querySelectorAll<HTMLAnchorElement>('a[href*="/g/"]')).flatMap(a=>{
    const href=a.getAttribute('href')!;
    const link=reader(href.startsWith('/')?'https://nhentai.net'+href:href);
    if(!link?.page||link.id!==route.id)return [];
    const node=a.querySelector('img');
    const pic=pageImage(node?.getAttribute('data-src')||node?.getAttribute('src')||'');
    return pic?.page===link.page?[pic]:[];
  });
  const sample=active??thumbs[0];
  if(!sample&&!data)return;
  const media=data?.media??sample!.media;
  if(active&&active.media!==media)return;
  const count=Number(doc.querySelector('.num-pages')?.textContent?.trim())||Math.max(0,...thumbs.map(t=>t.page));
  if(!data&&(!Number.isInteger(count)||count<Math.max(1,route.page)||count>5000))return;
  const types=(data?.types??'?'.repeat(count)).split('');
  for(const t of thumbs)if(t.media===media&&t.page<=types.length&&types[t.page-1]==='?')types[t.page-1]=t.type;
  if(route.page>types.length)return;
  if(active)types[active.page-1]=active.type;
  const c={media,host:sample?.host??'i.nhentai.net',types:types.join('')};
  if(validCatalog(c)&&route.page<=types.length)return c;
}
export async function discover(route:Reader,signal:AbortSignal){
  const here=catalog(document,route);
  if(here&&!here.types.includes('?'))return here;
  if(route.page){
    const response=await fetch('/g/'+route.id+'/',{
      signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),credentials:'same-origin',redirect:'error'
    }).catch(()=>undefined);
    signal.throwIfAborted();
    if(response?.ok){
      const doc=new DOMParser().parseFromString(await response.text(),'text/html');
      const found=catalog(doc,{...route,page:0});
      if(found&&(!here||here.media===found.media)&&found.types.length>=route.page){
        if(here)found.host=here.host;
        return found;
      }
    }
  }
  if(here)return here;
  throw Error('无法读取作品页数，请先在浏览器完成网站验证，再从作品目录重试。');
}
