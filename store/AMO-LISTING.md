# AMO listing draft — copy fields separately

## Name

双语轻译 · Bilingual Lite

## Summary

用户自备 API Key，按需翻译网页段落和漫画气泡。支持双语阅读、图片框选、内置 OCR 与自定义术语。

## Description

这是一个自用项目，完全由 GPT-6 Astra 以 vibe coding 方式开发。不对可靠性、准确性、安全性、兼容性或后续维护作任何保证，也不承诺更新、修复或回复反馈。测试记录不构成质量保证，请自行评估使用风险。

双语轻译是一款轻量网页与漫画翻译扩展。无需安装本地 OCR 或 Python，使用您自己配置的 OpenAI 兼容 API 服务。

- 网页阅读：滚动到可见段落时翻译，也可分批翻译当前已加载的整页内容。可切换双语或仅译文；异常批次保留原文，支持单独重试；X 优先提取帖文正文，减少元数据混入。
- 选中文本：桌面选中网页文字后右键翻译，在独立结果窗查看原文与译文；不必开启整页翻译。
- 图片与漫画：桌面支持右键翻译单张图片、一键分批翻译整页已加载图片，并可停止后续任务。桌面悬停、手机点“译 → 选图”后点选图片打开工具栏，长按仍可保存图像。译文覆盖层可移动、缩放，背景透明度和默认大小可调整；手机通过“校准位置”显示框外调整工具，阅读时隐藏手柄。可通过“清空译文”删除当前图片的整图／框选结果与缓存。
- 图片默认使用“本地 OCR + 文本翻译”，用内置 PP-OCRv6 Small 识别图片。升级提示可一键切回视觉模型。图片和坐标不发给翻译服务，识别出的文字发给文本服务。识别失败不会自动上传图片。
- 展开的悬浮窗分两行，上方控制网页翻译，下方放图片和窗口工具。浮动工具可拖动、收起、调整大小、暂时隐藏或按网站排除。所有状态都不自动避让网页内容或在输入时自动收起，仅保留屏幕边界限制。
- 自定义提示词：分别设置网页、整图和框选翻译要求，支持恢复默认。必要的 JSON 返回格式由程序保留。
- 专有名词：填写作品背景和自定义术语，帮助保持角色、技能和职业译名一致。
- 文本与图片可分别设置 API 地址和 Key，支持点选模型和手动填写模型 ID。默认文本／图片模型为 DeepSeek 4.1 Flash；可选择其他服务支持的模型。模型识别、翻译和定位可能出错，框选与手动校准可辅助修正。

费用与数据：扩展本身不收取费用。您需要自行配置 API 地址、API Key 和模型；第三方服务可能需要付费账户，并按用量收费。启用翻译后，待译文字／图片、您填写的背景、术语及对应自定义提示词会发送至所配置的服务，API Key 用于该服务认证。配置保存在本机，不通过扩展同步。无遥测或广告。请阅读随扩展提供的隐私说明和服务提供者的政策。

浏览器内部页面和扩展商店等受保护页面不能翻译。支持桌面 Firefox 与 Firefox Android，不在隐私浏览窗口运行；不支持 iOS Firefox。本版已在桌面 Firefox 测试，尚未在手机上安装验证。部分需要登录、重定向或禁止下载的图片仍可能无法处理。

本扩展以 GPL-3.0-only 发布，第三方组件保留各自的许可，模型来源及 Apache-2.0 声明随包提供。

项目主页：https://github.com/cyreneEGO093/bilingual-lite

本版本完整源码：https://github.com/cyreneEGO093/bilingual-lite/releases/download/v0.8.0/bilingual-lite-0.8.0-source.zip

## Other submission fields

- License: GNU General Public License v3.0 (version 3 only).
- Platform: desktop Firefox and Firefox for Android; verify Android compatibility derived from the manifest's `gecko_android` declaration.
- Icon: `assets/icon-512.png` or `public/icons/128.png` (upload separately).
- Privacy policy: copy the complete `PRIVACY.md` text into AMO's privacy-policy field.
- Source attachment: `bilingual-lite-0.8.0-source.zip`; build/review instructions: `BUILDING.md`.
- Homepage: https://github.com/cyreneEGO093/bilingual-lite
- Support: https://github.com/cyreneEGO093/bilingual-lite/issues (no response or maintenance commitment).
- Payment disclosure: API service may require a paid account; the extension is free.

## Reviewer notes for 0.8.0

Same Firefox permissions and ID. Images now default to bundled PP-OCRv6 (ONNX Runtime Web, WASM). Text and translation settings go to the text API. No image fallback or remote code. Upgrades from pre-0.8 open a one-time dialog in Options to explain this and allow switching back. Node 24, npm 11. Run npm ci, npm run build and node scripts/reviewer-server.mjs. Use http://127.0.0.1:8787/v1 without a key. Test /manga. See BUILDING.md.
