<p align="center"><a href="https://zj57.github.io/zaojing-product-agent/"><img src="docs/mark.svg" width="72" height="72" alt="造景"></a></p>

<h1 align="center">造景 · 商品图工作台</h1>

<p align="center">工作台原作者　<a href="https://github.com/zj57"><strong>@zj57</strong></a></p>
<p align="center">一台便携咖啡机，两种拍摄场景。拖动分隔线，检查商品细节。</p>
<p align="center">
  <strong><a href="https://zj57.github.io/zaojing-product-agent/">在线体验 ↗</a></strong>
  &nbsp;·&nbsp; <a href="server.mjs">服务源码</a>
  &nbsp;·&nbsp; <a href="#本地启动">本地启动</a>
</p>

[![造景在线对比页，分隔线左边是咖啡机商品原图，右边是静物棚拍效果，左侧可以切换场景。](docs/overview.jpg)](https://zj57.github.io/zaojing-product-agent/)

## 在线查看

打开[在线对比页](https://zj57.github.io/zaojing-product-agent/)，选「静物棚拍」或「户外使用」。点击「对比」后拖动分隔线，也可以用左右方向键微调。留意机身顶部的按键、金属接缝和手握位置。

| 静物棚拍 | 户外使用 |
| :---: | :---: |
| ![深色石板上的咖啡机，侧光照亮金属机身](docs/studio.jpg) | ![露营桌旁，手握便携咖啡机的使用场景](docs/outdoor.jpg) |
| [查看棚拍原图](outputs/实测-纯商品展示.png) | [查看户外原图](outputs/实测-人物使用场景.png) |

「下载成片」会保存当前选中的完整 PNG。在线版展示已有样例。要上传自己的商品图，请[启动本机工作台](#本地启动)。点击生成时，工作台会把处理后的图片提交给配置的 Dify 服务，可能产生费用。

## 本机工作台能做什么

![本机工作台已载入咖啡机样例，可选择比例、场景和张数。未配置密钥时生成按钮不可用。](docs/composer.png)

- **准备照片。** 上传、拖入或粘贴一张商品图，按需填写画面要求。浏览器先转换图片格式，显示处理前后的大小。
- **选择场景。** 可选纯商品展示、人机交互或两种都要。支持 7 种比例，每次生成 1 至 4 张，默认 2 张。
- **查看进度。** 工作台根据 Dify 返回的节点事件显示当前步骤和耗时。可以停止任务，失败后可恢复参数重试。
- **选片与回看。** 点击放大，按左右键切换，Esc 关闭。可按描述、场景、比例或状态筛选当前浏览器最近 30 条任务。

## 本地启动

需要 Node.js 22 或更高版本、可用的 Dify Chatflow 和对应的 API Key。项目不需要安装 npm 依赖。

```sh
git clone https://github.com/zj57/zaojing-product-agent.git
cd zaojing-product-agent
node scripts/configure.mjs
node server.mjs
```

按提示在终端输入密钥，输入内容不会回显。保持终端开启，访问 <http://127.0.0.1:3000>。也可以先执行 `node server.mjs` 试用样例和图片转换，配置好密钥后再点「重新检测」。该按钮只检查本机能否读取配置。

已有配置时，macOS 用户也可双击 `启动造景.command`。按 Ctrl+C 停止服务。端口被占用时，可改用 `PORT=3001 node server.mjs`，再访问 <http://127.0.0.1:3001>。

## 实际生成记录

[仓库记录](outputs/生成记录.json)中的咖啡机样例于 2026 年 12 月 2 日生成。使用[同一张 AVIF](product-image-variations-usecase-gallery.avif)，选择 1∶1、两种场景、共 2 张，约 41 秒返回两张 1024 × 1024 的 PNG。耗时仅代表这一次任务。

<details>
<summary>输入格式、历史实测与任务恢复</summary>

- 支持 JPG、PNG、WebP、AVIF 和 HEIC/HEIF。原文件最多 50 MB，浏览器转为 JPEG，长边最多 2560 像素，处理后不超过 3,000,000 字节。比例包括 1∶1、3∶4、4∶3、2∶3、3∶2、16∶9 和 9∶16。
- 首次样例的 AVIF 转换后约 28 KB。此前的 [HEIC 验收记录](https://github.com/zj57/zaojing-product-agent/blob/5369a456f447a15002b5d101a40744ff8d0b4531/README.md#实际生成记录)中，图片转为约 30 KB 的 JPEG，约 52 秒返回两张图。另一张 3600 × 2700 的 PNG 从 29.17 MB 压缩为 2.69 MB，只测试了本地处理。
- 生成期间锁定输入，同一个浏览器会话只允许一项任务运行。每次生成单独创建 Dify 会话。「新建对话」重置输入和参数，保留历史记录。
- 本机服务保存任务和图片。原浏览器刷新或短暂断网后可以恢复任务进度，页面不会自动再次提交生成。

</details>

## 密钥保护

Dify 密钥由本机服务读取，浏览器通过同源 `/api/*` 请求工作台。请把 `.local/` 目录留在本机，避免提交密钥、图片和任务记录。

<details>
<summary>配置文件、环境变量与部署范围</summary>

[配置脚本](scripts/configure.mjs)使用 AES-256-GCM 将密钥写入 `.local/credential.enc`，默认主密钥保存在 `.local/master.key`。目录权限为 700，文件权限为 600。两者都位于 Git 忽略目录内，且不在本机 HTTP 静态文件白名单里。能同时读取这两个文件的人仍可解密配置。

更换密钥时再次运行 `node scripts/configure.mjs`。服务端也可以读取 `DIFY_API_KEY`。要独立托管主密钥，请在首次配置和后续运行时提供同一个 `DIFY_KEY_ENCRYPTION_KEY`，值为 32 字节主密钥的 Base64 编码。这两个变量只用于服务端。

工作台默认监听本机回环地址。公网部署还需自行配置 HTTPS、身份认证、用量限制、密钥托管和持久化存储。

</details>

<details>
<summary>Dify Chatflow 接入与项目结构</summary>

### Dify Chatflow 接入

[服务端](server.mjs) 对接 `https://api.dify.ai/v1` 的 Chatflow。样例使用 `advanced-chat` 类型的应用。

1. `POST /files/upload` 上传处理后的 JPEG，使用本地会话专属的 `user`。
2. 使用同一个 `user` 调用 `POST /chat-messages`，选择流式响应。工作流输入包括 `product_image`（本地文件对象）、`ratio`、`scene` 和 `count`。
3. 处理节点开始、结束、图片、消息结束、工作流完成和错误事件。从工具输出、Markdown 或最终结果中提取图片并保存在本机。

- [Chatflow API](https://docs.dify.ai/en/api-reference/guides/chatflow)
- [发送聊天消息](https://docs.dify.ai/en/api-reference/chat-messages/send-chat-message)
- [上传文件](https://docs.dify.ai/en/api-reference/files/upload-file)
- [读取应用参数](https://docs.dify.ai/en/api-reference/applications/get-app-parameters)
- [SSE 流式响应](https://docs.dify.ai/en/api-reference/guides/streaming)

### 项目结构

| 位置 | 用途 |
| --- | --- |
| [index.html](index.html)、[gallery.js](gallery.js)、[gallery.css](gallery.css) | GitHub Pages 静态样例 |
| [public/](public/) | 本机工作台的页面、浏览器压缩和交互 |
| [server.mjs](server.mjs) | 任务、Dify 调用、进度和下载 |
| [scripts/](scripts/) | 本机配置脚本 |

</details>

<details>
<summary>手动验收步骤</summary>

1. 启动工作台，选择「用这张商品图试试」，确认界面显示转换前后的体积，处理后小于等于 3 MB。
2. 确认服务和费用后再提交生成。检查进度、张数、放大预览、切换和原图下载。若实际张数不足，页面会显示提示。
3. 刷新原浏览器检查任务是否恢复。新浏览器会话不应显示原浏览器的私有记录。
4. 检查浏览器请求，确认页面只通过本机服务访问工作流，前端没有携带 Dify 密钥。

</details>

HEIC 解码使用随项目提供的 [heic-to 1.6.7](https://github.com/hoppergee/heic-to)，按需在浏览器中加载。[查看组件许可 LGPL-3.0](public/vendor/heic-to.LICENSE)

---

[在线体验 ↗](https://zj57.github.io/zaojing-product-agent/)　·　[更多作品](https://zj57.github.io/#work)　·　[ZJ57](https://github.com/zj57)
