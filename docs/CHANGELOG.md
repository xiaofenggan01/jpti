# 变更记录

时间倒序。每次改动完成后立即更新，不积压补写。

## 2026-12-20 10:46

### [FEAT] 警示定位落稿：文案与选项全量重写，代号改短，删光声明

| 字段 | 内容 |
|---|---|
| **问题/需求** | 用户三轮指示：产品定位是让人看见地雷系群体的真实处境，起警示作用，不美化不遮掩；选项要参考同类测试写成真实可信的日常行为；代号统一 2 到 5 个字母；删掉页脚关于声明和约 3 分钟不用注册的副文案 |
| **根因/方案** | types.js 18 型全量重写：圈内术语直接入文（OD、裏垢、Strong Zero、夜行性等），行为和代价同现，边界是不写方法细节。questions.js 80 条选项换成第一人称真实日常行为。乌云改晴天娃娃（贴纸重画倒挂娃娃），代号 CHERRY 改 BOOM、RUMBLE 改 GRRR，引擎、贴纸键、封面清单同步。index.html 删页脚与 hero 副文案，meta 收成纯玩法描述，css 删两条孤儿规则，走查新增页面零声明断言。内容测试新增代号长度、术语白名单、方法细节禁词、零声明四类机检。修一个走查脚本潜伏缺陷：evaluate 把 Infinity 序列化成 null，Math.min 把 null 当 0，行高汇总显示 0.00，改为只统计见过正文元素的页面 |
| **改动范围** | js/data/types.js、js/data/questions.js、js/engine.js、js/stickers.js、index.html、css/jpti.css、tools/make-og.mjs、assets/fonts/、assets/og-cover.png、tests/content.test.mjs、tests/engine.test.mjs、test/render-check.mjs、PRD.md、docs/ 全部文档 |
| **影响面** | 旧分享链接（CHERRY、RUMBLE 及改文案前所有校验位）失效回首页；旧会话选项文案与题库不一致，恢复时整份作废。计分结构不变，16 型四维映射不变。单测 39 条、走查 11 项全过，四视口截图与 18 卡拼图逐张肉眼核对 |
| **状态** | ✅ 已完成 |

## 2026-12-20 02:40

### [FEAT] 每题选项扩到 4 个，同极表述不相邻

| 字段 | 内容 |
|---|---|
| **问题/需求** | 用户要求每题选项控制在 3 到 4 个，并要求改完亲自核对布局 |
| **根因/方案** | 题库每题扩为 4 个选项，两极各两种表述，计分仍按极投票，引擎不动。engine.js 新增 separateAdjacent：乱序后重排，同极选项不相邻。quiz.js 修一个真缺陷：同极选项回看时会同时亮两个勾，改为视图层记住选中的表述，刷新后回落到同极第一个表述 |
| **改动范围** | js/data/questions.js、js/engine.js、js/quiz.js、tests/engine.test.mjs、tests/content.test.mjs、playground.html、test/render-check.mjs、docs/FEATURES.md、docs/METHODOLOGY.md |
| **影响面** | 题库选项数量与乱序行为变化，旧会话里的选项文案与题库不一致，恢复时整份作废重新开始（本来就升到 v2）。计分结果分布不变。走查 11 项、单测 37 条全过，布局截图逐视口肉眼核对 |
| **状态** | ✅ 已完成 |

## 2026-12-20 02:10

### [REFACTOR] 答题区改为一题一屏的渐进式披露

