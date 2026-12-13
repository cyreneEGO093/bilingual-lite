// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';

// Match the exact host only. Paths, ports and query strings are never stored.
export function siteHost(input:string):string {
  const value=input.trim();
  try {
    if (!value || /[\s*\\]/.test(value) || value.startsWith('/')) throw new Error();
    const url=new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : 'https://'+value);
    const host=url.hostname.replace(/\.$/,'');
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        !host || host.includes('..') || host.startsWith('.')) throw new Error();
    return host;
  } catch { throw new Error('请输入域名或完整的 HTTP(S) 网址。'); }
}

export function readSites(value:unknown):string[] {
  return Array.isArray(value) ? value.filter((item):item is string=>typeof item==='string') : [];
}
export async function getFloatingSites() {
  return readSites((await browser.storage.local.get('floatingSites')).floatingSites);
}

// Serialize edits from settings and multiple tabs in the background.
let pending=Promise.resolve();
export function setFloatingSite(input:string, excluded:boolean) {
  const host=siteHost(input);
  const update=pending.then(async()=>{
    const sites=new Set(await getFloatingSites());
    if (sites.has(host)===excluded) return;
    if (excluded) sites.add(host);
    else sites.delete(host);
    await browser.storage.local.set({floatingSites:[...sites].sort()});
  });
  pending=update.catch(()=>{});
  return update;
}
