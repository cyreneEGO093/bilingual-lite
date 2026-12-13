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
it.each([1,2])('keeps padded English rows in a single translation item at %dx',scale=>{
  const result=groupOcr({width:600*scale,height:420*scale,lines:[
    {text:'WORK HERE',rect:[104,63,277,93]},
    {text:'I',rect:[90,40,105,68]},
    {text:'CURRENTLY',rect:[110,39,285,68]},
    {text:'AT CITY HALL',rect:[86,86,294,118]},
    {text:'TO HELP',rect:[125,112,253,141]},
    {text:'MY FAMILY.',rect:[112,137,268,167]},
    {text:'ANOTHER',rect:[365,44,515,74]},
    {text:'PANEL',rect:[391,68,487,98]}
  ].map(l=>({...l,rect:l.rect.map(n=>n*scale) as [number,number,number,number]}))});
  expect(result.map(b=>b.original)).toEqual(['I CURRENTLY\nWORK HERE\nAT CITY HALL\nTO HELP\nMY FAMILY.','ANOTHER\nPANEL']);
});
it('does not join separated words, different text sizes, or vertical Japanese text on the same baseline',()=>{
  const result=groupOcr({width:500,height:400,lines:[
    {text:'LEFT',rect:[10,60,81,81]},{text:'RIGHT',rect:[100,61,188,81]},
    {text:'HEADER',rect:[10,82,85,125]},{text:'右',rect:[189,34,205,81]}
  ]});
  expect(result.map(b=>b.original)).toEqual(['右','LEFT','RIGHT','HEADER']);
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
