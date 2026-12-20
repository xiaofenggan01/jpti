/**
 * 背景：题库和雷型文案是全站唯一会被用户逐字读到、也最容易在改稿时破规矩的内容。
 * 设计意图：把用户规则里能机检的部分全部变成断言：结构、引用完整性、标点、句式、语气词、emoji。
 *           改文案时测试不过就是不合格，不需要靠人眼复查。
 * 约束：机检只能拦住硬规矩，语气好不好仍然要人过目，所以步骤 4 写完要停下来发用户审。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  DIMENSIONS,
  QUESTIONS,
  LANDMINES,
  NONE_OPTION,
  SCAN_PROMPT,
  SECTION_SIZES,
  SECTION_TITLES,
} from '../js/data/questions.js';
import { TYPES, TYPE_ORDER, ANALYSIS_LABELS } from '../js/data/types.js';
import { TYPE_CODES, HIDDEN_CODES, MAX_HITS } from '../js/engine.js';
import { collectDisplayChars, parseChars } from '../tools/subset-font.mjs';
import { STICKER_IDS, stickerSvg } from '../js/stickers.js';

/** 已批方案里的一句话，逐字比对用。2026-12-20 用户批准警示定位后 RAIN 与 FIELD 换了新句。 */
const APPROVED_LINES = {
  POP: '谁都知道你会爆，你还是每次都爆给人看。',
  SNAP: '响得干脆，响完就没影，事后也不记仇。',
  SODA: '看着甜甜的，被人晃过之后，开盖就喷。',
  BOOM: '名字可爱，威力不讲道理，引线自带。',
  SPARK: '名字里有雷，其实只冒火花，舍不得炸你。',
  SMOKE: '打过招呼就走，留下一阵彩色的烟。',
  FIZZ: '含进嘴里才知道，你一直在噼里啪啦。',
  BOIL: '盖子盖得很紧，谁也看不见里面在憋什么。',
  FRAG: '拔了销就别松手，握着你的人最危险。',
  TICK: '倒计时摆在你面前，走不走自己决定。',
  JUMP: '平时埋着，一踩就跳起来贴脸炸。',
  MINE: '漂在深水区，撞上才响，从不主动追人。',
  FLARE: '一声不响地升到最高，只为了让你看见。',
  GRRR: '天边一直咕噜咕噜，就是不下雨。',
  RAIN: '晴天娃娃，挂在别人需要晴天的地方。',
  DUD: '踩上去不响，只是往下沉了沉。',
  EOD: '十二个雷点一个没中。探测器没见过这种场面。',
  FIELD: '你这里不用找雷。整片都是。',
};

/**
 * 允许出现在雷型文案里的拉丁字母词，全部是圈内真实用语。用户 2026-12-20 定位：
 * 这个测试要让人看见地雷系群体的真实处境，所以术语原样入文，不换成看不懂的比喻。
 * 白名单之外一律拦住，新增术语必须在这里登记。
 */
const ALLOWED_LATIN_WORDS = ['OD', 'Strong', 'Zero'];

/** 规则 42 禁用的标点，加上感叹号、问号和双省略号。 */
const FORBIDDEN_PUNCTUATION = ['——', '—', '“', '”', '‘', '’', '「', '」', '"', "'", '（', '）', '(', ')', '！', '!', '？', '?', '……'];

/** 写作规范禁用的表达。 */
const FORBIDDEN_PHRASES = ['而是', '而不是', '很简单', '没有夸张', '非常有道理', '刺穿', '震撼', '愣住', '心跳', '背后其实', '深层', '本质上是'];

/** 规则 70 点名的卖萌语气词，只查雷型文案。题库里引述打字习惯的哦和嗯不在此列。 */
const CUTE_PARTICLES = ['咦', '嘿', '呀', '啦', '哦', '哟', '嘛', '哇', '呜', '喵', '呐', '嘻'];

/** 含语气词字形的拟声词，检查前先剔除。噼里啪啦是已批方案里 FIZZ 一句话的原文。 */
const PARTICLE_EXCEPTIONS = ['噼里啪啦'];

const EMOJI = /\p{Extended_Pictographic}/u;

function questionStrings() {
  const out = [];
  for (const question of QUESTIONS) {
    out.push([`题目 ${question.id} 题干`, question.prompt]);
    question.options.forEach((option, index) => out.push([`题目 ${question.id} 选项 ${index + 1}`, option.text]));
  }
  return out;
}

