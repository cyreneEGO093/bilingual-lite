// SPDX-License-Identifier: GPL-3.0-only
import { clampFloating, FLOATING_GAP, visibleViewport, type Point } from './floating-layout';
import { scaleControlCss, setControlScale } from './ui-scale';
const DEFAULT_INSET=20;
export function createFloatingControls(){
  const host=document.createElement('div');host.dataset.blOwned='controls';
  Object.assign(host.style,{position:'fixed',zIndex:'2147483647',width:'max-content',boxSizing:'border-box',padding:'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)'});
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>
    :host{all:initial}*{box-sizing:border-box}[hidden]{display:none!important}
    .panel{max-width:100%;padding:6px;border:1px solid #d5e4d7;border-radius:16px;background:#f8fbf8;box-shadow:0 3px 16px #0003;overflow:auto}
    .row{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:5px}
    button,select{font:14px system-ui;cursor:pointer;min-height:42px;max-width:100%;border:1px solid #cdd7cc;border-radius:20px;padding:10px 12px;background:#fff;color:#243c32}
    button:focus-visible,select:focus-visible{outline:2px solid #d89017;outline-offset:-2px}button:disabled,select:disabled{opacity:.55}
    #text-toggle,#controls-expand{background:#245d48;color:white;border-color:#245d48}
    .small{min-width:36px;padding:6px;font-size:12px}#controls-move,#controls-expand{touch-action:none;user-select:none}#controls-move{cursor:move}
    #controls-expand{display:block;margin-left:auto;width:48px;height:48px;padding:0;border-radius:50%;box-shadow:0 3px 16px #0003;font-size:20px}
    p{position:absolute;bottom:100%;right:0;pointer-events:none;font:13px/1.5 system-ui;width:max-content;max-width:min(280px,calc(100vw - 24px));margin:0 0 8px;overflow-wrap:anywhere;background:#fff;color:#243c32;border-radius:10px;padding:10px;box-shadow:0 2px 16px #0002}p:empty{display:none}
    .menu{position:fixed;z-index:1;min-width:112px;padding:4px;border:1px solid #cdd7cc;border-radius:10px;background:#f8fbf8;box-shadow:0 4px 16px #0003}
    .menu button{display:block;width:100%;min-height:34px;padding:6px 12px;border:0;border-radius:7px;background:transparent;text-align:left;font:13px system-ui;color:#243c32;white-space:nowrap}
    .menu button:hover,.menu button:focus-visible{background:#e3eee6}
    #images-pick,#controls-more{display:none}
    .menu{max-width:calc(100vw - 24px)}.menu button{white-space:normal}.menu small{display:block;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#526e5e}
    @media(any-pointer:coarse),(max-width:600px){#images-pick,#controls-more{display:block}.menu button{min-height:44px;font-size:14px}}
    @media(pointer:coarse),(max-width:600px){button,select{min-height:44px;font-size:16px}.small{min-width:44px}#images-page{display:none}}
  </style><p role="status" aria-live="polite"></p><div class="panel" id="controls-panel"><div class="row">
    <select id="text-scope" aria-label="网页翻译范围"><option value="viewport">滚动翻译</option><option value="page">整页翻译</option></select>
    <button id="text-toggle" title="Alt+Shift+T">译 · 开启翻译</button><button id="text-mode" hidden>仅看译文</button><button id="text-retry" hidden>重试未完成</button>
    <button id="images-page" title="逐张翻译当前已加载的图片，可能增加 API 用量；再次点击停止">翻译整页图片</button>
    <button id="images-pick" title="点选一张图片打开工具栏">选图</button>
    <button id="controls-more" class="small" aria-label="更多悬浮窗操作" aria-haspopup="menu" aria-expanded="false" aria-controls="controls-menu">更多</button>
    <button id="controls-move" class="small" title="拖动移动；方向键微调" aria-label="移动翻译工具">⠿</button><button id="controls-collapse" class="small" aria-label="收起翻译工具">收起</button>
  </div></div><button id="controls-expand" hidden aria-label="展开翻译工具" aria-controls="controls-panel" aria-expanded="false" title="点击展开；拖动移动">译</button>
  <div id="controls-menu" class="menu" role="menu" hidden>
    <button id="controls-hide" type="button" role="menuitem">暂时隐藏<small>刷新页面后恢复</small></button>
    <button id="controls-exclude" type="button" role="menuitem">在此网站不再显示悬浮窗<small></small></button>
  </div>`;
  scaleControlCss(root);
  document.documentElement.append(host);
  const button=root.querySelector<HTMLButtonElement>('#text-toggle')!,status=root.querySelector('p')!,panel=root.querySelector<HTMLElement>('.panel')!;
  const mode=root.querySelector<HTMLButtonElement>('#text-mode')!,retry=root.querySelector<HTMLButtonElement>('#text-retry')!,scopeSelect=root.querySelector<HTMLSelectElement>('#text-scope')!;
  const launcher=root.querySelector<HTMLButtonElement>('#controls-expand')!,handle=root.querySelector<HTMLButtonElement>('#controls-move')!;
  const imagesButton=root.querySelector<HTMLButtonElement>('#images-page')!;
  const pickButton=root.querySelector<HTMLButtonElement>('#images-pick')!;
  const more=root.querySelector<HTMLButtonElement>('#controls-more')!;
  const excludeButton=root.querySelector<HTMLButtonElement>('#controls-exclude')!;
  excludeButton.querySelector('small')!.textContent=location.hostname;
  const menu=root.querySelector<HTMLElement>('#controls-menu')!,hideButton=root.querySelector<HTMLButtonElement>('#controls-hide')!;
  let scale=1;
  // Both shapes share the same bottom-right corner in visual viewport coordinates.
  let corner:{right:number;bottom:number}|undefined,screenWidth=0;
  const isDesktop=()=>!(typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches);
  let expanded=!(!isDesktop()||innerWidth<=600),hidden=false,anchor:{x:number;y:number}|undefined,frame=0,disposed=false,dragging=false,ignoreClickUntil=0;
  let statusTimer:ReturnType<typeof setTimeout>|undefined,cancelDrag:(()=>void)|undefined;
  const closeMenu=()=>{menu.hidden=true;more.setAttribute('aria-expanded','false');};
  const setExpanded=(value:boolean)=>{expanded=value;closeMenu();panel.hidden=!value;launcher.hidden=value;launcher.setAttribute('aria-expanded',String(value));position();};
  const setHidden=(value:boolean)=>{
    hidden=value;closeMenu();
    if(value){cancelDrag?.();host.hidden=true;host.style.setProperty('display','none','important');}
    else{host.hidden=false;host.style.removeProperty('display');position();}
  };
  function position(){
    frame=0;if(disposed||dragging||hidden)return;const view=visibleViewport();
    // Leave room for the launcher's inset on the right and the minimum
    // viewport gap on the left, even when the expanded panel wraps.
    host.style.maxWidth=`${Math.max(48*scale,Math.min(440*scale,view.width-DEFAULT_INSET-FLOATING_GAP))}px`;
    panel.style.maxHeight=`${Math.max(44*scale,view.height-2*FLOATING_GAP)}px`;
    const size=host.getBoundingClientRect();
    if(Math.abs(screenWidth-view.width)>1){corner=undefined;screenWidth=view.width;}
    // Choose the initial position once. A larger panel can be clamped without
    // overwriting the launcher position, including while the keyboard is open.
    corner??=anchor ? {
      right:12+size.width+anchor.x*Math.max(0,view.width-size.width-24),
      bottom:12+size.height+anchor.y*Math.max(0,view.height-size.height-24)
    } : {
      right:view.width-DEFAULT_INSET,
      bottom:isDesktop()&&view.width>600 ? view.height-DEFAULT_INSET : view.height*.6+48*scale
    };
    const preferred={left:view.left+corner.right-size.width,top:view.top+corner.bottom-size.height};
    const p=clampFloating(preferred,size,view);
    host.style.left=`${p.left}px`;host.style.top=`${p.top}px`;
  }
  function schedule(){if(!disposed&&!frame)frame=requestAnimationFrame(position);}
  function remember(point:Point){
    const v=visibleViewport(),size=host.getBoundingClientRect();
    corner={right:point.left-v.left+size.width,bottom:point.top-v.top+size.height};
    anchor={
      x:Math.max(0,Math.min(1,(point.left-v.left-12)/Math.max(1,v.width-size.width-24))),
      y:Math.max(0,Math.min(1,(point.top-v.top-12)/Math.max(1,v.height-size.height-24)))
    };
  }
  function startDrag(event:PointerEvent){
    if(event.button!==0)return;closeMenu();cancelDrag?.();ignoreClickUntil=0;const target=event.currentTarget as HTMLElement,start=host.getBoundingClientRect(),x=event.clientX,y=event.clientY;let moved=false;
    target.setPointerCapture(event.pointerId);
    const move=(e:PointerEvent)=>{if(e.pointerId!==event.pointerId)return;if(!moved&&Math.hypot(e.clientX-x,e.clientY-y)<6)return;moved=dragging=true;const p=clampFloating({left:start.left+e.clientX-x,top:start.top+e.clientY-y},{width:host.offsetWidth,height:host.offsetHeight},visibleViewport());host.style.left=`${p.left}px`;host.style.top=`${p.top}px`;remember(p);};
    const end=()=>{if(moved)ignoreClickUntil=Date.now()+400;dragging=false;target.removeEventListener('pointermove',move);target.removeEventListener('pointerup',end);target.removeEventListener('pointercancel',end);target.removeEventListener('lostpointercapture',end);if(target.hasPointerCapture(event.pointerId))target.releasePointerCapture(event.pointerId);cancelDrag=undefined;schedule();};
    cancelDrag=end;target.addEventListener('pointermove',move);target.addEventListener('pointerup',end);target.addEventListener('pointercancel',end);target.addEventListener('lostpointercapture',end);
  }
  function openMenu(event:MouseEvent){
    if((event.type==='contextmenu'&&!isDesktop())||hidden)return;
    event.preventDefault();event.stopPropagation();
    menu.hidden=false;
    more.setAttribute('aria-expanded','true');
    const rect=more.getBoundingClientRect();
    const x=event.type==='click'?rect.left:event.clientX,y=event.type==='click'?rect.top:event.clientY;
    const view=visibleViewport(),size={width:menu.offsetWidth||112,height:menu.offsetHeight||42};
    const preferred={
      left:x+size.width+12>view.left+view.width?x-size.width:x,
      top:y+size.height+12>view.top+view.height?y-size.height:(event.type==='click'?rect.bottom:y)
    };
    const p=clampFloating(preferred,size,view);
    menu.style.left=`${p.left}px`;menu.style.top=`${p.top}px`;
    hideButton.focus({preventScroll:true});
  }
  launcher.addEventListener('pointerdown',startDrag);handle.addEventListener('pointerdown',startDrag);
  panel.addEventListener('contextmenu',openMenu);launcher.addEventListener('contextmenu',openMenu);
  more.addEventListener('click',e=>menu.hidden?openMenu(e):closeMenu());
  excludeButton.addEventListener('click',closeMenu);
  pickButton.addEventListener('click',()=>setExpanded(false));
  menu.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();});
  hideButton.addEventListener('click',()=>setHidden(true));
  launcher.addEventListener('click',()=>{if(Date.now()>=ignoreClickUntil){setExpanded(true);button.focus({preventScroll:true});}});
  root.querySelector('#controls-collapse')!.addEventListener('click',()=>{setExpanded(false);launcher.focus({preventScroll:true});});
  handle.addEventListener('keydown',e=>{const d:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},direction=d[e.key];if(!direction)return;e.preventDefault();const r=host.getBoundingClientRect(),step=e.shiftKey?10:1;remember(clampFloating({left:r.left+direction[0]*step,top:r.top+direction[1]*step},r,visibleViewport()));schedule();});
  root.addEventListener('keydown',e=>{if((e as KeyboardEvent).key==='Escape'){if(!menu.hidden){e.stopPropagation();closeMenu();(expanded?button:launcher).focus({preventScroll:true});return;}setExpanded(false);launcher.focus({preventScroll:true});}});
  const onOutsidePointer=(event:PointerEvent)=>{if(!menu.hidden&&!event.composedPath().includes(menu)&&!event.composedPath().includes(more))closeMenu();};
  const onWindowKey=(event:KeyboardEvent)=>{if(!menu.hidden&&event.key==='Escape'){event.preventDefault();event.stopPropagation();closeMenu();(expanded?button:launcher).focus({preventScroll:true});}};
  const scrolled=()=>{closeMenu();schedule();};
  const resized=()=>{closeMenu();cancelDrag?.();schedule();};
  window.addEventListener('pointerdown',onOutsidePointer,true);window.addEventListener('blur',closeMenu);window.addEventListener('keydown',onWindowKey);
  window.addEventListener('scroll',scrolled,true);window.addEventListener('resize',resized);
  window.visualViewport?.addEventListener('resize',resized);window.visualViewport?.addEventListener('scroll',scrolled);
  const resizeObserver=typeof ResizeObserver!=='undefined'?new ResizeObserver(schedule):undefined;resizeObserver?.observe(host);
  setExpanded(expanded);
  return {host,root,button,status,mode,retry,scopeSelect,imagesButton,pickButton,excludeButton,setHidden,show:()=>setHidden(false),hide:()=>setHidden(true),isHidden:()=>hidden,setScale:(percent:number)=>{cancelDrag?.();scale=percent/100;setControlScale(host,percent);position();},showStatus:(message:string)=>{clearTimeout(statusTimer);status.textContent=message;schedule();statusTimer=setTimeout(()=>{status.textContent='';schedule();},3000);},destroy:()=>{disposed=true;cancelDrag?.();cancelAnimationFrame(frame);clearTimeout(statusTimer);resizeObserver?.disconnect();window.removeEventListener('pointerdown',onOutsidePointer,true);window.removeEventListener('blur',closeMenu);window.removeEventListener('keydown',onWindowKey);window.removeEventListener('scroll',scrolled,true);window.removeEventListener('resize',resized);window.visualViewport?.removeEventListener('resize',resized);window.visualViewport?.removeEventListener('scroll',scrolled);host.remove();}};
}
