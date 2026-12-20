# JPTI 地雷系检测 产品需求文档

> 版本：v1.1.0 草案，随施工同步更新
> 最后更新：2026-12-20 10:46

## 一、背景与目标

做一个纯静态的测试站。用户答 21 道题，得到 16 种雷型之一，另有 2 种隐藏型，测完生成一张可保存的雷型卡和一条可分享的链接。

产品定位（用户 2026-12-20 确定）：让大众看见地雷系这个亚文化群体的真实处境与行为，起警示作用。文案里的行为要真实，代价要可见，不做美化，也不把圈内用语换成外人看不懂的比喻。唯一的边界是不写方法细节，不出现具体药名、剂量和自伤方式。

- 命名：JPTI，全称 Jirai Personality Type Indicator，中文叫地雷系人格类型指标。
- 首屏主文案：21 道题，测出你是 16 种雷里的哪一种。
- 页面只讲玩法，不放任何声明、用时、注册说明（用户 2026-12-20 指示，含 meta）。
- 界面文案和 meta 不出现 MBTI、SBTI 字样。

## 二、目标用户与场景

- 用户：刷到朋友分享链接的普通人，手机打开居多；以及对这个圈子好奇、想被看见的圈内人。
- 场景：朋友发来一条链接说我是 SODA，你呢。用户点开看完，点我也要测，答完 21 题，保存雷型卡发出去。
- 入口叙事是具体的做什么加得什么，不讲世界观。

## 三、产品定义

### 3.1 四个维度

每维 5 题，多数决出结果。5 题不会平局。每题 3 到 4 个选项，全部属于该维的两极，每个极两种表述，用户选中的选项给所在极投一票。

| 维度 | 两极 | 测什么 |
|---|---|---|
| 埋法 | 明雷 / 暗雷 | 你的雷，别人看不看得见 |
| 引信 | 炸雷 / 闷雷 | 踩到以后响不响 |
| 磁性 | 黏雷 / 逃雷 | 安全感靠贴着人，还是靠距离 |
| 涂装 | 糖雷 / 丧雷 | 外壳是甜的，还是丧的 |

### 3.2 雷点扫描

第 21 题是雷点扫描，12 个雷点多选，另有一个互斥选项以上都不雷。

- 地雷浓度 = 命中数 / 12。
- 隐藏型两种，都会覆盖四维结果：命中 0 个是排雷兵 EOD，命中 12 个是雷区本身 FIELD。
- 拆除难度：每个雷型固定 1 到 5 级，手工标定。

### 3.3 文案基调

冷面陈述，短句，句号收尾，带具体数字。不卖萌，不用感叹号。正文不用破折号、引号、括号。

警示定位的三条执行标准（用户 2026-12-20 确定）：

1. 圈内真实术语直接入文，怎么叫就怎么写，白名单由内容测试管住。
2. 行为和代价同时出现，成本可见就是警示本身，不用旁白说教。
3. 只留一条边界：不写方法细节，不出现具体药名、剂量、自伤方式。

### 3.4 16 种雷型与 2 种隐藏型

代号统一 2 到 5 个大写字母（用户 2026-12-20 指示）。代号进分享链接，2026-12-20 从 CHERRY 改 BOOM、RUMBLE 改 GRRR，旧分享链接失效，打开回首页。

