// SPDX-License-Identifier: GPL-3.0-only
import type { ImageLayout } from './image-geometry';
import type { TextItem } from './text-api';
import type { TextScope } from './text-scope';
import type { Endpoint } from './settings';
export type BackgroundRequest = import('./gallery-background').GalleryRequest | {type:'models';endpoint:Endpoint} | {type:'translateText';items:TextItem[]} |
  {type:'getImageMode'} | {type:'recognizeImage';dataUrl:string} | {type:'translateOcrText';items:TextItem[]} |
  {type:'translateImage'|'translateSnippet';dataUrl:string} | {type:'fetchImage';url:string;layout:ImageLayout} |
  {type:'getFloatingExcluded'|'excludeFloating'} |
  {type:'getTextScope'} | {type:'setTextScope';scope:TextScope} | {type:'getOverlayStyle'|'getFloatingScale'};
export type ApiReply<T> = {ok:true;data:T} | {ok:false;error:string;code?:'output-format';status?:number};
