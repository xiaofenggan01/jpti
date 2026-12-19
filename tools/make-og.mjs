/**
 * 背景：分享链接发到社交平台时，平台会抓页面里的 og:image 当封面。
 * 设计意图：封面用和页面同一套贴纸、同一套字体、同一套配色画出来，
 *           不另做一张图。贴纸是纯字符串函数，在 Node 里直接拼进 HTML，
 *           字体子集读成本地 data URL，整页不依赖网络，再用无头浏览器截 1200 乘 630 的图。
 * 约束：需要全局或本地装好的 puppeteer，以及一个 Chrome 或 Chromium。
 *       产物是 assets/og-cover.png，改了文案或贴纸要重跑。
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { TYPES } from '../js/data/types.js';
import { stickerSvg } from '../js/stickers.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = join(ROOT, 'assets/og-cover.png');
const FONT = join(ROOT, 'assets/fonts/zcool-qingke-huangyou-subset.woff2');
const WIDTH = 1200;
const HEIGHT = 630;

const COVER_STICKERS = ['POP', 'SODA', 'SPARK', 'FRAG', 'TICK', 'CHERRY', 'FLARE', 'JUMP'];

const CHROME_PATHS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

/**
 * 背景：封面图和页面走查都要无头浏览器，项目本身零依赖，puppeteer 装在全局。
 * 设计意图：先按 Node 的模块解析找，找不到再用 npm root -g 的结果。
 *           启动失败时换系统里的 Chrome 再试一次，本机 puppeteer 缓存里常常没有浏览器。
 * 约束：两个都失败就抛错，不静默跳过。
 */
export async function launchBrowser() {
  let puppeteer;
  try {
    puppeteer = createRequire(import.meta.url)('puppeteer');
  } catch {
    const globalRoot = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
    puppeteer = createRequire(join(globalRoot, 'noop.js'))('puppeteer');
  }
  try {
    return await puppeteer.launch({ headless: true });
  } catch (error) {
    const executablePath = CHROME_PATHS.find((path) => existsSync(path));
    if (!executablePath) {
      throw error;
    }
    return puppeteer.launch({ headless: true, executablePath });
  }
}

function buildHtml() {
  const font = readFileSync(FONT).toString('base64');
  const stickers = COVER_STICKERS.map((code, index) => {
    const rotate = index % 2 === 0 ? -6 : 5;
    return `<div class="sticker" style="transform: rotate(${rotate}deg)">${stickerSvg(TYPES[code].sticker, { size: 150 })}</div>`;
  }).join('');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  @font-face {
    font-family: "ZCOOL QingKe HuangYou";
    src: url(data:font/woff2;base64,${font}) format("woff2");
    font-weight: 100 900;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    display: grid;
    place-items: center;
    color: #1B1420;
    font: 26px/1.6 "PingFang SC", "Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif;
    background-color: #FFF7FA;
    background-image:
      linear-gradient(90deg, rgba(243, 167, 195, .3) 50%, transparent 50%),
      linear-gradient(rgba(243, 167, 195, .3) 50%, transparent 50%);
    background-size: 40px 40px;
  }
  .card {
    display: grid;
    gap: 14px;
    justify-items: center;
    width: 1080px;
    padding: 36px 48px 40px;
    border: 5px solid #1B1420;
    border-radius: 32px;
    background: #fff;
    box-shadow: 10px 12px 0 #1B1420;
    text-align: center;
  }
  .brand { font: 800 96px/1 "ZCOOL QingKe HuangYou", sans-serif; letter-spacing: .04em; }
  .brand-sub { font-size: 22px; font-weight: 700; letter-spacing: .22em; }
  .title { font: 800 58px/1.25 "ZCOOL QingKe HuangYou", sans-serif; }
  .sub { font-size: 28px; }
  .stickers { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; width: 100%; margin-top: 6px; }
  .sticker svg { display: block; width: 100%; height: auto; }
</style>
</head>
<body>
  <div class="card">
    <div>
      <div class="brand">JPTI</div>
      <div class="brand-sub">地雷系人格类型指标</div>
    </div>
    <div class="title">21 道题，测出你是 16 种雷里的哪一种</div>
    <div class="sub">约 3 分钟，不用注册，测完得一张雷型卡。</div>
    <div class="stickers">${stickers}</div>
  </div>
</body>
</html>`;
}

async function main() {
  mkdirSync(dirname(OUTPUT), { recursive: true });
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
    await page.setContent(buildHtml(), { waitUntil: 'load' });
    const fontReady = await page.evaluate(async () => {
      await document.fonts.load('800 96px "ZCOOL QingKe HuangYou"');
      await document.fonts.ready;
      return document.fonts.check('800 96px "ZCOOL QingKe HuangYou"');
    });
    if (!fontReady) {
      throw new Error('标题字体没有加载成功，封面会退回系统字体');
    }
    await page.screenshot({ path: OUTPUT, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
  } finally {
    await browser.close();
  }
  console.log(`封面图 ${WIDTH} 乘 ${HEIGHT}，${(statSync(OUTPUT).size / 1024).toFixed(1)} KB，写到 assets/og-cover.png`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
