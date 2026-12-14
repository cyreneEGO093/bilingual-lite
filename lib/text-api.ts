// SPDX-License-Identifier: GPL-3.0-only
import { complete } from './api';
import type { Settings } from './settings';
import { OutputFormatError } from './translation-error';
import { copiedForeignProse } from './text-quality';
import { EMPTY_PROFILE, terminologyPrompt, validateTranslationProfile, type TranslationProfile } from './translation-profile';
import { EMPTY_PROMPTS, translationPrompt, validateCustomPrompts, type CustomPrompts } from './custom-prompts';
export interface TextItem { id: string; text: string }
export interface TextResult { id: string; translated: string }
const cache = new Map<string, string>();
export function clearTextCache(){cache.clear();}
export function validateTextItems(value: unknown): TextItem[] {
  if (!Array.isArray(value) || !value.length || value.length > 6) throw new Error('每批最多 6 段文本。');
  let size = 0; const ids = new Set<string>();
  for (const item of value) {
    if (!item || typeof item.id !== 'string' || item.id.length > 80 || ids.has(item.id) || typeof item.text !== 'string' || !item.text.trim() || item.text.length > 1200) throw new Error('文本请求格式无效。');
    ids.add(item.id); size += item.text.length;
  }
  if (size > 1800) throw new Error('单批文本超过 1800 字符，请减少文本。');
  return value;
}
export async function translateText(s: Settings, input: unknown, profile:TranslationProfile=EMPTY_PROFILE, prompts:CustomPrompts=EMPTY_PROMPTS,signal?:AbortSignal): Promise<TextResult[]> {
  const items = validateTextItems(input);
  const reference=validateTranslationProfile(profile),custom=validateCustomPrompts(prompts);
  const key = (text: string) => JSON.stringify([s.baseUrl, s.textModel, s.targetLang, reference, custom.text, text]);
  // Group identical passages before asking the model; preserve IDs in the response.
  const missing = items.filter((item, i) => !cache.has(key(item.text)) && items.findIndex(x => x.text === item.text) === i);
  if (missing.length) {
    // Cache hits and deduplication must not leave gaps in the model-facing IDs.
    // Only these explicit IDs are matched; never guess by response order.
    const requestItems = missing.map((item, i) => ({id:String(i),text:item.text}));
    const shape = {name:'text_translations',schema:{type:'object',properties:{translations:{
      type:'array',minItems:missing.length,maxItems:missing.length,
      items:{type:'object',properties:{id:{type:'string',enum:requestItems.map(item=>item.id)},translated:{type:'string'}},required:['id','translated'],additionalProperties:false}
    }},required:['translations'],additionalProperties:false}};
    const result = await complete(s, s.textModel, [
      { role:'system', content:translationPrompt('text',s.targetLang,custom)+`Return ONLY compact JSON {"translations":[{"id":"exact input id","translated":"translation"}]}. Include every input ID exactly once, as a string, with a nonempty translation. Translate sentences from every source language into the target language, including mixed-language social posts. Preserve only names, identifiers, URLs, numbers or punctuation when appropriate; do not copy a foreign-language sentence merely because it contains a name or handle. Already-target-language passages may remain unchanged. Never omit, merge, renumber or invent entries. No markdown or commentary.`+terminologyPrompt(reference,missing.map(i=>i.text).join('\n')) },
      { role:'user', content:JSON.stringify(requestItems) }
    ],shape,signal);
    // Retain array compatibility for custom OpenAI-compatible models.
    const rows = Array.isArray(result)?result:(result as {translations?:unknown}|null)?.translations;
    if (!Array.isArray(rows) || rows.length !== missing.length) throw new OutputFormatError('译文数量不匹配，请重试。');
    const values = new Map<string,string>();
    for (const row of rows) {
      // Numeric 0 and string "0" are unambiguous; other coercions are unsafe.
      const id=typeof row?.id==='number'&&Number.isSafeInteger(row.id)?String(row.id):row?.id;
      if (typeof id !== 'string' || !requestItems.some(x => x.id === id) || values.has(id) || typeof row.translated !== 'string' || !row.translated.trim() || row.translated.length > 8000) throw new OutputFormatError('译文格式无效，请重试。');
      values.set(id,row.translated);
      if(copiedForeignProse(requestItems.find(item=>item.id===id)!.text,row.translated,s.targetLang))throw new OutputFormatError('模型原样返回了日文或韩文正文，请重试或检查文本模型与提示词。');
    }
    missing.forEach((item,i)=>cache.set(key(item.text), values.get(String(i))!));
    while (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  return items.map(item => ({ id:item.id, translated:cache.get(key(item.text))! }));
}