| 字段 | 内容 |
|---|---|
| **问题/需求** | 用户要求 21 题每次只答一题，同时兼顾方便阅读 |
| **根因/方案** | quiz.js 重写：21 个条目拍平，一次渲染一张题卡，卡上带段名与题号签；二选一选中后停 320 毫秒自动前进；上一题随时返回，回看已答题出现下一题按钮；雷点扫描是最后一屏，多选加生成雷型卡。main.js 会话存储升到 v2，存当前题号，旧进度整份作废。题干字号加大到 17px。playground.html 补题卡切换动效演示 |
| **改动范围** | js/quiz.js、js/main.js、css/jpti.css、index.html、playground.html、test/render-check.mjs、PRD.md、docs/FEATURES.md、docs/METHODOLOGY.md |
| **影响面** | 答题交互全变，结果页、分享卡、计分引擎不变。sessionStorage 键从 v1 换成 v2，刷新一次旧进度就作废。走查 11 项更新并通过，35 条单测不受影响 |
| **状态** | ✅ 已完成 |

## 2026-12-20 01:08

### [FEAT] 正式域名 jpti.cyber-ukiyoe.com 上线

| 字段 | 内容 |
|---|---|
| **问题/需求** | 用户确认子域名，要求挂到站点上 |
| **根因/方案** | wrangler.jsonc 声明 custom domain，部署时自动建 DNS 并绑定；workers_dev 显式开启避免 workers.dev 地址被默认关闭；og 地址部署时注入正式域名 |
| **改动范围** | wrangler.jsonc、README.md、PRD.md、docs/FEATURES.md |
| **影响面** | 新域名直连可用，安全头随响应下发。发现 cyber-ukiyoe.com zone 开了 Cloudflare 网页分析自动注入，注入的统计脚本被站点的 CSP 拦截，站点功能不受影响，统计暂不记录，待用户决定放行或关闭注入 |
| **状态** | ✅ 已完成 |

## 2026-12-19 23:42

### [REFACTOR] 发版前审查修复与首次发布

| 字段 | 内容 |
|---|---|
| **问题/需求** | 发版前 diff 审查发现死代码和安全头缺失；og:image 是相对路径，多数社交平台抓不到 |
| **根因/方案** | 审查在主线完成（审查子代理两次被上游 503 打断）。修掉：删未被引用的 .hazard 规则和 i-alert 图标；STICKER_IDS 从死导出改为内容测试的断言面；删 wrangler.jsonc 里指向不存在文件的 $schema；og:image 和新增的 og:url 改为线上绝对地址；新增 _headers 收紧 CSP、nosniff、Referrer-Policy |
| **改动范围** | css/jpti.css、index.html、wrangler.jsonc、_headers、tools/build-dist.mjs、tests/content.test.mjs |
| **影响面** | 站点运行逻辑无变化，测试 33 条全过。首次发布已按用户指示用本机 wrangler 完成，线上冒烟通过；GitHub Action 的 CI 部署待仓库配 Secrets |
| **状态** | ✅ 已完成 |

## 2026-12-19 21:31

### [DOCS] 发布说明与方法论

| 字段 | 内容 |
|---|---|
| **问题/需求** | 发版要有一份给用户看的更新日志，和一份可复用的产品方法论 |
| **根因/方案** | 写 docs/RELEASE_NOTES.md，只写用户能感知的变化；写 docs/METHODOLOGY.md，按产品原则、设计决策、体验偏好、反模式四节提炼 |
| **改动范围** | docs/RELEASE_NOTES.md、docs/METHODOLOGY.md |
| **影响面** | 文档新增，不影响站点 |
| **状态** | ✅ 已完成 |

## 2026-12-19 21:24

### [FEAT] 发布配置与 README

| 字段 | 内容 |
|---|---|
| **问题/需求** | 要能按项目方式发版：发 Release 触发部署到 Cloudflare Workers Static Assets |
| **根因/方案** | 写 wrangler.jsonc 指向 dist/；写 tools/build-dist.mjs 拼装发布目录，清单里的路径缺一个就报错；写 .github/workflows/release.yml，Release 发布或手动触发时跑单元测试、拼装、部署；写 README.md |
| **改动范围** | wrangler.jsonc、tools/build-dist.mjs、.github/workflows/release.yml、README.md、PRD.md |
| **影响面** | 新增文件，不影响站点运行。tools/build-dist.mjs 是方案文件清单之外补的，dist/ 需要有人拼装 |
| **状态** | ⏳ 进行中，仓库还缺两个 Cloudflare Secrets，部署未验证 |

