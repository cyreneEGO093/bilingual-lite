// SPDX-License-Identifier: GPL-3.0-only
import { beforeEach,expect,it,vi } from 'vitest';
const api=vi.hoisted(()=>({create:vi.fn(),get:vi.fn(),set:vi.fn()}));
vi.mock('wxt/browser',()=>({browser:{tabs:api,runtime:{getURL:(s:string)=>s},storage:{local:api}}}));
import { queueOcrNotice,showOcrNotice } from '../lib/ocr-upgrade';
import { getSettings } from '../lib/settings';

const previous={baseUrl:'https://text.example/v1',apiKey:'text-key',textModel:'saved-text',
  imageEndpoint:{baseUrl:'https://images.example/v1',apiKey:'saved-vision'},visionModel:'saved-image'};
let saved:Record<string,unknown>,open:ReturnType<typeof vi.fn>,close:ReturnType<typeof vi.fn>;
beforeEach(()=>{
  vi.resetAllMocks();
  saved={settings:previous};
  api.get.mockImplementation(async()=>({...saved}));
  api.set.mockImplementation(async values=>{Object.assign(saved,values);});
  api.create.mockResolvedValue({});
  document.body.innerHTML='<select name="imageMode"><option>local</option><option>vision</option></select><p id="status"></p><dialog id="ocr-update"><button id="use-local"></button><button id="use-vision"></button><p role="alert"></p></dialog>';
  open=vi.fn();close=vi.fn();
  Object.assign(document.querySelector('dialog')!,{showModal:open,close});
});

it('defaults to local for both fresh and pre-0.8 settings, with no prompt on fresh installs or later updates',async()=>{
  expect(await getSettings()).toMatchObject({...previous,imageMode:'local'});
  saved={};
  expect((await getSettings()).imageMode).toBe('local');
  for(const version of [undefined,'0.8.0','0.8.1','0.10.0','1.0.0'])await queueOcrNotice(version);
  await showOcrNotice();
  expect(api.create).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  expect(api.set).not.toHaveBeenCalled();
});
it('only presents the notice once and keeps saved service data untouched on dismissal',async()=>{
  await queueOcrNotice('0.7.0');await queueOcrNotice('0.7.0');
  expect(api.create).toHaveBeenCalledTimes(1);
  expect(api.create).toHaveBeenCalledWith({url:'/options.html'});
  await showOcrNotice();
  document.querySelector<HTMLButtonElement>('#use-local')!.click();
  await showOcrNotice();await queueOcrNotice('0.7.0');
  expect(close).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledTimes(1);
  expect(api.create).toHaveBeenCalledTimes(1);
  expect(saved.settings).toEqual(previous);
});
it('offers a persistent one-click switch back to vision, keeping independent credentials',async()=>{
  await queueOcrNotice('0.6.4');await showOcrNotice();
  document.querySelector<HTMLButtonElement>('#use-vision')!.click();
  await vi.waitFor(()=>expect(close).toHaveBeenCalled());
  expect(await getSettings()).toMatchObject({...previous,imageMode:'vision'});
  expect(document.querySelector<HTMLSelectElement>('select')!.value).toBe('vision');
  await showOcrNotice();expect(open).toHaveBeenCalledTimes(1);
});
it('retains a pending notice when no tab can be opened, without overriding a choice made meanwhile',async()=>{
  api.create.mockRejectedValue(new Error('No window'));
  await queueOcrNotice('0.7.0');
  expect(saved.ocrDefaultNotice08).toBe('pending');
  saved.settings={...previous,imageMode:'vision'};
  await showOcrNotice();
  expect(open).not.toHaveBeenCalled();
  expect((await getSettings()).imageMode).toBe('vision');
});
