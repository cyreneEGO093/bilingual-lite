// SPDX-License-Identifier: GPL-3.0-only
// Only used behind the local TLS simulator. No live galleries or paid API.
import assert from 'node:assert/strict';
export function serveGallery(req,res,image){
  if(req.headers.host==='i1.nhentai.net'){
    res.setHeader('Content-Type','image/png');
    res.setHeader('Cache-Control','no-store');
    setTimeout(()=>res.end(image),280);
    return true;
  }
  if(req.headers.host!=='nhentai.net')return false;
  const [,id,n]=req.url.match(/^\/g\/(\d+)\/(?:(\d+)\/)?$/)??[];
  const pages=Array.from({length:id==="300"?2:7},()=>({t:'p'}));
  const payload=JSON.stringify({id,media_id:'200',images:{pages},num_pages:pages.length});
  const longPage='<style>body{margin:0}#image-container{overflow-x:hidden;text-align:center}#image-container img{width:min(680px,100%);height:1800px;transform:scale(.96);transform-origin:bottom center}</style>';
  const body=n?(id==='705484'?longPage:'')+'<div id="image-container"><a href="/g/'+id+'/"><img width="680" src="https://i1.nhentai.net/galleries/200/'+n+'.png"></a></div>':
    '<a href="/g/'+id+'/1/"><img data-src="https://t1.nhentai.net/galleries/200/1t.png"></a>';
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end('<!doctype html><body>'+body+(id==='300'&&n?'<span class="num-pages">2</span>':'<script>window._gallery=JSON.parse('+JSON.stringify(payload)+');</script>'));
  return true;
}
export async function checkGallery({run,wait,go,click,wheel,calls}){
  const ctrl="document.querySelector('[data-bl-owned=controls]')?.shadowRoot";
  const btn=ctrl+".querySelector('#gallery-start')";
  const mode=ctrl+".querySelector('#image-choice')";
  const ready=()=>wait('return '+ctrl+' && !'+mode+'.disabled && '+btn+'.offsetWidth>0');
  const open=async path=>{await go('https://nhentai.net/g/'+path);await ready();};
  const press=async()=>{
    // Wait for the ResizeObserver to anchor the newly expanded row before
    // sending a real viewport pointer event.
    await wait("const panel="+ctrl+".host.getBoundingClientRect();return Math.abs(innerHeight-panel.bottom-20)<2");
    const pos=await run('const r='+btn+'.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]');
    await click(...pos);
  };
  const show=()=>wait("return !!document.querySelector('[data-bl-owned=image-overlay]')?.shadowRoot.querySelector('.words')");
  const before=calls();
  await open('705484/4/');
  assert.equal(await run('return '+mode+'.value'),'vision');
  await run("const root="+ctrl+";root.querySelector('#gallery-threads').value='1'");
  const dimensions=()=>run("const c=document.querySelector('#image-container');return [document.scrollingElement.scrollHeight,c.scrollHeight-c.clientHeight,c.scrollWidth-c.clientWidth]");
  const original=await dimensions();
  assert.deepEqual(original.slice(1),[0,0]);
  await press();await show();
  assert.ok(calls()>before);
  assert.deepEqual(await dimensions(),original,'translation must not create a second scroll area');
  const aligned="const i=document.images[0].getBoundingClientRect(),o=document.querySelector('[data-bl-owned=image-overlay]').getBoundingClientRect();return ['top','left','bottom','right'].every(k=>Math.abs(i[k]-o[k])<1)";
  await wait(aligned);
  await wheel();
  await wait('return scrollY>30');
  await wait(aligned);
  assert.equal(await run("return document.querySelector('#image-container').scrollTop"),0);
  assert.deepEqual(await dimensions(),original);
  console.log('PASS long reader: wheel moves the page, no secondary scroll range and overlay follows the scaled image.');
  await open('705484/5/');await show();
  await wait('return '+btn+".textContent.includes('7/7')");
  assert.equal(calls()-before,7);
  await open('705484/2/');await show();assert.equal(calls()-before,7);
  await open('200/');await press();
  await wait('return '+btn+".textContent.includes('停止')");
  await press();
  await wait('return '+btn+".textContent.includes('继续翻译')");
  const paused=calls();
  await new Promise(r=>setTimeout(r,650));
  assert.equal(calls(),paused,'pause cancels further work');
  await press();
  await wait('return '+btn+".textContent.includes('停止')");
  await go('https://nhentai.net/');
  const left=calls();
  await new Promise(r=>setTimeout(r,1200));
  assert.equal(calls(),left,'leaving cancels pending work');
  assert.equal(await run('return '+btn+'.offsetWidth'),0);
  await open('705484/4/');
  assert.equal(await run('return '+btn+'.textContent'),'翻译整个作品');
  assert.equal(await run('return '+ctrl+".querySelector('#gallery-threads').value"),'1');
  console.log('PASS gallery: reader, priority, cached navigation, index, pause/resume, leave cancellation, cleanup.');
}
