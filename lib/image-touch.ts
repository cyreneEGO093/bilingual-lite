// SPDX-License-Identifier: GPL-3.0-only
import type { ImageTarget } from './image-capture';
export function eligibleImage(target:ImageTarget,touch=false){
  if(!touch)return target.clientWidth>300&&target.clientHeight>300;
  const w=target instanceof HTMLImageElement?target.naturalWidth:target.width;
  return target.clientWidth>=160&&target.clientHeight>=100&&w>=300;
}
/** The picker owns only the next deliberate image click. Never take over a
 * touch gesture or prevent the browser's image/link context menu. */
export function installImagePicker(show:(target:ImageTarget)=>void) {
  const host=document.createElement('div');
  host.dataset.blOwned='image-picker';
  Object.assign(host.style,{position:'fixed',bottom:'max(12px,env(safe-area-inset-bottom))',
    left:'50%',transform:'translateX(-50%)',width:'max-content',maxWidth:'calc(100vw - 24px)',zIndex:'2147483647'});
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>:host{all:initial}div{display:flex;align-items:center;gap:10px;padding:5px 6px 5px 14px;
    background:#183f31;color:white;border-radius:16px;box-shadow:0 3px 18px #0003;font:14px/1.4 system-ui}
    button{cursor:pointer;flex:none;border:0;border-radius:12px;min-height:44px;padding:8px 14px;background:#fff;color:#245d48;font:inherit}</style>
    <div><span role="status"></span><button type="button">取消</button></div>`;
  const hint=root.querySelector('span')!;
  function cancel(){
    host.remove();
    window.removeEventListener('click',choose,true);
    window.removeEventListener('keydown',escape,true);
    window.removeEventListener('contextmenu',cancel,true);
    window.removeEventListener('pagehide',cancel);
  }
  function escape(e:KeyboardEvent){if(e.key==='Escape') cancel();}
  function choose(event:MouseEvent) {
    if(event.button!==0 || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    const t=event.target;
    if(!(t instanceof HTMLImageElement || t instanceof HTMLCanvasElement) || t.closest('[data-bl-owned]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(!eligibleImage(t,true)){
      hint.textContent='图片太小或尚未加载，请重新点选';
      return;
    }
    cancel();
    show(t);
  }
  root.querySelector('button')!.addEventListener('click',cancel);
  function start(){
    hint.textContent='点选图片打开工具栏';
    document.documentElement.append(host);
    window.addEventListener('click',choose,true);
    window.addEventListener('keydown',escape,true);
    window.addEventListener('contextmenu',cancel,{capture:true,passive:true});
    window.addEventListener('pagehide',cancel);
  }
  return {start,cancel,active:()=>host.isConnected};
}
