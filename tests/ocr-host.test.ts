// SPDX-License-Identifier: GPL-3.0-only
import {it,expect,vi,afterEach} from 'vitest';
import {recognizeImage} from '../lib/ocr-background';
const send=vi.hoisted(()=>vi.fn());
vi.mock('wxt/browser',()=>({browser:{runtime:{sendMessage:send},offscreen:{hasDocument:async()=>true}}}));
const img='data:image/jpeg;base64,AAAA';
afterEach(()=>{send.mockReset();});
it('allows the local OCR host to start after its document is created',async()=>{
  send.mockRejectedValueOnce(new Error('Could not establish connection. Receiving end does not exist.'))
    .mockResolvedValueOnce({ok:true,data:{width:300,height:300,lines:[]}});
  await expect(recognizeImage(img)).resolves.toEqual([]);
  expect(send).toHaveBeenCalledTimes(2);
});
it('does not repeat a delivered recognition or unrelated failure',async()=>{
  send.mockResolvedValueOnce({ok:false,error:'OCR failed'}).mockRejectedValueOnce(new Error('closed'));
  await expect(recognizeImage(img)).rejects.toThrow('OCR failed');
  await expect(recognizeImage(img)).rejects.toThrow('closed');
  expect(send).toHaveBeenCalledTimes(2);
});
