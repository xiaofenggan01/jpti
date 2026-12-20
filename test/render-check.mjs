/**
 * 背景：页面验收不能靠肉眼扫一眼。这个脚本把方案里列的页面风险逐条变成断言：
 *       四视口无横向滚动、刷新保留答案、storage 不可用仍能答完、18 型雷型卡文字不出框、
 *       分享视图与矛盾链接、字体与排版。
 * 设计意图：每项检查独立开页、独立记结果，一条挂了不影响后面的。
 *           截图存进 docs/screenshots/，给人看。浏览器启动复用 tools/make-og.mjs，
 *           静态服务用 test/serve.mjs。
 * 约束：先关缓存再测，资源带版本号，响应头带 no-store，三重保证测到的是当前文件。
 *       puppeteer 是全局装的，不是项目依赖，解析在 launchBrowser 里处理。
 *       任何一项失败，进程以非零码退出。
 */

import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { startServer } from './serve.mjs';
import { launchBrowser } from '../tools/make-og.mjs';
import { score } from '../js/engine.js';
import { TYPES, TYPE_ORDER } from '../js/data/types.js';
import { DIMENSIONS, LANDMINES } from '../js/data/questions.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'docs/screenshots');
const SESSION_KEY = 'jpti.session.v2';

const VIEWPORTS = [
  { name: '375', width: 375, height: 812, dpr: 2 },
  { name: '390', width: 390, height: 844, dpr: 2 },
  { name: '768', width: 768, height: 1024, dpr: 1 },
  { name: '1280', width: 1280, height: 900, dpr: 1 },
];

/** 正文类选择器，行高必须不小于 1.75。标题、代号、计数这类单行标签不在此列。 */
const BODY_SELECTORS = [
  '.notice',
  '.q-prompt',
  '.option > span:first-child',
  '.mine-option > span:first-child',
  '.type-line',
  '.type-meta',
  '.block p',
  '.mine-cell > span:first-child',
  '.dim-poles',
  '.guide-list li > span',
  '.quote-list li',
  '.rel-name',
  '.type-item > span',
  '.card-hint',
  '.shared-kicker',
];

/** 布局容器，右边缘不能超出视口。 */
const CONTAINER_SELECTORS = '#app, .view, .progress, .quiz-card, .type-card, .block, .quiz-actions, .result-actions';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, ok: true });
    console.log(`✔ ${name}${detail ? `：${detail}` : ''}`);
  } catch (error) {
    results.push({ name, ok: false });
    console.log(`✖ ${name}\n  ${String(error.message).split('\n').join('\n  ')}`);
  }
}

async function openPage(browser, viewport, { before } = {}) {
  const page = await browser.newPage();
  const client = await page.createCDPSession();
  await client.send('Network.enable');
  await client.send('Network.setCacheDisabled', { cacheDisabled: true });
  const problems = [];
  const requests = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      problems.push(`console.${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => problems.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`));
  page.on('response', (response) => {
    if (response.status() >= 400) {
      problems.push(`http ${response.status()}: ${response.url()}`);
    }
  });
  page.on('request', (request) => requests.push(request.url()));
  if (before) {
    await page.evaluateOnNewDocument(before);
  }
  const phone = viewport.width < 500;
  await page.setViewport({
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.dpr,
    isMobile: phone,
    hasTouch: phone,
  });
  return { page, problems, requests };
}

/** 先把目标滚到视口中间再点，避开吸顶进度格挡住点击位置。 */
async function tap(handle) {
  await handle.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await handle.click();
}

async function tapSelector(page, selector) {
  const handle = await page.$(selector);
  assert.ok(handle, `找不到 ${selector}`);
  await tap(handle);
  return handle;
}

/** 等待题卡切到指定下标（自动前进或导航完成）。 */
async function waitForCard(page, index) {
  await page.waitForFunction(
    (n) => document.querySelector('.quiz-card')?.dataset.index === String(n),
    { timeout: 3000 },
    index,
  );
}

/** 答当前题：点指定位置的选项，等自动前进到下一题。 */
async function answerCurrent(page, pick, from) {
  const options = await page.$$('.quiz-card .option');
  assert.ok(options.length >= 3 && options.length <= 4, `第 ${from + 1} 题的选项数量不在 3 到 4 之间`);
  await tap(options[Math.min(pick, options.length - 1)]);
  await waitForCard(page, from + 1);
}

/** 答完 20 道二选一并完成雷点扫描，落到结果区。从当前题接着跑，刷新续答场景也能用。 */
async function finishQuiz(page, scanPick) {
  let index = await page.$eval('.quiz-card', (element) => Number(element.dataset.index));
  while (index < 20) {
    await answerCurrent(page, (index * 5 + 1) % 2, index);
    index += 1;
  }
  if (scanPick === 'none') {
    await tapSelector(page, '.mine-option[data-mine="none"]');
  } else {
    const mines = await page.$$('.scan-grid .mine-option');
    const list = scanPick === 'all' ? mines.map((_, position) => position) : scanPick;
    for (const position of list) {
      await tap(mines[position]);
    }
  }
  await tapSelector(page, '[data-generate]');
  await page.waitForSelector('#view-result:not([hidden])', { timeout: 5000 });
  await sleep(200);
}

