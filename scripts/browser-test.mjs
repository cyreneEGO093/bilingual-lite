// SPDX-License-Identifier: GPL-3.0-only
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { checkGallery } from './gallery-scenario.mjs';
import { startPixivProxy } from './pixiv-test-proxy.mjs';
import { recoveryPage, recoveryMock, checkTextRecovery } from './text-recovery-scenario.mjs';
import { serveToolbarFixture, toolbarBubbles, checkImageToolbar } from './image-toolbar-scenario.mjs';
import { serveMobileFixture, checkComposer } from './mobile-fixtures.mjs';
import { serveSocialFixture, socialTranslations, checkSocial } from './social-scenario.mjs';
import { checkImageClear } from './image-clear-scenario.mjs';
import { serveBatchFixture, checkBatch } from './image-batch-scenario.mjs';
import { checkNativePopup } from './chrome-popup-scenario.mjs';
const recovery=recoveryMock();
let toolbarTesting=false,expectedBudget=1500;

const requests=[];
const imageRequests=[],snippetRequests=[];let imageDownloads=0;
const bubbles=[{original:"HELLO, FRIEND! LET'S READ TOGETHER.",translated:'你好，朋友！一起阅读吧。',bbox:[100,90,320,430]},{original:'A NEW WORLD IS WAITING FOR US.',translated:'一个新世界正在等待我们。',bbox:[560,560,780,920]}];
const translations={
  'A quieter way to read':'更安静的阅读方式',
  'The morning sun lights up the small garden.':'清晨的阳光照亮了小花园。',
  'We learn something new every time we open a book.':'每次翻开书，我们都会学到新知识。',
  'A good translation connects people across cultures.':'好的翻译连接不同文化中的人们。',
  'Keep the original words and discover another perspective.':'保留原文，发现另一种视角。',
  'This paragraph should only translate after scrolling.':'这一段应该只在滚动后翻译。'
};
const server=createServer(async(req,res)=>{
  try {
    if(serveToolbarFixture(req,res)||serveMobileFixture(req,res)||serveBatchFixture(req,res)||serveSocialFixture(req,res))return;
    if(req.url==='/text-recovery'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(recoveryPage);return;}
    if(req.url==='/cards'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(await readFile('tests/fixtures/cards.html'));return;}
    if(req.url==='/manga.png'||req.url==='/protected.png'){
      // No ACAO. Simulate an anti-hotlink policy that rejects foreign referrers;
      // the protected route also requires a page referrer, so background fetch fails.
      if((req.headers.referer&&new URL(req.headers.referer).hostname!=='127.0.0.1')||(req.url==='/protected.png'&&!req.headers.referer)){res.statusCode=403;res.end('Forbidden');return;}
      imageDownloads++;res.setHeader('Content-Type','image/png');res.end(await readFile('tests/fixtures/manga.png'));return;
    }
    if(req.url==='/protected'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<div style="width:800px"><img style="width:100%" src="http://localhost:${server.address().port}/protected.png"></div>`);return;}
    if(req.url==='/manga'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<html><head><title>Manga test</title></head><body style="margin:50px;background:#f4f6f0"><h1>漫画翻译 · 本地 Mock 验证</h1><div id="panel" style="width:800px"><img alt="Test manga" style="display:block;width:100%;height:auto" src="http://localhost:${server.address().port}/manga.png"></div></body></html>`);return;}
    if(req.url==='/v1/models') {res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:[{id:'mock-vision',architecture:{input_modalities:['text','image']},context_length:1000000,pricing:{prompt:'0'}}]}));return;}
    if(req.url==='/v1/chat/completions') {
      let raw=''; for await(const part of req) raw+=part; const body=JSON.parse(raw);
      const recoveryReply=recovery.reply(body);if(recoveryReply){res.setHeader('Content-Type','application/json');res.end(recoveryReply);return;}
      if(Array.isArray(body.messages[1].content)){const snippet=body.messages[1].content[0].text.includes('框内');(snippet?snippetRequests:imageRequests).push(body);assert.equal(body.max_tokens,expectedBudget);assert.deepEqual(body.reasoning,{enabled:false});res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(snippet?{original:'Test crop',translated:'局部测试译文'}:toolbarTesting?toolbarBubbles:bubbles)}}]}));return;}
      requests.push(body);
      assert.equal(req.headers.authorization,'Bearer mock-key');
      const items=JSON.parse(body.messages[1].content);
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(items.map(i=>({id:i.id,translated:socialTranslations[i.text]??translations[i.text]??'动态译文：'+i.text})))}}]}));return;
    }
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end(await readFile('tests/fixtures/text.html'));
  } catch(e) {res.statusCode=500;res.end(String(e));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
const profile=await mkdtemp(resolve(tmpdir(),'bilingual-test-'));
const pixiv=await startPixivProxy();
let context;
try {
  const extension=resolve('dist/chrome-mv3');
  context=await chromium.launchPersistentContext(profile,{channel:'chromium',...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:{}),headless:true,ignoreHTTPSErrors:true,viewport:{width:1100,height:850},args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`,`--proxy-server=http://127.0.0.1:${pixiv.port}`,'--ignore-certificate-errors']});
  const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
  const optionsUrl=`chrome-extension://${new URL(worker.url()).host}/options.html`;
  const options=await context.newPage(); await options.goto(optionsUrl,{waitUntil:'domcontentloaded',timeout:15000});
  await options.locator('#services:not([inert])').waitFor();
  await options.locator('[name=imageMode]').selectOption('vision');
  await options.locator('[name=baseUrl]').fill(`${base}/v1`);
  await options.locator('[name=apiKey]').fill('mock-key');
  await options.locator('#models').click();
  try { await options.locator('#text-message').filter({hasText:'连接成功'}).waitFor({timeout:10000}); }
  catch(e) { console.error('Options status:',await options.locator('#text-message').textContent());throw e; }
  await options.locator('#image-models').selectOption('mock-vision');
  assert.equal(await options.locator('[name=visionModel]').inputValue(),'mock-vision');
  await options.locator('#services button[type=submit]').click();
  await options.locator('#status').filter({hasText:'已保存到本机'}).waitFor();
  const page=await context.newPage(); await page.goto(base);
  assert.equal((await fetch(`${base}/manga.png`,{headers:{Referer:'https://foreign.example/'}})).status,403);
  await page.getByRole('button',{name:'译 · 开启翻译',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.bl-translation').length===5);
  assert.equal(requests.length,1); assert.equal(JSON.parse(requests[0].messages[1].content).length,5);
  assert.equal(await page.locator('p').first().textContent(),'The morning sun lights up the small garden.');
  assert.equal(await page.locator('.below + .bl-translation').count(),0);
  await mkdir('evidence',{recursive:true}); await page.screenshot({path:'evidence/text-visible.png'});
  await page.getByRole('button',{name:'仅看译文',exact:true}).click();assert.equal(await page.locator('p').first().isVisible(),false);assert.equal(await page.locator('.bl-translation').first().isVisible(),true);assert.equal(requests.length,1);
  await page.screenshot({path:'evidence/text-only.png'});await page.getByRole('button',{name:'显示双语',exact:true}).click();assert.equal(await page.locator('p').first().isVisible(),true);assert.equal(requests.length,1);
  await page.locator('.below').scrollIntoViewIfNeeded(); await page.locator('.below + .bl-translation').waitFor();
  assert.equal(requests.length,2);
  await page.evaluate(()=>{const p=document.createElement('p');p.id='dynamic';p.textContent='New dynamic paragraph';document.body.append(p);});
  await page.locator('#dynamic').scrollIntoViewIfNeeded();await page.locator('#dynamic + .bl-translation').waitFor();
  await page.getByRole('button',{name:'译 · 关闭翻译',exact:true}).click();
  assert.equal(await page.locator('.bl-translation').count(),0);
  const toast=page.getByRole('status');
  assert.equal(await toast.isVisible(),true);
  await page.waitForTimeout(1800);assert.equal(await toast.isVisible(),true);
  await toast.waitFor({state:'hidden',timeout:2000});
  assert.equal(await page.getByRole('button',{name:'译 · 开启翻译',exact:true}).isVisible(),true);
  await page.getByRole('button',{name:'译 · 开启翻译',exact:true}).click();
  await page.locator('#dynamic + .bl-translation').waitFor();
  assert.equal(requests.length,3,'restart reuses background cache');
  await page.goto(`${base}/manga`);await page.locator('img').evaluate(img=>img.decode());
  await page.locator('img').hover();await page.getByRole('button',{name:'全文翻译',exact:true}).click();
  await page.locator('.bubble').first().waitFor();assert.equal(await page.locator('.bubble').count(),2);
  assert.equal(imageRequests.length,1);assert.equal(imageDownloads,2,'one page image load and one background cross-origin download');
  const imageData=imageRequests[0].messages[1].content[1].image_url.url;
  const dimensions=await page.evaluate(async data=>{const img=new Image();img.src=data;await img.decode();return[img.naturalWidth,img.naturalHeight];},imageData);
  assert.deepEqual(dimensions,[1280,800]);
  const checkAlignment=async()=>{const img=await page.locator('img').boundingBox();const box=await page.locator('.bubble').first().boundingBox();assert.ok(Math.abs(box.x-img.x-img.width*.09)<2);assert.ok(Math.abs(box.y-img.y-img.height*.1)<2);};
  await checkAlignment();await page.screenshot({path:'evidence/manga-overlay.png'});
  await page.locator('#panel').evaluate(el=>el.style.width='600px');await page.waitForTimeout(100);await checkAlignment();
  await page.locator('img').hover();await page.getByRole('button',{name:'清除遮罩'}).click();assert.equal(await page.locator('.bubble').first().isVisible(),false);
  await page.getByRole('button',{name:'恢复遮罩'}).click();assert.equal(imageRequests.length,1);
  await page.getByRole('button',{name:'校准位置',exact:true}).click();
  const before=await page.locator('.bubble').first().boundingBox();
  await page.mouse.move(before.x+before.width/2,before.y+before.height/2);await page.mouse.down();await page.mouse.move(before.x+before.width/2+30,before.y+before.height/2+20,{steps:5});await page.mouse.up();
  const moved=await page.locator('.bubble').first().boundingBox();assert.ok(Math.abs(moved.x-before.x-30)<2);assert.ok(Math.abs(moved.y-before.y-20)<2);
  await page.keyboard.down('Shift');await page.mouse.move(moved.x+moved.width/2,moved.y+moved.height/2);await page.mouse.down();await page.mouse.move(moved.x+moved.width/2+25,moved.y+moved.height/2+15,{steps:5});await page.mouse.up();await page.keyboard.up('Shift');
  const resized=await page.locator('.bubble').first().boundingBox();assert.ok(Math.abs(resized.width-moved.width-25)<2);assert.ok(Math.abs(resized.height-moved.height-15)<2);
  await page.locator('img').hover({position:{x:10,y:10}});await page.getByRole('button',{name:'完成校准',exact:true}).click();assert.equal(imageRequests.length,1,'manual calibration does not call API');
  // Visible handles work without entering calibration or holding Shift.
  const dragHandle=async(locator,dx,dy)=>{await page.locator('.bubble').first().hover();const h=await locator.boundingBox();await page.mouse.move(h.x+h.width/2,h.y+h.height/2);await page.mouse.down();await page.mouse.move(h.x+h.width/2+dx,h.y+h.height/2+dy,{steps:5});await page.mouse.up();};
  const directBefore=await page.locator('.bubble').first().boundingBox();
  await dragHandle(page.getByRole('button',{name:'移动译文框',exact:true}).first(),20,10);
  const directMoved=await page.locator('.bubble').first().boundingBox();assert.ok(Math.abs(directMoved.x-directBefore.x-20)<2);assert.ok(Math.abs(directMoved.y-directBefore.y-10)<2);
  await dragHandle(page.getByRole('button',{name:'调整译文框大小',exact:true}).first(),30,20);
  const directSized=await page.locator('.bubble').first().boundingBox();assert.ok(Math.abs(directSized.width-directMoved.width-30)<2);assert.ok(Math.abs(directSized.height-directMoved.height-20)<2);
  const untouched=await page.locator('.bubble').nth(1).boundingBox();
  await options.locator('summary').filter({hasText:'漫画译文框外观'}).click();
  await options.locator('#overlay-size').evaluate(el=>{el.value='75';el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));});
  await options.locator('#overlay-transparency').evaluate(el=>{el.value='50';el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));});
  await page.waitForFunction(()=>document.querySelector('[data-bl-owned=image-overlay]').style.getPropertyValue('--bl-opacity')==='0.5');
  const manualPreserved=await page.locator('.bubble').first().boundingBox(),smaller=await page.locator('.bubble').nth(1).boundingBox();assert.ok(Math.abs(manualPreserved.width-directSized.width)<1);assert.ok(Math.abs(manualPreserved.x-directSized.x)<1);assert.ok(Math.abs(smaller.width-untouched.width*.75)<1);
  assert.equal(await page.locator('.bubble').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(255, 255, 255, 0.5)');assert.equal(await page.locator('.words').first().evaluate(el=>getComputedStyle(el).opacity),'1');
  await page.locator('.bubble').first().hover();await page.screenshot({path:'evidence/overlay-controls.png'});
  await options.reload();await options.locator('summary').filter({hasText:'漫画译文框外观'}).click();assert.equal(await options.locator('#overlay-size').inputValue(),'75');assert.equal(await options.locator('#overlay-transparency').inputValue(),'50');
  await options.screenshot({path:'evidence/overlay-settings.png'});
  await options.getByRole('button',{name:'恢复默认外观',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-bl-owned=image-overlay]').style.getPropertyValue('--bl-opacity')==='1');
  await page.locator('img').hover({position:{x:5,y:5}});await page.getByRole('button',{name:'重置框位',exact:true}).click();await checkAlignment();assert.equal(imageRequests.length,1,'appearance, drag and reset never call API');
  console.log('PASS bubble controls: direct move/resize handles, transparent background with opaque text, default scale, persistence, preserving manual edits, reset without API.');
  await page.getByRole('button',{name:'手动框选',exact:true}).click();await page.locator('[data-bl-owned=snip]').waitFor();await page.keyboard.press('Escape');assert.equal(await page.locator('[data-bl-owned=snip]').count(),0);assert.equal(snippetRequests.length,0);
  await page.locator('img').hover({position:{x:10,y:10}});await page.getByRole('button',{name:'手动框选',exact:true}).click();
  const ib=await page.locator('img').boundingBox();
  await page.mouse.move(ib.x+ib.width*.9,ib.y+ib.height*.4);await page.mouse.down();await page.mouse.move(ib.x+ib.width*.65,ib.y+ib.height*.2,{steps:6});await page.mouse.up();
  await page.locator('.bubble').filter({hasText:'局部测试译文'}).waitFor();assert.equal(snippetRequests.length,1);
  const cropDimensions=await page.evaluate(async data=>{const img=new Image();img.src=data;await img.decode();return[img.width,img.height];},snippetRequests[0].messages[1].content[1].image_url.url);assert.deepEqual(cropDimensions,[400,200]);
  const checkCrop=async()=>{const i=await page.locator('img').boundingBox(),b=await page.locator('.bubble').filter({hasText:'局部测试译文'}).boundingBox();assert.ok(Math.abs(b.x-i.x-i.width*.65)<2);assert.ok(Math.abs(b.y-i.y-i.height*.2)<2);assert.ok(Math.abs(b.width-i.width*.25)<2);assert.ok(Math.abs(b.height-i.height*.2)<2);};
  await checkCrop();await page.locator('#panel').evaluate(el=>el.style.width='720px');await page.waitForTimeout(100);await checkCrop();await page.screenshot({path:'evidence/snip-overlay.png'});
  await page.locator('img').hover({position:{x:10,y:10}});await page.getByRole('button',{name:'全文翻译',exact:true}).click();assert.equal(imageRequests.length,1,'full result is cached');
  await page.goto(`${base}/protected`);await page.locator('img').evaluate(img=>img.decode());await page.locator('img').hover();await page.getByRole('button',{name:'全文翻译',exact:true}).click();
  await page.getByRole('status').filter({hasText:'403'}).waitFor();assert.equal(imageRequests.length,1,'protected download failure must not spend inference tokens');
  // Real browser networking against simulated Pixiv HTTPS origins. The CDN
  // requires Referer and deliberately supplies no CORS permission or cache.
  const cdn='https://i.pximg.net/test.png';
  assert.equal(await worker.evaluate(async url=>(await fetch(url)).status,cdn),403,'before installation the extension download is rejected');
  await page.goto('https://www.pixiv.net/artworks/test');await page.locator('img').evaluate(img=>img.decode());
  await page.locator('img').hover();await page.getByRole('button',{name:'全文翻译',exact:true}).click();
  await page.locator('.bubble').first().waitFor({timeout:15000});assert.equal(imageRequests.length,2);
  const pixivFull=await page.evaluate(async data=>{const img=new Image();img.src=data;await img.decode();return[img.width,img.height];},imageRequests[1].messages[1].content[1].image_url.url);assert.deepEqual(pixivFull,[1280,800]);
  await page.locator('img').hover({position:{x:5,y:5}});await page.getByRole('button',{name:'手动框选',exact:true}).click();
  const pbox=await page.locator('img').boundingBox();
  await page.mouse.move(pbox.x+pbox.width*.6,pbox.y+pbox.height*.15);await page.mouse.down();await page.mouse.move(pbox.x+pbox.width*.85,pbox.y+pbox.height*.35,{steps:5});await page.mouse.up();
  await page.locator('.bubble').filter({hasText:'局部测试译文'}).waitFor();assert.equal(snippetRequests.length,2);
  const pixivCrop=await page.evaluate(async data=>{const img=new Image();img.src=data;await img.decode();return[img.width,img.height];},snippetRequests[1].messages[1].content[1].image_url.url);assert.deepEqual(pixivCrop,[400,200]);
  assert.deepEqual(pixiv.requests.map(r=>r.status),[403,200,200,200]);
  for(const req of pixiv.requests.slice(2)){assert.equal(req.referer,'https://www.pixiv.net/');assert.equal(req.cookie,undefined);assert.equal(req.authorization,undefined);}
  await page.getByRole('status').waitFor({state:'hidden',timeout:4000});
  await page.screenshot({path:'evidence/pixiv-chrome.png'});
  // Installing the rule must not change arbitrary page fetches to that CDN.
  await page.goto(base);assert.equal(await page.evaluate(async url=>{try{await fetch(url);return true;}catch{return false;}},cdn),false);
  assert.equal(pixiv.requests.at(-1).status,403);assert.notEqual(pixiv.requests.at(-1).referer,'https://www.pixiv.net/');
  // Scope choice is visible on-page, persists across reloads and updates from
  // Options without discarding finished translations or changing the API key.
  await page.locator('#text-scope').selectOption('page');
  await options.reload();await options.waitForFunction(()=>document.querySelector('#text-scope').value==='page');
  await page.reload();await page.waitForFunction(()=>document.querySelector('[data-bl-owned=controls]').shadowRoot.querySelector('#text-scope').value==='page');
  await page.getByRole('button',{name:'译 · 开启翻译',exact:true}).click();await page.locator('.below + .bl-translation').waitFor();
  assert.equal(await page.evaluate(()=>scrollY),0,'page mode reaches offscreen paragraphs without scrolling');
  assert.equal(await page.locator('.bl-translation').count(),6);
  await options.locator('#text-scope').selectOption('viewport');await page.waitForFunction(()=>document.querySelector('[data-bl-owned=controls]').shadowRoot.querySelector('#text-scope').value==='viewport');
  await page.evaluate(()=>{const p=document.createElement('p');p.id='scope-dynamic';p.textContent='A new paragraph below the viewport';document.body.append(p);});
  await page.waitForTimeout(1000);assert.equal(await page.locator('#scope-dynamic + .bl-translation').count(),0);
  await page.locator('#text-scope').selectOption('page');await page.locator('#scope-dynamic + .bl-translation').waitFor();
  assert.equal(await page.locator('.bl-translation').count(),7);assert.equal(await page.evaluate(()=>scrollY),0);
  await page.screenshot({path:'evidence/text-page-mode.png'});
  console.log('PASS translation scope: whole loaded page without scrolling, bounded batches, mode switch reuses results, offscreen dynamic content, preference persistence and Options sync.');
  const saveProfile=async glossary=>{await options.locator('#translation-context').fill('Test game terminology');await options.locator('#translation-glossary').fill(glossary);await options.getByRole('button',{name:'保存术语与背景',exact:true}).click();await options.getByRole('status').filter({hasText:'术语与背景已保存'}).waitFor();};
  await options.locator('summary').filter({hasText:'作品背景与专有名词'}).click();
  const oldTextCalls=requests.length;
  await saveProfile('garden = 庭园\nFRIEND = 伙伴');await page.waitForFunction(()=>!document.querySelector('.bl-translation'));assert.equal(requests.length,oldTextCalls,'saving terminology does not spend tokens');
  await page.getByRole('button',{name:'译 · 开启翻译',exact:true}).click();await page.locator('.below + .bl-translation').waitFor();
  assert.ok(requests.length>oldTextCalls);assert.ok(requests.slice(oldTextCalls).some(r=>r.messages[0].content.includes('庭园')));
  await page.goto(`${base}/manga`);await page.locator('img').evaluate(img=>img.decode());await page.locator('img').hover();await page.getByRole('button',{name:'全文翻译',exact:true}).click();await page.locator('.bubble').first().waitFor();
  assert.ok(imageRequests.at(-1).messages[1].content[0].text.includes('伙伴'));
  const previousImages=imageRequests.length;await saveProfile('garden = 园圃\nFRIEND = 挚友');await page.waitForFunction(()=>!document.querySelector('[data-bl-owned=image-overlay]'));assert.equal(imageRequests.length,previousImages);
  await page.locator('img').hover();await page.getByRole('button',{name:'全文翻译',exact:true}).click();await page.locator('.bubble').first().waitFor();assert.equal(imageRequests.length,previousImages+1);assert.ok(imageRequests.at(-1).messages[1].content[0].text.includes('挚友'));
  await page.locator('img').hover({position:{x:5,y:5}});await page.getByRole('button',{name:'手动框选',exact:true}).click();const glossaryBox=await page.locator('img').boundingBox();
  await page.mouse.move(glossaryBox.x+glossaryBox.width*.5,glossaryBox.y+glossaryBox.height*.1);await page.mouse.down();await page.mouse.move(glossaryBox.x+glossaryBox.width*.8,glossaryBox.y+glossaryBox.height*.3,{steps:5});await page.mouse.up();await page.locator('.bubble').filter({hasText:'局部测试译文'}).waitFor();assert.ok(snippetRequests.at(-1).messages[1].content[0].text.includes('挚友'));
  await options.reload();await options.locator('summary').filter({hasText:'作品背景与专有名词'}).click();assert.equal(await options.locator('#translation-glossary').inputValue(),'garden = 园圃\nFRIEND = 挚友');await options.screenshot({path:'evidence/terminology-settings.png'});
  console.log('PASS terminology: persistence, shared text/full/snippet reference, stale text and image invalidation; save causes no inference calls.');
  await page.goto(`${base}/cards`);await page.locator('#cover-one').evaluate(img=>img.decode());
  await page.getByRole('button',{name:'译 · 开启翻译',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.bl-translation').length===5);
  const coverSize=await page.locator('#cover-one').boundingBox();
  await page.getByRole('button',{name:'仅看译文',exact:true}).click();
  for(const id of ['cover-one','cover-two','inline-cover','background-cover','bookmark'])assert.equal(await page.locator(`#${id}`).isVisible(),true,`${id} is preserved in translated-only mode`);
  const coverAfter=await page.locator('#cover-one').boundingBox();assert.equal(coverAfter.width,coverSize.width);assert.equal(coverAfter.height,coverSize.height);
  await page.locator('#bookmark').click();assert.equal(await page.locator('#bookmark').getAttribute('data-clicks'),'1');
  await page.locator('#cover-link').click();assert.ok(page.url().endsWith('#cover-one'));await page.screenshot({path:'evidence/novel-cards-translated-only.png'});
  await page.getByRole('button',{name:'显示双语',exact:true}).click();assert.equal(await page.locator('.title').first().isVisible(),true);
  await page.getByRole('button',{name:'译 · 关闭翻译',exact:true}).click();assert.equal(await page.locator('.bl-translation').count(),0);assert.equal(await page.locator('#cover-one').isVisible(),true);
  console.log('PASS novel cards: translated-only preserves nested covers, image links, buttons, CSS backgrounds and inline illustrations; sizes and click handlers intact; bilingual/stop restores original.');
  await page.goto(`${base}/text-recovery`);
  await checkTextRecovery(script=>page.evaluate(s=>new Function(s)(),script),script=>page.waitForFunction(s=>new Function(s)(),script),recovery.calls);
  toolbarTesting=true;await page.goto(`${base}/toolbar`);
  await checkImageToolbar({run:(script,args=[])=>page.evaluate(({script,args})=>new Function(script)(...args),{script,args}),wait:script=>page.waitForFunction(s=>new Function(s)(),script),move:(x,y)=>page.mouse.move(x,y),click:async(x,y)=>{await page.mouse.move(x,y,{steps:4});await page.mouse.click(x,y);},drag:async(x,y,dx,dy)=>{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up();},escape:()=>page.keyboard.press('Escape'),resize:(width,height)=>page.setViewportSize({width,height}),calls:()=>imageRequests.length+snippetRequests.length});
  await page.screenshot({path:'evidence/image-toolbar-chrome.png'});
  await page.goto(`${base}/mobile`);
  const controlPoint=expression=>page.evaluate(s=>{const r=new Function(`return ${s}`)().getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};},expression);
  await checkComposer({run:script=>page.evaluate(s=>new Function(s)(),script),wait:script=>page.waitForFunction(s=>new Function(s)(),script),press:async expression=>{const p=await controlPoint(expression);await page.mouse.click(p.x,p.y);},drag:async(expression,dx,dy)=>{const p=await controlPoint(expression);await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+dx,p.y+dy,{steps:5});await page.mouse.up();}});
  await page.screenshot({path:'evidence/floating-controls-chrome.png'});
  await page.goto(`${base}/batch`);
  await checkBatch({run:script=>page.evaluate(s=>new Function(s)(),script),wait:script=>page.waitForFunction(s=>new Function(s)(),script),press:async expression=>{const p=await controlPoint(expression);await page.mouse.click(p.x,p.y);},calls:()=>imageRequests.length});
  await page.screenshot({path:'evidence/page-images-chrome.png'});
  // Settings changes must reach the existing page without translation requests.
  await options.locator('summary').filter({hasText:'悬浮工具大小'}).click();
  const scaleInput=options.locator('#floating-scale');
  const launcher=page.locator('#controls-expand'),panel=page.locator('#controls-panel');
  await page.locator('#controls-collapse').click();
  const originalSize=(await launcher.boundingBox()).width,originalCalls=imageRequests.length;
  for(const percent of [75,150,100]){
    await scaleInput.evaluate((n,v)=>{n.value=String(v);n.dispatchEvent(new Event('change',{bubbles:true}));},percent);
    await page.waitForFunction(v=>getComputedStyle(document.querySelector('[data-bl-owned=controls]')).getPropertyValue('--bl-ui-scale')===String(v/100),percent);
    assert.ok(Math.abs((await launcher.boundingBox()).width-originalSize*percent/100)<2);
    await launcher.click();assert.ok((await panel.boundingBox()).x>=0);await page.locator('#controls-collapse').click();
  }
  await page.setViewportSize({width:390,height:850});
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-bl-owned=controls]').shadowRoot.querySelector('#images-page')).display==='none');
  await page.setViewportSize({width:1100,height:850});
  assert.equal(imageRequests.length,originalCalls,'changing UI size does not translate or clear image results');
  await options.locator('summary').filter({hasText:'自定义翻译提示词'}).click();
  await options.locator('#prompt-text').fill('TEXT_CUSTOM: use concise {{targetLang}}.');
  await options.locator('#prompt-image').fill('IMAGE_CUSTOM: read left-to-right.');
  await options.locator('#prompt-snippet').fill('SNIP_CUSTOM: keep speech natural.');
  await options.locator('#save-prompts').click();await options.locator('#status').filter({hasText:'提示词已保存'}).waitFor();
  await page.waitForFunction(()=>!document.querySelector('[data-bl-owned=image-overlay]'));
  assert.equal(imageRequests.length,originalCalls,'saving prompts invalidates results without inference');
  toolbarTesting=false;await page.goto(base);await page.locator('#text-toggle').click();await page.locator('.bl-translation').first().waitFor();
  assert.ok(requests.at(-1).messages[0].content.includes('TEXT_CUSTOM: use concise 简体中文.'));
  await page.goto(`${base}/manga`);await page.locator('img').hover();await page.locator('#full').click();await page.locator('.bubble').first().waitFor();
  assert.ok(imageRequests.at(-1).messages[0].content.includes('IMAGE_CUSTOM'));
  await page.locator('#snip').click();const customBox=await page.locator('img').boundingBox();
  await page.mouse.move(customBox.x+200,customBox.y+250);await page.mouse.down();await page.mouse.move(customBox.x+380,customBox.y+350,{steps:5});await page.mouse.up();
  await page.locator('.bubble').filter({hasText:'局部测试译文'}).waitFor();assert.ok(snippetRequests.at(-1).messages[0].content.includes('SNIP_CUSTOM'));
  await options.reload();await options.locator('summary').filter({hasText:'自定义翻译提示词'}).click();
  assert.equal(await options.locator('#prompt-image').inputValue(),'IMAGE_CUSTOM: read left-to-right.');
  await options.screenshot({path:'evidence/custom-prompts.png',fullPage:true});
  await options.locator('#reset-prompts').click();await options.locator('#status').filter({hasText:'提示词已保存'}).waitFor();
  assert.ok((await options.locator('#prompt-image').inputValue()).includes('RIGHT TO LEFT'));
  await page.bringToFront();
  await checkNativePopup(context,worker);
  const popup=await context.newPage();
  for(let i=0;i<10;i++){
    await popup.goto(optionsUrl.replace('options.html','popup.html'));
    await popup.locator('#toggle').waitFor();
    assert.equal(await popup.locator('form,[name=apiKey]').count(),0);
    assert.equal(await popup.evaluate(()=>document.body.getBoundingClientRect().width),390);
    assert.equal(await popup.evaluate(()=>document.body.scrollWidth<=390&&scrollY===0),true);
    await popup.locator('#full-settings a').waitFor();await popup.evaluate(()=>scrollTo(0,1000));
  }
  await popup.screenshot({path:'evidence/popup-chrome.png'});await popup.close();
  await page.goto(base);const selected=await page.locator('p').first().textContent(),selectionCalls=requests.length;
  const tabs=await worker.evaluate(()=>chrome.tabs.query({}));const selectionTab=tabs.find(t=>t.url===base+'/');assert.ok(selectionTab);
  await worker.evaluate(({id,text})=>chrome.tabs.sendMessage(id,{type:'contextText',text},{frameId:0}),{id:selectionTab.id,text:selected});
  await page.locator('[data-bl-owned=selection]').locator('#status').filter({hasText:'翻译完成'}).waitFor();
  assert.equal(JSON.parse(requests.at(-1).messages[1].content)[0].text,selected);assert.ok(requests.length<=selectionCalls+1);
  assert.equal(await page.locator('.bl-translation').count(),0);await page.screenshot({path:'evidence/selection-chrome.png'});
  await page.locator('[data-bl-owned=selection]').locator('#close').click();assert.equal(await page.locator('[data-bl-owned=selection]').count(),0);
  await checkSocial({go:()=>page.goto(`${base}/social`),run:script=>page.evaluate(s=>new Function(s)(),script),wait:script=>page.waitForFunction(s=>new Function(s)(),script),requests:()=>requests});
  toolbarTesting=false;await page.goto(`${base}/manga`);
  await checkImageClear({run:script=>page.evaluate(s=>new Function(s)(),script),wait:script=>page.waitForFunction(s=>new Function(s)(),script),move:(x,y)=>page.mouse.move(x,y),drag:async(x,y,dx,dy)=>{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up();},calls:()=>imageRequests.length+snippetRequests.length});
  expectedBudget=4096;
  await options.locator('[name=maxOutputTokens]').fill('4096');await options.getByRole('button',{name:'保存设置',exact:true}).click();
  await options.locator('#status').filter({hasText:'已保存到本机'}).waitFor();await options.reload();
  await options.waitForFunction(()=>document.querySelector('[name=maxOutputTokens]')?.value==='4096');
  await page.goto(base);await page.locator('#text-toggle').click();await page.locator('.bl-translation').first().waitFor();
  assert.equal(requests.at(-1).max_tokens,4096);
  await page.goto(`${base}/manga`);
  await checkImageClear({run:script=>page.evaluate(s=>new Function(s)(),script),wait:script=>page.waitForFunction(s=>new Function(s)(),script),move:(x,y)=>page.mouse.move(x,y),drag:async(x,y,dx,dy)=>{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up();},calls:()=>imageRequests.length+snippetRequests.length});
  assert.equal(imageRequests.at(-1).max_tokens,4096);assert.equal(snippetRequests.at(-1).max_tokens,4096);
  console.log('PASS output budget: persisted 4096 setting reaches text, full-image and crop requests.');
  console.log('PASS Chromium popup: 10 document reloads, fixed width/quick actions/no horizontal overflow; selection message uses existing API and leaves page translation off.');
  console.log('PASS customization: 75/150/100% live controls, persistence, prompt cache invalidation, text/image/snippet requests and restore defaults.');
  console.log('PASS Pixiv HTTPS: before fix 403, full and crop 200, own-extension-only Referer, no Cookie/Authorization, 1280x800 full / 400x200 crop; status disappears after 3 seconds.');
  console.log(`PASS image: CORS/hotlink fallback and 403, 1280x800 full image, 400x200 crop, reverse drag, Escape cancellation, exact snip placement, resize, hide/show, cached full; ${imageRequests.length} full + ${snippetRequests.length} snippet mock calls.`);
  await checkGallery({wheel:async()=>{await page.mouse.move(480,320);await page.mouse.wheel(0,400);},run:s=>page.evaluate(s=>new Function(s)(),s),wait:s=>page.waitForFunction(s=>new Function(s)(),s),go:url=>page.goto(url),click:(x,y)=>page.mouse.click(x,y),calls:()=>imageRequests.length});
  console.log(`PASS Chromium MV3: settings, models, 4 visible paragraphs + heading, lazy scroll, dynamic DOM, cleanup, cache, manual bubble move/resize; ${requests.length} text mock calls; paid cost $0.`);
} finally { await context?.close();await pixiv.close();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250}); }
