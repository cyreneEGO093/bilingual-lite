// SPDX-License-Identifier: GPL-3.0-only
import type { Bubble } from './image-api';
import { contentBox, viewportContentBox, type ImageTarget } from './image-capture';
import { reader } from './gallery';
import { DEFAULT_OVERLAY_STYLE, validateOverlayStyle, scaledBox, moveBox, resizeBox, type OverlayStyle, type BubbleBox } from './overlay-style';
import { BubbleTools } from './bubble-tools';
import { groupDialogue, separateBoxes, type Dialogue } from './dialogue-layout';
const parents=new Map<HTMLElement,{count:number;original:string}>();
export class ImageOverlay {
  readonly host:HTMLDivElement;
  private parent?:HTMLElement;
  private observer:ResizeObserver;
  private frame=0;
  private signature:string;
  private aspect:number;
  private root:ShadowRoot;
  private disposed=false;
  editing=false;
  private geometry='';
  private style:OverlayStyle;
  private originals=new Map<HTMLElement,Bubble>();
  private overrides=new Map<Bubble,BubbleBox>();
  private crops=new Set<Bubble>();
  private groups:Dialogue[]=[];
  private combined=true;
  private layoutSize='';
  private cancelDrag?:()=>void;
  private touch:boolean;
  private uiScale=100;
  private tools?:BubbleTools;
  constructor(private target:ImageTarget,bubbles:Bubble[],style:OverlayStyle=DEFAULT_OVERLAY_STYLE,private onLayout:()=>void=()=>{},touchMode=matchMedia('(pointer:coarse)').matches,crop=false) {
    this.touch=touchMode;
    this.style=validateOverlayStyle(style);
    // Keep reader pages independent of the site's image link and scroll area.
    // Elsewhere keep the original stacking and clipping of nested image panels.
    if(!reader(location.href)?.page){
      let parent=target.parentElement??document.body;
      while(parent!==document.body&&parent.parentElement&&
        (parent.tagName==='PICTURE'||['inline','contents'].includes(getComputedStyle(parent).display)))parent=parent.parentElement;
      this.parent=parent;
      const record=parents.get(parent);
      if(record)record.count++;else{parents.set(parent,{count:1,original:parent.style.position});if(getComputedStyle(parent).position==='static')parent.style.position='relative';}
    }
    const box=contentBox(target);this.aspect=box.w/box.h;this.signature=this.source();
    this.host=document.createElement('div');this.host.dataset.blOwned='image-overlay';
    Object.assign(this.host.style,{position:this.parent?'absolute':'fixed',pointerEvents:'none',zIndex:'2147483645',overflow:'clip',margin:'0',padding:'0',border:'0'});
    this.root=this.host.attachShadow({mode:'open'});
    this.root.innerHTML=`<style>:host{all:initial}:host([hidden]){display:none!important}
      .bubble{position:absolute;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:rgb(255 255 255 / var(--bl-opacity,1));box-shadow:0 1px 5px #0002;border-radius:5px;color:#16271f;padding:3px;overflow:hidden;white-space:pre-wrap;overflow-wrap:anywhere;text-align:center;line-height:1.2;font-family:system-ui,sans-serif;font-size:clamp(10px,var(--bl-font,16px),24px);pointer-events:auto}
      .words{display:block;min-width:0;width:100%;max-height:100%;overflow:auto;text-wrap:balance}
      .words[data-flow]{white-space:normal}
      .handle{position:absolute;width:20px;height:20px;padding:0;border:1px solid #d5e4d7;border-radius:4px;background:#245d48;color:white;font:16px/18px system-ui;opacity:0;touch-action:none;user-select:none;z-index:1}
      .move-handle{top:1px;left:1px;cursor:move}.move-handle::after{content:'✥'}
      .resize-handle{bottom:1px;right:1px;cursor:nwse-resize}.resize-handle::after{content:'↘'}
      .bubble:hover .handle,.bubble:focus-within .handle,:host([data-editing]) .handle{opacity:1}
      .bubble:hover{outline:1px solid #245d4880}:host([data-editing]) .bubble{outline:2px dashed #245d48;cursor:move;touch-action:none;user-select:none}
      .handle:focus-visible{outline:2px solid #f7b846;outline-offset:-2px}:host([data-touch]) .handle{display:none!important}:host([data-touch]) .bubble[data-selected]{outline:2px dashed #245d48}
      </style>`;
    this.host.style.setProperty('--bl-opacity',String(1-this.style.transparency/100));
    this.host.toggleAttribute('data-touch',this.touch);
    (this.parent??document.documentElement).append(this.host);
    this.observer=new ResizeObserver(()=>this.update());this.observer.observe(target);
    if(this.parent)this.observer.observe(this.parent);
    this.add(bubbles,crop);this.tick();
  }
  get canSeparate(){return this.groups.some(g=>g.parts.length>1);}
  get isCombined(){return this.combined;}
  get count(){return this.originals.size;}
  toggleGrouping(){
    if(!this.canSeparate)return;
    this.combined=!this.combined;
    this.render();
  }
  add(bubbles:Bubble[],replace=false){
    if(replace){
      // A crop replaces only the original pieces it covers. Splitting a
      // group afterwards must not resurrect an already replaced translation.
      const covered=(part:Bubble)=>{
        const box=this.overrides.get(part)??scaledBox(part.bbox,100);
        const x=(box.left+box.width/2)*10,y=(box.top+box.height/2)*10;
        return bubbles.some(({bbox:[t,l,b,r]})=>x>=l&&x<=r&&y>=t&&y<=b);
      };
      this.groups=this.groups.flatMap(g=>{
        const keep=this.combined&&this.overrides.has(g.joined)&&covered(g.joined)?[]:g.parts.filter(p=>!covered(p));
        if(keep.length===g.parts.length)return [g];
        this.overrides.delete(g.joined);
        for(const p of g.parts)if(!keep.includes(p)){this.overrides.delete(p);this.crops.delete(p);}
        return groupDialogue(keep);
      });
      for(const b of bubbles){this.crops.add(b);this.groups.push({parts:[b],joined:b});}
    }else this.groups.push(...groupDialogue(bubbles));
    this.render();
  }
  private render(){
    this.cancelDrag?.();
    this.tools?.show();
    const bubbles=this.groups.flatMap(g=>this.combined?[g.joined]:g.parts);
    const existing=new Map<Bubble,HTMLElement>();
    for(const [node,b] of this.originals){
      if(bubbles.includes(b))existing.set(b,node);
      else node.remove();
    }
    this.originals.clear();
    for(const b of bubbles){
      const old=existing.get(b);
      if(old){this.originals.set(old,b);this.root.append(old);continue;}
      const node=document.createElement('span'),words=document.createElement('span');node.className='bubble';words.className='words';words.textContent=b.translated;node.append(words);node.title=b.original;node.dir='auto';
      this.originals.set(node,b);this.root.append(node);
      for(const action of ['move','resize'] as const){const handle=document.createElement('button');handle.type='button';handle.className=`handle ${action}-handle`;handle.dataset.action=action;handle.title=action==='move'?'拖动移动；方向键微调':'拖动调整大小；方向键微调';handle.setAttribute('aria-label',action==='move'?'移动译文框':'调整译文框大小');node.append(handle);
        handle.addEventListener('keydown',event=>{const directions:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};const d=directions[event.key];if(!d)return;const bounds=this.host.getBoundingClientRect();if(!bounds.width||!bounds.height)return;event.preventDefault();event.stopPropagation();const step=event.shiftKey?10:1;this.changeBox(node,(action==='resize'?resizeBox:moveBox)(this.readBox(node),d[0]*step/bounds.width*100,d[1]*step/bounds.height*100));});
      }
      node.addEventListener('pointerdown',event=>{if(event.pointerType==='touch'){this.touch=true;this.host.setAttribute('data-touch','');}if(this.touch&&this.editing)this.touchTools().show(node);this.beginDrag(node,event);});
      node.addEventListener('click',event=>{event.stopPropagation();event.preventDefault();if(this.touch&&this.editing)this.touchTools().show(node);});
    }
    this.relayout();
    if(this.touch&&this.editing)this.touchTools().show(this.originals.keys().next().value);
  }
  private readBox(node:HTMLElement):BubbleBox{return {left:parseFloat(node.style.left),top:parseFloat(node.style.top),width:parseFloat(node.style.width),height:parseFloat(node.style.height)};}
  private writeBox(node:HTMLElement,box:BubbleBox){Object.assign(node.style,{left:`${box.left}%`,top:`${box.top}%`,width:`${box.width}%`,height:`${box.height}%`});}
  private changeBox(node:HTMLElement,box:BubbleBox){
    this.overrides.set(this.originals.get(node)!,box);
    this.writeBox(node,box);this.fitText(node);this.tools?.position();this.onLayout();
  }
  private beginDrag(node:HTMLElement,event:PointerEvent){
    const action=(event.target as Element).closest<HTMLElement>('[data-action]')?.dataset.action;
    if(event.button!==0||(!action&&!this.editing))return;
    const bounds=this.host.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
    this.cancelDrag?.();event.preventDefault();event.stopPropagation();node.setPointerCapture(event.pointerId);
    const start=this.readBox(node),x=event.clientX,y=event.clientY,resize=action==='resize'||(!action&&event.shiftKey);
    const move=(e:PointerEvent)=>{if(e.pointerId!==event.pointerId)return;this.changeBox(node,(resize?resizeBox:moveBox)(start,(e.clientX-x)/bounds.width*100,(e.clientY-y)/bounds.height*100));};
    const end=()=>{node.removeEventListener('pointermove',move);node.removeEventListener('pointerup',end);node.removeEventListener('pointercancel',end);node.removeEventListener('lostpointercapture',end);window.removeEventListener('resize',end);window.removeEventListener('scroll',end,true);if(node.hasPointerCapture(event.pointerId))node.releasePointerCapture(event.pointerId);this.cancelDrag=undefined;};
    this.cancelDrag=end;node.addEventListener('pointermove',move);node.addEventListener('pointerup',end);node.addEventListener('pointercancel',end);node.addEventListener('lostpointercapture',end);window.addEventListener('resize',end);window.addEventListener('scroll',end,true);
  }
  setStyle(style:OverlayStyle){this.cancelDrag?.();this.style=validateOverlayStyle(style);this.host.style.setProperty('--bl-opacity',String(1-this.style.transparency/100));this.relayout();}
  resetLayout(){this.cancelDrag?.();this.overrides.clear();this.relayout();}
  private relayout(){this.layoutSize='';this.geometry='';this.update();}
  private layout(w:number,h:number){
    const entries=[...this.originals];
    const fixed=entries.map(([,b])=>this.overrides.has(b)||this.crops.has(b));
    const boxes=entries.map(([node,b],i)=>{
      const base=this.overrides.get(b)??scaledBox(b.bbox,this.style.size);
      this.writeBox(node,base);
      if(this.fitText(node)||fixed[i]||this.style.size<100)return base;
      // Give cramped text a little more room on small screens, only when
      // needed and before resolving collisions. Keep explicit crops exact.
      let box=base;
      for(const factor of [1.2,1.45,1.75]){
        const width=Math.min(100,base.width*factor,base.width+4000/w);
        const height=Math.min(100,base.height*factor,base.height+4000/h);
        box=moveBox({...base,width,height},(base.width-width)/2,(base.height-height)/2);
        this.writeBox(node,box);
        if(this.fitText(node))break;
      }
      return box;
    });
    const placed=separateBoxes(boxes,fixed,w,h);
    entries.forEach(([node],i)=>{
      const box=placed[i]!;
      if(box.width===boxes[i]!.width&&box.height===boxes[i]!.height)return;
      this.writeBox(node,box);this.fitText(node);
    });
  }
  private fitText(node:HTMLElement){
    const words=node.querySelector<HTMLElement>('.words')!;
    // Keep intentional line breaks where possible. If OCR wrapped a short
    // phrase across many lines, let it reflow rather than forcing a scrollbar.
    const fits=(size:number)=>{
      node.style.setProperty('--bl-font',size+'px');
      return words.scrollHeight<=words.clientHeight && words.scrollWidth<=words.clientWidth;
    };
    // Rejoin isolated CJK characters split off by OCR line breaks.
    const text=words.textContent??'';
    words.toggleAttribute('data-flow',text.includes('\n') && /(?:^|\n)\p{Script=Han}(?:\n|$)/u.test(text));
    if(fits(24))return true;
    if(!fits(10)){
      words.setAttribute('data-flow','');
      if(!fits(10))return false;
    }
    let low=10,high=24;
    while(high-low>1){
      const mid=Math.ceil((low+high)/2);
      if(fits(mid))low=mid;else high=mid;
    }
    node.style.setProperty('--bl-font',low+'px');
    return true;
  }
  private source(){return this.target instanceof HTMLImageElement?this.target.currentSrc||this.target.src:`${this.target.width}x${this.target.height}`;}
  private touchTools(){if(!this.tools){this.tools=new BubbleTools((node,event)=>this.beginDrag(node,event),()=>{if(this.editing)this.edit();},this.onLayout);this.tools.setScale(this.uiScale);}return this.tools;}
  setUiScale(value:number){this.uiScale=value;this.tools?.setScale(value);}
  private tick=()=>{if(this.disposed)return;if(!this.target.isConnected){this.destroy();return;}this.update();this.frame=requestAnimationFrame(this.tick);};
  private update() {
    const box=contentBox(this.target);
    if(this.source()!==this.signature||Math.abs(box.w/box.h-this.aspect)>.02){this.host.hidden=true;this.host.dataset.stale='true';return;}
    // Measure position AND dimensions in the same coordinate space. A CSS
    // scaled image can be shorter than clientHeight by many pixels.
    const view=viewportContentBox(this.target,box);
    let {left,top,width:w,height:h}=view;
    const p=this.parent;
    if(p){
      const rect=p.getBoundingClientRect();
      const sx=rect.width&&p.offsetWidth?rect.width/p.offsetWidth:1;
      const sy=rect.height&&p.offsetHeight?rect.height/p.offsetHeight:1;
      left=(left-rect.left)/sx-p.clientLeft+p.scrollLeft;
      top=(top-rect.top)/sy-p.clientTop+p.scrollTop;
      w/=sx;h/=sy;
    }
    const geometry=[left,top,w,h,view.left,view.top].join(',');
    if(geometry===this.geometry)return;
    this.geometry=geometry;
    Object.assign(this.host.style,{left:left+'px',top:top+'px',width:w+'px',height:h+'px'});
    const size=w+','+h;
    if(w>0&&h>0&&size!==this.layoutSize&&!this.host.hidden){
      this.layoutSize=size;
      this.layout(w,h);
    }
    this.tools?.position();this.onLayout();
  }
  bubbleRects(){return this.host.hidden||!this.host.isConnected?[]:Array.from(this.root.querySelectorAll<HTMLElement>('.bubble'),node=>node.getBoundingClientRect());}
  handleRects(){return this.host.hidden||!this.host.isConnected?[]:[...Array.from(this.root.querySelectorAll<HTMLElement>('.handle'),node=>node.getBoundingClientRect()).filter(r=>r.width&&r.height),...(this.tools?.rects()??[])];}
  show(){this.host.hidden=false;this.geometry='';this.update();}
  toggle(){if(this.host.hidden){this.show();return;}this.host.hidden=true;this.editing=false;this.host.removeAttribute('data-editing');this.tools?.show();}
  edit(){this.cancelDrag?.();this.editing=!this.editing;this.show();this.host.toggleAttribute('data-editing',this.editing);if(this.touch){const node=this.editing?Array.from(this.root.querySelectorAll<HTMLElement>('.bubble')).find(n=>{const r=n.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight;}):undefined;this.touchTools().show(node);}this.onLayout();return this.editing;}
  destroy(){if(this.disposed)return;this.disposed=true;this.cancelDrag?.();cancelAnimationFrame(this.frame);this.observer.disconnect();this.originals.clear();this.tools?.destroy();this.host.remove();if(!this.parent)return;const record=parents.get(this.parent);if(record&&!--record.count){if(this.parent.style.position==='relative')this.parent.style.position=record.original;parents.delete(this.parent);}}
}
