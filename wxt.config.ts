// SPDX-License-Identifier: GPL-3.0-only
import { defineConfig } from 'wxt';
import { runtimeAudit } from './build/runtime-audit';
export default defineConfig({
  manifestVersion: 3,
  outDir: 'dist',
  zip: { zipSources: false },
  // Supported browsers have native modulepreload; omit Vite's legacy runtime polyfill.
  vite: ({ browser }) => ({ build:{modulePreload:{polyfill:false}},plugins:[runtimeAudit(browser)] }),
  manifest: ({ browser }) => ({
    name: '双语轻译 · Bilingual Lite',
    description: '按需翻译网页和漫画。图片可选择本地 OCR 后通过文本服务翻译，或交给视觉模型。用户自行配置 API。',
    icons: {16:'icons/16.png',32:'icons/32.png',48:'icons/48.png',96:'icons/96.png',128:'icons/128.png'},
    action: {default_icon:{16:'icons/16.png',32:'icons/32.png'}},
    incognito: 'not_allowed',
    permissions: ['storage', 'activeTab', 'contextMenus', 'declarativeNetRequestWithHostAccess', ...(browser==='chrome'?['offscreen' as const]:[])],
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
    host_permissions: ['http://*/*', 'https://*/*'],
    commands: { 'toggle-translation': { suggested_key: { default: 'Alt+Shift+T' }, description: '切换双语翻译' } },
    browser_specific_settings: { gecko: { id: '{cfc2c8e0-b3a6-45b3-9496-56c70387c2bb}', strict_min_version: '140.0', data_collection_permissions: { required: ['websiteContent', 'authenticationInfo'] } }, gecko_android: {strict_min_version:'142.0'} }
  })
});
