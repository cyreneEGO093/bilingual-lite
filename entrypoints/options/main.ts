// SPDX-License-Identifier: GPL-3.0-only
import { mountSettings } from '../../lib/settings-ui';
import { showOcrNotice } from '../../lib/ocr-upgrade';
void mountSettings().then(()=>showOcrNotice()).catch(error=>{
  const status=document.querySelector('#status');
  if(status)status.textContent=error instanceof Error?error.message:'无法加载设置。';
});
