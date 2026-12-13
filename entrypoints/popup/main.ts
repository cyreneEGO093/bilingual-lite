// SPDX-License-Identifier: GPL-3.0-only
import { mountPopup } from '../../lib/popup-ui';
void mountPopup().catch(() => {
  const app=document.querySelector('#app');
  if(app){app.replaceChildren();const message=document.createElement('p');message.textContent='快捷面板初始化失败，请打开完整设置页重试。';const link=document.createElement('a');link.href='options.html';link.target='_blank';link.rel='noopener';link.textContent='打开完整设置页';app.append(message,link);}
});
