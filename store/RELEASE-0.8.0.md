![升级提醒，图片翻译默认改用本地 OCR](https://raw.githubusercontent.com/cyreneEGO093/bilingual-lite/v0.8.0/evidence/release-warning.png)

> 🔴 **从 v0.7.0 或更早版本升级后，图片翻译默认改用「本地 OCR + 文本翻译」。**
>
> **识别出的文字会发给你配置的文本服务。** 如果之前为图片单独设置了服务，请留意接收方的变化。升级时会弹出一次提示，可直接点 **切回视觉模型**。以后也能在 **完整设置 → 图片翻译 → 翻译方式** 中更改并保存。

## 只用文本模型也可以翻译图片

- 内置 PP-OCRv6 Small 检测和识别模型，支持整图、框选、右键图片及整页图片翻译。识别后按位置合并文字，译文回填到原图。
- 本地模式下，图片和坐标不会发给翻译服务。识别出的文字、文本提示词、作品背景和匹配术语会交给配置的文本服务，仍可能产生费用。识别失败时不会自动上传图片。
- 已保存的图片服务地址、Key 和模型会保留。切回视觉模型后，整图或框选区域会发给图片服务。新安装不会弹出升级提示。

模型和运行库随扩展提供，安装包约 **30.5 MB**。首次识别需加载模型，空闲约 20 秒后释放识别线程。小字、斜字或密集竖排可能出现漏字或分组错误，可试着单独框选气泡。

## 展开后的悬浮窗

上排放翻译范围、开关和显示模式，下排放图片工具、更多菜单、拖动手柄及收起按钮。窄屏下按钮会重新排列，触屏保留较大的点击区域。

![展开后的悬浮窗](https://raw.githubusercontent.com/cyreneEGO093/bilingual-lite/v0.8.0/evidence/floating-panel.png)

## 安装与验证

- Chrome 解压安装包后加载目录。新增 `offscreen` 权限，用于在后台运行本地识别。Firefox 权限与扩展 ID 保持不变。GitHub 上的 Firefox ZIP 未签名，供桌面临时加载或提交 Mozilla 审核。
- 在两款桌面浏览器中从 v0.7.0 升级，确认提示只显示一次。Firefox 验证保留本地 OCR，Chrome 验证切回视觉模型。两套服务配置均保留。
- 174 项自动测试通过。桌面 Firefox 162 和 Chrome for Testing 153 使用包内真实模型验证了英文整图、框选、日文竖排和空白图。译文来自本机模拟 API，未测试付费模型的翻译质量。Android 未安装本版验证。
- Firefox 静态检查为 0 错误、0 警告、0 提示。独立重建后，Firefox 的 27 个文件、Chrome 的 30 个文件均与发布包逐字节一致。

[使用指南](https://github.com/cyreneEGO093/bilingual-lite/blob/v0.8.0/USAGE.md) · [隐私说明](https://github.com/cyreneEGO093/bilingual-lite/blob/v0.8.0/PRIVACY.md) · [源码与构建](https://github.com/cyreneEGO093/bilingual-lite/blob/v0.8.0/BUILDING.md)

自用项目，GPL-3.0-only，不保证可靠性或后续维护。
