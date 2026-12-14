<p align="center">
  <img src="assets/icon-256.png" width="96" height="96" alt="双语轻译图标">
</p>

# 双语轻译 · Bilingual Lite

> **自用项目声明**：本项目完全以 **vibe coding** 方式开发，公开源码仅供有相同需求的人参考和使用。**不对可靠性、准确性、安全性、兼容性或后续维护作任何保证**，也不承诺更新、问题修复或回复 Issue。请自行评估并承担使用风险。文中的测试记录仅描述特定环境下的结果，不构成质量或维护承诺。

轻量的网页与漫画翻译扩展，支持 **Chrome / Firefox Manifest V3**。使用自己的 API Key，自选 OpenAI 兼容服务和模型。可直接用视觉模型翻译图片，也可用内置的 **PP-OCRv6 Small** 在浏览器内识别文字，再交给文本模型翻译。无需另装 Python 或下载模型。

[Firefox 商店安装](https://addons.mozilla.org/zh-CN/firefox/addon/bilingual-lite/) · [下载 v0.9.0](https://github.com/cyreneEGO093/bilingual-lite/releases/tag/v0.9.0) · [交互预览](#交互预览) · [详细使用指南](USAGE.md) · [隐私说明](PRIVACY.md) · [反馈问题](https://github.com/cyreneEGO093/bilingual-lite/issues)

> Firefox 版已在 Mozilla 附加组件商店上架。GitHub 的 Firefox ZIP 用于临时加载和提交审核，未签名；商店版本可能晚于 GitHub，请以商店显示的版本号为准。扩展本身免费；所选 API 服务可能按用量收费。

## 可以做什么

### 读网页

- 选 **“滚动翻译”**，读到哪段就翻译哪段。选 **“整页翻译”**，可以一次翻译页面上已加载的正文。在 X 上，扩展会优先翻译帖子正文。
- 译文会显示在原文下方，方便逐段对照。想只看译文，点 **“仅看译文”**。关闭翻译就能恢复原文。
- 只想看懂一句话时，在电脑上选中文字，右键点 **“翻译选中文本”**。如果有几段没翻完，可以只重试这几段。

### 看漫画和图片

**快捷切换**　遇到手写字，可以在悬浮窗直接从“本地 OCR”切到“视觉 · 发图”，使用你保存的视觉模型。快捷切换不会更改默认设置。

**整作翻译（试用）**　在 nhentai.net 的作品目录或阅读页点“翻译整个作品”，扩展会从当前页开始往后翻译，再补前面的页。可同时处理 1 到 3 页，默认 2 页。离开作品即停止。**视觉模式会逐页发送图片，两种模式都可能多次计费。** 目前已用模拟站点测试，详见[整作翻译指南](USAGE.md#翻译整个作品试用)。

默认情况下，扩展先在浏览器里识别图片上的文字，再把文字交给你选的服务翻译。**原图和文字位置留在本机，识别失败也不会自动上传图片。**

- **在电脑上**，把鼠标移到图片上，可以翻译整张图，也可以只框选一个气泡。点“翻译整页图片”能逐张翻译，随时可停。
- **在安卓版 Firefox 上**，点“译 → 选图”，再轻点图片。长按图片仍能打开浏览器的保存菜单。
- 如果两段译文挤在一起，扩展会尝试合成一个框。想单独调整时，在图片工具栏点**“分开显示”**，不必重新翻译。
- 译文挡住画面时，可以**拖动、缩放或暂时隐藏译文框**，也可以把背景调得更透明。

### 按自己的习惯设置

- **悬浮窗**可以拖动、收起，也可以只在本页隐藏，或在整个网站隐藏。想恢复时，点扩展图标，在快捷面板里选择显示悬浮窗。
- 在“完整设置”里**选择翻译服务和模型**。填好服务地址和密钥后，模型可以从列表里选，也可以手动输入。切到“视觉模型 · 发送图片”后，还能为图片单独配置服务。
- 想让角色名字前后一致，可以在**术语表**里写下原名和译名。还可以补充故事背景，告诉模型你喜欢的翻译风格。

如何调整按钮大小、限制每次翻译的输出长度或处理翻译失败，请看[使用指南](USAGE.md)。

## 交互预览

### 快捷切换与整作翻译

下图是 v0.9.0 在模拟阅读页上的悬浮窗。左侧使用本地 OCR，右侧使用视觉模型。切换方式会停止当前图片任务并清除图片译文。

<p align="center">
  <img src="evidence/preview/gallery-wide.png" width="388" alt="桌面悬浮窗，可选本地 OCR 和整作并发页数">
  <img src="evidence/preview/gallery-narrow.png" width="320" alt="窄屏悬浮窗选择视觉模型，提醒逐页发送图片">
</p>

以下截图使用 v0.8.0 和自建示例页。内置的 PP-OCRv6 Small 识别漫画对白，本机模拟服务提供译文。

### 网页双语阅读

开启翻译后，译文显示在原段落下方。点悬浮窗上排的“仅看译文”即可隐藏原文。

![湖畔夜景文章的中英双语对照，右下角是展开的两排翻译工具](evidence/preview/reading.png)

### 漫画翻译

只想翻译一个气泡时，点“手动框选”拖出选区。点“全文翻译”可一次识别整张图，把译文放回对应气泡。

<p align="center">
  <img src="evidence/preview/comic-select.png" width="355" alt="手动框选左侧气泡中的日文对白">
  <img src="evidence/preview/comic-after.png" width="355" alt="整图翻译完成，两处日文对白均已换成中文">
</p>

### 触屏操作

点“译 → 更多”可以暂时隐藏悬浮窗或排除当前网站。点“译 → 选图”，再轻点图片即可打开图片工具栏。拖动点阵手柄可把工具栏移到图下方。

<p align="center">
  <img src="evidence/preview/touch-menu.png" width="235" alt="展开更多菜单，选择暂时隐藏或在此网站不再显示悬浮窗">
  <img src="evidence/preview/touch-choose.png" width="235" alt="进入选图模式，底部提示点选图片打开工具栏">
  <img src="evidence/preview/touch-rendered.png" width="235" alt="漫画已显示中文译文，图片工具栏已拖到图下方">
</p>

触屏截图使用桌面 Chrome 的窄屏触控模拟。点击图片可查看大图。

## 下载与安装

前往 [Releases](https://github.com/cyreneEGO093/bilingual-lite/releases)。请按用途选择文件：

| 文件 | 用途 |
|---|---|
| `bilingual-lite-0.9.0-chrome.zip` | Chrome 安装文件；Edge 可按下述方法加载同一包 |
| `bilingual-lite-0.9.0-firefox.zip` | Firefox 临时加载／商店提交文件，未签名 |
| `bilingual-lite-0.9.0-source.zip` | 完整对应源码、锁文件、构建材料与第三方许可 |
| `bilingual-lite-0.9.0-SHA256.txt` | 下载文件的 SHA-256 校验值 |

两个安装包均约 30.5 MB，含本地识别模型和 WebAssembly 运行库。只有选择本地 OCR 并翻译图片时才加载模型。Chrome 版新增 `offscreen` 权限，用于在后台运行识别线程。

### Chrome / Edge

1. 下载并解压 `chrome.zip`，确认解压后的目录直接包含 `manifest.json`。
2. 打开 `chrome://extensions` 或 `edge://extensions`，开启“开发者模式”。
3. 点击“加载已解压的扩展程序”，选择该目录。

Chrome 已完成实际扩展测试；Edge 使用相同的 Chromium 包，本版本未单独完成 Edge 交互验收。

### Firefox 140+

日常使用请从 [Mozilla 附加组件商店](https://addons.mozilla.org/zh-CN/firefox/addon/bilingual-lite/) 安装，后续已审核版本可通过商店更新。

0.9.0 沿用 0.3.2 的扩展标识。0.3.0 / 0.3.1 使用旧标识，设置无法自动迁移，请重新配置。

开发或审核时可临时加载 GitHub 安装包：

1. 下载并解压 `firefox.zip`。
2. 打开 `about:debugging#/runtime/this-firefox`，点击“临时载入附加组件”。
3. 选择解压目录内的 `manifest.json`。

临时扩展在 Firefox 重启后会卸载；商店安装不受此限制。

### Firefox Android 142+

本版保留 Android 适配，尚未在手机上安装验证 0.9.0。日常安装需要等待对应版本通过商店审核并启用 Android 兼容性。GitHub 的未签名 ZIP 不能直接作为普通手机安装包，开发调试见 [BUILDING.md](BUILDING.md)。不支持 iOS Firefox。

手机上点击圆形“译”按钮展开面板；拖动圆形入口或面板的点阵手柄可移动，点击“收起”缩回。点击“选图”后再轻点图片打开工具栏，再选择整图或框选翻译；直接滑动图片仍用于浏览页面。

阅读时手机译文框不显示移动／缩放手柄。需要调整时，点击“校准位置”，点选译文框，再拖动框外工具中的“移动”或“缩放”；点击“完成”恢复阅读。收起的“译”入口不会为了避让滚过来的普通链接和卡片反复跳位。

## 第一次使用

1. 点击扩展图标 → 完整设置，填写 API 地址和 Key。本地 OCR 使用文本服务，切换到视觉模型后可独立配置图片服务。默认地址为 `https://openrouter.ai/api/v1`；文本和图片模型默认均为 `deepseek/deepseek-v4.1-flash`，目标语言为简体中文。
2. 点击“获取文本模型”，从列表点选或手动输入模型 ID，再点“保存设置”。想直接发送图片时，在“图片翻译 → 翻译方式”切到“视觉模型 · 发送图片”，再选择支持图像输入的模型。
3. 刷新已有网页。选择“滚动翻译”或“整页翻译”，点击右下角“开启翻译”，也可按 `Alt+Shift+T`。
4. 漫画图片展示尺寸大于 300×300 时，悬停显示工具栏；点击“全文翻译”或“手动框选”。

<details>
<summary>查看本地 OCR 与双端点设置示例</summary>

![图片翻译选择本地 OCR 后的设置](evidence/local-recognition.png)

![分别设置文本与图片翻译服务、选择模型](evidence/services-chrome.png)

</details>

所有浮动工具都不自动避让页面控件，聚焦输入框也不自动收起。发生遮挡时可手动拖动或收起；位置只在当前页面保留。设置中的“悬浮工具大小”可调整按钮与文字比例。桌面使用快捷键，触屏使用浮动入口；手机可直接从快捷面板进入选图模式。

升级时覆盖原扩展目录、在扩展管理页重新加载，再刷新网页。已有用户保存的模型不会被新版默认值覆盖；如需更换，请在设置中修改。

更多外观设置、术语格式、快捷操作和故障处理见 [使用指南](USAGE.md)。

## 隐私与费用

- API Key 和配置保存在浏览器本地，不通过扩展同步；扩展没有开发者托管的翻译服务器、遥测或广告。
- 视觉模式发送整图或框选图，本地 OCR 模式发送识别出的文字。两种方式都可能携带自定义提示词、背景和术语。Key 用于该服务认证，第三方可能保留请求数据或收取费用。
- 图片先裁切、再等比例压缩到长边不超过 1280px。并发最多 3，默认输出上限 1500 Token，并显式请求关闭推理思考；第三方能否遵守参数取决于服务实现。
- 整页翻译和重试会增加用量。输出限制不等于费用封顶，建议在服务端为 Key 设置预算。
- “翻译整页图片”逐张处理当前已加载且符合尺寸的图片，不自动翻页或滚动加载；停止后已发送的请求仍可能完成和计费。
- HTTP(S) 网站权限用于在网页中显示翻译、访问自选 API 及下载跨域图片；Pixiv 来源规则仅用于扩展自身的图片下载。

详见 [完整隐私说明](PRIVACY.md)。请勿在 Issue、截图或提交记录中公开 API Key。

## 已知限制

模型可能识别错误、漏译、误译或给出偏移坐标。框选和手动调整可帮助修正，但不保证准确率。术语表是模型参考，也不能保证每次严格遵守。

浏览器内部页面、扩展商店、内置 PDF 等受保护页面不支持注入。当前不处理 iframe 内正文、网站自身 Shadow DOM、复杂旋转／透视图片，也不提供擦字修复和重绘。部分需要登录或拒绝下载的图片仍可能失败。隐私窗口不启用扩展。

整页模式只处理页面实际加载到 DOM 的内容，不会代替用户翻页、展开正文或加载尚未出现的后续章节。

## 开发与验证

使用 Node.js 24 和 npm：

```sh
npm ci
npm test
npm run build
npm run lint:firefox
npm run zip
```

构建目录为 `dist/chrome-mv3/` 和 `dist/firefox-mv3/`。开发模式使用 `npm run dev` 或 `npm run dev:firefox`。构建和自动测试无需 API Key；付费模型测试不会自动执行。

v0.9.0 在桌面 Firefox 和 Chrome 中用随包模型识别合成漫画，并用本机模拟 API 验证请求和回填。未调用付费服务，没有验证第三方模型的翻译质量。详见 [本版验证记录](store/RELEASE-0.9.0.md)。

- [构建复现与无需付费 API 的本地验收](BUILDING.md)
- [来源、许可证与发布检查](COMPLIANCE.md)
- [完整操作及实现说明](USAGE.md)

## 问题反馈

请通过 [GitHub Issues](https://github.com/cyreneEGO093/bilingual-lite/issues) 提供浏览器及版本、扩展版本、模型名称、复现步骤和错误提示。样图或页面链接请确认可以公开分享；移除 API Key、个人信息和私有内容。

## 开源许可

项目以 **GPL-3.0-only** 发布，完整许可见 [LICENSE](LICENSE)，版权和适用范围见 [COPYRIGHT.md](COPYRIGHT.md)。WXT 和 ONNX Runtime 保留 MIT 许可，模型来源及 Apache-2.0 声明见 [本地 OCR 说明](third-party/ocr/README.md) 和 [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt)。

对应版本的完整源码可从本仓库和 [Release 源码附件](https://github.com/cyreneEGO093/bilingual-lite/releases/download/v0.9.0/bilingual-lite-0.9.0-source.zip) 获取。再分发修改版时，请按许可证保留声明并提供相应源码。本项目不提供任何担保，不保证可靠性或后续维护。
