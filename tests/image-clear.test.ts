// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, expect, it, vi } from 'vitest';
import { installImageUI } from '../lib/image-ui';
import type { Bubble, Snippet } from '../lib/image-api';
import type { Region } from '../lib/image-geometry';

vi.mock('../lib/image-capture',async original=>({...await original<object>(),captureImage:vi.fn(async()=> 'data:image/jpeg;base64,MOCK')}));
let select:((crop?:Region)=>void)|undefined;
vi.mock('../lib/image-snip',()=>({selectRegion:(_target:unknown,cb:(crop?:Region)=>void)=>{select=cb;return ()=>{select=undefined;};}}));
const bubbles:Bubble[]=[{original:'Hello',translated:'你好',bbox:[100,100,250,250]}];
const uis:ReturnType<typeof installImageUI>[]=[];
afterEach(()=>{uis.splice(0).forEach(ui=>ui.destroy());vi.unstubAllGlobals();vi.restoreAllMocks();document.body.innerHTML='';select=undefined;});
function setup(duplicate=false){
  vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}});
  vi.stubGlobal('requestAnimationFrame',()=>1);vi.stubGlobal('cancelAnimationFrame',()=>{});
  vi.stubGlobal('matchMedia',()=>({matches:false}));
  document.body.innerHTML='<div><img src="https://example.test/one.png"></div><div><img src="https://example.test/two.png"></div>';
  const images=[...document.images];
  for(const img of images){
    for(const [key,value] of Object.entries({clientWidth:800,clientHeight:500,naturalWidth:800,naturalHeight:500,complete:true,currentSrc:duplicate?images[0]!.src:img.src}))Object.defineProperty(img,key,{value});
    vi.spyOn(img,'getBoundingClientRect').mockReturnValue({x:0,y:0,left:0,top:0,right:800,bottom:500,width:800,height:500,toJSON:()=>({})});
  }
  const transport={fetchImage:vi.fn(async()=>''),full:vi.fn(async()=>bubbles),snippet:vi.fn(async()=>({original:'Crop',translated:'局部译文'}))};
  const report=vi.fn(),ui=installImageUI(transport,report);uis.push(ui);
  const root=document.querySelector('[data-bl-owned=image-button]')!.shadowRoot!;
  const button=(id:string)=>root.querySelector<HTMLButtonElement>('#'+id)!;
  const overlay=(i=0)=>images[i]!.parentElement!.querySelector('[data-bl-owned=image-overlay]');
  return {images,transport,report,ui,button,overlay};
}
const flush=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
it('deletes full and crop results, keeps other images, and retranslates without stale cache',async()=>{
  const {ui,images,transport,button,overlay}=setup();
  ui.contextTranslate(images[1]!.src);await flush();ui.contextTranslate(images[0]!.src);await flush();
  button('snip').click();select!({left:.6,top:.6,width:.3,height:.3});await flush();
  expect(overlay()!.shadowRoot!.querySelectorAll('.bubble')).toHaveLength(2);
  button('clear').click();expect((overlay() as HTMLElement).hidden).toBe(true);
  button('clear').click();expect((overlay() as HTMLElement).hidden).toBe(false);
  button('adjust').click();button('discard').click();
  expect(overlay()).toBeNull();expect(overlay(1)).not.toBeNull();
  expect(button('clear').disabled).toBe(true);expect(button('discard').disabled).toBe(true);
  expect(button('adjust').hidden).toBe(true);expect(button('reset-layout').hidden).toBe(true);
  expect(transport.full).toHaveBeenCalledTimes(2);
  button('full').click();await flush();expect(transport.full).toHaveBeenCalledTimes(3);
  expect(overlay()!.shadowRoot!.querySelectorAll('.bubble')).toHaveLength(1);
});
it.each(['full','snippet'] as const)('clearing during %s ignores late results without unlocking a newer request',async mode=>{
  const {ui,images,transport,button,overlay}=setup();
  let oldResolve!:(v:Bubble[]|Snippet)=>void,newResolve!:(v:Bubble[])=>void;
  if(mode==='full')transport.full.mockImplementationOnce(()=>new Promise(r=>{oldResolve=r as typeof oldResolve;}));
  ui.contextTranslate(images[0]!.src);await flush();
  if(mode==='snippet'){transport.snippet.mockImplementationOnce(()=>new Promise(r=>{oldResolve=r as typeof oldResolve;}));button('snip').click();select!({left:.6,top:.6,width:.3,height:.3});await flush();}
  expect(button('discard').disabled).toBe(false);button('discard').click();expect(overlay()).toBeNull();
  transport.full.mockImplementationOnce(()=>new Promise(r=>{newResolve=r;}));button('full').click();await flush();
  oldResolve(mode==='full'?bubbles:{original:'Old crop',translated:'旧结果'});await flush();
  expect(overlay()).toBeNull();expect(button('full').disabled).toBe(true);
  newResolve(bubbles);await flush();expect(overlay()).not.toBeNull();expect(button('full').disabled).toBe(false);
});
it('keeps split edits per image across grouping, cache reuse, and partial crop replacement',async()=>{
  const {ui,images,transport,button,overlay}=setup(true);
  const rows:Bubble[]=[
    {original:'A',translated:'甲',bbox:[100,100,240,290]},
    {original:'B',translated:'乙',bbox:[200,110,340,280]},
    {original:'C',translated:'丙',bbox:[600,80,760,190]},
    {original:'D',translated:'丁',bbox:[700,80,830,190]}
  ];
  transport.full.mockResolvedValue(rows);
  const nodes=(i=0)=>Array.from(overlay(i)!.shadowRoot!.querySelectorAll<HTMLElement>('.bubble'));
  const labels=(i=0)=>nodes(i).map(n=>n.title);
  const toggle=()=>button('group-dialogue').click();
  ui.contextTranslate(images[0]!.src);await flush();
  expect(labels()).toEqual(['A\nB','C\nD']);
  expect(button('group-dialogue').hidden).toBe(false);
  toggle();
  expect(labels()).toEqual(['A','B','C','D']);
  vi.spyOn(overlay()!,'getBoundingClientRect').mockReturnValue({width:800,height:500} as DOMRect);
  const before=nodes()[0]!.style.left;
  nodes()[0]!.querySelector('.move-handle')!.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
  const moved=nodes()[0]!.style.left;
  expect(moved).not.toEqual(before);
  toggle();toggle();expect(nodes()[0]!.style.left).toEqual(moved);
  ui.contextTranslate(images[1]!.src);await flush();
  expect(labels(1)).toEqual(['A\nB','C\nD']);
  expect(labels()).toEqual(['A','B','C','D']);
  ui.contextTranslate(images[0]!.src);await flush();
  toggle();button('snip').click();select!({left:.08,top:.21,width:.24,height:.17});await flush();
  expect(labels()).toEqual(['A','C\nD','Crop']);
  toggle();expect(labels()).toEqual(['A','C','D','Crop']);
  expect(nodes()[0]!.style.left).toEqual(moved);
  button('reset-layout').click();expect(nodes()[0]!.style.left).toEqual(before);
  expect(transport.full).toHaveBeenCalledTimes(1);
  expect(transport.snippet).toHaveBeenCalledTimes(1);
  expect(rows.map(b=>b.original)).toEqual(['A','B','C','D']);
});
it('skips a cleared target waiting in the current page-image batch',async()=>{
  const {ui,images,transport,button,overlay}=setup();
  ui.contextTranslate(images[1]!.src);await flush();
  let resolve!:(value:Bubble[])=>void;transport.full.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
  ui.translatePage();await flush();button('discard').click();expect(overlay(1)).toBeNull();
  resolve(bubbles);await flush();expect(overlay()).not.toBeNull();expect(overlay(1)).toBeNull();
  expect(transport.full).toHaveBeenCalledTimes(2);
});
