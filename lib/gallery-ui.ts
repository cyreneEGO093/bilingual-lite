// SPDX-License-Identifier: GPL-3.0-only
import {browser} from 'wxt/browser';
import {reader,currentImage,discover,type GalleryState,type ImageMode} from './gallery';
import type {GalleryRequest} from './gallery-background';
import type {installImageUI} from './image-ui';
import type {createFloatingControls} from './floating-controls';
import type {ImageTarget} from './image-capture';

export function galleryUI(controls:ReturnType<typeof createFloatingControls>,images:ReturnType<typeof installImageUI>,
  send:<T>(message:GalleryRequest)=>Promise<T>){
  const {root,showStatus}=controls;
  const choice=root.querySelector<HTMLSelectElement>('#image-choice')!;
  const work=root.querySelector<HTMLElement>('.work-row')!;
  const note=root.querySelector<HTMLElement>('.work-note')!;
  const start=root.querySelector<HTMLButtonElement>('#gallery-start')!;
  const threads=root.querySelector<HTMLSelectElement>('#gallery-threads')!;
  let path=location.pathname,route=reader(location.href),state:GalleryState|undefined;
  let version=0,loading:AbortController|undefined,disposed=false,polling=false;
  let applied:HTMLImageElement|undefined;
  let tick:number|undefined;
  const error=(e:unknown)=>showStatus(e instanceof Error?e.message:'无法获取图片翻译设置。');
  function attach(){
    if(!route?.page||!state?.result?.length||!state.media)return;
    const img=currentImage(document,route.page,state.media);
    if(img&&img!==applied&&img.complete&&img.naturalWidth&&img.clientWidth&&img.clientHeight){
      images.present(img,state.result);applied=img;
    }
  }
  function display(next:GalleryState){
    const finished=state?.running&&!next.running;
    state=next;
    choice.disabled=false;choice.value=next.mode;
    choice.toggleAttribute('data-vision',next.mode==='vision');
    work.hidden=!route;
    if(!route)return;
    note.textContent=next.mode==='vision'?'逐页发送图片给视觉服务，可能多次计费':'仅向翻译服务发送识别文字，可能多次计费';
    threads.disabled=!!loading||next.running;
    threads.value=String(next.threads);
    start.toggleAttribute('data-running',next.running||!!loading);
    const progress=next.done+'/'+next.total;
    start.textContent=loading?'取消读取':next.running?'停止 · '+progress:
      next.total&&next.done<next.total?'继续翻译 · '+progress:next.total?'已完成 · '+progress:'翻译整个作品';
    start.disabled=!!next.total&&next.done===next.total;
    start.title=(next.error?next.error+'。':'')+'从第 '+(route.page||1)+' 页开始，随后补齐前页。按用量收费的服务可能产生多次费用。';
    if(finished)showStatus('整作翻译 '+progress+(next.failed?'，失败 '+next.failed+' 页。'+next.error:''));
    attach();
  }
  async function sync(initial=false){
    if(polling&&!initial)return;
    const v=version;
    polling=true;
    try{
      const next=await send<GalleryState>({type:route?'galleryStatus':'imageChoice'});
      if(v===version&&!disposed)display(next);
    }catch(e){if(v===version&&initial)error(e);}
    finally{polling=false;}
  }
  function reset(){
    version++;loading?.abort();loading=undefined;applied=undefined;state=undefined;
    choice.disabled=true;work.hidden=true;
    path=location.pathname;route=reader(location.href);void sync(true);
  }
  choice.addEventListener('change',async event=>{
    if(!state||choice.disabled||!event.isTrusted){choice.value=state?.mode??'local';return;}
    const v=++version,mode=choice.value as ImageMode;
    loading?.abort();loading=undefined;choice.disabled=start.disabled=true;
    images.reset();applied=undefined;
    try{
      const next=await send<GalleryState>({type:'imageSwitch',mode});
      if(version!==v)return;
      display(next);
      showStatus(mode==='vision'?'使用已设置的视觉模型，翻译时将发送图片。':'本机识别图片，文字交给文本服务翻译。');
    }catch(e){error(e);reset();}
  });
  threads.addEventListener('change',()=>{if(state&&!state.running)state.threads=Number(threads.value);});
  start.addEventListener('click',async event=>{
    if(!event.isTrusted||!route||!state)return;
    if(loading){loading.abort();loading=undefined;version++;display(state);return;}
    const v=++version;
    try{
      if(state.running){
        start.disabled=true;
        const next=await send<GalleryState>({type:'galleryStop'});
        if(v===version)display(next);
        return;
      }
      const mode=state.mode,limit=Number(threads.value);
      loading=new AbortController();display(state);
      const catalog=await discover(route,loading.signal);
      if(v!==version||path!==location.pathname)return;
      loading=undefined;choice.disabled=start.disabled=true;
      const next=await send<GalleryState>({type:'galleryStart',mode,threads:limit,catalog});
      if(v!==version)return;
      display(next);showStatus('从第 '+(route.page||1)+' 页开始，共 '+next.total+' 页。点击停止可取消后续请求。');
    }catch(e){if(v===version){loading=undefined;display(state);error(e);}}
  });
  const refresh=()=>{
    if(path!==location.pathname){
      if(route)images.reset();
      reset();
    }else if(state?.running&&!choice.disabled&&!start.disabled)void sync();
    else attach();
  };
  function discard(target:ImageTarget){
    if(!route?.page||!state||target!==applied)return;
    state.result=undefined;applied=undefined;
    const v=++version;
    void send<GalleryState>({type:'galleryDiscard',page:route.page}).then(next=>{if(v===version)display(next);}).catch(error);
  }
  const source=(message:{type:string;id:string;page:number},_sender:unknown,respond:(url:string)=>void)=>{
    if(message.type!=='gallerySource'||!route||message.id!==route.id||!Number.isInteger(message.page)||message.page<1||message.page>5000)return;
    void fetch('/g/'+route.id+'/'+message.page+'/',{credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(15000)})
      .then(async r=>r.ok?currentImage(new DOMParser().parseFromString(await r.text(),'text/html'),message.page)?.src??'':'')
      .then(respond,()=>respond(''));
    return true;
  };
  reset();
  if(location.origin==='https://nhentai.net'){
    tick=window.setInterval(refresh,800);
    browser.runtime.onMessage.addListener(source);
  }
  const pageshow=(e:PageTransitionEvent)=>{if(e.persisted){images.reset();reset();}};
  window.addEventListener('pageshow',pageshow);
  return {discard,reset,destroy(){
    disposed=true;version++;loading?.abort();window.clearInterval(tick);
    browser.runtime.onMessage.removeListener(source);window.removeEventListener('pageshow',pageshow);
  }};
}
