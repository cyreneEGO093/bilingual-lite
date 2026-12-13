// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import { getFloatingSites, readSites, siteHost } from './floating-sites';

export async function mountSiteSettings(container:HTMLElement) {
  container.innerHTML=`<details class="overlay-settings">
    <summary>悬浮窗排除网站 <span id="site-count"></span></summary>
    <p>仅隐藏翻译入口。按完整域名匹配，不包含其他子域名。移除后立即恢复。</p>
    <form id="add-site" class="site-row">
      <input aria-label="排除网站域名或网址" placeholder="example.com 或完整网址" autocomplete="off" required>
      <button type="submit">添加</button>
    </form>
    <p id="site-message" role="status"></p>
    <ul id="site-list"></ul>
  </details>`;
  const form=container.querySelector('form')!;
  const input=form.querySelector('input')!;
  const list=container.querySelector('ul')!;
  const status=container.querySelector('#site-message')!;
  async function update(value:string, excluded:boolean) {
    try {
      const host=siteHost(value);
      const result=await browser.runtime.sendMessage({type:'setFloatingSite',host,excluded});
      if(!result.ok) throw new Error(result.error);
      if(excluded && input.value===value) input.value='';
      status.textContent=excluded ? '已排除 '+host : '已移除 '+host;
      render(await getFloatingSites());
    } catch(e) { status.textContent=e instanceof Error ? e.message : '无法更新网站列表。'; }
  }
  function render(sites:string[]) {
    container.querySelector('#site-count')!.textContent=String(sites.length);
    list.replaceChildren();
    for (const host of sites) {
      const row=document.createElement('li'), name=document.createElement('span'), remove=document.createElement('button');
      row.className='site-row';
      name.textContent=host;
      remove.type='button';
      remove.textContent='移除';
      remove.setAttribute('aria-label','移除 '+host);
      remove.addEventListener('click',()=>void update(host,false));
      row.append(name,remove);
      list.append(row);
    }
  }
  form.addEventListener('submit',event=>{event.preventDefault();void update(input.value,true);});
  browser.storage.onChanged.addListener((changes,area)=>{
    if(area==='local' && changes.floatingSites) render(readSites(changes.floatingSites.newValue));
  });
  render(await getFloatingSites());
}
