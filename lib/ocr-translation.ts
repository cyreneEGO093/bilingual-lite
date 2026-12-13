// SPDX-License-Identifier: GPL-3.0-only
import type { Bubble } from './image-api';
import type { OcrBlock } from './ocr-group';
import type { TextItem,TextResult } from './text-api';

type Translate=(items:TextItem[])=>Promise<TextResult[]>;
export async function translateBlocks(blocks:OcrBlock[],translate:Translate,active:()=>boolean):Promise<Bubble[]>{
  const output:Bubble[]=[];
  for(let index=0;index<blocks.length;){
    if(!active())return [];
    const batch:TextItem[]=[];
    let length=0;
    const start=index;
    while(index<blocks.length&&batch.length<6){
      const text=blocks[index]!.original;
      if(!text.trim()||text.length>1200)throw new Error('文字区域无效，请重新框选。');
      if(length+text.length>1800)break;
      batch.push({id:String(index++),text});
      length+=text.length;
    }
    // Coordinates are never part of the network payload. Associate by ID, not order.
    const results=new Map((await translate(batch)).map(item=>[item.id,item.translated]));
    for(let i=start;i<index;i++){
      const translated=results.get(String(i));
      if(!translated?.trim())throw new Error('部分识别文字缺少译文，请重试。');
      output.push({...blocks[i]!,translated});
    }
  }
  return active()?output:[];
}
