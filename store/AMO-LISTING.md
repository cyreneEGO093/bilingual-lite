# AMO listing draft — copy fields separately

## Name

双语轻译 · Bilingual Lite

## Summary

读外语网页，原文和译文逐段对照。看漫画，可以翻译整张图，也可以只框选一个气泡。默认在本机识别图片文字。扩展免费，需自行配置翻译服务，服务商可能收费。

## Description

双语轻译把译文放在每段原文下方，方便你对照着读。看漫画遇到不懂的对白，框选气泡就能在原图上看到译文，不用截图、复制或切换页面。

开始使用

扩展免费。你需要自己准备一个兼容 OpenAI 接口的翻译服务。服务商可能要求付费账户或按用量收费。

1. 点扩展图标，打开“完整设置”，填入服务地址和密钥（API Key）。
2. 点“获取文本模型”，从列表中选一个模型，也可以手动输入模型名。
3. 选好目标语言，点“保存设置”。回到网页，点“开启翻译”。

读网页

• 选“滚动翻译”，读到哪段就翻译哪段。选“整页翻译”，一次翻译页面上已加载的正文。
• 想专心读译文，点“仅看译文”。需要对照时，点“显示双语”。
• 只想查一句话？在电脑上选中文字，右键点“翻译选中文本”。

看漫画和图片

• 遇到手写字，可以在悬浮窗切到“视觉 · 发图”，直接用你保存的视觉模型。切换不会改变默认设置。
• 在支持的作品页可以试用“翻译整个作品”。先翻当前页和后续页面，再补前面的页。可暂停或继续，离开作品会停止。视觉模式会逐页发送图片，两种方式都可能多次计费。
• 在电脑上，把鼠标移到图片上，点“全文翻译”翻译整张图，或点“手动框选”只翻译一小块。想一口气读完一页漫画，可以点“翻译整页图片”。
• 在安卓版 Firefox 上，点“译 → 选图”，再轻点图片。长按图片仍能打开浏览器的保存菜单。
• 重叠的译文会尽量合在一个框里。想分别调整时，点“分开显示”，不用重新翻译。
• 译文挡住了画面？可以移动、缩放或暂时隐藏译文框。悬浮窗也能拖动、收起，或在指定网站隐藏。
• 想让角色的名字每次都翻得一样，可以在术语表里填上原名和译名。

翻译时会上传图片吗？

默认不会。扩展在本机识别图片上的文字，再把文字发给你选的翻译服务。原图和文字位置留在本机，识别失败也不会自动上传图片。

如果希望模型直接看图，可以切换到“视觉模型 · 发送图片”。这时，扩展会把压缩后的整图或框选区域发给图片服务。你可以为它单独设置地址、密钥和模型。

翻译网页或图片时，你设置的提示词、作品背景和术语也会随待译内容发给相应服务。密钥保存在本机，用于向服务商验证身份。扩展不含广告，不收集使用统计。

使用限制

适用于桌面版和安卓版 Firefox，不支持 iOS 或隐私浏览窗口。浏览器内部页面、扩展商店和部分受保护的图片无法翻译。0.9.0 已在桌面版 Firefox 测试，尚未在安卓真机上验证。

这是一个自用项目，代码由 GPT-6 Astra 编写。文字识别、翻译和定位都可能出错。项目不提供担保，也不承诺更新、修复或回复反馈。

项目采用 GPL-3.0-only 许可，第三方组件保留各自的许可。

使用指南
https://github.com/cyreneEGO093/bilingual-lite/blob/v0.9.0/USAGE.md

0.9.0 完整源码
https://github.com/cyreneEGO093/bilingual-lite/releases/download/v0.9.0/bilingual-lite-0.9.0-source.zip

## Screenshot captions

截图来自 v0.8.0 的自建示例页。前三张使用桌面 Chrome，后三张使用桌面 Chrome 的窄屏触控模拟。漫画文字由内置模型识别，中文译文由本机模拟服务提供。

1. [双语阅读](../evidence/preview/reading.png)　每段原文下方显示译文，也可以切换到“仅看译文”。
2. [框选对白](../evidence/preview/comic-select.png)　只想翻译一个气泡？点“手动框选”，拖出要翻译的区域。
3. [整图翻译](../evidence/preview/comic-after.png)　点“全文翻译”，在本机识别图片文字，把译文放回对应气泡。
4. [隐藏悬浮窗](../evidence/preview/touch-menu.png)　点“译 → 更多”，可以只在本页暂时隐藏悬浮窗，也可以在整个网站隐藏。
5. [点选图片](../evidence/preview/touch-choose.png)　点“译 → 选图”，再轻点一张图片，打开图片工具栏。
6. [移动工具栏](../evidence/preview/touch-rendered.png)　拖动点阵手柄，把图片工具栏移到下方，留出空间看对白。

## Other submission fields

- License: GNU General Public License v3.0 (version 3 only).
- Platform: desktop Firefox and Firefox for Android; verify Android compatibility derived from the manifest's `gecko_android` declaration.
- Icon: `assets/icon-512.png` or `public/icons/128.png` (upload separately).
- Privacy policy: copy the complete `PRIVACY.md` text into AMO's privacy-policy field.
- Source attachment: `bilingual-lite-0.9.0-source.zip`; build/review instructions: `BUILDING.md`.
- Homepage: https://github.com/cyreneEGO093/bilingual-lite
- Support: https://github.com/cyreneEGO093/bilingual-lite/issues (no response or maintenance commitment).
- Payment disclosure: API service may require a paid account; the extension is free.

## Reviewer notes for 0.9.0

User-triggered gallery translation and overlay fixes. No new permissions. Local OCR sends text only. Vision sends images. Node 24, npm ci, npm run build, node scripts/reviewer-server.mjs. Use http://127.0.0.1:8787/v1 without a key. See BUILDING.md for offline tests.