| 代号 | 雷型 | 埋法 | 引信 | 磁性 | 涂装 |
|---|---|---|---|---|---|
| POP | 气球 | 明 | 炸 | 黏 | 糖 |
| SNAP | 摔炮 | 明 | 炸 | 逃 | 糖 |
| SODA | 可乐 | 暗 | 炸 | 黏 | 糖 |
| BOOM | 樱桃炸弹 | 暗 | 炸 | 逃 | 糖 |
| SPARK | 仙女棒 | 明 | 闷 | 黏 | 糖 |
| SMOKE | 烟雾弹 | 明 | 闷 | 逃 | 糖 |
| FIZZ | 跳跳糖 | 暗 | 闷 | 黏 | 糖 |
| BOIL | 高压锅 | 暗 | 闷 | 逃 | 糖 |
| FRAG | 手雷 | 明 | 炸 | 黏 | 丧 |
| TICK | 定时炸弹 | 明 | 炸 | 逃 | 丧 |
| JUMP | 跳雷 | 暗 | 炸 | 黏 | 丧 |
| MINE | 水雷 | 暗 | 炸 | 逃 | 丧 |
| FLARE | 信号弹 | 明 | 闷 | 黏 | 丧 |
| GRRR | 闷雷 | 明 | 闷 | 逃 | 丧 |
| RAIN | 晴天娃娃 | 暗 | 闷 | 黏 | 丧 |
| DUD | 哑雷 | 暗 | 闷 | 逃 | 丧 |
| EOD 隐藏 | 排雷兵 | 覆盖 | 覆盖 | 覆盖 | 覆盖 |
| FIELD 隐藏 | 雷区本身 | 覆盖 | 覆盖 | 覆盖 | 覆盖 |

每个雷型的结果页包含：代号、名称、贴纸、一句话、三段解析、排雷指南 3 条、高频语录 3 句、合拍 2 个与相克 1 个、拆除难度。全文案在 `js/data/types.js`。

## 四、核心流程

```mermaid
flowchart TD
  A[打开首页] --> B[点开始排雷]
  B --> C{当前题}
  C -->|二选一：选中| D[短暂停顿自动进入下一题]
  C -->|上一题| E[返回上一题查看或修改]
  E --> C
  D --> C
  C -->|第 21 题：雷点扫描| F[勾选雷点]
  F --> G[点生成雷型卡]
  G -->|有空题| H[跳回第一道空题]
  H --> C
  G -->|全部答完| I[计分]
  I --> J[结果区]
  J --> K[保存雷型卡]
  J --> L[复制链接]
  J --> M[再测一次]
  L --> N[对方打开分享视图]
  N --> A
```

## 五、计分规则

```mermaid
flowchart TD
  A[20 道二选一答案] --> B[每维 5 题多数决]
  B --> C[四维各取一极，查表得基础雷型]
  D[雷点扫描命中数 d] --> E{d 等于几}
  E -->|0| F[排雷兵 EOD 覆盖]
  E -->|12| G[雷区本身 FIELD 覆盖]
  E -->|1 到 11| H[沿用基础雷型]
  C --> I[最终雷型]
  F --> I
  G --> I
  H --> I
```

- 计分键挂在选项上，不挂在位置上。选项乱序不影响结果。
- 选了以上都不雷，命中数按 0 算。
- 引擎在答案不完整时抛错，不做半程计分。界面先用 `firstUnanswered` 定位空题。

## 六、数据模型

```mermaid
classDiagram
  class Dimension {
    string key
    string name
    Pole[] poles
  }
  class Question {
    string id
    string dim
    string prompt
    Option[] options
  }
  class Option {
    string pole
    string text
  }
  class Landmine {
    string id
    string text
  }
  class Type {
    string code
    string name
    string sticker
    string[] poles
    string line
    string surface
    string inside
    string intimate
    string[] guide
    string[] quotes
    string[] match
    string clash
    number level
  }
  class Result {
    string type
    string base
    string hidden
    Dims dims
    string[] hits
    number hitCount
    number density
  }
  Dimension "1" --> "2" Pole
  Question "5" --> "1" Dimension
  Question "1" --> "2" Option
  Result --> Type
```

答案对象的形状：`{ q01: 'ming', q02: 'an', ..., scan: ['l01', 'l05'] }`。scan 里可以出现 `none`，出现时命中数按 0 算。

## 七、页面与交互

单页，三个视图加一个分享视图。

1. 首屏：品牌、贴纸墙主视觉、主文案、开始排雷按钮。
2. 答题区：渐进式披露，一次只显示一题。顶部吸顶扫雷进度格共 21 格，答一题翻开一格，旁边显示已答数量。每张题卡上方标注所在段与题号。二选一选中后短暂停顿自动进入下一题。已答的题随时可通过上一题返回查看或修改：改选后同样自动前进，不改可点下一题跳过。雷点扫描是最后一屏，多选，点生成雷型卡出结果。生成时若有空题，跳回第一道空题。
3. 结果区：雷型卡、三段解析、四维倾向条、雷区分布图、排雷指南、高频语录、合拍与相克、全部雷型一览。操作有保存雷型卡、复制链接、再测一次。
4. 分享视图：`?t=SODA&d=7&x=1a3` 直接打开对方的结果，带我也要测按钮。参数不合法时回退到首页并提示。

