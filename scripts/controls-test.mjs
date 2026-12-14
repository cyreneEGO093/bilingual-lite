// SPDX-License-Identifier: GPL-3.0-only
// Real Chromium MV3 with two independent loopback APIs and synthetic data only.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';

import { startPixivProxy } from './pixiv-test-proxy.mjs';
const proxy=await startPixivProxy();
const profile=await mkdtemp(resolve(tmpdir(),'bl-controls-'));
const calls=[],servers=[];
let context;
async function start(kind) {
  const image=await readFile('tests/fixtures/manga.png');
  const server=createServer(async(req,res)=>{
    if(req.url==='/panel.png') {res.setHeader('content-type','image/png');res.end(image);return;}
    if(req.url==='/v1/models'||req.url==='/v1/chat/completions'){
      let raw='';
      for await (const chunk of req) raw+=chunk;
      const body=raw?JSON.parse(raw):null;
      calls.push([kind,req.headers.authorization,body?.model??'list']);
      res.setHeader('content-type','application/json');
      if(!body){res.end(JSON.stringify({data:[{id:kind+'-one'},{id:kind+'-two'}]}));return;}
      const content=body.messages[1].content;
      const result=typeof content==='string'
        ?JSON.parse(content).map(({id})=>({id,translated:'网页模拟译文'}))
        :content[0].text.includes('框内')?{original:'Hi',translated:'框选译文'}
        :[{original:'Hi',translated:'整图译文',bbox:[100,100,250,400]}];
      res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}));
      return;
    }
    res.setHeader('content-type','text/html; charset=utf-8');
    res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><p>This paragraph is here for a local test of separate translation services.</p><a href="#link"><img style="width:700px;max-width:100%" src="/panel.png"></a>');
  });
  servers.push(server);
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  return 'http://127.0.0.1:'+server.address().port;
}
try {
  const text=await start('text'),image=await start('image');
  const extension=resolve('dist/chrome-mv3');
  context=await chromium.launchPersistentContext(profile,{
    channel:'chromium',executablePath:process.env.TEST_BROWSER_PATH,headless:true,viewport:{width:1100,height:900},
    args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--proxy-server=http://127.0.0.1:'+proxy.port,'--ignore-certificate-errors']
  });
  context.setDefaultTimeout(8000);
  const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
  const options=await context.newPage();
  await options.goto('chrome-extension://'+new URL(worker.url()).host+'/options.html');
  await options.locator('#services:not([inert])').waitFor();
  assert.equal(await options.locator('[name=imageMode]').inputValue(),'local');
  await options.locator('[name=imageMode]').selectOption('vision');
  await options.locator('#share-endpoint').uncheck();
  for(const [base,key,host,kind,query] of [
    ['baseUrl','apiKey',text,'text','models'],['imageBaseUrl','imageApiKey',image,'image','image-query']
  ]){
    await options.locator('[name='+base+']').fill(host+'/v1');
    await options.locator('[name='+key+']').fill(kind+'-test-key');
    await options.locator('#'+query).click();
    await options.locator('#'+kind+'-models').selectOption(kind+'-two');
  }
  assert.equal(await worker.evaluate(async()=>!!(await chrome.storage.local.get('settings')).settings),false);
  assert.equal(await options.locator('[name=visionModel]').inputValue(),'image-two');
  await options.locator('[name=textModel]').fill('custom');
  await options.locator('#services button[type=submit]').click();
  await options.locator('#status').filter({hasText:'已保存到本机'}).waitFor();
  await mkdir('evidence',{recursive:true});
  await options.screenshot({path:'evidence/services-chrome.png'});
  await options.reload();
  await options.locator('#services:not([inert])').waitFor();
  assert.equal(await options.locator('[name=imageApiKey]').inputValue(),'image-test-key');
  assert.equal(await options.locator('[name=textModel]').inputValue(),'custom');
  await options.setViewportSize({width:360,height:780});
  assert.equal(await options.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await options.setViewportSize({width:1100,height:900});
  const page=await context.newPage();
  await page.goto(text+'/one');
  const controls=page.locator('[data-bl-owned=controls]');
  const checkLayout=async narrow=>{
    const {overflow,rows,toolHeights,hasBatch}=await controls.locator('#controls-panel').evaluate(panel=>{
      const visible=Array.from(panel.querySelectorAll('button,select')).filter(el=>el.offsetWidth);
      return {
        overflow:[panel,...visible].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id),
        rows:visible.map(el=>Math.round(el.getBoundingClientRect().top)),
        toolHeights:visible.filter(el=>el.closest('.tools')).map(el=>el.offsetHeight),
        hasBatch:visible.some(el=>el.id==='images-page')
      };
    });
    console.log('Layout',rows,toolHeights);
    await controls.screenshot({path:'evidence/controls-'+(narrow?'narrow':'wide')+'.png'});
    assert.deepEqual(overflow,[],'Floating control labels should fit');
    assert.equal(new Set(rows).size,2,'Primary controls and tools should occupy two aligned rows');
    assert.equal(hasBatch,!narrow);
    assert.equal(toolHeights.length,narrow?5:6);
    if(narrow)assert.ok(toolHeights.every(h=>h>=44),'Keep full touch targets on narrow screens');
  };
  const corner=async()=>controls.evaluate(el=>{
    const {right,bottom}=el.getBoundingClientRect();
    return [Math.round(right),Math.round(bottom)];
  });
  await controls.waitFor();
  await checkLayout(false);
  const initial=await corner();
  for(let i=0;i<3;i++){
    await controls.locator('#controls-collapse').click();
    const collapsed=await corner();
    console.log('Collapse',i+1,'bottom-right',initial,'->',collapsed);
    assert.deepEqual(collapsed,initial,'Collapsing should preserve the corner on a fresh page');
    await controls.locator('#controls-expand').click();
    assert.deepEqual(await corner(),initial,'Expanding should preserve the same corner');
  }
  await controls.locator('#text-toggle').click();
  await page.locator('.bl-translation').waitFor();
  await checkLayout(false);
  await page.locator('img').hover();
  await page.locator('#full').click();
  await page.locator('.bubble').filter({hasText:'整图译文'}).waitFor();
  await page.locator('#snip').click();
  const rect=await page.locator('img').boundingBox();
  await page.mouse.move(rect.x+320,rect.y+170);await page.mouse.down();
  await page.mouse.move(rect.x+450,rect.y+260,{steps:6});await page.mouse.up();
  await page.locator('.bubble').filter({hasText:'框选译文'}).waitFor();
  assert.deepEqual(calls,[
    ['text','Bearer text-test-key','list'],['image','Bearer image-test-key','list'],
    ['text','Bearer text-test-key','custom'],['image','Bearer image-test-key','image-two'],
    ['image','Bearer image-test-key','image-two']
  ]);
  console.log('PASS separate services, list selection, manual model, persistence, text, full image and snip.');
  const other=await context.newPage();
  await other.goto(text+'/two');
  const otherControls=other.locator('[data-bl-owned=controls]');
  await otherControls.waitFor();
  await controls.locator('#controls-panel').click({button:'right'});
  await controls.locator('#controls-hide').click();
  await controls.waitFor({state:'hidden'});
  assert.equal(await page.locator('.bl-translation').count(),1);
  assert.ok(await otherControls.isVisible());
  await page.reload();await controls.waitFor();
  await controls.locator('#controls-collapse').click();
  await controls.locator('#controls-expand').click({button:'right'});
  await controls.locator('#controls-exclude').click();
  await controls.waitFor({state:'hidden'});
  await otherControls.waitFor({state:'hidden'});
  await other.reload();
  await otherControls.waitFor({state:'attached'});
  const pageMessage=(type)=>worker.evaluate(async type=>{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    return chrome.tabs.sendMessage(tab.id,{type});
  },type);
  await other.bringToFront();
  await other.waitForFunction(()=>!document.querySelector('[data-bl-owned=controls]').shadowRoot.querySelector('#text-scope').disabled);
  assert.deepEqual(await pageMessage('getPageState'),{enabled:false,hidden:true,excluded:true});
  await pageMessage('showControls');
  await otherControls.waitFor();
  assert.equal(await controls.isVisible(),false);
  await options.locator('#site-settings summary').click();
  await options.locator('#site-list button').click();
  await controls.waitFor();
  await options.locator('#add-site input').fill(text+'/secret?ignore=true');
  await options.locator('#add-site button').click();
  await controls.waitFor({state:'hidden'});
  assert.equal(await options.locator('#site-list span').textContent(),'127.0.0.1');
  await options.locator('#site-list button').click();
  await controls.waitFor();
  await page.setViewportSize({width:375,height:780});
  await page.reload();
  await controls.waitFor();
  const narrow=await corner();
  await controls.locator('#controls-expand').click();
  await checkLayout(true);
  assert.deepEqual(await corner(),narrow,'The wrapped panel should keep the initial compact corner');
  await controls.locator('#controls-collapse').click();
  assert.deepEqual(await corner(),narrow,'A narrow page returns to its initial compact position');
  await controls.locator('#controls-expand').click();
  await controls.locator('#controls-more').click();
  await controls.locator('#controls-hide').click();
  await controls.waitFor({state:'hidden'});
  await page.reload();
  await controls.locator('#controls-expand').click();
  await controls.locator('#images-pick').click();
  await page.locator('img').click();
  await page.locator('#full').waitFor();
  assert.equal(new URL(page.url()).hash,'');
  assert.equal(calls.length,5);
  const choice=controls.locator('#image-choice');
  await page.bringToFront();
  await controls.locator('#controls-expand').click();
  await choice.press('ArrowUp');
  await controls.locator('p[role=status]').filter({hasText:'本机识别图片'}).waitFor();
  assert.equal(await choice.inputValue(),'local');
  await choice.press('ArrowDown');
  await controls.locator('p[role=status]').filter({hasText:'使用已设置的视觉模型'}).waitFor();
  assert.equal(calls.length,5);
  await controls.locator('#images-pick').click();
  await page.locator('img').click();
  await page.locator('#full').click();
  await page.locator('.bubble').filter({hasText:'整图译文'}).waitFor();
  assert.deepEqual(calls.at(-1),['image','Bearer image-test-key','image-two']);
  console.log('PASS trusted mode switch and saved vision endpoint, key and model.');
  await page.goto('https://nhentai.net/g/705484/4/');
  await controls.locator('#controls-expand').click();
  const work=controls.locator('#gallery-start');
  await work.waitFor();
  await controls.locator('#gallery-threads').selectOption('1');
  await controls.screenshot({path:'evidence/gallery-narrow.png'});
  await work.click();
  await work.filter({hasText:'停止'}).waitFor();
  await page.locator('.bubble').waitFor();
  const touch=await context.newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true});
  for(const y of [650,610,570,530,490]){
    await touch.send('Input.dispatchTouchEvent',{type:y===650?'touchStart':'touchMove',touchPoints:[{x:160,y}]});
  }
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>scrollY>20&&document.querySelector('#image-container').scrollTop===0);
  await touch.detach();
  console.log('PASS touch swipe scrolls the document during translation.');
  assert.deepEqual(calls.at(-1),['image','Bearer image-test-key','image-two']);
  await choice.press('ArrowUp');
  await work.filter({hasText:'翻译整个作品'}).waitFor();
  await page.locator('.bubble').waitFor({state:'detached'});
  const stopped=calls.length;
  await page.evaluate(()=>history.pushState(null,'','/g/705484/5/'));
  await page.waitForTimeout(1200);
  assert.equal(calls.length,stopped);
  assert.equal(await choice.inputValue(),'local');
  await page.setViewportSize({width:1100,height:900});
  await page.goto('https://nhentai.net/g/705484/');
  await work.waitFor();
  assert.equal(await choice.inputValue(),'local');
  await controls.screenshot({path:'evidence/gallery-wide.png'});
  await page.goto('https://nhentai.net/g/900/');
  await work.waitFor();
  assert.equal(await choice.inputValue(),'vision');
  console.log('PASS narrow gallery, switch while translating, same-work scope and exit reset.');
  console.log('PASS both desktop hide actions, multi-tab exclusions, reload, one-page restore, live edits, narrow picker and no accidental inference.');
} finally {
  await context?.close();await proxy.close();
  for(const server of servers) server.close();
  await rm(profile,{recursive:true,force:true,maxRetries:5});
}
