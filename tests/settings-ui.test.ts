// SPDX-License-Identifier: GPL-3.0-only
import { it, expect, vi } from 'vitest';
const api = vi.hoisted(() => ({ get:vi.fn().mockResolvedValue({}), set:vi.fn().mockResolvedValue(undefined), sendMessage:vi.fn().mockResolvedValue({ok:true,data:[{id:'cheap-vision',vision:true,context:1000000,pricing:{prompt:'0.0000001'}}]}), tabs:{ query:vi.fn().mockResolvedValue([{id:7}]), sendMessage:vi.fn().mockResolvedValue(undefined) } }));
vi.mock('wxt/browser',()=>({browser:{storage:{local:api,onChanged:{addListener:vi.fn()}},runtime:api,tabs:api.tabs}}));
import { mountPopup } from '../lib/popup-ui';
import { mountSettings } from '../lib/settings-ui';
it('saves the actual form and populates vision model choices',async()=>{
  document.body.innerHTML='<main id="app"></main>';
  await mountSettings();
  expect(document.querySelector('#show-controls')).toBeNull();
  const mode=document.querySelector<HTMLSelectElement>('[name=imageMode]')!;
  expect(mode.value).toBe('local');
  mode.value='vision';mode.dispatchEvent(new Event('change'));
  expect((document.querySelector('[name=visionModel]') as HTMLInputElement).value).toBe('deepseek/deepseek-v4.1-flash');
  expect(document.querySelector('a[href="legal/privacy.html"]')).not.toBeNull();
  const budget=document.querySelector<HTMLInputElement>('[name=maxOutputTokens]')!;expect(budget.value).toBe('1500');budget.value='4096';
  (document.querySelector('[name="apiKey"]') as HTMLInputElement).value='mock-key';
  document.querySelector('form')!.dispatchEvent(new Event('submit',{cancelable:true}));
  await vi.waitFor(()=>expect(api.set).toHaveBeenCalled());
  expect(api.set.mock.calls[0]![0].settings.apiKey).toBe('mock-key');
  expect(api.set.mock.calls[0]![0].settings.maxOutputTokens).toBe(4096);
  (document.querySelector('#models') as HTMLButtonElement).click();
  await vi.waitFor(()=>expect(document.querySelector('#image-models option[value="cheap-vision"]')?.getAttribute('value')).toBe('cheap-vision'));
  expect(document.querySelector('#text-message')?.textContent).toContain('连接成功');
  expect(api.set).toHaveBeenCalledTimes(1);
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

const element=<T extends HTMLElement>(s:string)=>document.querySelector<T>(s)!;
const input=(name:string)=>element<HTMLInputElement>('[name='+name+']');
async function setup(){
  vi.clearAllMocks();
  document.body.innerHTML='<main id="app"></main>';
  await mountSettings();
}
it('keeps saved vision credentials while local OCR is enabled and ignores hidden drafts',async()=>{
  api.get.mockResolvedValue({settings:{imageEndpoint:{baseUrl:'https://old.example/v1',apiKey:'saved'},visionModel:'old'}});
  try{
    await setup();
    const mode=element<HTMLSelectElement>('[name=imageMode]');
    expect(mode.value).toBe('local');
    mode.value='vision';mode.dispatchEvent(new Event('change'));
    input('imageBaseUrl').value='';
    mode.value='local';mode.dispatchEvent(new Event('change'));
    expect(element<HTMLFieldSetElement>('#vision-settings').disabled).toBe(true);
    expect(element('#image-mode-help').hidden).toBe(false);
    element<HTMLFormElement>('#services').requestSubmit();
    await vi.waitFor(()=>expect(api.set).toHaveBeenCalled());
    const value=api.set.mock.calls[0]![0];
    expect(value.settings).toMatchObject({imageMode:'local',visionModel:'old',imageEndpoint:{baseUrl:'https://old.example/v1',apiKey:'saved'}});
    api.get.mockResolvedValue(value);await setup();
    expect(element<HTMLSelectElement>('[name=imageMode]').value).toBe('local');
    expect(input('imageApiKey').value).toBe('saved');
  }finally{api.get.mockResolvedValue({});}
});
it('selects an unannotated model, keeps manual edits and saves independent credentials',async()=>{
  await setup();
  const mode=element<HTMLSelectElement>('[name=imageMode]');
  mode.value='vision';mode.dispatchEvent(new Event('change'));
  element<HTMLInputElement>('#share-endpoint').click();
  input('apiKey').value='text-only';
  input('imageBaseUrl').value='https://vision.example/v1/';
  input('imageApiKey').value='vision-only';
  input('visionModel').value='';
  api.sendMessage.mockResolvedValueOnce({ok:true,data:[{id:'opaque',vision:false},{id:'known',vision:true}]});
  element('#image-query').click();
  await vi.waitFor(()=>expect(element<HTMLSelectElement>('#image-models').options.length).toBe(3));
  expect(api.sendMessage).toHaveBeenCalledWith({type:'models',endpoint:{baseUrl:'https://vision.example/v1',apiKey:'vision-only'}});
  expect(api.set).not.toHaveBeenCalled();
  const select=element<HTMLSelectElement>('#image-models');
  select.value='opaque';
  select.dispatchEvent(new Event('change'));
  expect(input('visionModel').value).toBe('opaque');
  input('visionModel').value='manual';
  input('visionModel').dispatchEvent(new Event('input'));
  expect(select.selectedIndex).toBe(0);
  element<HTMLFormElement>('#services').requestSubmit();
  await vi.waitFor(()=>expect(api.set).toHaveBeenCalledWith({settings:expect.objectContaining({
    imageMode:'vision',visionModel:'manual',apiKey:'text-only',imageEndpoint:{baseUrl:'https://vision.example/v1',apiKey:'vision-only'}
  })}));
  api.get.mockResolvedValueOnce({}); // scope
  const saved=api.set.mock.calls[0]![0];
  api.get.mockResolvedValue(saved);
  await setup();
  expect(element<HTMLSelectElement>('[name=imageMode]').value).toBe('vision');
  expect(element<HTMLInputElement>('#share-endpoint').checked).toBe(false);
  expect(input('imageApiKey').value).toBe('vision-only');
  element<HTMLInputElement>('#share-endpoint').click();
  element<HTMLFormElement>('#services').requestSubmit();
  await vi.waitFor(()=>expect(api.set).toHaveBeenCalled());
  expect(api.set.mock.calls[0]![0].settings).not.toHaveProperty('imageEndpoint');
  api.get.mockResolvedValue({});
});
it('clears only the old credential when switching to another origin',async()=>{
  await setup();
  const mode=element<HTMLSelectElement>('[name=imageMode]');
  mode.value='vision';mode.dispatchEvent(new Event('change'));
  element<HTMLInputElement>('#share-endpoint').click();
  input('apiKey').value='text-only';
  input('imageApiKey').value='vision-only';
  const url=input('baseUrl');
  url.focus();
  url.value='https://other.example/v1';
  url.dispatchEvent(new Event('change'));
  expect(input('apiKey').value).toBe('');
  expect(input('imageApiKey').value).toBe('vision-only');
  expect(api.sendMessage).not.toHaveBeenCalled();
});
it('discards a stale response after editing credentials and allows input after a failed query',async()=>{
  await setup();
  element('#models').click();
  input('apiKey').dispatchEvent(new Event('input'));
  await Promise.resolve();
  expect(element('#text-models').hidden).toBe(true);
  expect(element('#image-models').hidden).toBe(true);
  api.sendMessage.mockResolvedValueOnce({ok:false,error:'服务异常'});
  element('#models').click();
  await vi.waitFor(()=>expect(element('#text-message').textContent).toContain('手动输入'));
  expect(input('textModel').disabled).toBe(false);
  expect(api.set).not.toHaveBeenCalled();
});
it('offers quick actions without loading API credentials or the full form',async()=>{
  vi.clearAllMocks();
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  vi.spyOn(window,'close').mockImplementation(()=>{});
  api.tabs.sendMessage.mockResolvedValueOnce({enabled:false,hidden:true,excluded:true});
  document.body.innerHTML='<main id="app"></main>';
  await mountPopup();
  expect(document.querySelector('[name=apiKey],form')).toBeNull();
  expect(api.get).not.toHaveBeenCalledWith('settings');
  expect(element('#toggle').textContent).toBe('开启网页翻译');
  expect(element('#show-controls').textContent).toContain('仅本页');
  element('#show-controls').click();
  await vi.waitFor(()=>expect(api.tabs.sendMessage).toHaveBeenCalledWith(7,{type:'showControls'}));
  vi.restoreAllMocks();
});
