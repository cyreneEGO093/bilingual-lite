// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import { getSettings } from '../lib/settings';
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
import { getCustomPrompts } from '../lib/prompt-preferences';
export default defineBackground(() => {
  // Chromium can prevent content scripts from reading local storage directly.
  browser.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
  const installMenus=()=>{if(!browser.contextMenus)return;void browser.contextMenus.removeAll().then(()=>{
    browser.contextMenus.create({id:'translate-image',title:'双语轻译：翻译此图片',contexts:['image'],documentUrlPatterns:['http://*/*','https://*/*']});
    browser.contextMenus.create({id:'translate-selection',title:'双语轻译：翻译选中文本',contexts:['selection'],documentUrlPatterns:['http://*/*','https://*/*']});
  }).catch(()=>{});};
  browser.runtime.onInstalled.addListener(installMenus);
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
    if(area!=='local' || (!changes.settings&&!changes.textScope&&!changes.overlayStyle&&!changes.translationProfile&&!changes.floatingScale&&!changes.customPrompts)) return;
    if(changes.translationProfile||changes.customPrompts||changes.settings)clearTextCache();
    if(changes.settings)clearReasoningCache();
    const scope=changes.textScope?await getTextScope():undefined;
    const overlayStyle=changes.overlayStyle?await getOverlayStyle():undefined;
    const floatingScale=changes.floatingScale?await getFloatingScale():undefined;
    for(const tab of await browser.tabs.query({})) if(tab.id) {
      if(changes.settings) void browser.tabs.sendMessage(tab.id,{type:'settingsChanged'}).catch(()=>{});
      if(scope) void browser.tabs.sendMessage(tab.id,{type:'textScopeChanged',scope}).catch(()=>{});
      if(overlayStyle) void browser.tabs.sendMessage(tab.id,{type:'overlayStyleChanged',style:overlayStyle}).catch(()=>{});
      if(changes.translationProfile) void browser.tabs.sendMessage(tab.id,{type:'profileChanged'}).catch(()=>{});
      if(changes.customPrompts) void browser.tabs.sendMessage(tab.id,{type:'promptsChanged'}).catch(()=>{});
      if(floatingScale!==undefined) void browser.tabs.sendMessage(tab.id,{type:'floatingScaleChanged',scale:floatingScale}).catch(()=>{});
    }
  });
  browser.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== browser.runtime.id) return;
    (async () => {
      if (message?.type === 'models' && sender.url?.startsWith(browser.runtime.getURL(''))) return listModels(await getSettings());
      if (message?.type === 'getTextScope' && sender.tab) return getTextScope();
      if (message?.type === 'getOverlayStyle' && sender.tab) return getOverlayStyle();
      if (message?.type === 'getFloatingScale' && sender.tab) return getFloatingScale();
      if (message?.type === 'setTextScope' && sender.tab) return saveTextScope(message.scope);
      if (message?.type === 'translateText' && sender.tab) return translateText(await getSettings(),message.items,await getTranslationProfile(),await getCustomPrompts());
      if (message?.type === 'fetchImage' && sender.tab) {
        await ensureImageAccess(message.url);
        return prepareRemoteImage(message.url,message.layout);
      }
      if (message?.type === 'translateImage' && sender.tab) return translateImage(await getSettings(),message.dataUrl,await getTranslationProfile(),await getCustomPrompts());
      if (message?.type === 'translateSnippet' && sender.tab) return translateSnippet(await getSettings(),message.dataUrl,await getTranslationProfile(),await getCustomPrompts());
      throw new Error('未知请求。');
    })().then(data => respond({ ok: true, data }), error => respond({ ok: false, error: error instanceof Error ? error.message : '操作失败。', ...(error instanceof ApiError?{status:error.status}:{}), ...(error instanceof OutputFormatError?{code:error.code}:{}) }));
    return true;
  });
});
