## 图片翻译可以随手切换了

手写字识别不准时，在悬浮窗把“本地 OCR”切到“视觉 · 发图”，就能用你在完整设置里保存的视觉模型、地址和 Key。切换会停止当前图片任务并清除图片译文，不会改写默认设置。

![整作翻译和快捷切换](https://raw.githubusercontent.com/cyreneEGO093/bilingual-lite/v0.9.0/evidence/preview/gallery-wide.png)

## 翻译整个作品（试用）

- 首先支持 nhentai.net。打开目录或阅读页，选择 1～3 线程，点“翻译整个作品”。默认同时处理 2 页。
- 从第 4 页开始，就先翻第 4 页和后续页面，再补前 3 页。在同一标签页翻页会自动显示已完成的译文。
- 点击进度按钮可暂停和继续。离开作品或关闭该标签页会停止任务并清除本次结果。

> [!WARNING]
> **整作翻译会处理还没打开的页面。** 本地 OCR 把识别文字交给文本服务，视觉模式逐页发送压缩图片。两种模式都可能多次计费，停止无法撤销服务端已经收到的请求。

## 滚动与稳定性修复

- 修复部分漫画页翻译后出现第二条滚动条、影响正常滚动的问题。缩放长图时，译文层按图片实际显示范围定位。
- Chrome 首次启动本地 OCR 时，若后台页面仍未就绪，扩展会短暂重试本机通信，不会因此重发付费翻译请求。

## 安装与验证

- Chrome 请解压 Chrome ZIP 后加载。Firefox ZIP 未签名，供桌面临时加载或提交 Mozilla 审核。更新后请刷新已打开的网页。使用过同版本试用包的用户请重新加载正式包。
- 199 项单元测试通过。Firefox 扩展校验为 0 错误、0 警告、0 提示。桌面 Firefox 和 Chrome 使用模拟网站及本机接口验证了滚轮、翻页和两种图片翻译方式，另在 Chrome 模拟触屏滑动。
- 实站访问遇到验证页，未完成实站和 Android 真机验证。站点改版或访问限制可能导致整作翻译不可用。

[使用指南](https://github.com/cyreneEGO093/bilingual-lite/blob/v0.9.0/USAGE.md) · [隐私说明](https://github.com/cyreneEGO093/bilingual-lite/blob/v0.9.0/PRIVACY.md) · [源码与构建](https://github.com/cyreneEGO093/bilingual-lite/blob/v0.9.0/BUILDING.md)
