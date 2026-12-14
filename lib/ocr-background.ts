// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import { createOcrEngine } from './ocr-engine';
import { groupOcr, type Recognition } from './ocr-group';
import { validateImageData } from './image-api';
import type { ApiReply } from './messages';

const localWorker=createOcrEngine();
let transition:Promise<void>|undefined,idle:ReturnType<typeof setTimeout>|undefined,inFlight=0;

// A newly created offscreen document may still be loading its module.
// Only retry an undelivered local message, never an OCR result or API call.
async function sendToOcrHost(dataUrl:string):Promise<ApiReply<Recognition>>{
  for(let attempt=0;;attempt++){
    try{return await browser.runtime.sendMessage({type:'offscreenOcr',dataUrl});}
    catch(e){
      if(attempt>=4||!(e instanceof Error)||!e.message.includes('Receiving end does not exist'))throw e;
      await new Promise(resolve=>setTimeout(resolve,50*2**attempt));
    }
  }
}

// Chrome MV3 service workers cannot create nested dedicated workers.
async function chromeWorker(dataUrl:string){
  const host=browser.offscreen;
  if(!host?.hasDocument)throw new Error('此浏览器不支持后台 OCR，请更新浏览器。');
  clearTimeout(idle);
  inFlight++;
  try{
    if(transition)await transition;
    if(!await host.hasDocument()){
      transition??=host.createDocument({
        url:'ocr-host.html',reasons:[host.Reason.WORKERS],justification:'在本机识别用户选择的图片并复用 OCR 工作线程。'
      }).finally(()=>{transition=undefined;});
      await transition;
    }
    const reply=await sendToOcrHost(dataUrl);
    if(!reply?.ok)throw new Error(reply?.error||'本地 OCR 未返回结果。');
    return reply.data;
  }finally{
    inFlight--;
    if(inFlight===0)idle=setTimeout(()=>{
      transition=host.closeDocument().catch(()=>{}).finally(()=>{transition=undefined;});
    },24000);
  }
}
export async function recognizeImage(dataUrl:unknown){
  validateImageData(dataUrl);
  return groupOcr(await (import.meta.env.FIREFOX?localWorker(dataUrl):chromeWorker(dataUrl)));
}