/** 在页面里跑：溢出、排版、容器右边缘。三样一次取完，减少往返。 */
function probe(bodySelectors, containerSelectors) {
  const visible = (element) => {
    if (element.getClientRects().length === 0) {
      return false;
    }
    const style = getComputedStyle(element);
    return style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textElements = [...document.querySelectorAll('body *')].filter((element) => {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(element.tagName)) {
      return false;
    }
    if (element.closest('svg') || !visible(element)) {
      return false;
    }
    return [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim() !== '');
  });
  const tooSmall = [];
  let minSize = Infinity;
  for (const element of textElements) {
    const size = parseFloat(getComputedStyle(element).fontSize);
    minSize = Math.min(minSize, size);
    if (size < 14.5) {
      tooSmall.push(`${element.tagName.toLowerCase()}.${String(element.className).split(' ')[0]} ${size}px`);
    }
  }
  const tight = [];
  let minRatio = Infinity;
  let bodyCount = 0;
  for (const selector of bodySelectors) {
    for (const element of document.querySelectorAll(selector)) {
      if (!visible(element)) {
        continue;
      }
      bodyCount += 1;
      const style = getComputedStyle(element);
      const ratio = style.lineHeight === 'normal' ? 0 : parseFloat(style.lineHeight) / parseFloat(style.fontSize);
      minRatio = Math.min(minRatio, ratio);
      if (ratio < 1.749) {
        tight.push(`${selector} ${ratio.toFixed(2)}`);
      }
    }
  }
  const wide = [];
  for (const element of document.querySelectorAll(containerSelectors)) {
    if (!visible(element)) {
      continue;
    }
    const right = element.getBoundingClientRect().right;
    if (right > window.innerWidth + 0.5) {
      wide.push(`${element.className.split(' ')[0] || element.id} 右边缘 ${Math.round(right)}`);
    }
  }
  return {
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    wide,
    textCount: textElements.length,
    minSize,
    tooSmall,
    bodyCount,
    minRatio,
    tight,
  };
}

async function probePage(page) {
  return page.evaluate(probe, BODY_SELECTORS, CONTAINER_SELECTORS);
}

function assertLayout(snapshot, label) {
  assert.ok(!snapshot.overflow, `${label} 出现横向滚动：scrollWidth ${snapshot.scrollWidth} > ${snapshot.innerWidth}`);
  assert.deepEqual(snapshot.wide, [], `${label} 有容器超出视口`);
  assert.deepEqual(snapshot.tooSmall, [], `${label} 有文字小于 14.5px`);
  assert.deepEqual(snapshot.tight, [], `${label} 有正文行高小于 1.75`);
}

function resultSnapshot(page) {
  return page.evaluate((key) => {
    const root = document.getElementById('result');
    return {
      code: root.querySelector('.type-code')?.textContent,
      name: root.querySelector('.type-name')?.textContent,
      blocks: [...root.querySelectorAll('.block-title')].map((title) => title.textContent),
      mineCells: root.querySelectorAll('.mine-cell').length,
      mineHits: root.querySelectorAll('.mine-cell.is-hit').length,
      dims: [...root.querySelectorAll('.dim')].map((dim) => ({
        name: dim.querySelector('.dim-name').textContent,
        win: dim.querySelector('.is-win').textContent,
        fill: dim.querySelector('.dim-fill').style.getPropertyValue('--pct'),
      })),
      guide: root.querySelectorAll('.guide-list li').length,
      quotes: root.querySelectorAll('.quote-list li').length,
      relations: [...root.querySelectorAll('.rel')].map(
        (rel) => `${rel.classList.contains('rel-match') ? 'match' : 'clash'}:${rel.querySelector('.rel-code').textContent}`,
      ),
      typeItems: root.querySelectorAll('.type-item').length,
      current: root.querySelector('.type-item.is-current b')?.textContent,
      session: JSON.parse(sessionStorage.getItem(key)),
    };
  }, SESSION_KEY);
}

/** 用引擎重算一遍，和页面上画出来的逐项比对。 */
function assertResult(snapshot, label) {
  const expected = score(snapshot.session.answers);
  assert.equal(snapshot.code, expected.type, `${label} 雷型代号和引擎算的不一致`);
  assert.equal(snapshot.name, TYPES[expected.type].name);
  assert.equal(snapshot.current, expected.type, `${label} 全部雷型里高亮的不是当前雷型`);
  assert.equal(snapshot.mineCells, LANDMINES.length);
  assert.equal(snapshot.mineHits, expected.hitCount, `${label} 雷区图亮的数量不对`);
  assert.equal(snapshot.guide, 3);
  assert.equal(snapshot.quotes, 3);
  assert.deepEqual(
    snapshot.relations,
    [...TYPES[expected.type].match.map((code) => `match:${code}`), `clash:${TYPES[expected.type].clash}`],
  );
  assert.equal(snapshot.typeItems, TYPE_ORDER.length);
  const wanted = ['你的雷区', '表面', '内里', '在亲密关系里', '排雷指南', '高频语录', '合拍与相克', '全部雷型'];
  if (expected.hidden) {
    assert.deepEqual(snapshot.blocks, wanted, `${label} 隐藏型的栏目不对`);
    assert.equal(snapshot.dims.length, 0, `${label} 隐藏型不应画四维倾向`);
    return expected;
  }
  assert.deepEqual(snapshot.blocks, ['你的雷区', '四维倾向', ...wanted.slice(1)], `${label} 栏目不对`);
  assert.equal(snapshot.dims.length, DIMENSIONS.length);
  DIMENSIONS.forEach((dimension, index) => {
    const [first, second] = dimension.poles;
    const count = expected.dims[dimension.key];
    const winner = count.winner === first.key ? first : second;
    const loser = count.winner === first.key ? second : first;
    assert.equal(snapshot.dims[index].name, dimension.name);
    assert.equal(snapshot.dims[index].win, `${winner.label} ${count[winner.key]}`);
    assert.equal(snapshot.dims[index].fill, `${Math.round((count[first.key] / 5) * 100)}%`);
    assert.ok(count[loser.key] < 5);
  });
  return expected;
}