## 2026-12-19 21:08

### [FEAT] 本地静态服务与无头浏览器走查

| 字段 | 内容 |
|---|---|
| **问题/需求** | 方案第九节的页面风险要能反复验证，不能靠一次性的临时脚本 |
| **根因/方案** | 写 test/serve.mjs，只绑 127.0.0.1，端口 8000 到 9000 随机取；写 test/render-check.mjs，11 项断言覆盖四视口溢出、刷新恢复、storage 不可用、18 型雷型卡、分享与矛盾链接、字体与排版 |
| **改动范围** | test/serve.mjs、test/render-check.mjs、css/jpti.css、package.json、docs/screenshots/render-*.png |
| **影响面** | css/jpti.css 把偏小的字号统一到 14.5px、偏紧的正文行高统一到 1.75。package.json 加了 start 脚本，没有新增依赖 |
| **状态** | ✅ 已完成 |

## 2026-12-19 20:38

### [FEAT] 标题字体子集与分享封面图

| 字段 | 内容 |
|---|---|
| **问题/需求** | 标题和代号要用站酷庆科黄油体，整包 7.9 MB 不能进站点；分享链接要有封面图 |
| **根因/方案** | 写 tools/subset-font.mjs 只打包标题用到的 133 个字符，产物 17.3 KB，随包放 OFL.txt；写 tools/make-og.mjs 用同一套贴纸和字体画 1200 乘 630 的封面。css/jpti.css 加 @font-face，index.html 加 og meta 和字体预加载 |
| **改动范围** | tools/subset-font.mjs、tools/make-og.mjs、assets/fonts/、assets/og-cover.png、css/jpti.css、index.html、tests/content.test.mjs、docs/screenshots/step8-*.png |
| **影响面** | 标题字体从粗体回退换成站酷庆科黄油体。字体子集那条测试从跳过变成生效。tools/ 下的脚本只在重新生成时用到，站点运行不依赖 |
| **状态** | ✅ 已完成 |

## 2026-12-19 19:42

### [FEAT] 结果页、分享视图与雷型卡

| 字段 | 内容 |
|---|---|
| **问题/需求** | 答完题要出雷型页，能保存一张雷型卡，复制一条分享链接 |
| **根因/方案** | 写 js/result.js 按样式契约渲染本人结果和分享视图；写 js/share.js 用 Canvas 2D 画 1080 乘 1440 的雷型卡并在弹层展示，复制链接先走 Clipboard API 再降级到 execCommand |
| **改动范围** | js/result.js、js/share.js、css/jpti.css、docs/screenshots/step7-*.png、docs/FEATURES.md |
| **影响面** | 结果页、分享视图、弹层上线。css/jpti.css 补了 .analysis-item、.sr-only、.type-meta-item 三条规则 |
| **状态** | ✅ 已完成 |

## 2026-12-19 19:10

### [FEAT] 全站样式、答题区与主入口

| 字段 | 内容 |
|---|---|
| **问题/需求** | 首页和答题区要能真正跑起来：四段依次展开、进度格、校验滚动、刷新恢复 |
| **根因/方案** | 写 css/jpti.css 全部样式与响应式；写 js/quiz.js 分段渲染、原地同步和互斥勾选；写 js/main.js 视图切换、分享参数路由、会话存储和校验滚动。结果页和分享卡的代码按需加载 |
| **改动范围** | css/jpti.css、js/quiz.js、js/main.js、docs/screenshots/step6-*.png、PRD.md、docs/FEATURES.md |
| **影响面** | 首页和答题区可用了。点生成雷型卡会提示结果页加载失败，因为 js/result.js 和 js/share.js 是步骤 7 的文件 |
| **状态** | ✅ 已完成 |

## 2026-12-19 17:35

