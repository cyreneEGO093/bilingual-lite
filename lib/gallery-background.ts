// SPDX-License-Identifier: GPL-3.0-only
import {browser} from 'wxt/browser';
import {reader,validCatalog,imageUrl,pageImage,type Catalog,type ImageMode,type GalleryState} from './gallery';
import {GalleryJob,threads} from './gallery-job';
import {getSettings} from './settings';
import {getTranslationProfile} from './profile-preferences';
import {getCustomPrompts} from './prompt-preferences';
import {prepareOriginalImage} from './image-download';
import {recognizeImage} from './ocr-background';
import {translateBlocks} from './ocr-translation';
import {translateText} from './text-api';
import {translateImage,type Bubble} from './image-api';

type RecordState={scope:string;mode:ImageMode;catalog?:Catalog;results?:Record<number,Bubble[]>;error?:string;failed?:number};
const key=(tab:number)=>'blReader.'+tab;
const jobs=new Map<number,GalleryJob>();
const scopes=new Map<number,string>();
function scope(url:string){
  const gallery=reader(url);
  return gallery?'gallery:'+gallery.id:new URL(url).origin;
}
async function stored(tab:number,url:string):Promise<RecordState|undefined>{
  const name=key(tab);
  const data=(await browser.storage.session.get(name))[name] as RecordState|undefined;
  return data?.scope===scope(url)?data:undefined;
}
function clear(tab:number){
  jobs.get(tab)?.stop();jobs.delete(tab);scopes.delete(tab);
  return browser.storage.session.remove(key(tab));
}
export function installGalleryEvents(){
  browser.tabs.onRemoved.addListener(tab=>{void clear(tab);});
  browser.tabs.onUpdated.addListener((tab,change,info)=>{
    if(!change.url&&!change.status&&!change.discarded)return;
    const url=change.url||info.url;
    if(change.discarded||(!url&&change.status==='complete')){void clear(tab);return;}
    if(!url)return;
    const bound=scopes.get(tab);
    if(bound&&bound!==scope(url)){void clear(tab);return;}
    const job=jobs.get(tab);
    if(job&&change.url)job.prioritize(reader(url)?.page??0);
    if(!bound&&(change.url||change.status==='complete'))void browser.storage.session.get(key(tab)).then(data=>{
      const old=data[key(tab)] as RecordState|undefined;
      if(!scopes.has(tab)&&old&&old.scope!==scope(url))void clear(tab);
    });
  });
}
export async function resetGallery(){
  for(const job of jobs.values())job.stop();
  jobs.clear();scopes.clear();
  const keys=Object.keys(await browser.storage.session.get(null)).filter(k=>k.startsWith('blReader.'));
  if(keys.length)await browser.storage.session.remove(keys);
}
export async function imageMode(tab:number,url:string,fallback:ImageMode){
  return (await stored(tab,url))?.mode??fallback;
}
export type GalleryRequest={type:'imageChoice'|'galleryStatus'|'galleryStop'}|
  {type:'imageSwitch';mode:ImageMode}|{type:'galleryStart';catalog:Catalog;threads:number;mode:ImageMode}|
  {type:'galleryDiscard';page:number};

async function checkReader(tab:number,id:string){
  const current=await browser.tabs.get(tab);
  if(!current.url||current.discarded||reader(current.url)?.id!==id)throw Error('已离开作品。');
}
async function download(tab:number,id:string,c:Catalog,page:number,signal:AbortSignal){
  if(c.types[page-1]!=='?'){
    try{return await prepareOriginalImage(imageUrl(c,page),signal);}
    catch{signal.throwIfAborted();}
  }
  // Thumbnail formats may differ from the original. Ask the same reader
  // for the actual source; never try arbitrary hosts or file extensions.
  await checkReader(tab,id);
  signal.throwIfAborted();
  const src=await browser.tabs.sendMessage(tab,{type:'gallerySource',id,page},{frameId:0});
  const info=typeof src==='string'&&pageImage(src);
  if(!info||info.thumb||info.media!==c.media||info.page!==page)throw Error('无法读取原图，请检查网站验证状态。');
  return prepareOriginalImage(src,signal);
}
async function persist(tab:number,job:GalleryJob){
  if(jobs.get(tab)!==job)return;
  const {failed,error}=job.status(0);
  await browser.storage.session.set({[key(tab)]:{scope:'gallery:'+job.id,mode:job.mode,catalog:job.catalog,results:job.results,failed,error}});
}
export async function galleryRequest(tab:number,url:string,message:GalleryRequest):Promise<GalleryState>{
  const route=reader(url);
  const settings=await getSettings();
  let old=await stored(tab,url);
  let mode=old?.mode??settings.imageMode??'local';
  const limit=threads((await browser.storage.local.get('galleryThreads')).galleryThreads??2);
  const name=key(tab);
  if(message.type==='imageSwitch'){
    if(message.mode!=='local'&&message.mode!=='vision')throw Error('无效的图片翻译方式。');
    await clear(tab);
    mode=message.mode;
    old={scope:scope(url),mode};scopes.set(tab,old.scope);
    await browser.storage.session.set({[name]:old});
  }
  const idle={mode,threads:limit,running:false,total:0,done:0,failed:0,error:''};
  if(!route)return idle;
  const {id,page}=route;
  let job=jobs.get(tab);
  if(job&&job.id!==id){await clear(tab);job=undefined;}
  if(message.type==='galleryStart'){
    const catalog=message.catalog;
    if(!validCatalog(catalog)||mode!==message.mode||page>catalog.types.length)throw Error('作品信息或翻译方式已改变，请重试。');
    const count=threads(message.threads);
    const [profile,prompts]=await Promise.all([getTranslationProfile(),getCustomPrompts()]);
    await checkReader(tab,id);
    if(jobs.get(tab)?.running)throw Error('整作翻译已在进行。');
    const results=job?.catalog.media===catalog.media?job.results:old?.catalog?.media===catalog.media?old.results:{};
    const active=new GalleryJob(id,catalog,mode,count,results);
    jobs.set(tab,active);scopes.set(tab,scope(url));
    void browser.storage.local.set({galleryThreads:count});
    void active.run(page||1,async(n,signal)=>{
      await checkReader(tab,id);
      const data=await download(tab,id,catalog,n,signal);
      await checkReader(tab,id);
      signal.throwIfAborted();
      if(mode==='vision')return translateImage(settings,data,profile,prompts,signal);
      const blocks=await recognizeImage(data);
      return translateBlocks(blocks,items=>translateText(settings,items,profile,prompts,signal),()=>!signal.aborted);
    }).finally(()=>persist(tab,active)).catch(()=>{/* Keep memory results if session quota is exhausted. */});
    return active.status(page);
  }
  if(message.type==='galleryStop')job?.stop();
  if(message.type==='galleryDiscard'&&message.page===page){
    if(job){delete job.results[page];await persist(tab,job);}
    else if(old?.results){delete old.results[page];await browser.storage.session.set({[name]:old});}
  }
  if(job)return job.status(page);
  if(old?.catalog&&old.results)return {...idle,total:old.catalog.types.length,done:Object.keys(old.results).length,
    failed:old.failed??0,error:old.error??'',media:old.catalog.media,result:old.results[page]};
  return idle;
}