/** 在页面里把卡片图片解码，逐区域数墨色像素：文字出框会落在两侧留白带里。 */
function analyzeCard(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
      const ink = (x, y) => {
        const index = (y * width + x) * 4;
        return data[index] < 90 && data[index + 1] < 90 && data[index + 2] < 90;
      };
      let left = 0;
      let right = 0;
      let gap = 0;
      let bottom = 0;
      for (let y = 760; y < 1330; y += 1) {
        for (let x = 70; x <= 96; x += 1) {
          if (ink(x, y)) left += 1;
        }
        for (let x = 984; x <= 1010; x += 1) {
          if (ink(x, y)) right += 1;
        }
      }
      for (let y = 1196; y <= 1224; y += 1) {
        for (let x = 200; x <= 880; x += 1) {
          if (ink(x, y)) gap += 1;
        }
      }
      for (let y = 1364; y <= 1374; y += 1) {
        for (let x = 100; x <= 980; x += 1) {
          if (ink(x, y)) bottom += 1;
        }
      }
      const colors = new Set();
      for (let y = 300; y < 760; y += 4) {
        for (let x = 310; x < 770; x += 4) {
          const index = (y * width + x) * 4;
          colors.add(`${data[index]},${data[index + 1]},${data[index + 2]}`);
        }
      }
      resolve({ width, height, left, right, gap, bottom, colors: colors.size });
    };
    image.onerror = () => reject(new Error('卡片图片解码失败'));
    image.src = url;
  });
}

const { server, port } = await startServer();
const base = `http://127.0.0.1:${port}`;
await mkdir(OUT, { recursive: true });
const browser = await launchBrowser();
await browser.defaultBrowserContext().overridePermissions(base, ['clipboard-read', 'clipboard-write']);
const requests = new Set();
const problems = [];
const layout = [];

