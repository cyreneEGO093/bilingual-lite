// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, expect, it, vi } from 'vitest';
import { translateImage, translateSnippet } from '../lib/image-api';
import { translateText, clearTextCache } from '../lib/text-api';
import { validateSettings, defaults } from '../lib/settings';
import { clearReasoningCache } from '../lib/api';

vi.mock('wxt/browser',()=>({browser:{}}));
const image='data:image/jpeg;base64,YQ==';
const settings={...defaults,apiKey:'text-only',textModel:'same',visionModel:'same',maxOutputTokens:3456,
  imageEndpoint:{baseUrl:'https://vision.example/v1',apiKey:'picture-only'}};
afterEach(()=>{vi.unstubAllGlobals();clearTextCache();clearReasoningCache();});
it('uses only the matching URL and key even when model names coincide',async()=>{
  const respond=(content:string)=>new Response(JSON.stringify({choices:[{message:{content}}]}));
  const fetch=vi.fn().mockResolvedValueOnce(respond('[{"id":"0","translated":"你好"}]'))
    .mockResolvedValueOnce(respond('{"bubbles":[]}'))
    .mockResolvedValueOnce(respond('{"original":"","translated":""}'));
  vi.stubGlobal('fetch',fetch);
  await translateText(settings,[{id:'1',text:'Hello'}]);
  await translateImage(settings,image);
  await translateSnippet(settings,image);
  expect(fetch.mock.calls.map(([url,req])=>[url,req.headers.Authorization,JSON.parse(req.body).max_tokens])).toEqual([
    ['https://openrouter.ai/api/v1/chat/completions','Bearer text-only',3456],
    ['https://vision.example/v1/chat/completions','Bearer picture-only',3456],
    ['https://vision.example/v1/chat/completions','Bearer picture-only',3456]
  ]);
});
it('never falls back to the text key or endpoint for a separate keyless service',async()=>{
  const fetch=vi.fn().mockResolvedValue(new Response(JSON.stringify({choices:[{message:{content:'[]'}}]})));
  vi.stubGlobal('fetch',fetch);
  const split={...settings,imageEndpoint:{baseUrl:'https://vision.example',apiKey:''}};
  await expect(translateImage(split,image)).rejects.toThrow('API Key');
  expect(fetch).not.toHaveBeenCalled();
  split.imageEndpoint.baseUrl='http://localhost:8000/v1';
  await translateImage(split,image);
  expect(fetch.mock.calls[0]![1].headers.Authorization).toBeUndefined();
});
it.each(['','http://cloud.example','https://user@img.example','https://img.example/?key=x','https://img.example/#fragment'])('rejects invalid image API %s',baseUrl=>{
  expect(()=>validateSettings({...settings,imageEndpoint:{baseUrl,apiKey:'secret'}})).toThrow();
});
