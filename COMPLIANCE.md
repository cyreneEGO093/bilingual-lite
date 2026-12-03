# 发布检查：来源、许可证与 AMO

初始来源检查：2026-09-30；本次运行时、构建和交互复核：0.6.4 / 2026-12-03。范围：本地 Git 仓库、锁定依赖、实际构建模块、Chrome / Firefox 安装产物。以下是工程审计结果，不能替代 Mozilla 最终审核或对所有互联网代码进行相似性比对。

## 代码与素材来源

| 内容 | 检查结果 | 发布处理 |
|---|---|---|
| `lib/`、`entrypoints/`、本项目脚本及测试 | 项目开发中逐步实现；导入、版权注记、外部链接检索未发现复制其他漫画／网页翻译项目的实现 | 发布为 GPL-3.0-only，保留项目版权与 SPDX 标识 |
| WXT 0.21.4 | 构建产物包含运行时及框架生成的入口代码；npm 声明 MIT，上游发布标签对应 `8fea9b4837282f4ad2a0d085ced6bee1a7de08fb` | 附原 MIT 版权和许可全文；源码包包含对应 TypeScript 源码及实际使用模块 |
| `@wxt-dev/browser` 0.3.4 | 构建产物包含跨浏览器 API 选择器；同一 WXT 仓库，npm 声明 MIT，源码直接为 JavaScript | 附原 MIT 许可及精确 npm 源码快照 |
| Vite、TypeScript、Vitest、Playwright、web-ext 等 | 构建、测试或审查工具；未整体装入扩展。Vite 的旧版 modulepreload 运行时补丁已关闭，支持范围内浏览器原生提供该能力 | 锁文件和依赖清单用于复现；不把开发工具二进制或 node_modules 发给用户 |
| 原创图标、合成漫画测试图、演示页面 | 图标为本项目手工 SVG 路径，没有图标库、商标或字体文件；测试 SVG 及 PNG 来自项目自建图形 | 原始可编辑文件随源码，GPL-3.0-only |
| manga-translator-ui | 仅在研究文档讨论其架构；源码树没有引入该项目模块、模型、Qt/Python 应用或下载的参考文件 | 不作为本扩展依赖或代码来源；不能把“架构参考”视为获得其代码／模型许可 |
| RapidOCR / ONNX 实验 | 仅保留本项目编写的可选基准脚本；Python 环境、权重和用户漫画未进入 Git 发布内容 | 不打包 OCR 依赖和样图；安装包不执行 Python |

实际纳入构建的 npm 运行时共 **2 个包、8 个模块**，均为 MIT。详见 `licenses/runtime-inventory.json`（版本、文件及 SHA-256）和 `THIRD_PARTY_NOTICES.txt`。框架生成的入口也属于 WXT，源码在第三方源代码快照内。

完整锁文件有 **533 条依赖记录**，包含平台可选包及构建／测试传递依赖；并非 533 个运行时库。`licenses/dependency-inventory.json` 记录其声明许可证。开发工具中有 MPL-2.0（Mozilla 审查工具）、Python-2.0（argparse）、双许可证等；这些工具并未分发进安装包，其许可证不会仅因构建／检查本项目就变成本项目整体许可证。不要把此结论扩展为允许将它们直接复制进运行时。`winreg` 的锁文件仅笼统声明 BSD，属于未打包的 web-ext 开发依赖，而不是已核准的运行时组件。

