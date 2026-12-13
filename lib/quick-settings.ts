// SPDX-License-Identifier: GPL-3.0-only
import { getTextScope, saveTextScope } from './text-scope';

export function mountCommon(app:HTMLElement) {
  app.querySelector('.brand')!.innerHTML='<img class="brand-icon" src="icons/96.png" width="44" height="44" alt="">';
  app.querySelector('.scope')!.innerHTML=`<label>网页翻译范围<select id="text-scope" disabled>
    <option value="viewport">滚动翻译 · 仅可见段落</option>
    <option value="page">整页翻译 · 已加载的正文</option>
  </select></label>`;
}

export async function bindScope(app:HTMLElement,report:(msg:unknown)=>void) {
  const select=app.querySelector<HTMLSelectElement>('#text-scope')!;
  try { select.value=await getTextScope(); } catch(e) { report(e); }
  select.disabled=false;
  select.addEventListener('change',async()=>{
    try {
      await saveTextScope(select.value);
      report('范围已自动保存，已开启的网页立即生效。');
    } catch(e) { report(e); }
  });
}