function typeStrings() {
  const out = [];
  for (const code of TYPE_ORDER) {
    const type = TYPES[code];
    out.push([`${code} 一句话`, type.line]);
    out.push([`${code} 表面`, type.surface]);
    out.push([`${code} 内里`, type.inside]);
    out.push([`${code} 在亲密关系里`, type.intimate]);
    type.guide.forEach((item, index) => out.push([`${code} 排雷指南 ${index + 1}`, item]));
    type.quotes.forEach((item, index) => out.push([`${code} 高频语录 ${index + 1}`, item]));
  }
  return out;
}

function dataStrings() {
  const out = [
    ['扫描题干', SCAN_PROMPT],
    ['以上都不雷', NONE_OPTION.text],
    ...LANDMINES.map((landmine) => [`雷点 ${landmine.id}`, landmine.text]),
    ...SECTION_TITLES.map((title, index) => [`第 ${index + 1} 段标题`, title]),
    ...Object.entries(ANALYSIS_LABELS).map(([key, label]) => [`解析栏目标题 ${key}`, label]),
  ];
  for (const dimension of DIMENSIONS) {
    out.push([`维度 ${dimension.key} 名称`, dimension.name]);
    out.push([`维度 ${dimension.key} 说明`, dimension.hint]);
    for (const pole of dimension.poles) out.push([`维度 ${dimension.key} 极 ${pole.key}`, pole.label]);
  }
  return out;
}

test('题库结构：四维各 5 题，每题 3 到 4 个选项且两极都在，雷点 12 个', () => {
  assert.equal(DIMENSIONS.length, 4);
  assert.equal(QUESTIONS.length, 20);
  assert.equal(new Set(DIMENSIONS.map((dimension) => dimension.key)).size, 4);
  assert.equal(new Set(QUESTIONS.map((question) => question.id)).size, 20);

  for (const dimension of DIMENSIONS) {
    assert.equal(dimension.poles.length, 2, `维度 ${dimension.key} 应有两极`);
    const poles = dimension.poles.map((pole) => pole.key);
    assert.equal(new Set(poles).size, 2);
    const questions = QUESTIONS.filter((question) => question.dim === dimension.key);
    assert.equal(questions.length, 5, `维度 ${dimension.key} 应有 5 题`);
    for (const question of questions) {
      assert.ok(
        question.options.length >= 3 && question.options.length <= 4,
        `题目 ${question.id} 的选项数量应在 3 到 4 之间，实际 ${question.options.length}`,
      );
      for (const option of question.options) {
        assert.ok(poles.includes(option.pole), `题目 ${question.id} 的计分键 ${option.pole} 不属于维度 ${dimension.key}`);
      }
      for (const pole of poles) {
        assert.ok(
          question.options.some((option) => option.pole === pole),
          `题目 ${question.id} 缺少 ${pole} 极的选项`,
        );
      }
      const texts = question.options.map((option) => option.text);
      assert.equal(new Set(texts).size, texts.length, `题目 ${question.id} 有重复选项`);
      assert.ok(question.prompt.length > 0);
    }
  }

  assert.equal(LANDMINES.length, 12);
  assert.equal(MAX_HITS, 12);
  assert.equal(new Set(LANDMINES.map((landmine) => landmine.id)).size, 12);
  assert.ok(!LANDMINES.some((landmine) => landmine.id === NONE_OPTION.id), '以上都不雷不能混在雷点里');
  assert.equal(SECTION_SIZES.reduce((sum, size) => sum + size, 0), QUESTIONS.length);
  assert.equal(SECTION_TITLES.length, SECTION_SIZES.length);
});

