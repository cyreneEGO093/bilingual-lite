// SPDX-License-Identifier: GPL-3.0-only
import { browser } from 'wxt/browser';
import { outputTokenLimit, DEFAULT_OUTPUT_TOKENS } from './output-budget';
export interface Endpoint { baseUrl: string; apiKey: string }
export interface Settings extends Endpoint {
  // Missing on pre-0.8 profiles. A saved vision choice must stay explicit.
  imageMode?: 'vision'|'local';
  // Absence means sharing the entire text endpoint, including its key.
  imageEndpoint?: Endpoint;
  targetLang: string;
  textModel: string;
  visionModel: string;
  maxOutputTokens?: number;
}
export const defaults: Settings = {
  imageMode: 'local',
  baseUrl: 'https://openrouter.ai/api/v1', apiKey: '', targetLang: '简体中文',
  textModel: 'deepseek/deepseek-v4.1-flash', visionModel: 'deepseek/deepseek-v4.1-flash', maxOutputTokens: DEFAULT_OUTPUT_TOKENS
};
const trim = (value:unknown) => typeof value==='string' ? value.trim() : '';
export function validateEndpoint(value: Endpoint): Endpoint {
  let url: URL;
  try { url = new URL(trim(value?.baseUrl)); }
  catch { throw new Error('请填写完整的 API 地址。'); }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) throw new Error('API 地址必须使用 HTTPS（本机测试可使用 HTTP）。');
  if (url.username || url.password || /[?#]/.test(url.href)) throw new Error('API 地址不能包含用户名、密码、查询参数或片段。');
  const apiKey = trim(value.apiKey);
  if (apiKey.length > 500 || /[\r\n]/.test(apiKey)) throw new Error('API Key 格式无效或过长。');
  return {baseUrl:url.href.replace(/\/+$/, ''), apiKey};
}
export function validateSettings(value: Settings): Settings {
  if(value.imageMode!==undefined&&value.imageMode!=='vision'&&value.imageMode!=='local')throw new Error('图片翻译方式无效，请重新选择。');
  const s:Settings = {
    ...validateEndpoint(value),
    imageMode:value.imageMode??defaults.imageMode,
    ...(value.imageEndpoint === undefined ? {} : {imageEndpoint:validateEndpoint(value.imageEndpoint)}),
    targetLang:trim(value.targetLang), textModel:trim(value.textModel), visionModel:trim(value.visionModel),
    maxOutputTokens:outputTokenLimit(value.maxOutputTokens)
  };
  if (!s.targetLang || !s.textModel || !s.visionModel) throw new Error('请填写目标语言和两个模型名称。');
  if (s.targetLang.length > 80 || s.textModel.length > 200 || s.visionModel.length > 200) throw new Error('配置字段过长。');
  return s;
}
export async function getSettings(): Promise<Settings> {
  const stored = (await browser.storage.local.get('settings')).settings;
  const old = stored && typeof stored === 'object' ? stored as Record<string, unknown> : {};
  // Migrate 0.1 settings without resetting a user's key or selected models.
  return validateSettings({
    apiKey: old.apiKey ?? defaults.apiKey,
    baseUrl: old.baseUrl ?? old.endpoint ?? defaults.baseUrl,
    imageEndpoint: old.imageEndpoint,
    imageMode: old.imageMode,
    textModel: old.textModel ?? defaults.textModel,
    visionModel: old.visionModel ?? old.imageModel ?? defaults.visionModel,
    targetLang: old.targetLang ?? old.language ?? defaults.targetLang,
    maxOutputTokens: old.maxOutputTokens
  } as Settings);
}
export async function saveSettings(settings: Settings) {
  await browser.storage.local.set({ settings: validateSettings(settings) });
}
