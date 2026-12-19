/**
 * 背景：发布目录的 og 标签行为是部署正确性的一部分，站点有没有封面对分享影响很大。
 * 设计意图：直接跑 tools/build-dist.mjs 两种模式各一次，检查产物而不是检查源码：
 *           不带环境变量时 og:image 保持相对路径且不输出 og:url，仓库不绑任何域名；
 *           带环境变量时 og:image 与 og:url 都是绝对地址。
 * 约束：本文件会写 dist/，跑完清掉。测试文件之间不并发依赖 dist 的内容。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');

function build(env = {}) {
  rmSync(dist, { recursive: true, force: true });
  execFileSync('node', ['tools/build-dist.mjs'], { cwd: root, env: { ...process.env, ...env } });
}

test.after(() => {
  rmSync(dist, { recursive: true, force: true });
});

test('发布目录：默认相对 og，无 og:url，全目录无部署域名，安全头随包', () => {
  build();
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  assert.ok(html.includes('content="assets/og-cover.png"'), 'og:image 应保持相对路径');
  assert.ok(!html.includes('og:url'), '不应输出 og:url');
  assert.ok(!/workers\.dev/.test(html), '产物里不应出现部署域名');
  assert.ok(existsSync(join(dist, '_headers')), '_headers 应随包');
  assert.ok(existsSync(join(dist, 'assets/fonts/zcool-qingke-huangyou-subset.woff2')), '字体应随包');
});

test('发布目录：设置 JPTI_SITE_URL 后 og 是绝对地址', () => {
  build({ JPTI_SITE_URL: 'https://example.com' });
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  assert.ok(html.includes('content="https://example.com/assets/og-cover.png"'), 'og:image 应改写为绝对地址');
  assert.ok(html.includes('content="https://example.com/"'), '应补上 og:url');
  assert.ok(!/content="assets\/og-cover\.png"/.test(html), '相对路径不应残留');
});
