// SPDX-License-Identifier: GPL-3.0-only
import { expect, it, vi } from 'vitest';
import { getFloatingSites, setFloatingSite, siteHost } from '../lib/floating-sites';

const local=vi.hoisted(()=>({get:vi.fn(),set:vi.fn()}));
vi.mock('wxt/browser',()=>({browser:{storage:{local}}}));
it('stores an exact hostname without path, URL parameters, credentials or port',()=>{
  expect(siteHost('https://News.Example.com.:8080/story?secret=123#part')).toBe('news.example.com');
  expect(siteHost('example.com')).not.toBe(siteHost('news.example.com'));
  expect(siteHost('localhost:8080')).toBe('localhost');
  expect(siteHost('[::1]:8000')).toBe('[::1]');
  expect(siteHost('例子.测试')).toBe('xn--fsqu00a.xn--0zwm56d');
});
it.each(['file:///tmp/a','*.example.com','bad input','https://user:pass@test.com','javascript:alert(1)','/relative',''])('rejects %s',s=>{
  expect(()=>siteHost(s)).toThrow();
});
it('serializes edits, deduplicates and removes only the chosen website',async()=>{
  let storage={};
  local.get.mockImplementation(async()=>storage);
  local.set.mockImplementation(async value=>{storage=value;});
  await Promise.all(['www.example.com','https://www.example.com/a','example.com'].map(s=>setFloatingSite(s,true)));
  expect(await getFloatingSites()).toEqual(['example.com','www.example.com']);
  expect(local.set).toHaveBeenCalledTimes(2);
  await setFloatingSite('www.example.com',false);
  expect(await getFloatingSites()).toEqual(['example.com']);
});
