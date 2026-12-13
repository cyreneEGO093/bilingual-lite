// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import { mountCommon, bindScope } from './quick-settings';
import './ui.css';

export async function mountPopup() {
  const app=document.querySelector<HTMLElement>('#app')!;
  app.innerHTML=`<header><div class="brand"></div><div><h1>双语轻译</h1><p id="site">当前网页</p></div>
    <div id="full-settings"><a href="options.html" target="_blank" rel="noopener">完整设置 ↗</a></div></header>
    <button id="toggle" class="primary" type="button" disabled>切换网页翻译</button>
    <div class="scope"></div>
    <div class="popup-actions">
      <button id="pick-image" type="button" disabled>点选图片</button>
      <button id="show-controls" type="button" disabled>显示悬浮窗</button>
    </div>
    <p id="status" role="status">首次使用请到完整设置配置 API 和模型。</p>
    <p class="tip">开启翻译后，内容将发送至对应服务，可能计费。</p>`;
  mountCommon(app);
  window.scrollTo(0,0);
  const report=(msg:unknown)=>{app.querySelector('#status')!.textContent=msg instanceof Error?msg.message:String(msg);};
  const scope=bindScope(app,report);
  const toggle=app.querySelector<HTMLButtonElement>('#toggle')!;
  const controls=app.querySelector<HTMLButtonElement>('#show-controls')!;
  const pick=app.querySelector<HTMLButtonElement>('#pick-image')!;
  try {
    const [tab]=await browser.tabs.query({active:true,currentWindow:true});
    if(tab?.id===undefined) throw new Error();
    const id=tab.id;
    if(tab.url && /^https?:/.test(tab.url)) app.querySelector('#site')!.textContent=new URL(tab.url).hostname;
    const state=await browser.tabs.sendMessage(id,{type:'getPageState'});
    if(!state) throw new Error();
    toggle.textContent=state.enabled?'关闭网页翻译':'开启网页翻译';
    controls.textContent=state.hidden?(state.excluded?'仅本页显示悬浮窗':'显示悬浮窗'):'暂时隐藏悬浮窗';
    if(state.excluded) report('此网站已排除，可在完整设置中移除。');
    const bind=(button:HTMLButtonElement,type:string)=>{
      button.disabled=false;
      button.addEventListener('click',async()=>{
        button.disabled=true;
        try { await browser.tabs.sendMessage(id,{type});window.close(); }
        catch { report('操作失败，请刷新网页后重试。');button.disabled=false; }
      });
    };
    bind(toggle,'toggle');
    bind(pick,'pickImage');
    bind(controls,state.hidden?'showControls':'hideControls');
  } catch { report('请打开普通网页，或刷新页面后重试。'); }
  await scope;
}
