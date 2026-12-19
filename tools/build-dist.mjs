/**
 * 背景：站点是无构建的静态文件，发布目录 dist/ 需要有人把它拼出来。
 * 设计意图：要复制哪些路径写死在这个脚本里，漏掉一个文件在部署前就能看出来。
 *           运行时需要的只有首页、安全响应头、样式、脚本、字体和封面图，
 *           测试、工具和文档不进 dist/。
 * 约束：先清空 dist/ 再复制。清单里列的路径必须都存在，缺一个就报错退出，
 *       避免部署出一个缺文件的版本。
 *       仓库不绑任何部署域名：og:image 在源码里是相对路径。部署时设置
 *       JPTI_SITE_URL 环境变量，拼装时把 og:image 改写成绝对地址并补上 og:url，
 *       社交平台的爬虫才能抓到封面。不设置就保持相对路径，og:url 不输出。
 *       用法：JPTI_SITE_URL=https://your.host/ node tools/build-dist.mjs
 */

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');

const FILES = ['index.html', '_headers'];
const DIRECTORIES = ['css', 'js', 'assets'];

/**
 * 背景：og:image 的绝对地址取决于部署到哪个域名，源码里不能写死。
 * 设计意图：拼装时按环境变量改写。替换目标找不到说明 og 标签被改坏，直接报错。
 * 约束：siteUrl 末尾缺斜杠时补上；返回的字符串必须发生过替换。
 */
function applySiteUrl(html, siteUrl) {
  const base = siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`;
  const withImage = html.replaceAll(
    'content="assets/og-cover.png"',
    `content="${base}assets/og-cover.png"`,
  );
  if (withImage === html) {
    throw new Error('index.html 里找不到 og:image 的相对路径，og 标签可能被改动');
  }
  return withImage.replace(
    '<meta property="og:image"',
    `<meta property="og:url" content="${base}">\n<meta property="og:image"`,
  );
}

function main() {
  const siteUrl = process.env.JPTI_SITE_URL?.trim();
  const missing = [...FILES, ...DIRECTORIES].filter((entry) => !existsSync(join(ROOT, entry)));
  if (missing.length > 0) {
    console.error(`缺少 ${missing.join('、')}，没有拼装 dist/。`);
    process.exitCode = 1;
    return;
  }
  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  for (const file of FILES) {
    cpSync(join(ROOT, file), join(DIST, file));
  }
  for (const directory of DIRECTORIES) {
    cpSync(join(ROOT, directory), join(DIST, directory), { recursive: true });
  }
  if (siteUrl) {
    const indexPath = join(DIST, 'index.html');
    writeFileSync(indexPath, applySiteUrl(readFileSync(indexPath, 'utf8'), siteUrl));
    console.log(`og 已改写为 ${siteUrl.replace(/\/?$/, '/')}`);
  } else {
    console.log('未设置 JPTI_SITE_URL，og:image 保持相对路径');
  }
  console.log(`dist/ 已拼好：${FILES.join('、')} 和 ${DIRECTORIES.join('、')}/`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
