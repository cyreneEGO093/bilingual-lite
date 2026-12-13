// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import {createOcrEngine} from '../../lib/ocr-engine';

const recognize=createOcrEngine();
browser.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(msg?.type!=='offscreenOcr'||sender.id!==browser.runtime.id||sender.tab)return;
  if(sender.url&&!sender.url.startsWith(browser.runtime.getURL('/')))return;
  Promise.resolve().then(()=>recognize(msg.dataUrl))
    .then(data=>respond({ok:true,data}),e=>respond({ok:false,error:e instanceof Error?e.message:'本地 OCR 失败。'}));
  return true;
});