分享链接只带雷型代号和命中数，所以分享视图不画雷区分布图，分布图只在本人结果里出现。

## 八、视觉规范

- 粉色雷区，浅色底。藕粉 #F3A7C3、近黑 #1B1420、米白 #FFF7FA、警示黄 #FFD23F。
- 粉白格纹背景用 CSS 渐变画。黑黄警示带只做分区线。卡片是贴纸风：粗黑描边、白边、硬投影。
- 色块左侧不加彩色竖线。
- 标题和代号用站酷庆科黄油体的子集，自托管，只打包用到的字。
- 正文用 PingFang 与思源黑体系统栈，不小于 14.5px，行高不小于 1.75。
- 关键数字用大号等宽数字。
- 图标用 Tabler 线性图标，内联 SVG 雪碧图加 use 引用，本地文件，不走 CDN。全站零 emoji。
- 雷型贴纸 18 张，手绘 SVG，全部由几何形拼成，不带人脸。同一个生成函数同时供页面和分享卡使用。

## 九、动效

只留三处能帮助理解的：选项选中反馈、进度格翻开、下一题切入。不做数字滚动、撒花、踩雷抖动。`playground.html` 汇总所有组件和动效的演示，只增不删。

## 十、分享卡

- Canvas 2D 画 1080 乘 1440 的 PNG。贴纸由 SVG 转图片后合成。
- 弹层里展示，手机上长按保存。
- 复制链接走 Clipboard API，失败时降级到 execCommand 并给出提示。

## 十一、状态

- 答案和乱序后的题目顺序存 sessionStorage。storage 不可用时退到内存态并提示用户刷新会丢答案。
- 题目顺序和选项顺序每次进入时乱序。
- 雷点扫描的 12 项同样乱序，以上都不雷固定在最后，它排中间会让人误选。
- 当前题号也存进 sessionStorage。刷新后按同一套乱序恢复，落在退出时的那一题。
- 21 题全部答完时刷新回到首页，开始按钮变成查看雷型卡。
- 存进去的进度先与当前题库逐字核对，对不上就整份丢弃，重新出一套乱序题目。

## 十二、技术方案与文件清单

沿用 achu-simulator 的无构建静态路线：原生 HTML、CSS、JS 加 ES Modules。零运行时依赖，零开发依赖。单元测试用 Node 内置的 node:test，无头浏览器用全局装好的 puppeteer。

| 文件 | 内容 |
|---|---|
| `package.json` | type: module 与 test、check 脚本 |
| `index.html` | 页面骨架、meta、内联 SVG 雪碧图 |
| `playground.html` | 组件与动效演示页 |
| `css/jpti.css` | 全部样式与响应式 |
| `js/main.js` | 视图切换、分享参数路由、会话存储 |
| `js/engine.js` | 计分、隐藏型覆盖、链接编解码、乱序 |
| `js/quiz.js` | 答题区渲染、进度格、校验滚动 |
| `js/result.js` | 结果区渲染 |
| `js/share.js` | Canvas 雷型卡、复制链接 |
| `js/stickers.js` | 18 张贴纸的 SVG 生成 |
| `js/data/questions.js` | 20 道二选一与 12 个雷点 |
| `js/data/types.js` | 16 加 2 型的全部文案 |
| `assets/fonts/` | 字体子集与许可文件 |
| `tests/*.test.mjs` | 引擎测试、内容校验 |
| `test/serve.mjs` | 只绑 127.0.0.1 的静态服务，端口从 8000 到 9000 随机取，只供测试 |
| `test/render-check.mjs` | 无头浏览器走查与宽窄截图 |
| `tools/subset-font.mjs`、`tools/make-og.mjs`、`tools/build-dist.mjs` | 字体子集生成、分享封面图生成、发布目录拼装 |
| `wrangler.jsonc`、`.github/workflows/release.yml` | Cloudflare Workers Static Assets 发布 |

