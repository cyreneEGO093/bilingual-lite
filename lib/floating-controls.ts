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
    .panel{
      width:388px;max-width:100%;padding:9px 9px 5px;border:1px solid #cfdfd8;border-radius:16px;
      background:#fff;box-shadow:0 4px 18px #153e3021,0 1px 3px #153e300d;overflow:auto;
      font:14px/1.4 system-ui,sans-serif;container-type:inline-size;direction:ltr;color-scheme:light
    }
    button,select{
      font:inherit;cursor:pointer;min-width:0;min-height:38px;max-width:100%;border:0;border-radius:9px;
      padding:5px 8px;background:transparent;color:#27483d;display:flex;align-items:center;justify-content:center;
      gap:5px;overflow-wrap:anywhere;margin:0
    }
    button:focus-visible,select:focus-visible{outline:2px solid #d89017;outline-offset:-2px}
    button:disabled,select:disabled{opacity:.55;cursor:default}
    svg{
      display:block;width:17px;height:17px;pointer-events:none;flex-shrink:0;
      fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round
    }
    .main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.18fr);gap:7px}
    .scope{position:relative;display:flex;min-width:0}
    .scope svg{position:absolute;right:9px;top:50%;transform:translateY(-50%);width:15px;color:#476459}
    #text-scope{appearance:none;width:100%;padding:5px 26px 5px 8px;text-align:center;text-align-last:center}
    #text-scope,#text-mode{background:#eff5f1;border:1px solid #dee9e2}
    #text-toggle,#controls-expand{background:#1d634e;color:white;font-weight:600}
    #text-mode{grid-column:1/-1}
    #text-retry{grid-column:1/-1;color:#8a4d10;background:#fff6e5}
    @container (min-width:20em){
      .main:has(#text-mode:not([hidden])){grid-template-columns:1fr 1.12fr .82fr;gap:5px}
      .main:has(#text-mode:not([hidden])) button{padding-inline:4px}
      .main:has(#text-mode:not([hidden])) #text-scope{padding-inline:4px 22px}
      .main:has(#text-mode:not([hidden])) .scope svg{right:6px}
      #text-mode{grid-column:auto}
    }
    .work-row{display:flex;gap:6px;align-items:center;margin-top:7px}
    #image-choice,.work-row select{background:#eff5f1;color:#234e40;font-size:13px}
    #image-choice{flex:1 1 104px;min-height:34px;padding:4px}
    #image-choice[data-vision]{background:#fff0dc;color:#804213}
    #controls-more{flex:0 0 34px;padding:0}
    .work-row button{flex:1.6;background:#1d634e;color:white}
    .work-row button[data-running]{background:#fff1e4;color:#8f4011}
    .work-row select{flex:0 1 34%}
    .tools{display:flex;align-items:stretch;gap:2px;margin-top:7px;padding-top:4px;border-top:1px solid #e5eee9}
    .tools button{padding:4px 6px;min-height:34px;font-size:13px}
    .tools svg{color:#437361}
    .tools .action{flex:1 0 auto;white-space:nowrap}
    #images-page{flex:0 0 auto;padding-inline:3px}
    #images-pick{padding-inline:3px}
    #images-page[data-running]{flex-shrink:1}
    .work-row:not([hidden])+.work-note{display:block;font-size:12px;color:#755022;margin-top:4px;text-align:center}
    .work-note{display:none}
    #images-page span{min-width:0}
    #images-page[data-running]{padding-inline:2px}

    .tools .utility{flex:0 0 34px;padding:0}
    .tools .utility svg{width:19px;height:19px;color:#536d64}
    #controls-move,#controls-expand{touch-action:none;user-select:none}
    #controls-move{cursor:grab}
    #controls-move:active{cursor:grabbing}
    .divider{align-self:center;height:18px;border-left:1px solid #d9e5de;margin:0 3px}
    #controls-expand{display:block;margin-left:auto;width:48px;height:48px;padding:0;border-radius:50%;box-shadow:0 3px 16px #0003;font:600 20px system-ui}
    @media(hover:hover){
      .tools button:enabled:hover,#text-mode:hover,#text-scope:enabled:hover{background:#e4f1e9;color:#164c39}
      #text-toggle:hover,#controls-expand:hover{background:#144f3e}
    }
    .tools button:active,#controls-more[aria-expanded=true]{background:#dcece2}
    p{position:absolute;bottom:100%;right:0;pointer-events:none;font:13px/1.5 system-ui;width:max-content;max-width:min(280px,calc(100vw - 24px));margin:0 0 8px;overflow-wrap:anywhere;background:#fff;color:#243c32;border-radius:10px;padding:10px;box-shadow:0 2px 16px #0002}p:empty{display:none}
    .menu{position:fixed;z-index:1;min-width:112px;max-width:calc(100vw - 24px);padding:4px;border:1px solid #cfdfd8;border-radius:12px;background:#fff;box-shadow:0 4px 16px #153e3026}
    .menu button{display:block;width:100%;min-height:34px;padding:6px 12px;border:0;border-radius:7px;background:transparent;text-align:left;font:13px system-ui;color:#243c32;white-space:normal}
    .menu button:hover,.menu button:focus-visible{background:#e3eee6}
    .menu small{display:block;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#526e5e}
    @media(pointer:coarse),(max-width:600px){
      .panel{width:320px}
      button,select,.menu button,.tools button{min-height:44px;font-size:15px}
      .tools .utility,#controls-more{flex-basis:44px}
      #image-choice{min-height:44px}
      #images-pick svg{display:none}
      #images-page{display:none}
    }
    @container (max-width:17em){
      .work-row{flex-wrap:wrap}
      .work-row select{flex-basis:100%}
      #images-pick svg{display:none}
      .tools button{padding:3px}
      .divider{margin:0}
    }
    @container (max-width:17em){
      #image-choice,#images-page{grid-column:1/-1}
      #controls-more{width:100%}
      .tools{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
      .divider{display:none}
    }
    @container (max-width:15em){
      .main{grid-template-columns:minmax(0,1fr)}
    }
  </style><p role="status" aria-live="polite"></p><div class="panel" id="controls-panel">
    <div class="main">
      <div class="scope">
        <select id="text-scope" aria-label="网页翻译范围"><option value="viewport">滚动翻译</option><option value="page">整页翻译</option></select>
        <svg aria-hidden="true" viewBox="0 0 24 24" stroke-width="1.8"><path d="M6 9l6 6 6-6"/></svg>
      </div>
      <button id="text-toggle" title="Alt+Shift+T">译 · 开启翻译</button>
      <button id="text-mode" hidden>仅看译文</button>
      <button id="text-retry" hidden>重试未完成</button>
    </div>
    <div class="work-row" hidden>
      <button id="gallery-start" title="从当前页往后翻译，再补齐前面的页面，可能产生多次 API 费用">翻译整个作品</button>
      <select id="gallery-threads" aria-label="整作并发页数" title="同时处理的页数">
        <option value="1">1 线程</option><option value="2" selected>2 线程</option><option value="3">3 线程</option>
      </select>
    </div>
    <small class="work-note"></small>
    <div class="tools">
      <select id="image-choice" aria-label="图片翻译方式" title="仅对当前标签页的本站或本作品生效，切换将停止任务并清除图片译文" disabled>
        <option value="local">本地 OCR</option><option value="vision">视觉 · 发图</option>
      </select>
      <button id="images-page" title="翻译当前页已加载的大图，再次点击停止"><span>翻译整页图片</span></button>
      <button class="action" id="images-pick" title="点选一张图片打开工具栏"><svg aria-hidden="true" viewBox="0 0 24 24" stroke-width="1.8"><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m2-11 11 4-5 2-2 5Z"/></svg>选图</button>
      <button class="action" title="更多" id="controls-more" aria-label="更多悬浮窗操作" aria-haspopup="menu" aria-expanded="false" aria-controls="controls-menu"><svg aria-hidden="true" viewBox="0 0 24 24" stroke-width="3.5"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg></button>
      <span class="divider" aria-hidden="true"></span>
      <button class="utility" id="controls-move" title="拖动移动，方向键微调" aria-label="移动翻译工具"><svg aria-hidden="true" viewBox="0 0 24 24" stroke-width="3.2"><path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01"/></svg></button>
      <button class="utility" id="controls-collapse" title="收起翻译工具" aria-label="收起翻译工具"><svg aria-hidden="true" viewBox="0 0 24 24" stroke-width="2.2"><path d="M5 8l7 7 7-7"/></svg></button>
    </div>
  </div><button id="controls-expand" hidden aria-label="展开翻译工具" aria-controls="controls-panel" aria-expanded="false" title="点击展开；拖动移动">译</button>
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
