// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createOcrEngine } from '../lib/ocr-engine';

vi.mock('wxt/browser',()=>({browser:{runtime:{getURL:(path:string)=>'moz-extension://test'+path}}}));
class MockWorker {
  static all:MockWorker[]=[];
  constructor(){MockWorker.all.push(this);}
  postMessage=vi.fn();
  terminate=vi.fn();
  onmessage?: (event:unknown)=>void;
  finish(){this.onmessage?.({data:{ok:true,data:{width:1,height:1,lines:[]}}});}
}
beforeEach(()=>{vi.useFakeTimers();MockWorker.all=[];vi.stubGlobal('Worker',MockWorker);});
afterEach(()=>{vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();});
it('starts lazily, queues across callers, and releases the worker after 20 idle seconds',async()=>{
  const recognize=createOcrEngine();
  expect(MockWorker.all.length).toBe(0);
  const first=recognize('one'),second=recognize('two');
  await vi.advanceTimersByTimeAsync(0);
  const worker=MockWorker.all[0]!;
  expect(worker.postMessage.mock.calls).toEqual([['one']]);
  worker.finish();await first;
  await vi.advanceTimersByTimeAsync(0);
  expect(worker.postMessage.mock.calls).toEqual([['one'],['two']]);
  worker.finish();await second;
  await vi.advanceTimersByTimeAsync(19999);expect(worker.terminate).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);expect(worker.terminate).toHaveBeenCalledTimes(1);
  const third=recognize('three');
  await vi.advanceTimersByTimeAsync(0);
  expect(MockWorker.all.length).toBe(2);
  MockWorker.all[1]!.finish();await third;
});
it('rejects a hung job, bounds pending captures and uses a fresh worker after timeout',async()=>{
  const recognize=createOcrEngine();
  const results=[1,2,3,4].map(i=>recognize(String(i)));
  expect(()=>recognize('5')).toThrow('正忙');
  const first=expect(results[0]).rejects.toThrow('超时');
  await vi.advanceTimersByTimeAsync(90000);
  await first;
  expect(MockWorker.all[0]!.terminate).toHaveBeenCalledTimes(1);
  for(const result of results.slice(1)){
    await vi.advanceTimersByTimeAsync(0);MockWorker.all[1]!.finish();await result;
  }
});
