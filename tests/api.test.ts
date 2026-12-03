// SPDX-License-Identifier: GPL-3.0-only
import { describe, it, expect, vi, afterEach } from 'vitest';
import { listModels, request, Queue, complete, clearReasoningCache, parseJson } from '../lib/api';
const settings = { baseUrl:'https://openrouter.ai/api/v1', apiKey:'mock-key', targetLang:'简体中文', textModel:'mock', visionModel:'mock' };
afterEach(() => { clearReasoningCache(); vi.unstubAllGlobals(); });
describe('Phase 1: API', () => {
  it('queries the documented models route with Bearer auth', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok:true, json:async()=>({ data:[{ id:'vision', architecture:{ input_modalities:['text','image'] } }] }) });
    vi.stubGlobal('fetch',fetch);
    expect(await listModels(settings)).toEqual([{id:'vision',vision:true,context:undefined,pricing:undefined,mandatoryReasoning:false}]);
    expect(fetch.mock.calls[0]![0]).toBe('https://openrouter.ai/api/v1/models');
    expect(fetch.mock.calls[0]![1].headers.Authorization).toBe('Bearer mock-key');
  });
  it.each([401,402,429])('explains HTTP %i without leaking response data', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok:false,status }));
    await expect(request(settings,'/models')).rejects.toMatchObject({status});
  });
  it('caps concurrency across requests at three', async () => {
    const queue = new Queue(3); let active=0, peak=0;
    await Promise.all(Array.from({length:12},()=>queue.run(async()=>{ active++; peak=Math.max(peak,active); await new Promise(r=>setTimeout(r,5)); active--; })));
    expect(peak).toBe(3);
  });
  it.each(['deepseek/deepseek-v4.1-flash','inclusionai/ling-3.0-flash-vl'])('disables reasoning for %s and explains truncation',async(model)=>{
    const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:'length',message:{content:null}}]})});vi.stubGlobal('fetch',fetch);
    await expect(complete(settings,model,[])).rejects.toThrow('1500');
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toMatchObject({reasoning:{enabled:false},temperature:0.1,max_tokens:1500});
  });
  it('allows a keyless local baseUrl but requires a key for cloud inference',async()=>{
    const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({})});vi.stubGlobal('fetch',fetch);
    await request({...settings,baseUrl:'http://127.0.0.1:11434/v1',apiKey:''},'/chat/completions',{});
    expect(fetch.mock.calls[0]![1].headers.Authorization).toBeUndefined();
    await expect(request({...settings,apiKey:''},'/chat/completions',{})).rejects.toThrow('API Key');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('reports provider refusal without retrying or exposing its content',async()=>{
    const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:'content_filter',message:{content:null}}]})});vi.stubGlobal('fetch',fetch);
    await expect(complete(settings,'mock',[])).rejects.toThrow('拒绝处理');expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('retries a 429 once and obeys Retry-After without unbounded retries',async()=>{
    const fetch=vi.fn().mockResolvedValue(new Response('{}',{status:429,headers:{'Retry-After':'0'}}));vi.stubGlobal('fetch',fetch);
    await expect(request(settings,'/models')).rejects.toMatchObject({status:429});expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('does not retry timeout, auth failure or a long Retry-After',async()=>{
    const fetch=vi.fn().mockRejectedValue(new Error('timeout'));vi.stubGlobal('fetch',fetch);
    await expect(request(settings,'/models')).rejects.toThrow('不自动');expect(fetch).toHaveBeenCalledTimes(1);
    fetch.mockReset().mockResolvedValue(new Response('{}',{status:401}));await expect(request(settings,'/models')).rejects.toMatchObject({status:401});expect(fetch).toHaveBeenCalledTimes(1);
    fetch.mockReset().mockResolvedValue(new Response('{}',{status:429,headers:{'Retry-After':'60'}}));await expect(request(settings,'/models')).rejects.toMatchObject({status:429});expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('rejects a provider that ignores the reasoning switch or output limit',async()=>{
    const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({usage:{completion_tokens_details:{reasoning_tokens:1}},choices:[{message:{content:'[]'}}]})});vi.stubGlobal('fetch',fetch);
    await expect(complete(settings,'mock',[])).rejects.toThrow('仍消耗');
    fetch.mockResolvedValue({ok:true,json:async()=>({usage:{completion_tokens:1501},choices:[{message:{content:'[]'}}]})});await expect(complete(settings,'mock',[])).rejects.toThrow('超过上限');
  });
});