## 十三、施工顺序

每步不超过 3 个文件，步内做完整，不留临时方案。每步结束跑 npm test，页面出来之后把宽屏和窄屏截图存进 docs/screenshots/，声明影响范围，然后提交。

1. `package.json`、`.gitignore`、`LICENSE`，git 初始化并建 GitHub 仓库 jpti 推送。
2. `PRD.md`、`docs/FEATURES.md`、`docs/CHANGELOG.md`。
3. `js/engine.js`、`js/data/questions.js`、`tests/engine.test.mjs`。
4. `js/data/types.js`、`tests/content.test.mjs`。停下来，文案发用户过目。
5. `js/stickers.js`、`index.html`、`playground.html`。停下来，贴纸风格截图发用户过目。
6. `css/jpti.css`、`js/quiz.js`、`js/main.js`。
7. `js/result.js`、`js/share.js`。
8. `tools/subset-font.mjs`、`assets/fonts/`、`tools/make-og.mjs`。
9. `test/serve.mjs`、`test/render-check.mjs`、`docs/screenshots/`。
10. `wrangler.jsonc`、`.github/workflows/release.yml`、`README.md`。
11. `docs/RELEASE_NOTES.md`、`docs/METHODOLOGY.md`。发版前 diff 审查，打 tag v1.0.0，推送触发部署。

## 十四、测试与验收

| 风险 | 测试 |
|---|---|
| 隐藏型覆盖出错，或链接参数自相矛盾 | engine.test：0 个和 12 个雷点正确覆盖；`?t=SODA&d=0` 这类矛盾链接回退到首页 |
| 乱序后计分键错位 | engine.test：同一组语义答案在 200 次随机乱序下结果相同 |
| 题库和文案违规 | content.test：每维恰好 5 题，16 个组合各出现一次，合拍与相克引用的类型存在，机检禁用标点和句式，零 emoji |
| 字体子集缺字 | content.test：所有标题字符串的字符都在子集字符表内 |
| 刷新丢答案，或 storage 不可用 | render-check：答 5 题刷新后保留；storage 抛错时仍能答完 |
| 小屏溢出 | render-check：375、390、768、1280 四个视口断言无横向滚动 |
| 分享卡文字溢出，或贴纸不显示 | render-check：18 型各生成一张卡片并截图，逐张看 |
| 无头浏览器测到旧脚本 | render-check 关缓存，资源带版本号 |

需要手机实测的一项：微信里长按保存雷型卡。这个无法自动化。

## 十五、部署

- 沿用 shuangchan-live2d 的做法：发 Release 触发 GitHub Action，用 wrangler-action 发布到 Cloudflare Workers Static Assets，静态目录为 dist/。
- 发布目录由 tools/build-dist.mjs 拼装：index.html、_headers 加 css、js、assets 三个目录，测试、工具和文档不进 dist/。清单里列的路径缺一个就报错退出。
- 首次发布按用户指示用本机 wrangler 完成。正式域名 jpti.cyber-ukiyoe.com 已按用户指示挂上，wrangler.jsonc 里声明 custom domain，部署时自动建 DNS；workers.dev 地址保留并存。og 地址部署时用 JPTI_SITE_URL 注入，当前指向正式域名。
- CI 部署待仓库配置 Secrets；配置后建议同时配仓库变量 JPTI_SITE_URL=https://jpti.cyber-ukiyoe.com。
- 回退方案：重新发布上一个 tag，约 2 分钟。

## 十六、待确认事项

1. 仓库名 jpti，默认公开，MIT 许可。方案已批准，按此执行。
2. 子域名 jpti.cyber-ukiyoe.com。已确认并上线（2026-12-20），og 指向该域名，workers.dev 地址保留并存。
3. 仓库 Secrets 里要有 CLOUDFLARE_API_TOKEN 和 CLOUDFLARE_ACCOUNT_ID。步骤 10 之前由用户配置。
4. 生图渠道这版用不上。图标、贴纸、纹理、分享卡全是代码画。
