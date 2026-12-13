// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, expect, it, vi } from 'vitest';
import { eligibleImage, installImagePicker } from '../lib/image-touch';

let picker:ReturnType<typeof installImagePicker>;
afterEach(()=>{picker.cancel();vi.useRealTimers();document.body.innerHTML='';});
function fixture(){
  document.body.innerHTML='<a href="#image"><img></a>';
  const img=document.querySelector('img')!;
  Object.defineProperties(img,{clientWidth:{value:280},clientHeight:{value:200},naturalWidth:{value:1000}});
  const show=vi.fn();
  picker=installImagePicker(show);
  return {img,show};
}
function click(t:Element){
  const event=new MouseEvent('click',{bubbles:true,cancelable:true});
  t.dispatchEvent(event);
  return event.defaultPrevented;
}
it('supports phone-sized images without enabling small desktop hover targets',()=>{
  const {img}=fixture();
  expect(eligibleImage(img,true)).toBe(true);
  expect(eligibleImage(img)).toBe(false);
});
it.each([false,true])('leaves long press and the browser menu alone (picker %s)',active=>{
  vi.useFakeTimers();
  const {img,show}=fixture();
  if(active) picker.start();
  const event=Object.assign(new Event('pointerdown',{bubbles:true,cancelable:true}),{pointerType:'touch',isPrimary:true,pointerId:1});
  img.dispatchEvent(event);
  vi.advanceTimersByTime(900);
  const menu=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});
  const listener=vi.fn();
  img.addEventListener('contextmenu',listener);
  img.dispatchEvent(menu);
  expect(listener).toHaveBeenCalledOnce();
  expect(event.defaultPrevented||menu.defaultPrevented).toBe(false);
  expect(picker.active()).toBe(false);
  expect(show).not.toHaveBeenCalled();
});
it('captures exactly one image link only after explicit activation',()=>{
  const {img,show}=fixture();
  expect(click(img)).toBe(false);
  picker.start();
  window.dispatchEvent(new Event('scroll'));
  expect(show).not.toHaveBeenCalled();
  expect(click(img)).toBe(true);
  expect(show).toHaveBeenCalledExactlyOnceWith(img);
  expect(click(img)).toBe(false);
});
it('allows retrying a small image, cancelling and escaping',()=>{
  const {img,show}=fixture();
  picker.start();
  const small=document.body.appendChild(document.createElement('img'));
  expect(click(small)).toBe(true);
  expect(picker.active()).toBe(true);
  document.querySelector('[data-bl-owned=image-picker]')!.shadowRoot!.querySelector('button')!.click();
  expect(click(img)).toBe(false);
  picker.start();
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  expect(click(img)).toBe(false);
  expect(show).not.toHaveBeenCalled();
});
