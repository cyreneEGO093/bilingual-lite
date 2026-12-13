// SPDX-License-Identifier: GPL-3.0-only
import {it,expect,vi} from 'vitest';
import {groupOcr,type OcrBlock} from '../lib/ocr-group';
import {translateBlocks} from '../lib/ocr-translation';
import type {TextItem} from '../lib/text-api';

it('groups adjacent Japanese columns right to left and maps pixels to overlay coordinates',()=>{
  expect(groupOcr({width:500,height:1000,lines:[
    {text:'です',rect:[280,110,300,190]},{text:'晴れ',rect:[302,100,322,200]},
    {text:'晴れ',rect:[302,100,322,200]},{text:'次',rect:[60,400,80,500]}
  ]})).toEqual([{original:'晴れ\nです',bbox:[100,560,200,644]},{original:'次',bbox:[400,120,500,160]}]);
});
it('combines close horizontal rows, keeping distant and differently oriented text separate',()=>{
  const result=groupOcr({width:800,height:600,lines:[
    {text:'NEXT',rect:[30,50,110,70]},{text:'HELLO',rect:[30,25,111,45]},
    {text:'右',rect:[115,25,133,100]},{text:'far',rect:[30,500,110,520]}
  ]});
  expect(result.map(b=>b.original)).toEqual(['右','HELLO\nNEXT','far']);
});
it('refuses oversized OCR results rather than silently truncating a page',()=>{
  expect(()=>groupOcr({width:400,height:900,lines:Array.from({length:61},(_,i)=>({
    text:String(i),rect:[5,i*10,15,i*10+4]
  }))})).toThrow('60');
});
const blocks=(n:number,size=1):OcrBlock[]=>Array.from({length:n},(_,i)=>({original:String(i).repeat(size),bbox:[10,90,80,130]}));
const translate=async(items:TextItem[])=>items.map(item=>({id:item.id,translated:'translation '+item.id})).reverse();
it('sends only ID and text, uses six-item batches, and matches out-of-order translations',async()=>{
  const call=vi.fn(translate);
  const result=await translateBlocks(blocks(7),call,()=>true);
  expect(call.mock.calls.map(([items])=>items.length)).toEqual([6,1]);
  expect(call.mock.calls[0]![0][0]).toEqual({id:'0',text:'0'});
  expect(result[0]).toEqual({original:'0',translated:'translation 0',bbox:[10,90,80,130]});
});
it('honors text limits and aborts later requests when an image is discarded',async()=>{
  const call=vi.fn(translate);
  await translateBlocks(blocks(4,650),call,()=>true);
  expect(call.mock.calls.map(([items])=>items.length)).toEqual([2,2]);
  call.mockClear();
  expect(await translateBlocks(blocks(10),call,()=>!call.mock.calls.length)).toEqual([]);
  expect(call).toHaveBeenCalledTimes(1);
});
it('sends no request on an empty recognition result and rejects missing IDs',async()=>{
  const empty=vi.fn(async()=>[]);
  expect(await translateBlocks([],empty,()=>true)).toEqual([]);
  expect(empty).not.toHaveBeenCalled();
  await expect(translateBlocks(blocks(1),empty,()=>true)).rejects.toThrow('缺少译文');
});
