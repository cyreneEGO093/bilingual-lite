// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import { TextTranslator } from '../lib/text-dom';
import { OutputFormatError } from '../lib/translation-error';
import type { TextResult } from '../lib/text-api';
import { installImageUI } from '../lib/image-dom';
import type { BackgroundRequest, ApiReply } from '../lib/messages';
import type { Bubble, Snippet } from '../lib/image-api';
import { validTextScope, type TextScope } from '../lib/text-scope';
import { validateOverlayStyle, type OverlayStyle } from '../lib/overlay-style';
import { createFloatingControls } from '../lib/floating-controls';
import { validateFloatingScale } from '../lib/floating-preferences';
import { createSelectionUI } from '../lib/selection-ui';
import { translateBlocks } from '../lib/ocr-translation';
import { galleryUI } from '../lib/gallery-ui';
import type { OcrBlock } from '../lib/ocr-group';
import '../lib/content.css';
export default defineContentScript({
  matches: ['http://*/*','https://*/*'], runAt:'document_idle',
  main(ctx) {
    const controls=createFloatingControls();
    const {button,mode,retry,scopeSelect,showStatus}=controls;
    const translator=new TextTranslator(async items=>{
      const result:ApiReply<TextResult[]>=await browser.runtime.sendMessage({type:'translateText',items});
      if (!result.ok) throw result.code==='output-format'?new OutputFormatError(result.error):new Error(result.error); return result.data;
    },message=>{showStatus(message); button.textContent=translator.enabled?'译 · 关闭翻译':'译 · 开启翻译';mode.hidden=!translator.enabled;mode.textContent=translator.onlyTranslated?'显示双语':'仅看译文';retry.hidden=!translator.enabled||(!translator.paused&&!translator.failedCount);retry.textContent=translator.paused?'重试并继续':'重试未完成';retry.title=translator.paused?'已暂停后续请求；保留现有译文，点击重试未完成段落。':`${translator.failedCount} 个片段待重试；已完成译文不会重复请求。`;});
    retry.addEventListener('click',()=>translator.retryFailed());
    mode.addEventListener('click',()=>translator.toggleMode());
    const send=async<T>(message:BackgroundRequest):Promise<T>=>{const reply:ApiReply<T>=await browser.runtime.sendMessage(message);if(!reply.ok)throw Object.assign(new Error(reply.error),{status:reply.status});return reply.data;};
    // Keep the launcher out of sight while the background checks the site.
    controls.hide();
    let siteRevision=0, excluded=false;
    const setSite=(value:boolean)=>{
      siteRevision++;
      excluded=value;
      controls.setHidden(value);
    };
    void send<boolean>({type:'getFloatingExcluded'}).then(value=>{
      if(!siteRevision) setSite(value);
    }).catch(()=>{if(!siteRevision) controls.show();});
    controls.excludeButton.addEventListener('click',async event=>{
      if(!event.isTrusted) return;
      try {
        await send({type:'excludeFloating'});
        setSite(true);
      } catch { showStatus('保存失败，请在完整设置中添加排除网站。'); }
    });
    const selection=createSelectionUI(items=>send<TextResult[]>({type:'translateText',items}));
    const applyScope=(scope:TextScope)=>{translator.setScope(scope);scopeSelect.value=scope;};
    scopeSelect.disabled=true;
    const scopeReady=send<TextScope>({type:'getTextScope'}).then(applyScope).catch(e=>showStatus(e.message)).finally(()=>{scopeSelect.disabled=false;});
    button.addEventListener('click',()=>{void scopeReady.then(()=>translator.toggle());});
    scopeSelect.addEventListener('change',async()=>{
      try {const scope=scopeSelect.value as TextScope;await send({type:'setTextScope',scope});applyScope(scope);}catch(e){scopeSelect.value=translator.scope;showStatus(e instanceof Error?e.message:'翻译范围保存失败。');}
    });
    async function localTranslation(dataUrl:string,active:()=>boolean){
      const mode=await send<'vision'|'local'>({type:'getImageMode'});
      if(!active())return [];
      if(mode==='vision')return undefined;
      if(mode!=='local')throw new Error('无法确认图片翻译方式，请重新保存设置。');
      showStatus('正在本地识别文字…');
      const blocks=await send<OcrBlock[]>({type:'recognizeImage',dataUrl});
      if(!active()||!blocks.length)return [];
      showStatus(`已识别 ${blocks.length} 个区域，正在翻译文字…`);
      return translateBlocks(blocks,items=>send<TextResult[]>({type:'translateOcrText',items}),active);
    }
    const batchLabel=controls.imagesButton.querySelector('span')!;
    const images=installImageUI({
      fetchImage:(url,layout)=>send<string>({type:'fetchImage',url,layout}),
      full:async(dataUrl,active)=>(await localTranslation(dataUrl,active))??send<Bubble[]>({type:'translateImage',dataUrl}),
      snippet:async(dataUrl,active)=>{
        const blocks=await localTranslation(dataUrl,active);
        if(!blocks)return send<Snippet>({type:'translateSnippet',dataUrl});
        return {original:blocks.map(b=>b.original).join('\n'),translated:blocks.map(b=>b.translated).join('\n')};
      }
    },showStatus,state=>{
      controls.imagesButton.toggleAttribute('data-running',state.running);
      batchLabel.textContent=state.running?`${state.stopping?'停止中':'停止图片'} ${state.done+state.failed+state.skipped}/${state.total}`:'翻译整页图片';
      controls.imagesButton.disabled=state.running&&state.stopping;
    },target=>gallery.discard(target));
    const gallery=galleryUI(controls,images,send);
    controls.imagesButton.addEventListener('click',()=>images.translatePage());
    controls.pickButton.addEventListener('click',()=>images.pick());
    let scaleRevision=0;
    const applyScale=(value:unknown)=>{const scale=validateFloatingScale(value);controls.setScale(scale);images.setScale(scale);};
    void send<number>({type:'getFloatingScale'}).then(value=>{if(scaleRevision===0)applyScale(value);}).catch(e=>showStatus(e.message));
    let styleRevision=0;
    void send<OverlayStyle>({type:'getOverlayStyle'}).then(style=>{if(styleRevision===0)images.setStyle(style);}).catch(e=>showStatus(e.message));
    const listener=(message: {type:string;url?:string;text?:unknown;scope?:unknown;style?:unknown;scale?:unknown;host?:string;excluded?:boolean},
      _sender:unknown, respond:(state:unknown)=>void)=>{
      switch(message.type) {
        case 'getPageState':
          respond({enabled:translator.enabled,hidden:controls.isHidden(),excluded});
          break;
        case 'floatingSiteChanged':
          if(message.host===location.hostname.replace(/\.$/,'') && typeof message.excluded==='boolean') setSite(message.excluded);
          break;
        case 'floatingScaleChanged':
          try{scaleRevision++;applyScale(message.scale);}catch{/* Ignore invalid preferences. */}
          break;
        case 'overlayStyleChanged':
          try{styleRevision++;images.setStyle(validateOverlayStyle(message.style));}catch{/* Ignore malformed internal preferences. */}
          break;
        case 'showControls':
          siteRevision++;
          controls.show();
          showStatus(excluded?'仅本页恢复显示，刷新后仍会隐藏。':'已恢复显示悬浮窗。');
          break;
        case 'hideControls': siteRevision++;controls.hide();break;
        case 'pickImage': images.pick();break;
        case 'toggle': void scopeReady.then(()=>translator.toggle());break;
        case 'textScopeChanged': if(validTextScope(message.scope))applyScope(message.scope);break;
        case 'textMode': translator.toggleMode();break;
        case 'contextImage': images.contextTranslate(message.url);break;
        case 'contextText': selection.translate(message.text);break;
        case 'settingsChanged':
        case 'profileChanged':
        case 'promptsChanged':
          selection.close();translator.stop();images.reset();gallery.reset();
          showStatus(message.type==='promptsChanged'?'提示词已更新，请重新翻译。':message.type==='profileChanged'?'术语与背景已更新，请重新翻译。':'设置已更新，请重新开启翻译。');
          button.textContent='译 · 开启翻译';mode.hidden=true;retry.hidden=true;
          break;
      }
    };
    browser.runtime.onMessage.addListener(listener);
    ctx.onInvalidated(()=>{gallery.destroy();selection.destroy();translator.stop();images.destroy();controls.destroy();browser.runtime.onMessage.removeListener(listener);});
  }
});
