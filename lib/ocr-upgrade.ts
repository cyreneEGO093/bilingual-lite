// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import { getSettings,saveSettings } from './settings';

const key='ocrDefaultNotice08';
function hasMode(value:unknown){
  return !!value&&typeof value==='object'&&'imageMode' in value&&value.imageMode!==undefined;
}

// The update event is the only entry point. A fresh install, browser update,
// extension reload or later patch release should never open the options tab.
export async function queueOcrNotice(previousVersion?:string){
  if(!previousVersion || !/^0\.[0-7](?:\.|$)/.test(previousVersion))return;
  const saved=await browser.storage.local.get([key,'settings']);
  if(saved[key]||hasMode(saved.settings))return;
  await browser.storage.local.set({[key]:'pending'});
  // When there is no available window, leave the notice for the next Options visit.
  await browser.tabs.create({url:browser.runtime.getURL('/options.html')}).catch(()=>{});
}

export async function showOcrNotice(){
  const dialog=document.querySelector<HTMLDialogElement>('#ocr-update')!;
  async function present(){
    const saved=await browser.storage.local.get([key,'settings']);
    if(saved[key]!=='pending')return;
    if(!hasMode(saved.settings)){
      const local=dialog.querySelector<HTMLButtonElement>('#use-local')!;
      const vision=dialog.querySelector<HTMLButtonElement>('#use-vision')!;
      local.onclick=()=>dialog.close();
      vision.onclick=async()=>{
        local.disabled=vision.disabled=true;
        try{
          await saveSettings({...await getSettings(),imageMode:'vision'});
          const mode=document.querySelector<HTMLSelectElement>('[name=imageMode]')!;
          mode.value='vision';
          mode.dispatchEvent(new Event('change'));
          document.querySelector('#status')!.textContent='已切回视觉模型，原来的图片服务配置已保留。';
          dialog.close();
          mode.focus();
        }catch(e){
          dialog.querySelector('[role=alert]')!.textContent=e instanceof Error?e.message:'切换失败，请重试。';
        }finally{local.disabled=vision.disabled=false;}
      };
      dialog.showModal();
    }
    // Dismissing with Escape also counts. No change to the service credentials.
    await browser.storage.local.set({[key]:'shown'});
  }
  // A manually opened options page may race the upgrade tab.
  if(navigator.locks)await navigator.locks.request(key,present);
  else await present();
}
