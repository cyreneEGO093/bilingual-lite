// SPDX-License-Identifier: GPL-3.0-only
import { it, expect, vi } from 'vitest';
const api = vi.hoisted(() => ({ get:vi.fn().mockResolvedValue({}), set:vi.fn().mockResolvedValue(undefined), sendMessage:vi.fn().mockResolvedValue({ok:true,data:[{id:'cheap-vision',vision:true,context:1000000,pricing:{prompt:'0.0000001'}}]}), tabs:{ query:vi.fn().mockResolvedValue([{id:7}]), sendMessage:vi.fn().mockResolvedValue(undefined) } }));
vi.mock('wxt/browser',()=>({browser:{storage:{local:api},runtime:api,tabs:api.tabs}}));
import { mountSettings } from '../lib/settings-ui';
it('saves the actual form and populates vision model choices',async()=>{
  document.body.innerHTML='<main id="app"></main>';
  await mountSettings();
  expect(document.querySelector('#show-controls')).toBeNull();
  expect((document.querySelector('[name=visionModel]') as HTMLInputElement).value).toBe('deepseek/deepseek-v4.1-flash');
  expect(document.querySelector('a[href="legal/privacy.html"]')).not.toBeNull();
  const budget=document.querySelector<HTMLInputElement>('[name=maxOutputTokens]')!;expect(budget.value).toBe('1500');budget.value='4096';
  (document.querySelector('[name="apiKey"]') as HTMLInputElement).value='mock-key';
  document.querySelector('form')!.dispatchEvent(new Event('submit',{cancelable:true}));
  await vi.waitFor(()=>expect(api.set).toHaveBeenCalled());
  expect(api.set.mock.calls[0]![0].settings.apiKey).toBe('mock-key');
  expect(api.set.mock.calls[0]![0].settings.maxOutputTokens).toBe(4096);
  (document.querySelector('#models') as HTMLButtonElement).click();
  await vi.waitFor(()=>expect(document.querySelector('#image-models option')?.getAttribute('value')).toBe('cheap-vision'));
  expect(document.querySelector('#status')?.textContent).toContain('连接成功');
  const scope=document.querySelector<HTMLSelectElement>('#text-scope')!;expect(scope.value).toBe('viewport');scope.value='page';scope.dispatchEvent(new Event('change'));
  await vi.waitFor(()=>expect(api.set).toHaveBeenCalledWith({textScope:'page'}));
  const transparency=document.querySelector<HTMLInputElement>('#overlay-transparency')!,size=document.querySelector<HTMLInputElement>('#overlay-size')!;
  transparency.value='50';size.value='75';transparency.dispatchEvent(new Event('change'));
  await vi.waitFor(()=>expect(api.set).toHaveBeenCalledWith({overlayStyle:{transparency:50,size:75}}));
  expect(document.querySelector('#overlay-size-value')?.textContent).toBe('75%');
  (document.querySelector('#overlay-defaults') as HTMLButtonElement).click();
  await vi.waitFor(()=>expect(api.set).toHaveBeenCalledWith({overlayStyle:{transparency:0,size:100}}));
  (document.querySelector('#translation-context') as HTMLTextAreaElement).value='Test game';
  (document.querySelector('#translation-glossary') as HTMLTextAreaElement).value='Nora=诺拉';
  (document.querySelector('#save-profile') as HTMLButtonElement).click();
  await vi.waitFor(()=>expect(api.set).toHaveBeenCalledWith({translationProfile:{context:'Test game',glossary:'Nora=诺拉'}}));
});

it('populates image-models when provider omits vision metadata and exposes show-controls in popup',async()=>{
  api.sendMessage.mockResolvedValueOnce({ok:true,data:[{id:'models/gemini-3.5-flash-lite',vision:false,mandatoryReasoning:false}]});
  document.body.innerHTML='<main id="app"></main>';
  await mountSettings(true);
  (document.querySelector('#models') as HTMLButtonElement).click();
  await vi.waitFor(()=>expect(document.querySelector('#image-models option')?.getAttribute('value')).toBe('models/gemini-3.5-flash-lite'));
  expect(document.querySelector('#image-models option')?.getAttribute('label')).toBeNull();
  (document.querySelector('#show-controls') as HTMLButtonElement).click();
  await vi.waitFor(()=>expect(api.tabs.sendMessage).toHaveBeenCalledWith(7,{type:'showControls'}));
  expect(document.querySelector('#status')?.textContent).toContain('悬浮窗');
});
