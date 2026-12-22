# 造景 · 商品图 Agent

上传一张商品照片，选择场景、比例和数量，生成一组展示图。可对照查看纯商品图和人物使用场景，放大细节，下载原图。

[在线对比实测成片](https://zj57.github.io/zaojing-product-agent/)　·　[本地启动](#本地启动)　·　[密钥保护](#密钥保护)　·　[实际生成记录](#实际生成记录)　·　[个人主页](https://zj57.github.io/)

## 在线查看

打开[在线样例](https://zj57.github.io/zaojing-product-agent/)，切换「静物棚拍」和「户外使用」。点「对比」后拖动分隔线，或用左右键调整。下载按钮保存当前场景的完整 PNG。样例使用 [outputs 目录](outputs/) 中两张实测图片，宽幅原图居中显示。

在线页面只展示已有素材。要处理自己的商品图，请运行本机工作台，点击生成时才会将压缩后的图片提交给你配置的 Dify 服务。生成可能产生费用。

## 本地启动

需要 Node.js 22 或更新版本，以及可用的 Dify Chatflow 和 API Key。无需安装 npm 依赖。在仓库根目录运行以下命令。

```sh
node scripts/configure.mjs
node server.mjs
```

已启动但尚未配置时，可以在项目目录另开终端运行 `node scripts/configure.mjs`，再回页面点击「重新检测」。这个检查只确认本机能读取配置。

配置完成后也可双击 `启动造景.command`。保持终端窗口打开，访问 <http://127.0.0.1:3000>。

默认监听本机 `127.0.0.1:3000`，仅用于本地验收。终端按 Ctrl+C 停止。端口已占用时先检查是否已有本项目在运行，或用 `PORT=3001 node server.mjs` 选择新端口。

## 已实现

- 上传、拖入、粘贴一张图片，可选填画面要求。
- 比例：1:1、3:4、4:3、2:3、3:2、16:9、9:16。
- 场景：两种都要、纯商品展示场景、人机交互场景。
- 数量 1–4 张，默认 2 张；前后端都校验。
- JPG、PNG、WebP、AVIF、HEIC/HEIF 在浏览器中解码、转成 JPEG、压缩到不超过 3,000,000 字节，再发往本地服务端；长边最多 2560 像素，原文件最多 50 MB。
- HEIC 解码组件随项目存放，仅在需要时加载，无需将原图发给第三方转换服务。
- 真实 Dify SSE 工作流节点驱动生成步骤，显示耗时，不伪造完成百分比；支持停止、失败提示、恢复参数重试。
- 放大图片后用左右键浏览同一任务的成片，按 Esc 关闭，下载按钮跟随当前图。
- 打开「生成记录」后按画面描述、场景、比例或状态筛选。重新打开页面会取回当前浏览器最近 30 条任务。
- 「新建对话」会移除这次选择的商品图和输入，恢复默认参数，保留历史任务。
- 提交期间锁定输入，同一浏览器会话同时只允许一个任务生成。
- 服务端保存任务与图片；同一浏览器刷新页面或短暂断网后可以恢复查看，不会自动再发起收费生成。
- 每次生成创建独立的 Dify 会话，保证新选择的比例、场景、数量生效。页面中的历史任务保留在 Chat 流中。

## 密钥保护

Dify API Key 只由服务端使用，浏览器调用同源 `/api/*`。网页源码、浏览器请求头和前端存储没有 Dify 密钥。

本地配置采用 AES-256-GCM 加密，密文存放于 `.local/credential.enc`，本机解密主密钥存放于 `.local/master.key`；目录权限 700，文件权限 600，整个 `.local/` 已被 Git 忽略，也不在 HTTP 静态文件白名单里。主密钥和密文都属于服务端本地配置，不应打包发布。

这层加密用于避免磁盘文件中的明文密钥。它不能抵御已经能读取整台服务器文件的攻击者。保护浏览器不接触 API Key 的关键是服务端代理，而不是在前端加密后再把解密能力一同交给浏览器。

配置或更换密钥：

```sh
node scripts/configure.mjs
```

按提示粘贴 API Key 后回车，输入不回显。也支持服务端 `DIFY_API_KEY` 环境变量；若要将主密钥独立托管，可在首次配置与运行时一致注入 `DIFY_KEY_ENCRYPTION_KEY`（32 字节主密钥的 Base64 编码）。不要把这些变量配置为任何前端公开变量。

当前版本为本机工具，没有提供公网登录和配额体系；上线时还需配置 HTTPS、身份认证、用量限制、独立密钥托管与持久化存储。

## Dify Chatflow 接入

基础地址：`https://api.dify.ai/v1`。已通过 `/info` 确认你的应用是 `advanced-chat`，名称为“商品场景图生成器”。

1. 服务端 `POST /files/upload` 上传处理后的 JPEG，并设置本地会话专属 `user`。
2. 服务端 `POST /chat-messages`，使用 `response_mode: streaming`。
3. `inputs` 对应你应用发布后的真实变量：`product_image`（`local_file` 文件对象）、`ratio`、`scene`、`count`。上传和发消息使用同一个 `user`。
4. 解析 `node_started`、`node_finished`、`message_file`、`message_end`、`workflow_finished` 和流内错误。兼容工具文件输出、Markdown 图片以及最终工作流输出。
5. 生成图片由服务端保存到本地，页面不依赖 Dify 临时图片 URL 长期有效。回复中的内部模型分析不会发给前端。

官方文档：

- [Chatflow API](https://docs.dify.ai/en/api-reference/guides/chatflow)
- [发送聊天消息](https://docs.dify.ai/en/api-reference/chat-messages/send-chat-message)
- [上传文件](https://docs.dify.ai/en/api-reference/files/upload-file)
- [读取应用参数](https://docs.dify.ai/en/api-reference/applications/get-app-parameters)
- [SSE 流式响应](https://docs.dify.ai/en/api-reference/guides/streaming)

## 实际生成记录

2026-12-02（北京时间），通过页面使用目录中的 `product-image-variations-usecase-gallery.avif` 发起真实生成。

- 浏览器将 AVIF 转为约 28 KB JPEG。
- 设置：1:1、两种都要、2 张。
- 首次完整生成约 41 秒，两张 PNG 均为 1024×1024。
- 已确认一张为手部使用场景、一张为纯商品展示。
- 任务 ID：`4dd7d2a2-9606-4456-a249-fb1d34f0ee37`。
- 原图另存于 `outputs/实测-人物使用场景.png`、`outputs/实测-纯商品展示.png`。
- 浏览器刷新后恢复了图片墙；“下载原图”已实际保存 PNG。
- HEIC 手动验收：用商品照转换出的 HEIC，浏览器自动处理为约 30 KB JPEG。
- HEIC 路径也完成了一次真实生成：52 秒返回 2 张图片，任务 ID 为 `1895ba17-59b4-4845-92d6-8f97e3003526`。
- 大文件手动验收：3600×2700、29.17 MB PNG 压缩为 2.69 MB JPEG；仅检查浏览器处理，没有用该验收图发起生成。

## 项目结构

| 位置 | 用途 |
| --- | --- |
| [index.html](index.html)、[gallery.js](gallery.js)、[gallery.css](gallery.css) | GitHub Pages 静态样例 |
| [public/](public/) | 本机工作台的页面、浏览器压缩和交互 |
| [server.mjs](server.mjs) | 任务、Dify 调用、进度和下载 |
| [scripts/](scripts/) | 本机配置脚本 |

## 手动验收

1. 启动后打开页面。点击“用这张商品图试试”，或上传自己的手机照片。图片下方应该显示处理前后大小，处理后不超过 3 MB。
2. 选择比例、场景和数量，点“生成”。等待时能看到当前步骤和已用时间；不要重复提交。
3. 结果应形成图片墙，每张点击可放大，“下载原图”应得到独立图片文件。若 Dify 实际返回数量不足，会明确显示不足数量。
4. 刷新页面，生成结果仍在；生成中的任务会重新连接进度。新浏览器或清除 Cookie 后，不会显示原浏览器的私有任务。
5. 开发者工具 Network 应只看到本站 `/api/*` 请求，没有浏览器直连 Dify 的 Bearer 密钥；访问 `/.local/credential.enc`、`/.local/master.key`、`/server.mjs` 都应返回 404。

HEIC 组件使用 [heic-to 1.6.7](https://github.com/hoppergee/heic-to)，本地文件及许可证位于 `public/vendor/`（LGPL-3.0）。
