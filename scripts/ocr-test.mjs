// SPDX-License-Identifier: GPL-3.0-only
// Run from the project root with "firefox" or "chrome". Only loopback APIs.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as pause } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

import { startPixivProxy } from './pixiv-test-proxy.mjs';
const name=process.argv[2];
assert.ok(['chrome','firefox'].includes(name));
const dir=resolve('dist/'+name+'-mv3');
const manifest=JSON.parse(await readFile(dir+'/manifest.json','utf8'));
assert.equal(manifest.permissions.includes('offscreen'),name==='chrome');
assert.ok(manifest.content_security_policy.extension_pages.includes("'wasm-unsafe-eval'"));
const image=await readFile('tests/fixtures/manga.png');
const calls=[];
const server=createServer(async(req,res)=>{
  if(req.url==='/manga.png'){res.writeHead(200,{'Content-Type':'image/png'});return res.end(image);}
  if(req.method==='POST'){
    let raw='';for await(const chunk of req)raw+=chunk;
    const body=JSON.parse(raw);
    calls.push({url:req.url,auth:req.headers.authorization,body});
    const input=body.messages[1].content;
    if(typeof input!=='string'){res.writeHead(400);return res.end('No vision requests allowed');}
    const translations=JSON.parse(input).map(({id})=>({id,translated:'测试译文 '+id})).reverse();
    res.writeHead(200,{'Content-Type':'application/json'});
    return res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({translations})}}]}));
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  res.end('<!doctype html><style>body{margin:0}</style><img width="800" height="500" src="/manga.png">');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const ctrl="document.querySelector('[data-bl-owned=controls]')?.shadowRoot";
const tools="document.querySelector('[data-bl-owned=image-button]')?.shadowRoot";
const overlay="document.querySelector('[data-bl-owned=image-overlay]')?.shadowRoot";
const proxy=await startPixivProxy();
let run,go,drag,close,move,click;
const wait=async(script,timeout=15000)=>{
  const end=Date.now()+timeout;
  while(Date.now()<end){
    if(await run('return '+script))return;
    const msg=await run("return "+ctrl+"?.querySelector('p')?.textContent");
    if(msg&&/失败|错误|改变|无法|过多|不支持|超时|缺失|无效|没有识别/.test(msg)&&!msg.includes('失败 0'))throw Error(msg);
    await pause(100);
  }
  throw Error('Timeout: '+script);
};
async function firefox(){
  const driver=spawn(process.env.GECKODRIVER_PATH,['--port','0','--allow-system-access']);
  let session;
  close=async()=>driver.kill();
  const port=await new Promise((ok,fail)=>{
    driver.stdout.on('data',b=>{const m=b.toString().match(/Listening on .*:(\d+)/);if(m)ok(m[1]);});
    driver.on('error',fail);setTimeout(()=>fail(Error('geckodriver not ready')),15000).unref();
  });
  async function command(method,path,value){
    const response=await fetch('http://127.0.0.1:'+port+path,{method,...(value?{headers:{'Content-Type':'application/json'},body:JSON.stringify(value)}:{}),signal:AbortSignal.timeout(60000)});
    const result=await response.json();if(!response.ok)throw Error(JSON.stringify(result.value));return result.value;
  }
  const uuid=crypto.randomUUID(),id=manifest.browser_specific_settings.gecko.id;
  const created=await command('POST','/session',{capabilities:{alwaysMatch:{browserName:'firefox',acceptInsecureCerts:true,'moz:firefoxOptions':{
    binary:process.env.TEST_FIREFOX_PATH,args:['-headless'],prefs:{'network.proxy.type':1,'network.proxy.ssl':'127.0.0.1','network.proxy.ssl_port':proxy.port,'network.proxy.no_proxies_on':'localhost,127.0.0.1','extensions.webextensions.uuids':JSON.stringify({[id]:uuid})}
  }}}});
  session='/session/'+created.sessionId;
  close=async()=>{await command('DELETE',session).catch(()=>{});driver.kill();};
  const cmd=(path,value)=>command('POST',session+path,value);
  run=(script,args=[])=>cmd('/execute/sync',{script,args});
  go=url=>cmd('/url',{url});
  await cmd('/window/rect',{width:1150,height:960});
  await cmd('/moz/addon/install',{path:dir,temporary:true});
  await cmd('/moz/context',{context:'chrome'});
  await run("gBrowser.selectedTab=gBrowser.addTab(arguments[0],{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()});",['moz-extension://'+uuid+'/options.html']);
  await cmd('/moz/context',{context:'content'});
  const handles=await command('GET',session+'/window/handles');
  await cmd('/window',{handle:handles.at(-1)});
  const pointer=actions=>cmd('/actions',{actions:[{type:'pointer',id:'ocr',parameters:{pointerType:'mouse'},actions}]});
  const m=(x,y)=>({type:'pointerMove',duration:100,origin:'viewport',x,y});
  click=(x,y)=>pointer([m(x,y),{type:'pointerDown',button:0},{type:'pointerUp',button:0}]);
  move=()=>pointer([m(188,130)]);
  drag=()=>pointer([m(40,45),{type:'pointerDown',button:0},m(360,155),{type:'pointerUp',button:0}]);
}
async function chrome(){
  const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.TEST_BROWSER_PATH,headless:true,
    viewport:{width:1150,height:900},args:['--disable-extensions-except='+dir,'--load-extension='+dir,'--proxy-server=http://127.0.0.1:'+proxy.port,'--ignore-certificate-errors']});
  close=()=>ctx.close();
  const worker=ctx.serviceWorkers()[0]??await ctx.waitForEvent('serviceworker');
  const page=await ctx.newPage();
  run=(script,args=[])=>page.evaluate(([s,a])=>new Function(s)(...a),[script,args]);
  go=url=>page.goto(url);
  click=(x,y)=>page.mouse.click(x,y);
  move=()=>page.mouse.move(188,130);
  drag=async()=>{await page.mouse.move(40,45);await page.mouse.down();await page.mouse.move(360,155,{steps:5});await page.mouse.up();};
  await go('chrome-extension://'+new URL(worker.url()).host+'/options.html');
}
try{
  await (name==='chrome'?chrome():firefox());
  await wait("!!document.querySelector('#services:not([inert])')");
  assert.equal(await run("return document.querySelector('[name=imageMode]').value"),'local');
  assert.equal(await run("return document.querySelector('#ocr-update').open"),false);
  await run("const m=document.querySelector('[name=imageMode]');m.value='vision';m.dispatchEvent(new Event('change'))");
  await run("const f=document.querySelector('#services');f.elements.baseUrl.value=arguments[0]+'/text';f.elements.apiKey.value='mock-local';f.elements.textModel.value='text-only';f.querySelector('#share-endpoint').click();f.elements.imageBaseUrl.value=arguments[0]+'/vision';f.elements.imageApiKey.value='forbidden';f.requestSubmit()",[base]);
  await wait("document.querySelector('#status').textContent.includes('已保存')");
  await run("const f=document.querySelector('#services');document.querySelector('#status').textContent='';f.elements.imageMode.value='local';f.elements.imageMode.dispatchEvent(new Event('change'));f.requestSubmit()");
  await wait("document.querySelector('#status').textContent.includes('已保存')");
  await go(base);await wait("document.images[0]?.complete && !!"+ctrl);
  assert.equal(calls.length,0);
  await run(ctrl+".querySelector('#images-page').click()");
  await wait(overlay+"?.querySelectorAll('.bubble').length>=2",60000);
  const originals=await run("return Array.from("+overlay+".querySelectorAll('.bubble'),b=>b.title)");
  assert.match(originals.join(' '),/HELLO/i);
  assert.match(originals.join(' '),/WORLD/i);
  const count=calls.length;
  assert.ok(count>0);
  await move();await wait(tools+"?.querySelector('#snip')?.offsetWidth>0");
  await run(tools+".querySelector('#snip').click()");
  await wait("!!document.querySelector('[data-bl-owned=snip]')");
  await drag();
  // A crop replaces any old overlay centered inside it. Check the exact
  // selection rectangle and the OCR text, not a larger number of bubbles.
  await wait("Array.from("+overlay+"?.querySelectorAll('.bubble')??[]).some(b=>Math.abs(parseFloat(b.style.left)-5)<.2 && Math.abs(parseFloat(b.style.top)-9)<.2 && Math.abs(parseFloat(b.style.width)-40)<.2 && Math.abs(parseFloat(b.style.height)-22)<.2 && /hello/i.test(b.title) && b.textContent.includes('测试译文'))",30000);
  assert.ok(await run("return Array.from("+overlay+".querySelectorAll('.bubble')).some(b=>/world/i.test(b.title))"));
  // Four dense English paragraphs. The previous absolute 2px overlap
  // threshold produced interleaved items even before the translation call.
  const start=calls.length;
  await go(base+'/dense');
  await wait("!!"+ctrl);
  await run(`
    const c=document.createElement('canvas');c.width=1420;c.height=918;
    const g=c.getContext('2d');g.fillStyle='#f2f4f1';g.fillRect(0,0,1420,918);
    g.strokeStyle='#798981';g.lineWidth=3;g.strokeRect(6,6,524,906);g.strokeRect(540,6,875,906);
    function box(x,y,w,h,lines){
      g.fillStyle='white';g.beginPath();g.roundRect(x-w/2,y-h/2,w,h,24);g.fill();g.stroke();
      g.textAlign='center';g.textBaseline='middle';g.font='bold 24px sans-serif';g.fillStyle='#1d2b25';
      lines.forEach((line,i)=>g.fillText(line,x,y+24*(i-(lines.length-1)/2)));
    }
    box(422,268,203,158,['I HAVE A','LESSON','TODAY.']);
    box(1264,338,287,265,['AFTER FAILING','TO FIND A JOB','I WENT BACK','TO MY HOME','TOWN.']);
    box(1084,654,305,332,['I CURRENTLY','WORK HERE','AT CITY HALL','TO HELP','MY FAMILY.']);
    box(205,766,205,163,['THIS','FORMULA...','GOT IT?']);
    document.querySelector('img').replaceWith(c);
    ${ctrl}.querySelector('#images-page').click();`);
  await wait(overlay+"?.querySelectorAll('.bubble').length>0",60000);
  const sentItems=calls.slice(start).flatMap(c=>JSON.parse(c.body.messages[1].content));
  assert.equal(sentItems.length,4,JSON.stringify(sentItems));
  assert.match(sentItems.map(i=>i.text).join('|'),/CURRENTLY[^|]*FAMILY/i);
  for(const width of [1420,710,390]){
    await run("document.querySelector('canvas').style.width=arguments[0]+'px'",[width]);
    await wait("document.querySelector('[data-bl-owned=image-overlay]').offsetWidth==="+width);
    const boxes=await run(`return Array.from(${overlay}.querySelectorAll('.bubble'),n=>{
      const b=n.getBoundingClientRect(),s=n.querySelector('.words');
      return {left:b.left,top:b.top,right:b.right,bottom:b.bottom,
        scroll:s.scrollHeight>s.clientHeight+1||s.scrollWidth>s.clientWidth+1};
    })`);
    assert.equal(boxes.length,4);
    for(const [i,b] of boxes.entries()){
      assert.ok(!b.scroll && b.right>b.left && b.bottom>b.top,JSON.stringify(b));
      for(const a of boxes.slice(0,i))assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);
    }
  }
  assert.equal(calls.length,start+1);
  console.log('PASS',name,'dense local OCR: 4 paragraphs, 1 request, no overlaps/scrollbars at 1420/710/390px.');
  // Empty input must not trigger network fallback. Use fresh pixels and a
  // different page so this cannot pass due to cached image results.
  const sent=calls.length;
  await go(base+'/empty');
  await wait("!!"+ctrl);
  await run("const c=document.createElement('canvas');c.width=640;c.height=400;c.getContext('2d').fillRect(0,0,640,400);document.querySelector('img').replaceWith(c);"+ctrl+".querySelector('#images-page').click()");
  await wait(ctrl+"?.querySelector('p')?.textContent.includes('整页图片完成')",30000);
  assert.match(await run('return '+ctrl+".querySelector('p').textContent"),/失败 0/);
  assert.equal(calls.length,sent);
  assert.equal(await run("return document.querySelectorAll('[data-bl-owned=image-overlay]').length"),0);
  await go('https://nhentai.net/g/300/2/');
  const startWork=ctrl+"?.querySelector('#gallery-start')";
  await wait(startWork+"?.offsetWidth>0");
  assert.equal(await run("return "+ctrl+".querySelector('#image-choice').value"),'local');
  await wait("Math.abs(innerHeight-"+ctrl+".host.getBoundingClientRect().bottom-20)<2");
  const point=await run("const r="+startWork+".getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]");
  await click(...point);
  await wait(startWork+".textContent.includes('2/2')",90000);
  await wait(overlay+"?.querySelectorAll('.bubble').length>=2");
  await go('https://nhentai.net/g/300/1/');
  await wait(overlay+"?.querySelectorAll('.bubble').length>=2");
  console.log('PASS',name,'local OCR gallery from reader, index lookup and cached previous page.');
  for(const {url,auth,body} of calls){
    assert.equal(url,'/text/chat/completions');assert.equal(auth,'Bearer mock-local');
    assert.equal(body.model,'text-only');assert.doesNotMatch(JSON.stringify(body),/data:image|image_url|bbox|forbidden/);
    for(const item of JSON.parse(body.messages[1].content))assert.deepEqual(Object.keys(item).sort(),['id','text']);
  }
  console.log('PASS',name,'local OCR page batch + manual crop, rendered overlays, text-only endpoint, no image payload.',originals,calls.length);
}finally{await close?.();await proxy.close();server.closeAllConnections();server.close();}