test('雷型表：16 个四维组合各出现一次，文案表与引擎的代号完全对齐', () => {
  const poleKeys = DIMENSIONS.map((dimension) => dimension.poles.map((pole) => pole.key));
  const combos = poleKeys.reduce((acc, poles) => acc.flatMap((prefix) => poles.map((pole) => [...prefix, pole])), [[]]);
  assert.equal(combos.length, 16);
  for (const combo of combos) {
    const key = combo.join('-');
    assert.ok(key in TYPE_CODES, `组合 ${key} 没有对应雷型`);
  }
  assert.equal(Object.keys(TYPE_CODES).length, 16);
  assert.equal(new Set(Object.values(TYPE_CODES)).size, 16);

  const regular = Object.values(TYPE_CODES);
  const hidden = Object.keys(HIDDEN_CODES);
  assert.deepEqual([...Object.keys(TYPES)].sort(), [...regular, ...hidden].sort());
  assert.deepEqual([...TYPE_ORDER].sort(), [...regular, ...hidden].sort());
  assert.equal(new Set(TYPE_ORDER).size, 18);

  for (const [key, code] of Object.entries(TYPE_CODES)) {
    assert.deepEqual(TYPES[code].poles, key.split('-'), `${code} 的四维和引擎不一致`);
    assert.equal(TYPES[code].code, code);
  }
  for (const code of hidden) {
    assert.deepEqual(TYPES[code].poles, [], `${code} 是隐藏型，不带四维`);
    assert.equal(TYPES[code].code, code);
  }
});

test('贴纸：每个雷型的贴纸键都有生成器，18 个键各不相同', () => {
  assert.deepEqual([...STICKER_IDS].sort(), [...new Set(TYPE_ORDER.map((code) => TYPES[code].sticker))].sort());  for (const code of TYPE_ORDER) {
    assert.ok(STICKER_IDS.includes(TYPES[code].sticker), `${code} 的贴纸键 ${TYPES[code].sticker} 没有生成器`);
    const svg = stickerSvg(TYPES[code].sticker, { size: 100 });
    assert.ok(!/undefined|NaN|Infinity/.test(svg), `${code} 的贴纸里混进了脏值`);
  }
});

test('文案字段完整：每个雷型都有代号、名称、贴纸、三段解析、3 条指南、3 句语录', () => {
  const stickers = new Set();
  for (const code of TYPE_ORDER) {
    const type = TYPES[code];
    assert.ok(type.name.length > 0, `${code} 缺名称`);
    assert.match(type.sticker, /^[a-z]+$/, `${code} 的贴纸键应为小写英文`);
    stickers.add(type.sticker);
    for (const field of ['line', 'surface', 'inside', 'intimate']) {
      assert.ok(typeof type[field] === 'string' && type[field].length >= 12, `${code} 的 ${field} 太短或缺失`);
    }
    assert.equal(type.guide.length, 3, `${code} 的排雷指南应为 3 条`);
    assert.equal(type.quotes.length, 3, `${code} 的高频语录应为 3 句`);
    assert.ok(type.guide.every((item) => item.length > 0));
    assert.ok(type.quotes.every((item) => item.length > 0));
    assert.ok(Number.isInteger(type.level) && type.level >= 1 && type.level <= 5, `${code} 的拆除难度应为 1 到 5`);
  }
  assert.equal(stickers.size, 18, '18 张贴纸的键必须各不相同');
});

test('合拍与相克：引用的雷型都存在，不引用自己，合拍和相克不重叠', () => {
  for (const code of TYPE_ORDER) {
    const type = TYPES[code];
    assert.equal(type.match.length, 2, `${code} 的合拍应为 2 个`);
    assert.equal(new Set(type.match).size, 2, `${code} 的合拍有重复`);
    for (const partner of [...type.match, type.clash]) {
      assert.ok(partner in TYPES, `${code} 引用了不存在的雷型 ${partner}`);
      assert.notEqual(partner, code, `${code} 不应引用自己`);
    }
    assert.ok(!type.match.includes(type.clash), `${code} 的相克出现在合拍里`);
  }
});

test('一句话与已批方案逐字一致', () => {
  assert.deepEqual(Object.keys(APPROVED_LINES).sort(), [...TYPE_ORDER].sort());
  for (const code of TYPE_ORDER) {
    assert.equal(TYPES[code].line, APPROVED_LINES[code], `${code} 的一句话被改动了`);
  }
});

test('代号长度：每个雷型代号是 2 到 5 个大写字母', () => {
  // 用户 2026-12-20 指示：太长的英文词看不懂，代号统一 2 到 5 个字母
  for (const code of TYPE_ORDER) {
    assert.match(code, /^[A-Z]{2,5}$/, `${code} 的代号不是 2 到 5 个大写字母`);
    assert.equal(TYPES[code].code, code);
  }
  for (const code of Object.values(TYPE_CODES)) {
    assert.match(code, /^[A-Z]{2,5}$/, `引擎里的代号 ${code} 不是 2 到 5 个大写字母`);
  }
  for (const code of Object.keys(HIDDEN_CODES)) {
    assert.match(code, /^[A-Z]{2,5}$/, `隐藏型代号 ${code} 不是 2 到 5 个大写字母`);
  }
});

