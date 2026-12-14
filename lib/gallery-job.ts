// SPDX-License-Identifier: GPL-3.0-only
import type { Bubble } from './image-api';
import type { Catalog, GalleryState, ImageMode } from './gallery';

export type PageTranslation=(page:number,signal:AbortSignal)=>Promise<Bubble[]>;
export function threads(value:unknown){
  if(value!==1&&value!==2&&value!==3)throw Error('整作并发页数须为 1 到 3。');
  return value;
}
export class GalleryJob {
  private cancel=new AbortController();
  private pending:number[]=[];
  private failed=0;
  private streak=0;
  private error='';
  running=false;
  constructor(readonly id:string,readonly catalog:Catalog,readonly mode:ImageMode,readonly limit:number,
    readonly results:Record<number,Bubble[]>={}){threads(limit);}
  status(page:number):GalleryState{
    return {mode:this.mode,threads:this.limit,total:this.catalog.types.length,done:Object.keys(this.results).length,
      failed:this.failed,error:this.error,running:this.running,media:this.catalog.media,result:this.results[page]};
  }
  prioritize(page:number){
    const i=this.pending.indexOf(page);
    if(i>0){this.pending.splice(i,1);this.pending.unshift(page);}
  }
  stop(){
    this.running=false;
    this.cancel.abort();
    this.pending=[];
  }
  async run(start:number,translate:PageTranslation){
    const count=this.catalog.types.length;
    if(start<1||start>count||this.running||this.cancel.signal.aborted)throw Error('无法开始整作翻译。');
    this.pending=Array.from({length:count},(_,i)=>(start-1+i)%count+1).filter(p=>!this.results[p]);
    this.running=true;
    const worker=async()=>{
      while(this.running&&this.pending.length){
        const page=this.pending.shift()!;
        try{
          const result=await translate(page,this.cancel.signal);
          if(!this.running)return;
          this.results[page]=result;
          this.streak=0;
        }catch(e){
          if(!this.running)return;
          this.failed++;
          this.error='第 '+page+' 页：'+(e instanceof Error?e.message:'翻译失败');
          const status=(e as {status?:number})?.status;
          if(++this.streak>=3||[401,402,403,404,429,503].includes(status??0))this.stop();
        }
      }
    };
    await Promise.all(Array.from({length:this.limit},worker));
    this.running=false;
  }
}
