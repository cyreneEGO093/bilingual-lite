// SPDX-License-Identifier: GPL-3.0-only
import { getSettings, saveSettings, type Endpoint } from './settings';
import { mountOverlaySettings } from './overlay-settings-ui';
import { mountProfileSettings } from './profile-settings-ui';
import { mountFloatingSettings } from './floating-preferences';
import { mountPromptSettings } from './prompt-settings-ui';
import { mountSiteSettings } from './site-settings-ui';
import { mountCommon, bindScope } from './quick-settings';
import { bindModels } from './model-picker';
import { MIN_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS, outputTokenLimit } from './output-budget';
import './ui.css';

export async function mountSettings() {
  const app=document.querySelector<HTMLElement>('#app')!;
  app.innerHTML=`<header><div class="brand"></div><div><h1>双语轻译</h1><p>翻译设置</p></div></header>
    <form id="services" inert>
      <h2>翻译服务</h2>
      <p>填写 OpenAI 兼容接口地址。获取模型只查询列表，不会保存设置或发送网页内容。</p>
      <div class="grid">
        <section><h3>文本翻译</h3>
          <p>网页段落与选中文字</p>
          <label>API 地址<input name="baseUrl" type="url" placeholder="https://example.com/v1" required autocomplete="off" spellcheck="false"></label>
          <label>API Key<input name="apiKey" type="password" autocomplete="off" maxlength="500" placeholder="仅保存在本机"></label>
          <div class="model-picker">
            <label>文本模型<input name="textModel" placeholder="手动输入模型 ID" maxlength="200" required autocomplete="off" spellcheck="false"></label>
            <button id="models" type="button">获取文本模型</button>
            <select aria-label="选择文本模型" id="text-models" hidden></select>
            <p id="text-message" role="status"></p>
          </div>
        </section>
        <section><h3>图片翻译</h3>
          <label>翻译方式<select name="imageMode" aria-describedby="image-mode-help">
            <option value="vision">视觉模型 · 发送图片</option>
            <option value="local">本地 OCR + 文本翻译</option>
          </select></label>
          <div id="image-mode-help" hidden>
            <strong>PP-OCRv6 Small · 已内置</strong>
            <p>在本机识别整图或框选区域，用文本模型翻译。原图和坐标不发给翻译服务。</p>
            <p>识别出的文字、文本提示词、作品背景和相关术语会发往文本服务，可能计费。识别失败不会自动上传图片。</p>
            <p>首次识别需加载模型。视觉服务设置会保留，切回后可继续使用。</p>
          </div>
          <fieldset id="vision-settings">
          <label class="check"><input type="checkbox" id="share-endpoint" checked>共用文本的 API 地址和 Key</label>
          <div id="image-service" hidden>
            <label>API 地址<input name="imageBaseUrl" type="url" placeholder="https://example.com/v1" required autocomplete="off" spellcheck="false"></label>
            <label>API Key<input name="imageApiKey" type="password" autocomplete="off" maxlength="500" placeholder="独立密钥，不会使用文本 Key"></label>
          </div>
          <p id="share-hint">共用服务时，获取一次列表即可分别选用两个模型。</p>
          <div class="model-picker">
            <label>图片模型<input name="visionModel" placeholder="手动输入模型 ID" maxlength="200" required autocomplete="off" spellcheck="false"></label>
            <button id="image-query" type="button">获取图片模型</button>
            <select aria-label="选择图片模型" id="image-models" hidden></select>
            <p id="image-message" role="status"></p>
          </div>
          <p>整图和框选需要支持图片输入的模型。部分服务不标注视觉能力。</p>
          </fieldset>
        </section>
      </div>
      <div class="grid basic">
        <label>目标语言<select name="targetLang"><option>简体中文</option><option>繁體中文</option><option>English</option><option>日本語</option><option>한국어</option><option>Français</option><option>Deutsch</option><option>Español</option></select></label>
        <label>输出 Token 上限<input name="maxOutputTokens" type="number" step="1" required aria-describedby="token-help"></label>
      </div>
      <p id="token-help">每次请求默认 1500，适用于文本和图片。提高上限可能增加费用和等待时间。</p>
      <div class="actions"><button class="primary" type="submit">保存设置</button><span>保存后需重新开启翻译</span></div>
    </form>
    <p id="status" role="status" aria-live="polite"></p>
    <h2>阅读与悬浮窗</h2>
    <div class="scope"></div>
    <p>范围自动保存。整页模式会分批处理已加载的正文，可能增加用量。</p>
    <div id="site-settings"></div>
    <div id="floating-settings"></div>
    <div id="overlay-settings"></div>
    <h2>翻译偏好</h2>
    <div id="profile-settings"></div>
    <div id="prompt-settings"></div>
    <footer>待译内容、提示词、作品背景和术语会发往相应服务，密钥仅用于该服务认证。设置保存在本机，不同步。每次调用可能计费。<br><a href="legal/privacy.html" target="_blank" rel="noopener">隐私说明</a> · <a href="legal/LICENSE.txt" target="_blank" rel="noopener">GPL-3.0 · 无担保</a> · <a href="legal/THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener">第三方许可</a><br>© 2026 Bilingual Lite contributors · 可依 GPL-3.0 修改与再分发。</footer>`;
  mountCommon(app);
  const budget=app.querySelector<HTMLInputElement>('[name=maxOutputTokens]')!;
  budget.min=String(MIN_OUTPUT_TOKENS);
  budget.max=String(MAX_OUTPUT_TOKENS);
  const form=app.querySelector<HTMLFormElement>('#services')!;
  const status=app.querySelector<HTMLElement>('#status')!;
  const report=(e:unknown)=>{status.textContent=e instanceof Error ? e.message : String(e);};
  const section=(id:string)=>app.querySelector<HTMLElement>('#'+id)!;
  const sections=Promise.allSettled([
    bindScope(app,report),
    mountSiteSettings(section('site-settings')),
    mountOverlaySettings(section('overlay-settings'),report),
    mountProfileSettings(section('profile-settings'),report),
    mountFloatingSettings(section('floating-settings'),report),
    mountPromptSettings(section('prompt-settings'),report)
  ]);
  const share=form.querySelector<HTMLInputElement>('#share-endpoint')!;
  const imageMode=form.querySelector<HTMLSelectElement>('[name=imageMode]')!;
  const vision=form.querySelector<HTMLFieldSetElement>('#vision-settings')!;
  function syncMode(){
    const local=imageMode.value==='local';
    vision.hidden=vision.disabled=local;
    section('image-mode-help').hidden=!local;
  }
  imageMode.addEventListener('change',syncMode);
  const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement|HTMLSelectElement;
  const endpoint=(kind:'text'|'image'):Endpoint=>kind==='image'
    ? {baseUrl:field('imageBaseUrl').value,apiKey:field('imageApiKey').value}
    : {baseUrl:field('baseUrl').value,apiKey:field('apiKey').value};
  const invalidate=bindModels(form,endpoint,()=>share.checked);
  function syncSharing() {
    section('image-service').hidden=share.checked;
    section('share-hint').hidden=!share.checked;
    field('imageBaseUrl').disabled=field('imageApiKey').disabled=share.checked;
    invalidate('image');
  }
  share.addEventListener('change',syncSharing);
  for(const [kind,url,key] of [['text','baseUrl','apiKey'],['image','imageBaseUrl','imageApiKey']] as const) {
    const address=field(url), secret=field(key);
    const origin=()=>{
      try { return new URL(address.value).origin; } catch { return ''; }
    };
    let keyOrigin='';
    address.addEventListener('focus',()=>{keyOrigin=origin();});
    address.addEventListener('input',()=>invalidate(kind));
    address.addEventListener('change',()=>{
      // Don't forward an existing credential when the user switches providers.
      if(secret.value && keyOrigin && origin()!==keyOrigin) {
        secret.value='';
        invalidate(kind);
        section(kind+'-message').textContent='服务地址已更换，请填写对应的 API Key。';
      }
    });
    secret.addEventListener('input',()=>invalidate(kind));
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    try {
      const local=imageMode.value==='local';
      const previous=local?await getSettings():undefined;
      await saveSettings({
        ...endpoint('text'), imageMode:local?'local':'vision',
        imageEndpoint:previous?previous.imageEndpoint:share.checked?undefined:endpoint('image'),
        targetLang:field('targetLang').value, textModel:field('textModel').value, visionModel:previous?.visionModel??field('visionModel').value,
        maxOutputTokens:outputTokenLimit(field('maxOutputTokens').value)
      });
      if(!local&&share.checked) field('imageBaseUrl').value=field('imageApiKey').value='';
      report('已保存到本机。');
    } catch(e) { report(e); }
  });
  try {
    const {imageEndpoint,...settings}=await getSettings();
    for(const [key,value] of Object.entries(settings)) field(key).value=String(value);
    share.checked=!imageEndpoint;
    if(imageEndpoint){
      field('imageBaseUrl').value=imageEndpoint.baseUrl;
      field('imageApiKey').value=imageEndpoint.apiKey;
    }
  } catch(e) { report(e); } finally { syncSharing();syncMode();form.inert=false; }
  for(const result of await sections) if(result.status==='rejected') report(result.reason);
}