MIT 允许使用、修改与再分发，条件是保留相关版权与许可通知；MIT 与 GPL 兼容。本项目的 GPL 声明不抹去第三方 MIT 许可。参考 [GNU 兼容性说明](https://www.gnu.org/licenses/license-list.html.html#Expat)、[WXT 上游 MIT 许可](https://github.com/wxt-dev/wxt/blob/8fea9b4837282f4ad2a0d085ced6bee1a7de08fb/LICENSE)。

## 已补齐的发布事项

- `LICENSE` 为 GNU 官方 GPL v3 全文，项目选择 **GPL-3.0-only**；新增 `COPYRIGHT.md`、源码 SPDX 标识及设置页许可／无担保说明。
- MIT 许可和项目 GPL 全文随安装包分发，隐私说明可从设置页打开。
- 默认图片模型为 `deepseek/deepseek-v4.1-flash`。2026-09-30 的免费模型目录查询记录声明了图像输入及结构化输出能力；0.6.2 重新查询的目录仍声明视觉及结构化输出，并通过两批真实文本请求；未重跑真实图片推理，这不保证所有路由或内容的可用性及质量。已有用户主动保存的模型不覆盖，新安装／缺省配置使用默认值。
- 新增原创图标，安装包包含 16 / 32 / 48 / 96 / 128px；256 / 512px 和 SVG 位于源码／商店资料，不增加安装包负担。
- Firefox 140+ 使用内置数据传输同意声明，Android 最低版本为 142。0.6.0 已在 Android 14 模拟器 / Firefox 157 完成实际扩展验收，尚未在实体手机验收。移动端改动不新增权限、运行时依赖或数据采集；仍需在 AMO 提交对应更新并核对 Android 兼容性。
- 设置页采用静态 HTML 模板并单独控制 Popup 按钮，消除动态 innerHTML 检查警告；模型输出仍通过 textContent 渲染。
- 禁用隐私窗口运行，避免普通与隐私窗口共享后台原文缓存。
- 远程图片下载限定 HTTPS，拒绝重定向，省去具体页面来源；本机回环 HTTP 仍支持。Pixiv 下载只附固定来源，不携带网站 Cookie 或 API Key。
- 安装包不含 README、交付说明、测试、审计报告、源码快照、OCR、浏览器测试环境或用户漫画。它们仅出现在单独源码／商店资料包中，或留在本地测试临时目录直到清理。

## 检查与边界

0.6.4 的 140 项自动测试通过；新增 Google AI Studio OpenAI 兼容端点解析、推理参数降级缓存、400 无效 Key 识别、`<thought>` 标签剥离、模型下拉兼容、桌面悬浮窗右键“暂时隐藏”及弹窗“显示悬浮窗”测试，并完成 Google AI Studio 实测与桌面 Firefox 人工验证。Android 14 / Firefox 157 的完整验收来自 0.6.0，本次未重跑移动端。Mozilla `web-ext 10.7.0` 检查为 **0 errors / 0 warnings / 0 notices**。依赖未改变，历史 NPM 审计不是实时漏洞保证。

独立源码归档解压到空目录后执行 `npm ci` 和 `npm run build`，Chrome、Firefox 各 **18 个安装文件逐字节一致**。文件 SHA-256、Mozilla 检查结果和依赖审计原始结果保存在 `store/REPRODUCIBILITY.json`、`store/AMO-LINT.json`、`store/NPM-AUDIT.json`；这些报告不进入安装包。

依赖扫描、模型目录查询及本地模拟验收不产生付费推理费用。0.6.2 的两批真实文本检查由 API 报告费用合计 $0.000220584，思考 Token 均为 0；汇总见 `store/LIVE-TEXT-CHECK.json`，不包含凭证或用户素材。正式提交前仍需提供真实发布者信息和可公开下载的该版本源码；如果 AMO 要求真实服务验证，测试凭证应私下提供，不能出现在公开包内。不存在“本地检查通过就保证商店批准”的承诺。

AMO 的源码附件仅供审核员访问；GPL 对用户的源码提供义务需要另行履行。建议把本次源码 ZIP 与安装 ZIP 作为公开 Release 附件，并在商店描述链接到**这一版本的源码 ZIP**。参见 [Mozilla 源码提交要求](https://extensionworkshop.com/documentation/publish/source-code-submission/)、[数据同意机制](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/)、[附加组件政策](https://extensionworkshop.com/documentation/publish/add-on-policies/)。

## 与之前方案的差异

0.6.0 按用户要求取消桌面／移动端、展开／收起状态下的自动避让与输入时自动收起，新增图片工具栏手动拖动、75%–150% 悬浮工具缩放和三种翻译模式的自定义提示词。提示词是用户配置的数据，不是可执行代码；只发给用户设置的翻译服务。JSON 格式、坐标校验、关闭思考、1500 输出 Token 上限和并发限制保留。没有新增权限或依赖。已移除原自动避让算法和对应旧行为测试，新增配置与请求测试及浏览器交互回归。测试环境、SDK 和用户素材均不进入发布包。

0.6.1 新增按需选中文本右键翻译，并调整设置弹窗初始尺寸、滚动与初始化容错。选区结果以纯文本渲染，最大 6000 字符，复用既有 API、并发与 Token 限制；没有新增权限、依赖或遥测。

0.6.2 新增 X 帖文正文识别、动态重绘处理和图片“清空译文”。针对中文目标下完整照抄较长日文／韩文正文的响应，保守提示失败并支持手动重试，不自动增加请求。清空删除当前图片结果与对应页面缓存，并忽略该图旧请求的迟到结果；不会删除服务端记录。原自定义提示词、模型默认值、Token 与并发限制不变，没有新增权限或依赖。

0.6.3 按用户要求将固定 1500 输出 Token 上限改为用户可配置的 128–65536，默认和旧配置仍为 1500。所有翻译模式共用，关闭思考、并发和文本分批限制保留；不自动提高预算或重发截断请求。本次未产生付费推理，无新增依赖或权限。

0.6.4 修复 Google AI Studio（OpenAI 兼容接口）因收到 OpenRouter 专有 `reasoning` 字段而持续返回 HTTP 400 的问题：仅对 OpenRouter 发送 `reasoning: { enabled: false }` 与 `provider`，对 Google AI Studio 及遇 400 的通用接口按 `(baseUrl, model)` 缓存自动适配 `reasoning_effort: "none"` 或省略参数，并兼容未带 `/openai` 后缀地址、400 无效 Key 映射、`<thought>` 标签剥离及模型下拉列表显示；同时为电脑端悬浮窗增加右键“暂时隐藏”与弹窗“显示悬浮窗”恢复入口。无新增权限或依赖。