test('禁用标点：题库、维度文案和雷型文案里都不出现', () => {
  for (const [label, text] of [...questionStrings(), ...typeStrings(), ...dataStrings()]) {
    for (const mark of FORBIDDEN_PUNCTUATION) {
      assert.ok(!text.includes(mark), `${label} 出现了禁用标点 ${mark}：${text}`);
    }
  }
});

test('禁用句式与表达：不用不是而是这类对比句，不用写作规范点名的词', () => {
  for (const [label, text] of [...questionStrings(), ...typeStrings(), ...dataStrings()]) {
    const normalized = text.replaceAll('是不是', '');
    assert.ok(!normalized.includes('不是'), `${label} 出现了不是句式：${text}`);
    for (const phrase of FORBIDDEN_PHRASES) {
      assert.ok(!text.includes(phrase), `${label} 出现了禁用表达 ${phrase}：${text}`);
    }
    assert.ok(!text.includes('…') || !text.includes('……'), `${label} 用了双省略号`);
  }
});

test('卖萌语气词：雷型文案里不出现', () => {
  for (const [label, text] of typeStrings()) {
    const normalized = PARTICLE_EXCEPTIONS.reduce((acc, word) => acc.replaceAll(word, ''), text);
    for (const particle of CUTE_PARTICLES) {
      assert.ok(!normalized.includes(particle), `${label} 出现了卖萌语气词 ${particle}：${text}`);
    }
  }
});

test('冷面收尾：雷型文案每一条都以句号结尾', () => {
  for (const [label, text] of typeStrings()) {
    assert.ok(text.endsWith('。'), `${label} 没有以句号收尾：${text}`);
  }
});

test('零 emoji：所有面向用户的字符串里都不出现', () => {
  for (const [label, text] of [...questionStrings(), ...typeStrings(), ...dataStrings()]) {
    assert.ok(!EMOJI.test(text), `${label} 出现了 emoji：${text}`);
  }
});

test('拉丁字母：雷型文案里只出现白名单内的圈内术语', () => {
  const allowed = new Set(ALLOWED_LATIN_WORDS);
  for (const [label, text] of typeStrings()) {
    for (const word of text.match(/[A-Za-z]+/g) ?? []) {
      assert.ok(allowed.has(word), `${label} 出现了白名单外的英文 ${word}：${text}`);
    }
  }
  for (const code of TYPE_ORDER) {
    assert.ok(!/[A-Za-z]/.test(TYPES[code].name), `${code} 的名称出现了英文`);
  }
});

test('警示边界：文案不出现具体药名、剂量和自伤方式', () => {
  // 用户 2026-12-20 定位：真实术语入文起警示作用，但不写方法细节
  const banned = [
    '毫克', '吃几', '喝几', '混着吃', '一起吃',
    '割腕', '划手', '划手臂', '刀片', '上吊', '跳楼', '烧炭',
    '止咳药', '感冒药', '处方药', '安眠药', '白兔',
  ];
  for (const [label, text] of [...typeStrings(), ...questionStrings()]) {
    for (const word of banned) {
      assert.ok(!text.includes(word), `${label} 出现了方法细节 ${word}：${text}`);
    }
  }
});

test('字体子集覆盖：标题字符串的每个字符都在子集字符表里', (t) => {
  const file = fileURLToPath(new URL('../assets/fonts/subset-chars.txt', import.meta.url));
  if (!existsSync(file)) {
    t.skip('字体子集尚未生成，步骤 8 完成后本条自动生效');
    return;
  }
  const covered = new Set(parseChars(readFileSync(file, 'utf8')));
  const needed = collectDisplayChars();
  const missing = needed.filter((char) => !covered.has(char));
  assert.deepEqual(missing, [], `字体子集缺字 ${missing.join(' ')}，改完文案要重跑 node tools/subset-font.mjs`);
  assert.ok(needed.length > 100, `标题字符串只收集到 ${needed.length} 个字符，收集规则可能失效`);
});
