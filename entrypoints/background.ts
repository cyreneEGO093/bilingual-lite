// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import { getSettings, validateEndpoint } from '../lib/settings';
import { OutputFormatError } from '../lib/translation-error';
import { ApiError, clearReasoningCache, listModels } from '../lib/api';
import { translateText, clearTextCache } from '../lib/text-api';
import { translateImage, translateSnippet } from '../lib/image-api';
import { prepareRemoteImage } from '../lib/image-download';
import { ensureImageAccess } from '../lib/image-access';
import { getTextScope, saveTextScope } from '../lib/text-scope';
import { getOverlayStyle } from '../lib/overlay-preferences';
import { getTranslationProfile } from '../lib/profile-preferences';
import { getFloatingScale } from '../lib/floating-preferences';
import { getFloatingSites, readSites, setFloatingSite } from '../lib/floating-sites';
import { getCustomPrompts } from '../lib/prompt-preferences';
import { recognizeImage } from '../lib/ocr-background';
import { queueOcrNotice } from '../lib/ocr-upgrade';
import { galleryRequest, imageMode, installGalleryEvents, resetGallery } from '../lib/gallery-background';
export default defineBackground(() => {
  installGalleryEvents();
  // Chromium can prevent content scripts from reading local storage directly.
  browser.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
  const installMenus=()=>{if(!browser.contextMenus)return;void browser.contextMenus.removeAll().then(()=>{
    browser.contextMenus.create({id:'translate-image',title:'双语轻译：翻译此图片',contexts:['image'],documentUrlPatterns:['http://*/*','https://*/*']});
    browser.contextMenus.create({id:'translate-selection',title:'双语轻译：翻译选中文本',contexts:['selection'],documentUrlPatterns:['http://*/*','https://*/*']});
  }).catch(()=>{});};
  browser.runtime.onInstalled.addListener(installMenus);
  browser.runtime.onInstalled.addListener(({reason,previousVersion})=>{
    if(reason==='update')void queueOcrNotice(previousVersion).catch(()=>{});
  });
  browser.runtime.onStartup.addListener(installMenus);
  browser.contextMenus?.onClicked.addListener((info,tab)=>{
    if(tab?.id===undefined)return;
    if(info.menuItemId==='translate-image')void browser.tabs.sendMessage(tab.id,{type:'contextImage',url:info.srcUrl},{frameId:info.frameId??0}).catch(()=>{});
    // selectionText is the browser's snapshot, including selection in child frames.
    // Display in the top page, where our content script and result panel live.
    if(info.menuItemId==='translate-selection'&&typeof info.selectionText==='string')void browser.tabs.sendMessage(tab.id,{type:'contextText',text:info.selectionText},{frameId:0}).catch(()=>{});
  });
  // Firefox for Android has no keyboard commands API. Do not stop background initialization.
  browser.commands?.onCommand.addListener(async command => {
    if(command!=='toggle-translation') return;
    const [tab]=await browser.tabs.query({active:true,currentWindow:true});
    if(tab?.id) await browser.tabs.sendMessage(tab.id,{type:'toggle'}).catch(()=>{});
  });
  browser.storage.onChanged.addListener(async (changes,area)=>{
    if(area!=='local' || (!changes.settings&&!changes.textScope&&!changes.overlayStyle&&!changes.translationProfile&&!changes.floatingScale&&!changes.customPrompts&&!changes.floatingSites)) return;
    const previous=new Set(readSites(changes.floatingSites?.oldValue));
    const current=new Set(readSites(changes.floatingSites?.newValue));
    if(changes.translationProfile||changes.customPrompts||changes.settings){clearTextCache();await resetGallery();}
    if(changes.settings)clearReasoningCache();
    const scope=changes.textScope?await getTextScope():undefined;
    const overlayStyle=changes.overlayStyle?await getOverlayStyle():undefined;
    const floatingScale=changes.floatingScale?await getFloatingScale():undefined;
    for(const tab of await browser.tabs.query({})) if(tab.id) {
      if(changes.floatingSites && tab.url && /^https?:\/\//.test(tab.url)){
        const host=new URL(tab.url).hostname.replace(/\.$/,'');
        if(previous.has(host)!==current.has(host))
          void browser.tabs.sendMessage(tab.id,{type:'floatingSiteChanged',host,excluded:current.has(host)}).catch(()=>{});
      }
      if(changes.settings) void browser.tabs.sendMessage(tab.id,{type:'settingsChanged'}).catch(()=>{});
      if(scope) void browser.tabs.sendMessage(tab.id,{type:'textScopeChanged',scope}).catch(()=>{});
      if(overlayStyle) void browser.tabs.sendMessage(tab.id,{type:'overlayStyleChanged',style:overlayStyle}).catch(()=>{});
      if(changes.translationProfile) void browser.tabs.sendMessage(tab.id,{type:'profileChanged'}).catch(()=>{});
      if(changes.customPrompts) void browser.tabs.sendMessage(tab.id,{type:'promptsChanged'}).catch(()=>{});
      if(floatingScale!==undefined) void browser.tabs.sendMessage(tab.id,{type:'floatingScaleChanged',scale:floatingScale}).catch(()=>{});
    }
  });
  browser.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== browser.runtime.id || message?.type==='offscreenOcr') return;
    (async () => {
      const trusted=sender.url?.startsWith(browser.runtime.getURL(''));
      if (message?.type === 'models' && trusted) return listModels(validateEndpoint(message.endpoint));
      if (message?.type === 'setFloatingSite' && trusted && typeof message.excluded==='boolean')
        return setFloatingSite(message.host,message.excluded);
      // Content scripts may only inspect or exclude their own site.
      if (sender.tab && sender.url && /^https?:\/\//.test(sender.url)) {
        if (message?.type === 'getFloatingExcluded') return (await getFloatingSites()).includes(new URL(sender.url).hostname.replace(/\.$/,''));
        if (message?.type === 'excludeFloating') return setFloatingSite(new URL(sender.url).hostname,true);
      }
      if (message?.type === 'getTextScope' && sender.tab) return getTextScope();
      if (message?.type === 'getOverlayStyle' && sender.tab) return getOverlayStyle();
      if (message?.type === 'getFloatingScale' && sender.tab) return getFloatingScale();
      if (message?.type === 'setTextScope' && sender.tab) return saveTextScope(message.scope);
      if (message?.type === 'translateText' && sender.tab) return translateText(await getSettings(),message.items,await getTranslationProfile(),await getCustomPrompts());
      if (message?.type === 'fetchImage' && sender.tab) {
        await ensureImageAccess(message.url);
        return prepareRemoteImage(message.url,message.layout);
      }
      const tab=sender.tab?.id,url=sender.tab?.url??sender.url;
      if(tab!==undefined&&url&&sender.frameId===0&&['imageChoice','imageSwitch','galleryStart','galleryStop','galleryStatus','galleryDiscard'].includes(message?.type))
        return galleryRequest(tab,url,message);
      if(tab!==undefined&&url&&message?.type==='getImageMode')return imageMode(tab,url,(await getSettings()).imageMode??'local');
      if(sender.tab && ['recognizeImage','translateOcrText','translateImage','translateSnippet'].includes(message?.type)){
        const settings=await getSettings();
        const localRequest=message.type==='recognizeImage'||message.type==='translateOcrText';
        if(tab===undefined||!url||((await imageMode(tab,url,settings.imageMode??'local'))==='local')!==localRequest)throw new Error('图片翻译方式已改变，请重新操作。');
        if(message.type==='recognizeImage')return recognizeImage(message.dataUrl);
        const profile=await getTranslationProfile(),prompts=await getCustomPrompts();
        if(message.type==='translateOcrText')return translateText(settings,message.items,profile,prompts);
        if(message.type==='translateImage')return translateImage(settings,message.dataUrl,profile,prompts);
        return translateSnippet(settings,message.dataUrl,profile,prompts);
      }
      throw new Error('未知请求。');
    })().then(data => respond({ ok: true, data }), error => respond({ ok: false, error: error instanceof Error ? error.message : '操作失败。', ...(error instanceof ApiError?{status:error.status}:{}), ...(error instanceof OutputFormatError?{code:error.code}:{}) }));
    return true;
  });
});
