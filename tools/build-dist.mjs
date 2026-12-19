/**
 * 背景：站点是无构建的静态文件，发布目录 dist/ 需要有人把它拼出来。
 * 设计意图：要复制哪些路径写死在这个脚本里，漏掉一个文件在部署前就能看出来。
 *           运行时需要的只有首页、样式、脚本、字体和封面图，测试、工具和文档不进 dist/。
 * 约束：先清空 dist/ 再复制。清单里列的路径必须都存在，缺一个就报错退出，
 *       避免部署出一个缺文件的版本。
 *           用法：node tools/build-dist.mjs
 */

import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');

const FILES = ['index.html', '_headers'];
const DIRECTORIES = ['css', 'js', 'assets'];

function main() {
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
  console.log(`dist/ 已拼好：${FILES.join('、')} 和 ${DIRECTORIES.join('、')}/`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
