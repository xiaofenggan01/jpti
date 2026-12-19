/**
 * 背景：标题和代号用站酷庆科黄油体，整包 8 MB，不能整包放进站点。
 * 设计意图：只把用标题字体渲染的字符串挑出来，生成 woff2 子集和字符表。
 *           字符串有三个来源：题库和文案表里的结构化字段，index.html 里的品牌和主文案，
 *           引擎和结果页里硬编码的标题。后两个从源文件里正则取，改了文案重跑本脚本即可。
 *           字符表导出成 collectDisplayStrings，测试用它核对子集有没有缺字，两边不各写一份。
 * 约束：需要 python3、fonttools 和 brotli，只在重新生成子集时用到，站点运行不依赖它们。
 *           源字体放在 tools/.cache/，这个目录不进版本库。
 *           子集保留版权、许可和版本字段，并随包放一份 OFL.txt。
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { DIMENSIONS, SECTION_TITLES } from '../js/data/questions.js';
import { TYPES, TYPE_ORDER, ANALYSIS_LABELS } from '../js/data/types.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CACHE = join(ROOT, 'tools/.cache');
const FONT_DIR = join(ROOT, 'assets/fonts');
const SOURCE = join(CACHE, 'ZCOOLQingKeHuangYou-Regular.ttf');
const SOURCE_LICENSE = join(CACHE, 'OFL.txt');
const OUTPUT = join(FONT_DIR, 'zcool-qingke-huangyou-subset.woff2');
const CHARS_FILE = join(FONT_DIR, 'subset-chars.txt');
const UNICODES_FILE = join(CACHE, 'subset-unicodes.txt');

/** 标题字体里没有这些字也看不出来，加进子集防止以后改文案时漏掉。 */
const SAFETY = '0123456789，。、：；！？%/';

/**
 * 背景：子集要覆盖所有用标题字体渲染的字符串，漏一个字那个字就会悄悄退回系统字体。
 * 设计意图：结构化字段直接从数据模块读，硬编码的标题从源文件里按固定写法取。
 * 约束：返回字符串数组，调用方自己去重。源文件里的写法变了要同步改这里的正则。
 */
export function collectDisplayStrings() {
  const strings = [
    ...TYPE_ORDER,
    ...TYPE_ORDER.map((code) => TYPES[code].name),
    ...SECTION_TITLES,
    ...Object.values(ANALYSIS_LABELS),
    ...DIMENSIONS.flatMap((dimension) => [dimension.name, ...dimension.poles.map((pole) => pole.label)]),
    SAFETY,
  ];
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const match of html.matchAll(/class="(?:brand-mark|hero-title)">([^<]+)</g)) {
    strings.push(match[1]);
  }
  const engine = readFileSync(join(ROOT, 'js/engine.js'), 'utf8');
  for (const match of engine.matchAll(/title: '([^']+)'/g)) {
    strings.push(match[1]);
  }
  const result = readFileSync(join(ROOT, 'js/result.js'), 'utf8');
  for (const match of result.matchAll(/class="block-title">([^<$]+)</g)) {
    strings.push(match[1]);
  }
  return strings;
}

/**
 * 背景：index.html 的主文案里数字和汉字之间有空格，空格在标题字号下有宽度。
 * 设计意图：字符表一行一个字符，空格写成它的码点 U+0020，读的时候再还原。
 *           直接写空格的话，文件里看不见，测试和人工都容易漏掉。
 * 约束：只有 U+0020 一种空白会出现在标题字符串里。
 */
function serializeChars(chars) {
  return chars.map((char) => (char === ' ' ? 'U+0020' : char)).join('\n');
}

export function parseChars(text) {
  return [...text.replaceAll('U+0020', ' ')].filter((char) => char !== '\n' && char !== '\r');
}

/** 上面那些字符串用到的全部字符，按码点排好，去重。 */
export function collectDisplayChars() {
  const chars = new Set(collectDisplayStrings().join(''));
  return [...chars].sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
}

const VERIFY = [
  'import sys',
  'from fontTools.ttLib import TTFont',
  'font = TTFont(sys.argv[1])',
  'cmap = font.getBestCmap()',
  'chars = [c for c in open(sys.argv[2], encoding="utf-8").read().replace("U+0020", " ") if c not in "\\n\\r"]',
  'missing = [c for c in chars if ord(c) not in cmap]',
  "print(len(cmap), len(font.getGlyphOrder()), ' '.join(missing))",
].join('\n');

function main() {
  if (!existsSync(SOURCE) || !existsSync(SOURCE_LICENSE)) {
    console.error(`源字体不在 ${CACHE}。`);
    console.error('从 https://github.com/google/fonts/tree/main/ofl/zcoolqingkehuangyou 下载');
    console.error('ZCOOLQingKeHuangYou-Regular.ttf 和 OFL.txt 放进去再跑。');
    process.exitCode = 1;
    return;
  }
  mkdirSync(FONT_DIR, { recursive: true });
  const chars = collectDisplayChars();
  writeFileSync(CHARS_FILE, `${serializeChars(chars)}\n`);
  writeFileSync(UNICODES_FILE, `${chars.map((char) => char.codePointAt(0).toString(16)).join('\n')}\n`);

  execFileSync(
    'python3',
    [
      '-m',
      'fontTools.subset',
      SOURCE,
      `--unicodes-file=${UNICODES_FILE}`,
      '--flavor=woff2',
      '--no-hinting',
      '--no-recalc-timestamp',
      '--name-IDs=0,1,2,3,4,5,6,13,14',
      `--output-file=${OUTPUT}`,
    ],
    { cwd: ROOT, stdio: 'inherit' },
  );
  copyFileSync(SOURCE_LICENSE, join(FONT_DIR, 'OFL.txt'));

  const [cmapSize, glyphCount, missingText] = execFileSync('python3', ['-c', VERIFY, OUTPUT, CHARS_FILE], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim().split(' ');
  const missing = (missingText ?? '').split('').filter((char) => char.trim() !== '');
  console.log(`字符 ${chars.length} 个，子集里字符映射 ${cmapSize} 个，字形 ${glyphCount} 个`);
  console.log(`子集 ${(statSync(OUTPUT).size / 1024).toFixed(1)} KB，源字体 ${(statSync(SOURCE).size / 1024 / 1024).toFixed(1)} MB`);
  if (missing.length > 0) {
    console.error(`源字体缺这些字：${missing.join(' ')}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
