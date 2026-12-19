# JPTI 地雷系检测

21 道题，测出你是 16 种雷里的哪一种。纯静态站，原生 HTML、CSS、JS 加 ES Modules，零运行时依赖。

在线试玩：<https://jpti.cyber-ukiyoe.com>

## 本地运行

```bash
npm start          # 本地预览，端口 8000 到 9000 随机取，只绑 127.0.0.1
npm test           # 单元测试，Node 内置 node:test
npm run check      # 无头浏览器走查，11 项断言
```

`npm run check` 需要全局或本地装好的 puppeteer 和一个 Chrome。

## 目录

| 路径 | 内容 |
|---|---|
| `index.html` | 页面骨架、内联 SVG 雪碧图、meta |
| `playground.html` | 组件与贴纸演示页 |
| `css/jpti.css` | 全部样式与响应式 |
| `js/main.js` | 入口：视图切换、分享参数路由、会话存储 |
| `js/engine.js` | 计分、隐藏型覆盖、分享链接编解码 |
| `js/quiz.js` | 答题区 |
| `js/result.js` | 结果页与分享视图 |
| `js/share.js` | 雷型卡与复制链接 |
| `js/stickers.js` | 18 张贴纸的 SVG 生成 |
| `js/data/` | 题库与 18 个雷型的文案 |
| `assets/fonts/` | 标题字体子集与 OFL 许可 |
| `tests/` | 单元测试 |
| `test/` | 本地服务与无头浏览器走查 |
| `tools/` | 字体子集、封面图、发布目录拼装 |

## 改了文案或贴纸之后

```bash
node tools/subset-font.mjs   # 标题文案变了要重跑，否则子集缺字
node tools/make-og.mjs       # 封面图变了要重跑
```

字体子集工具需要 python3、fonttools 和 brotli，只在重新生成时用到。

## 发布

发版走 GitHub Release，触发 `.github/workflows/release.yml`：跑单元测试，用 `node tools/build-dist.mjs` 拼装 `dist/`，再用 wrangler-action 部署到 Cloudflare Workers Static Assets。

仓库需要两个 Secrets：

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

可选：配置仓库变量 `JPTI_SITE_URL`（例如 `https://jpti.example.com`），拼装时会把 og:image 与 og:url 改写成该域名的绝对地址，社交平台分享时才能抓到封面图。不配置则保持相对路径。本机部署同理：

```bash
JPTI_SITE_URL=https://jpti.example.com node tools/build-dist.mjs && wrangler deploy
```

回退：重新发布上一个 tag，约 2 分钟。

## 许可

代码 MIT，见 `LICENSE`。

标题字体是站酷庆科黄油体的子集，SIL Open Font License 1.1，见 `assets/fonts/OFL.txt`。