it('uses the configured budget, accepts output above 1500 and reports the actual limit',async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({usage:{completion_tokens:2000},choices:[{message:{content:'[]'}}]})});vi.stubGlobal('fetch',fetch);
  expect(await complete({...settings,maxOutputTokens:4096},'mock',[])).toEqual([]);
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toMatchObject({max_tokens:4096,reasoning:{enabled:false},temperature:.1});
  fetch.mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:'length',message:{content:null}}]})});
  await expect(complete({...settings,maxOutputTokens:8192},'mock',[])).rejects.toThrow('8192');
  expect(fetch).toHaveBeenCalledTimes(2);
  fetch.mockResolvedValue({ok:true,json:async()=>({usage:{completion_tokens:4097},choices:[{message:{content:'[]'}}]})});
  await expect(complete({...settings,maxOutputTokens:4096},'mock',[])).rejects.toThrow('超过上限');
  await expect(complete({...settings,maxOutputTokens:0},'mock',[])).rejects.toThrow('Token');expect(fetch).toHaveBeenCalledTimes(3);
});

describe('Google AI Studio & OpenAI compatibility', () => {
  const aiStudio = { ...settings, baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', textModel: 'gemini-3.5-flash' };

  it('uses reasoning_effort=none on Google AI Studio without OpenRouter fields', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: '[]' } }] }) });
    vi.stubGlobal('fetch', fetch);
    expect(await complete(aiStudio, 'gemini-3.5-flash', [], { name: 'x', schema: { type: 'object' } })).toEqual([]);
    const body = JSON.parse(fetch.mock.calls[0]![1].body);
    expect(body).toMatchObject({ model: 'gemini-3.5-flash', reasoning_effort: 'none', temperature: 0.1, max_tokens: 1500 });
    expect(body.reasoning).toBeUndefined();
    expect(body.provider).toBeUndefined();
  });

  it('falls back once when a Google AI Studio model rejects reasoning_effort=none and caches omit', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ error: { code: 400, message: 'Request contains an invalid argument.' } }]), { status: 400 }))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: '{"ok":1}' } }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: '{"ok":2}' } }] }) });
    vi.stubGlobal('fetch', fetch);

    expect(await complete(aiStudio, 'gemini-3.5-flash-lite', [])).toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[0]![1].body).reasoning_effort).toBe('none');
    expect('reasoning_effort' in JSON.parse(fetch.mock.calls[1]![1].body)).toBe(false);

    expect(await complete(aiStudio, 'gemini-3.5-flash-lite', [])).toEqual({ ok: 2 });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect('reasoning_effort' in JSON.parse(fetch.mock.calls[2]![1].body)).toBe(false);
  });

  it('maps Google AI Studio HTTP 400 invalid API key errors to 401 without retrying', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ error: { code: 400, message: 'Please pass a valid API key' } }]), { status: 400 }));
    vi.stubGlobal('fetch', fetch);
    await expect(complete(aiStudio, 'gemini-3.5-flash', [])).rejects.toMatchObject({ status: 401, message: expect.stringContaining('API Key 无效') });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('resolves Google AI Studio base URLs missing /openai to /v1beta/openai', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ id: 'models/gemini-3.5-flash' }] }) });
    vi.stubGlobal('fetch', fetch);
    await listModels({ ...aiStudio, baseUrl: 'https://generativelanguage.googleapis.com/v1beta' });
    expect(fetch.mock.calls[0]![0]).toBe('https://generativelanguage.googleapis.com/v1beta/openai/models');
    expect(fetch.mock.calls[0]![1].headers['Content-Type']).toBeUndefined();
    expect(fetch.mock.calls[0]![1].referrerPolicy).toBe('no-referrer');
  });

  it('falls back from OpenRouter reasoning switch on generic endpoints returning HTTP 400', async () => {
    const generic = { ...settings, baseUrl: 'https://proxy.example.com/v1' };
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Unknown field reasoning' } }), { status: 400 }))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: '[]' } }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: '[]' } }] }) });
    vi.stubGlobal('fetch', fetch);
    expect(await complete(generic, 'custom-gemini', [])).toEqual([]);
    expect(JSON.parse(fetch.mock.calls[0]![1].body).reasoning).toEqual({ enabled: false });
    expect(JSON.parse(fetch.mock.calls[1]![1].body).reasoning_effort).toBe('none');
    expect(await complete(generic, 'custom-gemini', [])).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(JSON.parse(fetch.mock.calls[2]![1].body).reasoning_effort).toBe('none');
  });

  it('strips <thought> and <think> tags before parsing JSON', () => {
    expect(parseJson('<thought>internal notes</thought>\n```json\n{"ok":true}\n```')).toEqual({ ok: true });
    expect(parseJson('<think>reasoning</think>{"ok":2}')).toEqual({ ok: 2 });
  });
});