### [FEAT] 18 张雷型贴纸、页面骨架与组件演示页

| 字段 | 内容 |
|---|---|
| **问题/需求** | 首页贴纸墙、结果页雷型卡和分享卡都要一张贴纸，方案要求纯代码绘制 |
| **根因/方案** | 写 js/stickers.js：18 张贴纸由圆、椭圆、圆角矩形、多边形、折线拼成，统一粗黑描边、白边、硬投影，同一个函数输出自包含 SVG。写 index.html 页面骨架、内联 SVG 雪碧图和四个视图容器。写 playground.html 贴纸演示 |
| **改动范围** | js/stickers.js、index.html、playground.html、docs/screenshots/step5-*.png |
| **影响面** | 新增文件。index.html 引用的 css/jpti.css 和 js/main.js 在步骤 6 才存在，现在打开是未加样式的骨架 |
| **状态** | ⏳ 进行中，等用户过目贴纸风格 |

## 2026-12-19 16:30

### [FEAT] 18 个雷型的全部文案与内容校验

| 字段 | 内容 |
|---|---|
| **问题/需求** | 结果页、分享卡和雷型一览都要读雷型文案，改稿时容易破用户的写作规矩 |
| **根因/方案** | 写 js/data/types.js：每个雷型含代号、名称、贴纸键、四维、一句话、三段解析、排雷指南 3 条、高频语录 3 句、合拍 2 个、相克 1 个、拆除难度。写 tests/content.test.mjs 把能机检的规矩全部变成断言：结构、引用完整性、一句话与方案逐字一致、禁用标点、禁用句式、卖萌语气词、句号收尾、零 emoji、界面文案无英文 |
| **改动范围** | js/data/types.js、tests/content.test.mjs |
| **影响面** | 新增模块，无既有功能受影响。字体子集覆盖那条测试在步骤 8 之前跳过，子集生成后自动生效 |
| **状态** | ⏳ 进行中，等用户过目文案 |

## 2026-12-19 16:06

### [FEAT] 题库、计分引擎与引擎测试

| 字段 | 内容 |
|---|---|
| **问题/需求** | 21 题答完要出雷型，乱序后不能算错分，分享链接要能拦住自相矛盾的参数 |
| **根因/方案** | 写 js/data/questions.js 题库和 js/engine.js 纯函数引擎：四维多数决查表得基础雷型，雷点命中 0 个或 12 个覆盖为隐藏型；计分键挂在选项上随选项乱序；分享链接带三位校验位并校验代号与命中数是否自洽 |
| **改动范围** | js/data/questions.js、js/engine.js、tests/engine.test.mjs、package.json、PRD.md |
| **影响面** | 新增模块，无既有功能受影响。package.json 的 test 脚本从目录改成通配符，Node 24 不再接受目录入参 |
| **状态** | ✅ 已完成 |

## 2026-12-19 16:01

### [DOCS] 产品需求文档与功能台账

| 字段 | 内容 |
|---|---|
| **问题/需求** | 方案已批准，施工需要一个随代码同步的需求文档和功能状态台账 |
| **根因/方案** | 写 PRD.md，含核心流程、计分规则、数据模型三张 Mermaid 图；写 docs/FEATURES.md 登记 12 个功能点 |
| **改动范围** | PRD.md、docs/FEATURES.md、docs/CHANGELOG.md |
| **影响面** | 文档新增，不影响代码 |
| **状态** | ✅ 已完成 |

## 2026-12-19 12:37

### [FEAT] 初始化项目骨架

| 字段 | 内容 |
|---|---|
| **问题/需求** | JPTI 地雷系检测站开工，需要仓库骨架 |
| **根因/方案** | 建 package.json、.gitignore、LICENSE，零依赖静态路线，测试用 Node 内置 node:test |
| **改动范围** | package.json、.gitignore、LICENSE |
| **影响面** | 项目初始化，无既有功能 |
| **状态** | ✅ 已完成 |
