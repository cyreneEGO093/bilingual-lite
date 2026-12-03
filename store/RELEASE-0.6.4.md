# 双语轻译 v0.6.4

- 修复连接 Google AI Studio（OpenAI 兼容接口）时持续报 HTTP 400 的问题：不再向非 OpenRouter 接口发送专有 `reasoning` 字段；按模型自动适配 `reasoning_effort: "none"` 并在遇 400 时自动回退缓存，同时兼容未带 `/openai` 后缀的 `generativelanguage.googleapis.com` 地址、400 无效 API Key 识别、`<thought>` 标签剥离及模型下拉列表显示。
- 电脑端悬浮窗新增“右键悬浮窗 → 暂时隐藏”功能：在展开面板或收起圆形入口上右键即可在当前页面暂时隐藏悬浮窗，不影响已开启的翻译；刷新页面或在扩展弹窗点击“显示悬浮窗”即可恢复。移动端触屏长按不受影响。

验证：140 项自动测试通过；Mozilla `web-ext lint` 0 错误、0 警告、0 提示；Google AI Studio 模型列表、文本与图片翻译接口实测通过，并由用户在 Firefox 中确认修复与交互正常。本次未新增依赖或权限，未重跑 Android。

安装：bilingual-lite-0.6.4-firefox.zip / bilingual-lite-0.6.4-chrome.zip。审核源码：bilingual-lite-0.6.4-source.zip。Firefox ZIP 未签名，需提交现有商店项目更新；GitHub 发布不代表商店同步更新。

自用项目，GPL-3.0-only，不保证可靠性或后续维护。