try {
  await check('四个视口：加载无报错，首页、答题区、结果区都无横向滚动，字号和行高达标', async () => {
    for (const viewport of VIEWPORTS) {
      const { page, problems: pageProblems, requests: pageRequests } = await openPage(browser, viewport);
      await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
      const home = await probePage(page);
      assertLayout(home, `${viewport.name} 首页`);
      await page.screenshot({ path: join(OUT, `render-${viewport.name}-home.png`), fullPage: true });

      await tapSelector(page, '#btn-start');
      await sleep(200);
      const quiz = await probePage(page);
      assertLayout(quiz, `${viewport.name} 答题区`);
      await page.screenshot({ path: join(OUT, `render-${viewport.name}-quiz.png`) });

      await finishQuiz(page, [0, 3, 7]);
      const result = await probePage(page);
      assertLayout(result, `${viewport.name} 结果区`);
      await page.screenshot({ path: join(OUT, `render-${viewport.name}-result.png`), fullPage: true });

      layout.push({
        viewport: viewport.name,
        minSize: Math.min(home.minSize, quiz.minSize, result.minSize),
        // 首页可能没有正文选择器元素，minRatio 会是 Infinity，而 evaluate 把 Infinity
        // 序列化成 null，Math.min 会把 null 当 0。只统计真正见过正文元素的页面。
        minRatio: Math.min(...[home, quiz, result].filter((snapshot) => snapshot.bodyCount > 0).map((snapshot) => snapshot.minRatio)),
      });
      problems.push(...pageProblems);
      pageRequests.forEach((url) => requests.add(url));
      await page.close();
    }
    assert.deepEqual(problems, [], '控制台或网络有报错');
    const minSize = Math.min(...layout.map((item) => item.minSize));
    const minRatio = Math.min(...layout.map((item) => item.minRatio));
    return `最小字号 ${minSize}px，最小正文行高 ${minRatio.toFixed(2)}`;
  });

  await check('资源：全部同源，脚本和样式带版本号，字体与封面图可取', async () => {
    const external = [...requests].filter((url) => !url.startsWith(base) && !url.startsWith('data:') && !url.startsWith('blob:'));
    assert.deepEqual(external, [], '有站外请求');
    const mainJs = [...requests].find((url) => url.includes('/js/main.js'));
    const css = [...requests].find((url) => url.includes('/css/jpti.css'));
    assert.match(mainJs, /\?v=\d{8}$/, 'main.js 没带版本号');
    assert.match(css, /\?v=\d{8}$/, 'jpti.css 没带版本号');
    assert.ok([...requests].some((url) => url.endsWith('/assets/fonts/zcool-qingke-huangyou-subset.woff2')), '字体没有被请求');

    const { page } = await openPage(browser, VIEWPORTS[3]);
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    const meta = await page.evaluate(async () => {
      // 源码里的 og:image 是相对路径，部署时由 build-dist.mjs 按域名改写
      const cover = document.querySelector('meta[property="og:image"]').content;
      const ogUrl = document.querySelector('meta[property="og:url"]')?.content ?? null;
      const response = await fetch('assets/og-cover.png');
      return {
        cover,
        ogUrl,
        status: response.status,
        type: response.headers.get('content-type'),
        preload: document.querySelector('link[rel="preload"][as="font"]')?.getAttribute('href'),
      };
    });
    assert.equal(meta.cover, 'assets/og-cover.png', `og:image 应为相对路径，实际 ${meta.cover}`);
    assert.equal(meta.ogUrl, null, '源码里不应有 og:url，绝对地址由部署时注入');
    assert.ok(!meta.cover.includes('workers.dev'), 'og 里不应出现部署域名');
    assert.equal(meta.status, 200);
    assert.equal(meta.type, 'image/png');
    assert.equal(meta.preload, 'assets/fonts/zcool-qingke-huangyou-subset.woff2');
    await page.close();
    return 'og 为相对路径，域名由部署注入';
  });

  await check('首页：18 张贴纸，标题字体已加载，零 emoji，图标全是内联 SVG', async () => {
    const { page } = await openPage(browser, VIEWPORTS[3]);
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    const info = await page.evaluate(async () => {
      await document.fonts.ready;
      const faces = [...document.fonts].map((face) => ({ family: face.family.replaceAll('"', ''), status: face.status, weight: face.weight }));
      const brand = document.querySelector('.brand-mark');
      return {
        stickers: document.querySelectorAll('#sticker-wall svg[viewBox="0 0 200 200"]').length,
        faces,
        brandFont: getComputedStyle(brand).fontFamily,
        brandText: brand.textContent,
        brandReady: document.fonts.check('800 72px "ZCOOL QingKe HuangYou"', brand.textContent),
        start: document.getElementById('btn-start').textContent.trim(),
        images: document.querySelectorAll('img').length,
        externalUse: [...document.querySelectorAll('use')].filter((use) => !use.getAttribute('href').startsWith('#i-')).length,
        emoji: /\p{Extended_Pictographic}/u.test(document.body.innerText),
        title: document.title,
      };
    });
    assert.equal(info.stickers, 18);
    assert.deepEqual(info.faces, [{ family: 'ZCOOL QingKe HuangYou', status: 'loaded', weight: '100 900' }]);
    assert.ok(info.brandFont.startsWith('"ZCOOL QingKe HuangYou"'), `标题字体族是 ${info.brandFont}`);
    assert.ok(info.brandReady, '标题字体没有覆盖 JPTI 这四个字符');
    assert.equal(info.start, '开始排雷');
    assert.equal(info.images, 0, '页面上有 img 元素');
    assert.equal(info.externalUse, 0, '有图标不是引用雪碧图');
    assert.ok(!info.emoji, '页面上有 emoji');
    assert.equal(info.title, 'JPTI 地雷系检测');
    // 用户 2026-12-20 指示：页面不放声明，不写用时和注册这类说明，只专注玩法
    const removed = await page.evaluate(() => ({
      foot: document.querySelectorAll('.site-foot, footer').length,
      sub: document.querySelectorAll('.hero-sub').length,
      bodyText: document.body.innerText,
      description: document.querySelector('meta[name="description"]').content,
      ogDescription: document.querySelector('meta[property="og:description"]').content,
    }));
    assert.deepEqual(
      { foot: removed.foot, sub: removed.sub },
      { foot: 0, sub: 0 },
      '页脚或首页副文案又出现了',
    );
    for (const [label, text] of [
      ['页面文字', removed.bodyText],
      ['description', removed.description],
      ['og:description', removed.ogDescription],
    ]) {
      for (const phrase of ['纯娱乐', '娱乐', '关于', '不用注册', '无需注册', '3 分钟', '三分钟', '灵感来自', '都是编的']) {
        assert.ok(!text.includes(phrase), `${label} 里出现了声明字样「${phrase}」`);
      }
    }
    await page.close();
    return '字体族 ZCOOL QingKe HuangYou，状态 loaded，字重范围 100 900';
  });

  await check('配色：底色、按钮、选中态、进度格、雷区格子的计算样式符合设计值', async () => {
    const { page } = await openPage(browser, VIEWPORTS[3]);
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    const home = await page.evaluate(() => ({
      body: getComputedStyle(document.body).backgroundColor,
      primary: getComputedStyle(document.getElementById('btn-start')).backgroundColor,
      primaryBorder: getComputedStyle(document.getElementById('btn-start')).borderTopColor,
    }));
    assert.equal(home.body, 'rgb(255, 247, 250)');
    assert.equal(home.primary, 'rgb(255, 210, 63)');
    assert.equal(home.primaryBorder, 'rgb(27, 20, 32)');

    await tapSelector(page, '#btn-start');
    const options0 = await page.$$('.quiz-card .option');
    await tap(options0[0]);
    // 选中反馈：等选项背景与对勾底两段过渡都走完（150ms），在自动前进（320ms）前一次取齐色值
    await page.waitForFunction(
      () => {
        const el = document.querySelector('.option[aria-checked="true"]');
        if (!el) return false;
        const style = getComputedStyle(el);
        return (
          style.backgroundColor === 'rgb(250, 211, 226)' &&
          getComputedStyle(el.querySelector('.option-mark')).backgroundColor === 'rgb(27, 20, 32)'
        );
      },
      { timeout: 3000 },
    );
    const quiz = await page.evaluate(() => ({
      index: document.querySelector('.quiz-card').dataset.index,
      picked: getComputedStyle(document.querySelector('.option[aria-checked="true"]')).backgroundColor,
      idle: getComputedStyle(document.querySelector('.option[aria-checked="false"]')).backgroundColor,
      mark: getComputedStyle(document.querySelector('.option[aria-checked="true"] .option-mark')).backgroundColor,
      kicker: getComputedStyle(document.querySelector('.q-kicker')).backgroundColor,
    }));
    assert.equal(quiz.index, '0', '取色时题卡已自动前进，采样窗口失效');
    assert.equal(quiz.picked, 'rgb(250, 211, 226)');
    assert.equal(quiz.idle, 'rgb(255, 255, 255)');
    assert.equal(quiz.mark, 'rgb(27, 20, 32)');
    assert.equal(quiz.kicker, 'rgb(250, 211, 226)');
    // 进度格的过渡长 300ms，等自动前进后再取，必然稳定
    await waitForCard(page, 1);
    const cells = await page.evaluate(() => ({
      done: getComputedStyle(document.querySelector('.progress-cell.is-done > span')).backgroundColor,
      idleCell: getComputedStyle(document.querySelector('.progress-cell:not(.is-done) > span')).backgroundColor,
    }));
    assert.equal(cells.done, 'rgb(243, 167, 195)');
    assert.equal(cells.idleCell, 'rgb(255, 247, 250)');

    await finishQuiz(page, [0, 1]);
    const result = await page.evaluate(() => ({
      card: getComputedStyle(document.querySelector('.type-card')).backgroundColor,
      cardBorder: getComputedStyle(document.querySelector('.type-card')).borderTopWidth,
      hit: getComputedStyle(document.querySelector('.mine-cell.is-hit')).backgroundColor,
      miss: getComputedStyle(document.querySelector('.mine-cell:not(.is-hit)')).backgroundColor,
      fill: getComputedStyle(document.querySelector('.dim-fill')).backgroundColor,
    }));
    assert.equal(result.card, 'rgb(255, 255, 255)');
    assert.equal(result.cardBorder, '3px');
    assert.equal(result.hit, 'rgb(255, 210, 63)');
    assert.equal(result.miss, 'rgb(255, 247, 250)');
    assert.equal(result.fill, 'rgb(229, 127, 166)');
    await page.close();
    return '底色、警示黄、藕粉、近黑四项颜色全部对上';
  });

  await check('答题区：计数、继续按钮、分段展开、校验滚动聚焦到第一道空题', async () => {
    const { page } = await openPage(browser, VIEWPORTS[3]);
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    await tapSelector(page, '#btn-start');
    const initial = await page.evaluate(() => ({
      cards: document.querySelectorAll('.quiz-card').length,
      cells: document.querySelectorAll('.progress-cell').length,
      count: document.getElementById('progress-count').textContent,
      index: document.querySelector('.quiz-card').dataset.index,
      back: !!document.querySelector('[data-nav="-1"]'),
      next: !!document.querySelector('[data-nav="1"]'),
      generate: !!document.querySelector('[data-generate]'),
    }));
    assert.deepEqual(initial, {
      cards: 1,
      cells: 21,
      count: '已答 0 / 21',
      index: '0',
      back: false,
      next: false,
      generate: false,
    });
    assert.match(await page.$eval('.q-kicker', (element) => element.textContent), /第 1 题/);

    // 选中后自动前进
    const firstOptions = await page.$$('.quiz-card .option');
    await tap(firstOptions[0]);
    await waitForCard(page, 1);
    const after1 = await page.evaluate(() => ({
      count: document.getElementById('progress-count').textContent,
      done: document.querySelectorAll('.progress-cell.is-done').length,
      back: !!document.querySelector('[data-nav="-1"]'),
      next: !!document.querySelector('[data-nav="1"]'),
      kicker: document.querySelector('.q-kicker').textContent,
    }));
    assert.deepEqual(after1, { count: '已答 1 / 21', done: 1, back: true, next: false, kicker: after1.kicker });
    assert.match(after1.kicker, /第 2 题/);

    // 上一题返回：已选状态还在，出现下一题按钮
    await tapSelector(page, '[data-nav="-1"]');
    await waitForCard(page, 0);
    const back = await page.evaluate(() => ({
      checked: document.querySelectorAll('.option[aria-checked="true"]').length,
      next: !!document.querySelector('[data-nav="1"]'),
      prompt: document.querySelector('.q-prompt').textContent,
    }));
    assert.equal(back.checked, 1, '返回后已选状态丢了');
    assert.equal(back.next, true);
    const promptFirst = back.prompt;
    await page.screenshot({ path: join(OUT, 'render-1280-quiz-answered.png') });

    // 下一题跳过不改答案
    await tapSelector(page, '[data-nav="1"]');
    await waitForCard(page, 1);
    assert.equal(await page.$eval('#progress-count', (element) => element.textContent), '已答 1 / 21');

    // 回到第一题改选另一项，同样自动前进，计数不变
    await tapSelector(page, '[data-nav="-1"]');
    await waitForCard(page, 0);
    assert.equal(await page.$eval('.q-prompt', (element) => element.textContent), promptFirst);
    const switched = await page.$$('.quiz-card .option');
    await tap(switched[1]);
    await waitForCard(page, 1);
    assert.equal(await page.$eval('#progress-count', (element) => element.textContent), '已答 1 / 21');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.progress-cell.is-done').length), 1);

    // 连续推进到雷点扫描，检查互斥与生成按钮
    for (let index = 1; index < 20; index += 1) {
      await answerCurrent(page, (index * 3 + 1) % 2, index);
    }
    const scanCard = await page.evaluate(() => ({
      index: document.querySelector('.quiz-card').dataset.index,
      mines: document.querySelectorAll('.scan-grid .mine-option').length,
      generate: !!document.querySelector('[data-generate]'),
      count: document.getElementById('progress-count').textContent,
    }));
    assert.equal(scanCard.index, '20');
    assert.equal(scanCard.mines, 12);
    assert.equal(scanCard.generate, true);
    assert.equal(scanCard.count, '已答 20 / 21');
    const mines = await page.$$('.scan-grid .mine-option');
    for (const position of [0, 3, 7, 11]) await tap(mines[position]);
    await sleep(150);
    assert.equal(
      await page.$eval('.quiz-card', (element) => element.querySelectorAll('.mine-option[aria-pressed="true"]').length),
      4,
    );
    const none = await page.$('.mine-option[data-mine="none"]');
    await tap(none);
    await sleep(150);
    const scanState = await page.evaluate(() => ({
      pressed: [...document.querySelectorAll('.mine-option[aria-pressed="true"]')].map((button) => button.dataset.mine),
      count: document.getElementById('progress-count').textContent,
    }));
    assert.deepEqual(scanState, { pressed: ['none'], count: '已答 21 / 21' });
    await page.$eval('.quiz-card', (element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await sleep(200);
    await page.screenshot({ path: join(OUT, 'render-1280-scan.png'), fullPage: false });
    // 勾任意雷点会替换以上都不雷
    const extra = mines[5];
    const extraId = await page.evaluate((element) => element.dataset.mine, extra);
    await tap(extra);
    await sleep(150);
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('.mine-option[aria-pressed="true"]')].map((button) => button.dataset.mine)),
      [extraId],
    );
    await page.close();
    return '一次一题、自动前进、上一题返回、改选重进、扫描互斥全部符合';
  });

  await check('刷新：答案、乱序顺序和当前题号都保留；答完刷新后首页按钮变查看雷型卡', async () => {
    const { page } = await openPage(browser, VIEWPORTS[3]);
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    await tapSelector(page, '#btn-start');
    for (let index = 0; index < 5; index += 1) {
      await answerCurrent(page, index % 2, index);
    }
    const orderBefore = await page.evaluate(() => {
      const session = JSON.parse(sessionStorage.getItem('jpti.session.v2'));
      return session.quiz.sections.flatMap((section) => section.questions?.map((question) => question.id) ?? []).join(',');
    });
    await page.reload({ waitUntil: 'networkidle0' });
    const after = await page.evaluate(() => {
      const session = JSON.parse(sessionStorage.getItem('jpti.session.v2'));
      return {
        view: ['home', 'quiz', 'result', 'shared'].filter((name) => !document.getElementById(`view-${name}`).hidden),
        count: document.getElementById('progress-count').textContent,
        checked: document.querySelectorAll('.option[aria-checked="true"]').length,
        index: document.querySelector('.quiz-card').dataset.index,
        order: session.quiz.sections.flatMap((section) => section.questions?.map((question) => question.id) ?? []).join(','),
      };
    });
    assert.deepEqual(after.view, ['quiz']);
    assert.equal(after.count, '已答 5 / 21');
    // 停在的是第 6 题（还没答），所以当前卡上没有已选项；答案保留由计数证明
    assert.equal(after.checked, 0, '刷新后落在第 6 题，它还没被回答');
    assert.equal(after.index, '5', '刷新后没有落在退出时的那一题');
    assert.equal(after.order, orderBefore, '刷新后题目顺序变了');

    await finishQuiz(page, [2, 5]);
    const code = await page.$eval('.type-code', (element) => element.textContent);
    await page.reload({ waitUntil: 'networkidle0' });
    const done = await page.evaluate(() => ({
      view: ['home', 'quiz', 'result', 'shared'].filter((name) => !document.getElementById(`view-${name}`).hidden),
      start: document.getElementById('btn-start').textContent.trim(),
    }));
    assert.deepEqual(done.view, ['home']);
    assert.equal(done.start, '查看雷型卡');
    await tapSelector(page, '#btn-start');
    await page.waitForSelector('#view-result:not([hidden])', { timeout: 5000 });
    assert.equal(await page.$eval('.type-code', (element) => element.textContent), code);

    await tapSelector(page, '#btn-retry');
    await sleep(200);
    const retry = await page.evaluate(() => {
      const session = JSON.parse(sessionStorage.getItem('jpti.session.v2'));
      return {
        view: ['home', 'quiz', 'result', 'shared'].filter((name) => !document.getElementById(`view-${name}`).hidden),
        count: document.getElementById('progress-count').textContent,
        index: document.querySelector('.quiz-card').dataset.index,
        order: session.quiz.sections.flatMap((section) => section.questions?.map((question) => question.id) ?? []).join(','),
      };
    });
    assert.deepEqual(retry.view, ['quiz']);
    assert.equal(retry.count, '已答 0 / 21');
    assert.equal(retry.index, '0');
    assert.notEqual(retry.order, orderBefore, '再测一次没有重新乱序');
    await page.close();
    return `答 5 题刷新后顺序一致且落在第 6 题，答完刷新后雷型仍是 ${code}`;
  });

  await check('storage 不可用：出现提示，仍能答完出结果', async () => {
    const { page, problems: pageProblems } = await openPage(browser, VIEWPORTS[3], {
      before: () => {
        Storage.prototype.setItem = () => {
          throw new Error('storage denied');
        };
      },
    });
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    await tapSelector(page, '#btn-start');
    const notice = await page.evaluate(() => {
      const element = document.querySelector('.notice');
      return { hidden: element.hidden, text: element.textContent };
    });
    assert.equal(notice.hidden, false);
    assert.equal(notice.text, '当前浏览器不允许保存进度，刷新页面会丢答案。');
    await finishQuiz(page, 'none');
    const snapshot = await resultSnapshot(page);
    assert.equal(snapshot.code, 'EOD');
    assert.equal(snapshot.mineHits, 0);
    assert.deepEqual(pageProblems, []);
    await page.close();
    return '提示可见，21 题答完出排雷兵';
  });

  await check('结果页：栏目、命中数、四维、合拍相克与引擎重算一致；两种隐藏型都出结果', async () => {
    const { page } = await openPage(browser, VIEWPORTS[3]);
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    await tapSelector(page, '#btn-start');
    await finishQuiz(page, [0, 2, 4, 7, 9]);
    const regular = assertResult(await resultSnapshot(page), '普通雷型');
    assert.equal(regular.hidden, null);
    await page.close();

    for (const [pick, code] of [['none', 'EOD'], ['all', 'FIELD']]) {
      const hidden = await openPage(browser, VIEWPORTS[3]);
      await hidden.page.goto(`${base}/`, { waitUntil: 'networkidle0' });
      await tapSelector(hidden.page, '#btn-start');
      await finishQuiz(hidden.page, pick);
      const snapshot = await resultSnapshot(hidden.page);
      const expected = assertResult(snapshot, code);
      assert.equal(snapshot.code, code);
      assert.equal(expected.hidden, code);
      if (code === 'EOD') {
        assert.equal(snapshot.mineHits, 0);
        await hidden.page.screenshot({ path: join(OUT, 'render-1280-result-eod.png'), fullPage: true });
      } else {
        assert.equal(snapshot.mineHits, 12);
      }
      await hidden.page.close();
    }
    return `普通雷型 ${regular.type}，隐藏型 EOD 与 FIELD`;
  });

  await check('雷型卡：18 型各画一张，尺寸 1080 乘 1440，文字不出框，贴纸已绘制', async () => {
    const { page } = await openPage(browser, VIEWPORTS[3]);
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    const version = await page.evaluate(() => new URL(document.querySelector('script[type="module"]').src).searchParams.get('v'));
    const list = TYPE_ORDER.map((type, index) => [type, type === 'EOD' ? 0 : type === 'FIELD' ? 12 : (index % 11) + 1]);
    const cards = [];
    for (const [type, hitCount] of list) {
      const url = await page.evaluate(
        async (v, t, d) => {
          const share = await import(`/js/share.js?v=${v}`);
          await share.openCard({ type: t, hitCount: d });
          return document.querySelector('.card-image').src;
        },
        version,
        type,
        hitCount,
      );
      const analysis = await page.evaluate(analyzeCard, url);
      assert.equal(analysis.width, 1080, `${type} 卡片宽度不对`);
      assert.equal(analysis.height, 1440, `${type} 卡片高度不对`);
      assert.equal(analysis.left, 0, `${type} 代号或文字贴到左边框`);
      assert.equal(analysis.right, 0, `${type} 代号或文字贴到右边框`);
      assert.equal(analysis.gap, 0, `${type} 一句话折成了三行，压到浓度标签`);
      assert.equal(analysis.bottom, 0, `${type} 内容压到底边框`);
      assert.ok(analysis.colors >= 3, `${type} 贴纸没有画出来，只数到 ${analysis.colors} 种颜色`);
      cards.push({ type, url });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('ov-card').getAttribute('aria-hidden') === 'true', { timeout: 3000 });
    }
    const sheet = await browser.newPage();
    await sheet.setViewport({ width: 1700, height: 1240, deviceScaleFactor: 1 });
    const cells = cards.map(({ type, url }) => `<figure><img src="${url}" width="270" height="360" alt="${type}"><figcaption>${type}</figcaption></figure>`).join('');
    await sheet.setContent(
      `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#fff;font:14px/1.4 sans-serif}` +
        `.grid{display:grid;grid-template-columns:repeat(6,270px);gap:12px}figure{margin:0}img{display:block;border:1px solid #ccc}figcaption{text-align:center}</style>` +
        `<div class="grid">${cells}</div>`,
      { waitUntil: 'load' },
    );
    await sheet.screenshot({ path: join(OUT, 'render-cards-sheet.png'), fullPage: true });
    await sheet.close();
    await page.close();
    return '18 张卡片两侧留白、折行间隙、底边全部干净';
  });

  await check('弹层：打开时锁滚动并聚焦关闭按钮，Esc 关闭后焦点回到保存按钮', async () => {
    const { page } = await openPage(browser, VIEWPORTS[0]);
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    await tapSelector(page, '#btn-start');
    await finishQuiz(page, [1]);
    await tapSelector(page, '#btn-save-card');
    await page.waitForSelector('#ov-card[aria-hidden="false"] .card-image', { timeout: 8000 });
    const open = await page.evaluate(() => ({
      focused: document.activeElement?.className,
      overflow: document.body.style.overflow,
      hint: document.querySelector('.card-hint').textContent,
      alt: document.querySelector('.card-image').alt,
    }));
    assert.equal(open.focused, 'btn-icon');
    assert.equal(open.overflow, 'hidden');
    assert.equal(open.hint, '手机上长按图片保存。');
    assert.match(open.alt, /雷型卡$/);
    await page.screenshot({ path: join(OUT, 'render-375-card-modal.png') });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('ov-card').getAttribute('aria-hidden') === 'true', { timeout: 3000 });
    const closed = await page.evaluate(() => ({
      focused: document.activeElement?.id,
      overflow: document.body.style.overflow,
      children: document.getElementById('card-modal').children.length,
    }));
    assert.deepEqual(closed, { focused: 'btn-save-card', overflow: '', children: 0 });
    await page.close();
    return '打开焦点在关闭按钮，关闭后回到 btn-save-card';
  });

  await check('分享：复制链接，打开是对方的雷型，我也要测重开一套；矛盾链接回退首页', async () => {
    const { page } = await openPage(browser, VIEWPORTS[3]);
    await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
    await tapSelector(page, '#btn-start');
    await finishQuiz(page, [0, 1, 2, 3]);
    const code = await page.$eval('.type-code', (element) => element.textContent);
    await tapSelector(page, '#btn-copy-link');
    await page.waitForFunction(() => document.getElementById('toast').classList.contains('is-on'), { timeout: 3000 });
    const link = await page.evaluate(() => navigator.clipboard.readText());
    const toast = await page.$eval('#toast', (element) => element.textContent);
    assert.equal(toast, '链接已复制，去发给朋友吧。');
    assert.match(link, new RegExp(`^${base}/\\?t=${code}&d=4&x=[0-9a-f]{3}$`));

    const shared = await openPage(browser, VIEWPORTS[3]);
    await shared.page.goto(link, { waitUntil: 'networkidle0' });
    await shared.page.waitForSelector('#view-shared:not([hidden])', { timeout: 5000 });
    const view = await shared.page.evaluate(() => ({
      kicker: document.querySelector('.shared-kicker').textContent,
      code: document.querySelector('#shared .type-code').textContent,
      mineCells: document.querySelectorAll('#shared .mine-cell').length,
      dims: document.querySelectorAll('#shared .dim').length,
      buttons: document.getElementById('btn-try').textContent.trim(),
      actions: document.querySelectorAll('#view-shared .result-actions button').length,
    }));
    assert.deepEqual(view, { kicker: '朋友的雷型', code, mineCells: 0, dims: 0, buttons: '我也要测', actions: 1 });
    await shared.page.screenshot({ path: join(OUT, 'render-1280-shared.png'), fullPage: true });
    await tapSelector(shared.page, '#btn-try');
    await sleep(200);
    const restart = await shared.page.evaluate(() => ({
      view: ['home', 'quiz', 'result', 'shared'].filter((name) => !document.getElementById(`view-${name}`).hidden),
      count: document.getElementById('progress-count').textContent,
    }));
    assert.deepEqual(restart, { view: ['quiz'], count: '已答 0 / 21' });
    await shared.page.close();

    await page.goto(`${base}/?t=SODA&d=0&x=1a3`, { waitUntil: 'networkidle0' });
    await sleep(300);
    const invalid = await page.evaluate(() => ({
      view: ['home', 'quiz', 'result', 'shared'].filter((name) => !document.getElementById(`view-${name}`).hidden),
      toast: document.getElementById('toast').textContent,
    }));
    assert.deepEqual(invalid, { view: ['home'], toast: '这个分享链接不完整或被改过，已回到首页。' });
    await page.close();
    return `链接 ${link.split('?')[1]}，分享视图与回退都对`;
  });
} finally {
  await browser.close();
  server.close();
}

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length} / ${results.length} 项通过`);
if (failed.length > 0) {
  process.exitCode = 1;
}
