// SPDX-License-Identifier: GPL-3.0-only
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const files = {
  'PP-OCRv6_det_small.onnx':'090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f',
  'PP-OCRv6_rec_small.onnx':'6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884',
  'ort-wasm-simd-threaded.wasm':'4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
  'ort.wasm.bundle.min.mjs':'51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd'
};
await mkdir('public/ocr',{recursive:true});
for (const [name,hash] of Object.entries(files)) {
  const bytes=await readFile('third-party/ocr/'+name);
  if(createHash('sha256').update(bytes).digest('hex')!==hash)throw new Error('OCR checksum mismatch: '+name);
  if(!name.endsWith('.mjs')){
    await writeFile('public/ocr/'+name,bytes);
    continue;
  }
  // ORT's WASM-only bundle embeds the loader. Forbid the unused external
  // module fallback entirely, even if a caller sets an alternate mjs URL.
  const source=bytes.toString('utf8');
  const loader='async r=>(await import(/*webpackIgnore:true*/ /*@vite-ignore*/r)).default';
  if(source.split(loader).length!==2)throw new Error('Review the new ONNX Runtime loader before packaging');
  const local=source.replace(loader,'async()=>{throw new Error("External WebAssembly modules are disabled")}');
  if(/\bimport\s*\(/.test(local))throw new Error('Unexpected runtime import');
  await writeFile('public/ocr/ort.mjs','// Modified for Bilingual Lite: disabled external module loading.\n'+local);
}
