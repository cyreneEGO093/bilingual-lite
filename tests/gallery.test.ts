// SPDX-License-Identifier: GPL-3.0-only
import {it,expect,vi} from 'vitest';
import {catalog,currentImage,imageUrl,pageImage,reader,validCatalog} from '../lib/gallery';
import {GalleryJob,threads} from '../lib/gallery-job';

const sample={host:'i1.nhentai.net',media:'456',types:'jpwgaja'};
const parse=(html:string)=>new DOMParser().parseFromString(html,'text/html');
it('recognizes only the intended gallery routes',()=>{
  expect(reader('https://nhentai.net/g/705484/')).toEqual({id:'705484',page:0});
  expect(reader('https://nhentai.net/g/705484/4/?test#test')).toEqual({id:'705484',page:4});
  for(const url of ['http://nhentai.net/g/1/','https://fake.nhentai.net/g/1/','https://nhentai.net/g/1/0/','https://nhentai.net/g/1/4/extra','https://nhentai.net/search/'])
    expect(reader(url)).toBeUndefined();
});
it('maps mixed image types on a reader and does not select thumbnails',()=>{
  const meta=JSON.stringify({id:123,media_id:'456',images:{pages:[...sample.types].map(t=>({t}))}});
  for(const encoded of [JSON.stringify(meta),"'"+meta.replaceAll('"','\\u0022')+"'"]){
    const doc=parse('<script>window._gallery = JSON.parse('+encoded+');</script><img src="https://t1.nhentai.net/galleries/456/4t.jpg"><div id="image-container"><img src="https://i1.nhentai.net/galleries/456/4.gif"></div>');
    expect(catalog(doc,{id:'123',page:4})).toEqual(sample);
    expect(currentImage(doc,4)?.src).toBe(imageUrl(sample,4));
    expect(currentImage(doc,4,'789')).toBeUndefined();
    expect(currentImage(doc,5)).toBeUndefined();
  }
  expect(imageUrl(sample,3)).toBe('https://i1.nhentai.net/galleries/456/3.webp');
});
it('limits thumbnail discovery to the current work and rejects unrelated origins',()=>{
  const doc=parse('<a href="/g/123/1/"><img data-src="https://t1.nhentai.net/galleries/456/1t.jpg"></a><a href="/g/333/7/"><img src="https://t1.nhentai.net/galleries/555/7t.jpg"></a>');
  expect(catalog(doc,{id:'123',page:0})).toEqual({...sample,types:'j'});
  expect(pageImage('https://i1.nhentai.net.other/galleries/456/1.jpg')).toBeUndefined();
  expect(validCatalog({...sample,host:'localhost'})).toBe(false);
  expect(()=>imageUrl(sample,8)).toThrow();
  expect(()=>imageUrl({...sample,media:'../'},1)).toThrow();
});
it.each([1,2,3])('processes the entry and subsequent pages first, with %d pages at once',async limit=>{
  const job=new GalleryJob('123',sample,'vision',limit);
  let active=0,peak=0;
  const order:number[]=[];
  await job.run(4,async page=>{
    active++;peak=Math.max(peak,active);order.push(page);
    await Promise.resolve();active--;return [];
  });
  expect(peak).toBe(limit);
  expect(order).toEqual([4,5,6,7,1,2,3]);
  expect(job.status(4)).toMatchObject({done:7,running:false,result:[]});
});
it('aborts in-flight tasks and refuses late results after exit',async()=>{
  const job=new GalleryJob('123',sample,'local',2);
  const start=vi.fn(async (_page:number,signal:AbortSignal)=>{
    await new Promise<void>(r=>signal.addEventListener('abort',()=>r()));
    return [];
  });
  const done=job.run(2,start);
  job.stop();await done;
  expect(start).toHaveBeenCalledTimes(2);
  expect(job.status(2)).toMatchObject({done:0,running:false});
});
it('on resume skips successful pages, and an authentication failure stops the queue',async()=>{
  const job=new GalleryJob('123',sample,'vision',1,{4:[]});
  const call=vi.fn(async()=>{throw Object.assign(Error('key'),{status:401});});
  await job.run(4,call);
  expect(call).toHaveBeenCalledTimes(1);
  expect(job.status(4)).toMatchObject({done:1,failed:1,error:'第 5 页：key',running:false});
  expect(()=>threads(0)).toThrow();expect(()=>threads(4)).toThrow();
});
it('prioritizes a newly opened page without rescheduling in-flight or completed pages',async()=>{
  const job=new GalleryJob('123',sample,'local',1);
  const order:number[]=[];
  await job.run(2,async page=>{
    order.push(page);
    if(page===2){job.prioritize(7);job.prioritize(2);}
    if(page===3)job.prioritize(7);
    return [];
  });
  expect(order).toEqual([2,7,3,4,5,6,1]);
});
it('stops after three consecutive page errors and preserves completed translations',async()=>{
  const job=new GalleryJob('123',sample,'vision',1);
  await job.run(1,async page=>{
    if(page===1)return [];
    throw Error('格式错误');
  });
  expect(job.status(1)).toMatchObject({done:1,failed:3,running:false,result:[]});
  const retry=new GalleryJob('123',sample,'vision',2,job.results);
  const calls:number[]=[];
  await retry.run(4,async n=>{calls.push(n);return [];});
  expect(calls).toEqual([4,5,6,7,2,3]);
});
it('rejects reader pages beyond the reported total and invalid metadata',()=>{
  const doc=parse('<span class="num-pages">2</span><div id="image-container"><img src="https://i1.nhentai.net/galleries/456/3.jpg"></div>');
  expect(catalog(doc,{id:'123',page:3})).toBeUndefined();
  expect(validCatalog({...sample,types:'?'.repeat(5001)})).toBe(false);
  expect(validCatalog({...sample,types:'jpng'})).toBe(false);
});
