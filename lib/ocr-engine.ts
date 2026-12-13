// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import type { ApiReply } from './messages';
import type { Recognition } from './ocr-group';

// Firefox event page or Chrome offscreen document. Serialize jobs across tabs,
// recycle the same WASM heap, and release it after a short idle period.
export function createOcrEngine(){
  let worker:Worker|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  let tail=Promise.resolve(),pending=0;
  function release(){
    clearTimeout(timer);
    // Terminating the worker also releases both model sessions and WASM memory.
    worker?.terminate();
    worker=undefined;
  }
  async function infer(dataUrl:string):Promise<Recognition>{
    clearTimeout(timer);
    try{
      const instance=worker??=new Worker(browser.runtime.getURL('/ocr/worker.mjs'),{type:'module'});
      return await new Promise<Recognition>((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('本地 OCR 超时，请框选较小区域。')),90000);
        instance.onerror=instance.onmessageerror=()=>{
          clearTimeout(timeout);
          reject(new Error('无法启动本地 OCR，请检查浏览器的 WebAssembly 支持。'));
        };
        instance.onmessage=({data}:MessageEvent<ApiReply<Recognition>>)=>{
          clearTimeout(timeout);
          if(data.ok)resolve(data.data);else reject(new Error(data.error));
        };
        instance.postMessage(dataUrl);
      });
    }catch(error){release();throw error;}
    finally{
      if(worker){
        worker.onmessage=worker.onerror=worker.onmessageerror=null;
        timer=setTimeout(release,20000);
      }
    }
  }
  return (dataUrl:string)=>{
    if(pending>=4)throw new Error('本地 OCR 正忙，请稍后重试。');
    pending++;
    const job=tail.then(()=>infer(dataUrl));
    tail=job.then(()=>{},()=>{}).finally(()=>{pending--;});
    return job;
  };
}
