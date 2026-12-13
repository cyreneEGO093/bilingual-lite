> 🔴 **从 v0.7.0 或更早版本升级时，图片翻译默认改用「本地 OCR + 文本翻译」。**
>
> 图片和文字位置留在本机，识别出的文字会发给你设置的**文本服务**。识别失败不会自动上传图片。升级时可在一次性提示中切回视觉模型。已经使用 v0.8.0 的用户会保留原来的选择。

## 修复漫画译文框互相遮挡

- 英文对白行距紧时，先把属于同一段的文字按阅读顺序整理好，再交给文本模型翻译，减少单词或短句被单独翻译的情况。
- 图片翻译后，明显重叠或紧邻且对齐的译文框会自动合并。窄屏下会根据空间调整字号、换行和框的大小，减少滚动条。
- 如果相邻气泡被合在一起，点图片工具栏的 **分开显示** 即可单独校准。点 **自动合框** 恢复。切换只影响当前图片，不会再调用翻译服务。
- 已经一起送译的原文不能按行拆回。要重译其中一句，可以用 **手动框选**。极小的选区或过长的译文仍可能需要滚动。

| v0.8.0 | v0.8.1 |
| --- | --- |
| ![旧版同一段译文互相遮挡](https://raw.githubusercontent.com/cyreneEGO093/bilingual-lite/v0.8.1/evidence/dialogue-before.png) | ![新版四段对白各用一个框](https://raw.githubusercontent.com/cyreneEGO093/bilingual-lite/v0.8.1/evidence/dialogue-after.png) |

同一张自建英文测试页，使用 Chrome、内置 PP-OCRv6 和本机模拟翻译服务。原先 4 段对白被分成了 13 个翻译片段，有 9 对框重叠。新版得到 4 个完整段落，没有重叠。该结果只代表此样例。

## 安装与验证

- Chrome 请解压 Chrome ZIP 后加载。Firefox ZIP 未签名，供桌面临时加载或提交 Mozilla 审核。更新后请刷新已打开的网页。
- 与 v0.8.0 相比，扩展权限、服务配置和本地模型没有变化。请在下载区选择带有浏览器名称的文件。完整对应源码为 `bilingual-lite-0.8.1-source.zip`。
- 186 项自动化测试通过。Firefox 静态检查为 0 错误、0 警告、0 提示。独立构建和打包结果逐文件一致。
- 桌面 Firefox 和 Chrome 使用内置模型验证紧行距英文、手动框选和空白图，并测试合框切换、拖动和缩放。模拟翻译接口未使用付费额度。本版未在 Android 真机上验证。

[使用指南](https://github.com/cyreneEGO093/bilingual-lite/blob/v0.8.1/USAGE.md) · [隐私说明](https://github.com/cyreneEGO093/bilingual-lite/blob/v0.8.1/PRIVACY.md) · [源码与构建](https://github.com/cyreneEGO093/bilingual-lite/blob/v0.8.1/BUILDING.md)

自用项目，GPL-3.0-only，不保证可靠性或后续维护。
