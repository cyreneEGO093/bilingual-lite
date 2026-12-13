// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import type { ModelInfo } from './api';
import type { ApiReply } from './messages';
import { validateEndpoint, type Endpoint } from './settings';

type Kind='text'|'image';
export function bindModels(form:HTMLFormElement,endpoint:(kind:Kind)=>Endpoint,shared:()=>boolean) {
  function picker(kind:Kind) {
    const select=form.querySelector<HTMLSelectElement>('#'+kind+'-models')!;
    const input=form.querySelector<HTMLInputElement>(kind==='text'?'[name=textModel]':'[name=visionModel]')!;
    const button=form.querySelector<HTMLButtonElement>(kind==='text'?'#models':'#image-query')!;
    const message=form.querySelector('#'+kind+'-message')!;
    select.addEventListener('change',()=>{
      if(!select.value) return;
      input.value=select.value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
    });
    input.addEventListener('input',()=>{
      select.value=input.value;
      if(select.selectedIndex<0) select.selectedIndex=0;
    });
    function clear(){
      select.hidden=true;
      select.replaceChildren();
      message.textContent='';
      button.disabled=false;
    }
    function populate(models:ModelInfo[]) {
      const unique=new Map(models.filter(m=>!m.mandatoryReasoning).map(m=>[m.id,m]));
      const list=[...unique.values()];
      if(kind==='image') list.sort((a,b)=>Number(b.vision)-Number(a.vision));
      select.replaceChildren(new Option('从 '+list.length+' 个模型中选择…',''));
      for(const m of list){
        const details=[m.id];
        if(m.vision) details.push('视觉');
        if(m.context) details.push(m.context.toLocaleString()+' 上下文');
        if(m.pricing?.prompt && Number.isFinite(Number(m.pricing.prompt))) details.push('$'+Number(m.pricing.prompt)*1e6+'/M 输入');
        select.add(new Option(details.join(' · '),m.id,false,m.id===input.value));
      }
      select.hidden=!list.length;
      message.textContent=list.length?'连接成功，可点选或手动输入。':'没有可选模型，请手动输入。';
    }
    return {button,message,populate,clear};
  }
  const fields={text:picker('text'), image:picker('image')};
  const version={text:0,image:0};
  function invalidate(kind:Kind){
    version[kind]++;
    fields[kind].clear();
    if(kind==='text' && shared()) invalidate('image');
  }
  for(const kind of ['text','image'] as const){
    const {button,message}=fields[kind];
    button.addEventListener('click',async()=>{
      const source=shared()?'text':kind;
      invalidate(source);
      const revision=version[source];
      const imageRevision=version.image;
      fields[source].button.disabled=button.disabled=true;
      if(shared()) fields.image.button.disabled=true;
      message.textContent='正在获取模型…';
      try {
        const result:ApiReply<ModelInfo[]>=await browser.runtime.sendMessage({type:'models',endpoint:validateEndpoint(endpoint(source))});
        if(revision!==version[source]) return;
        if(!result.ok) throw new Error(result.error);
        fields[source].populate(result.data);
        if(source==='text' && shared() && imageRevision===version.image) fields.image.populate(result.data);
      } catch(e) {
        if(revision===version[source] && (kind==='text'||imageRevision===version.image)) message.textContent=(e instanceof Error?e.message:'获取失败。')+' 仍可手动输入模型 ID。';
      } finally {
        if(revision===version[source]) fields[source].button.disabled=false;
        if(imageRevision===version.image && shared()) fields.image.button.disabled=false;
      }
    });
  }
  return invalidate;
}
