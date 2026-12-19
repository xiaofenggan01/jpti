/**
 * 背景：计分、隐藏型覆盖、乱序和分享链接是全站唯一会算错分的地方，页面层无法用肉眼验算。
 * 设计意图：用 node:test 直接打引擎的纯函数，不起浏览器。
 *           乱序不变性用 200 个种子跑三套语义答案，按位置取回计分键，模拟页面层的真实取数方式。
 * 约束：测试不依赖时间、不依赖 Math.random，随机全部走 mulberry32 种子。
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { DIMENSIONS, QUESTIONS, LANDMINES, NONE_OPTION, SECTION_SIZES } from '../js/data/questions.js';
import {
  TYPE_CODES,
  HIDDEN_CODES,
  MAX_HITS,
  SCAN_KEY,
  mulberry32,
  shuffle,
  separateAdjacent,
  createQuiz,
  firstUnanswered,
  score,
  checksum,
  encodeLink,
  decodeLink,
} from '../js/engine.js';

/** 按维度给出每道题的计分键。传字符串表示 5 题全选这一极，传数组表示逐题指定。 */
function answerAll(pick) {
  const answers = { [SCAN_KEY]: [] };
  for (const dimension of DIMENSIONS) {
    const spec = pick[dimension.key];
    const list = Array.isArray(spec) ? spec : Array(5).fill(spec);
    const questions = QUESTIONS.filter((question) => question.dim === dimension.key);
    assert.equal(list.length, questions.length, `维度 ${dimension.key} 的答案数量不对`);
    questions.forEach((question, index) => {
      answers[question.id] = list[index];
    });
  }
  return answers;
}

/** 语义答案：题目 id 到计分键的映射，外加扫描题勾选的雷点 id。 */
function semanticProfile(seed) {
  const rng = mulberry32(seed);
  const profile = { [SCAN_KEY]: [] };
  for (const question of QUESTIONS) {
    const dimension = DIMENSIONS.find((item) => item.key === question.dim);
    const [first, second] = dimension.poles.map((pole) => pole.key);
    profile[question.id] = rng() < 0.5 ? first : second;
  }
  LANDMINES.forEach((landmine) => {
    if (rng() < 0.4) profile[SCAN_KEY].push(landmine.id);
  });
  return profile;
}

/** 模拟页面层：用户在乱序后的题目里按位置选一项，再按位置把计分键交回引擎。 */
function answerByPosition(quiz, semantic) {
  const answers = { [SCAN_KEY]: [] };
  for (const section of quiz.sections) {
    if (section.kind === 'choice') {
      for (const question of section.questions) {
        const position = question.options.findIndex((option) => option.pole === semantic[question.id]);
        assert.ok(position >= 0, `题目 ${question.id} 找不到计分键 ${semantic[question.id]}`);
        answers[question.id] = question.options[position].pole;
      }
    } else {
      answers[SCAN_KEY] = section.landmines
        .filter((landmine) => semantic[SCAN_KEY].includes(landmine.id))
        .map((landmine) => landmine.id);
    }
  }
  return answers;
}

test('16 种四维组合各得到对应的基础雷型', () => {
  assert.equal(Object.keys(TYPE_CODES).length, 16);
  assert.equal(new Set(Object.values(TYPE_CODES)).size, 16);
  for (const [key, code] of Object.entries(TYPE_CODES)) {
    const [bury, fuse, magnet, coat] = key.split('-');
    const result = score({ ...answerAll({ bury, fuse, magnet, coat }), [SCAN_KEY]: ['l01'] });
    assert.equal(result.type, code, `组合 ${key} 的雷型不对`);
    assert.equal(result.base, code);
    assert.equal(result.hidden, null);
  }
});

test('每维 5 题多数决，3 比 2 取多数', () => {
  const answers = {
    ...answerAll({
      bury: ['ming', 'ming', 'ming', 'an', 'an'],
      fuse: ['men', 'men', 'men', 'zha', 'zha'],
      magnet: ['tao', 'tao', 'tao', 'nian', 'nian'],
      coat: ['sang', 'sang', 'sang', 'tang', 'tang'],
    }),
    [SCAN_KEY]: ['l03'],
  };
  const result = score(answers);
  assert.equal(result.type, 'RUMBLE');
  assert.deepEqual(result.dims.bury, { ming: 3, an: 2, winner: 'ming' });
  assert.deepEqual(result.dims.fuse, { zha: 2, men: 3, winner: 'men' });
  assert.deepEqual(result.dims.magnet, { nian: 2, tao: 3, winner: 'tao' });
  assert.deepEqual(result.dims.coat, { tang: 2, sang: 3, winner: 'sang' });
});

test('四维的先后顺序决定雷型，同一组极只对应一个代号', () => {
  const base = { bury: 'an', fuse: 'zha', magnet: 'nian', coat: 'tang' };
  assert.equal(score({ ...answerAll(base), [SCAN_KEY]: ['l01'] }).type, 'SODA');
  assert.equal(score({ ...answerAll({ ...base, coat: 'sang' }), [SCAN_KEY]: ['l01'] }).type, 'JUMP');
});

test('命中 0 个雷点覆盖为排雷兵，四维结果保留在 base 里', () => {
  const result = score({ ...answerAll({ bury: 'an', fuse: 'zha', magnet: 'nian', coat: 'tang' }), [SCAN_KEY]: [] });
  assert.equal(result.type, 'EOD');
  assert.equal(result.base, 'SODA');
  assert.equal(result.hidden, 'EOD');
  assert.equal(result.hitCount, 0);
  assert.equal(result.density, 0);
  assert.deepEqual(result.hits, []);
});

test('勾了以上都不雷按 0 个算，同时勾了别的雷点也按 0 个算', () => {
  const base = { bury: 'ming', fuse: 'zha', magnet: 'nian', coat: 'tang' };
  const onlyNone = score({ ...answerAll(base), [SCAN_KEY]: [NONE_OPTION.id] });
  assert.equal(onlyNone.type, 'EOD');
  const mixed = score({ ...answerAll(base), [SCAN_KEY]: [NONE_OPTION.id, 'l01', 'l02'] });
  assert.equal(mixed.type, 'EOD');
  assert.deepEqual(mixed.hits, []);
});

test('命中 12 个雷点覆盖为雷区本身', () => {
  const all = LANDMINES.map((landmine) => landmine.id);
  const result = score({ ...answerAll({ bury: 'ming', fuse: 'men', magnet: 'tao', coat: 'sang' }), [SCAN_KEY]: all });
  assert.equal(result.type, 'FIELD');
  assert.equal(result.base, 'RUMBLE');
  assert.equal(result.hidden, 'FIELD');
  assert.equal(result.hitCount, MAX_HITS);
  assert.equal(result.density, 1);
  assert.deepEqual(result.hits, all);
});

test('命中 1 到 11 个不覆盖，地雷浓度等于命中数除以 12', () => {
  for (let count = 1; count <= 11; count += 1) {
    const picked = LANDMINES.slice(0, count).map((landmine) => landmine.id);
    const result = score({ ...answerAll({ bury: 'ming', fuse: 'zha', magnet: 'nian', coat: 'tang' }), [SCAN_KEY]: picked });
    assert.equal(result.type, 'POP', `命中 ${count} 个时不应覆盖`);
    assert.equal(result.hidden, null);
    assert.equal(result.hitCount, count);
    assert.equal(result.density, count / 12);
  }
});

test('命中列表按雷点原始顺序排，重复勾选不重复计数', () => {
  const result = score({
    ...answerAll({ bury: 'ming', fuse: 'zha', magnet: 'nian', coat: 'tang' }),
    [SCAN_KEY]: ['l09', 'l02', 'l09', 'l05'],
  });
  assert.deepEqual(result.hits, ['l02', 'l05', 'l09']);
  assert.equal(result.hitCount, 3);
});

test('答案不完整、计分键不认识、雷点 id 不认识都抛错', () => {
  const complete = { ...answerAll({ bury: 'ming', fuse: 'zha', magnet: 'nian', coat: 'tang' }), [SCAN_KEY]: ['l01'] };
  assert.throws(() => score({ ...complete, q01: undefined }), /答案不完整，缺 q01/);
  assert.throws(() => score({ ...complete, q20: '' }), /答案不完整，缺 q20/);
  assert.throws(() => score({ ...complete, [SCAN_KEY]: undefined }), /缺雷点扫描/);
  assert.throws(() => score({ ...complete, q01: 'zha' }), /不属于维度 bury/);
  assert.throws(() => score({ ...complete, [SCAN_KEY]: ['l99'] }), /雷点 id l99 不存在/);
  assert.throws(() => score(undefined), /答案不完整/);
});

test('乱序不改变结果：200 个种子、三套语义答案', () => {
  const profiles = [
    { ...answerAll({ bury: 'ming', fuse: 'zha', magnet: 'nian', coat: 'tang' }), [SCAN_KEY]: ['l01', 'l04'] },
    {
      ...answerAll({
        bury: ['an', 'an', 'an', 'ming', 'ming'],
        fuse: ['men', 'men', 'men', 'zha', 'zha'],
        magnet: ['tao', 'tao', 'tao', 'nian', 'nian'],
        coat: ['sang', 'sang', 'sang', 'tang', 'tang'],
      }),
      [SCAN_KEY]: ['l02', 'l06', 'l11'],
    },
  ];
  for (let seed = 1; seed <= 200; seed += 1) {
    profiles.push(semanticProfile(seed * 7919));
  }
  for (const [index, semantic] of profiles.entries()) {
    const expected = score(semantic);
    for (let seed = 1; seed <= 200; seed += 1) {
      const quiz = createQuiz(mulberry32(seed + index * 1000));
      const actual = score(answerByPosition(quiz, semantic));
      assert.deepEqual(actual, expected, `语义答案 ${index} 在种子 ${seed} 下结果变了`);
    }
  }
});

test('乱序真的打乱了：题目顺序和选项顺序都出现多种排列', () => {
  const questionOrders = new Set();
  const optionOrders = new Map();
  for (let seed = 1; seed <= 50; seed += 1) {
    const quiz = createQuiz(mulberry32(seed));
    questionOrders.add(quiz.sections.flatMap((section) => section.questions?.map((question) => question.id) ?? []).join(','));
    for (const section of quiz.sections) {
      for (const question of section.questions ?? []) {
        if (!optionOrders.has(question.dim)) optionOrders.set(question.dim, new Set());
        // 同极有两种表述，键要带上文案才能区分完整排列
        optionOrders.get(question.dim).add(question.options.map((option) => `${option.pole}:${option.text}`).join('|'));
      }
    }
  }
  assert.equal(optionOrders.size, DIMENSIONS.length);
  for (const [dim, orders] of optionOrders) {
    assert.ok(orders.size >= 8, `维度 ${dim} 的选项顺序只有 ${orders.size} 种，乱序没生效`);
  }
  assert.ok(questionOrders.size > 40, `题目顺序只有 ${questionOrders.size} 种，乱序没生效`);
});

test('乱序不改动源数据，选项的计分键和文案始终成对', () => {
  const before = JSON.stringify(QUESTIONS);
  const beforeMines = JSON.stringify(LANDMINES);
  for (let seed = 1; seed <= 30; seed += 1) {
    const quiz = createQuiz(mulberry32(seed));
    for (const section of quiz.sections) {
      if (section.kind !== 'choice') continue;
      for (const question of section.questions) {
        const source = QUESTIONS.find((item) => item.id === question.id);
        assert.equal(question.prompt, source.prompt);
        assert.deepEqual(
          question.options.map((option) => option.pole).sort(),
          source.options.map((option) => option.pole).sort(),
        );
        for (const option of question.options) {
          // 同一个极有两种表述，按键加文案成对匹配，不能只按键
          const origin = source.options.find((item) => item.pole === option.pole && item.text === option.text);
          assert.ok(origin, `题目 ${question.id} 的选项与源数据对不上：${option.text}`);
        }
      }
    }
  }
  assert.equal(JSON.stringify(QUESTIONS), before);
  assert.equal(JSON.stringify(LANDMINES), beforeMines);
});

test('同一极的两种表述不相邻：200 个种子逐题检查', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const quiz = createQuiz(mulberry32(seed));
    for (const section of quiz.sections) {
      for (const question of section.questions ?? []) {
        const poles = question.options.map((option) => option.pole);
        for (let i = 1; i < poles.length; i += 1) {
          assert.notEqual(poles[i], poles[i - 1], `种子 ${seed} 题目 ${question.id} 出现同极相邻：${poles.join(' ')}`);
        }
      }
    }
  }
});

test('separateAdjacent：数量超过一半无法隔开时原样返回', () => {
  const input = [{ pole: 'a' }, { pole: 'a' }, { pole: 'a' }, { pole: 'b' }];
  const out = separateAdjacent(input);
  assert.deepEqual(out.map((item) => item.pole), ['a', 'a', 'a', 'b']);
  assert.equal(separateAdjacent([{ pole: 'a' }]).length, 1);
  assert.deepEqual(separateAdjacent([], (item) => item.pole), []);
});

test('shuffle 返回新数组，元素是原集合的一个排列', () => {
  const source = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = shuffle(source, mulberry32(3));
  assert.notEqual(out, source);
  assert.deepEqual(source, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...out].sort((a, b) => a - b), source);
  assert.deepEqual(shuffle([], mulberry32(1)), []);
  assert.deepEqual(shuffle([9], mulberry32(1)), [9]);
});

test('答题区分为 7 题、7 题、6 题加雷点扫描，共 21 题', () => {
  const quiz = createQuiz(mulberry32(11));
  assert.equal(quiz.total, 21);
  assert.deepEqual(quiz.sections.map((section) => section.kind), ['choice', 'choice', 'choice', 'scan']);
  assert.deepEqual(quiz.sections.map((section) => section.questions?.length ?? section.landmines.length), [7, 7, 6, 12]);
  assert.deepEqual(SECTION_SIZES, [7, 7, 6]);
  const ids = quiz.sections.flatMap((section) => section.questions?.map((question) => question.id) ?? []);
  assert.equal(ids.length, 20);
  assert.deepEqual([...ids].sort(), QUESTIONS.map((question) => question.id).sort());
  const scan = quiz.sections[3];
  assert.equal(scan.none, NONE_OPTION);
  assert.deepEqual([...scan.landmines.map((landmine) => landmine.id)].sort(), LANDMINES.map((landmine) => landmine.id).sort());
});

test('firstUnanswered 依次定位每段的第一道空题', () => {
  const quiz = createQuiz(mulberry32(5));
  const answers = {};
  const first = firstUnanswered(quiz, answers);
  assert.deepEqual(first, { kind: 'choice', id: quiz.sections[0].questions[0].id, sectionIndex: 0 });

  for (const question of quiz.sections[0].questions) answers[question.id] = question.options[0].pole;
  assert.equal(firstUnanswered(quiz, answers).sectionIndex, 1);

  for (const section of quiz.sections) {
    for (const question of section.questions ?? []) answers[question.id] = question.options[0].pole;
  }
  assert.deepEqual(firstUnanswered(quiz, answers), { kind: 'scan', id: SCAN_KEY, sectionIndex: 3 });

  answers[SCAN_KEY] = [NONE_OPTION.id];
  assert.equal(firstUnanswered(quiz, answers), null);
});

test('分享链接往返：18 种雷型各带自己合法的命中数', () => {
  for (const code of Object.values(TYPE_CODES)) {
    for (let hitCount = 1; hitCount <= 11; hitCount += 1) {
      const link = encodeLink({ type: code, hitCount });
      assert.match(link, /^\?t=[A-Z]+&d=(0|[1-9][0-9]?)&x=[0-9a-f]{3}$/);
      assert.deepEqual(decodeLink(link), { ok: true, type: code, hitCount });
    }
  }
  assert.deepEqual(decodeLink(encodeLink({ type: 'EOD', hitCount: 0 })), { ok: true, type: 'EOD', hitCount: 0 });
  assert.deepEqual(decodeLink(encodeLink({ type: 'FIELD', hitCount: 12 })), { ok: true, type: 'FIELD', hitCount: 12 });
});

test('计分结果直接编码再解码，结果一致', () => {
  const result = score({ ...answerAll({ bury: 'an', fuse: 'men', magnet: 'nian', coat: 'tang' }), [SCAN_KEY]: ['l01', 'l07'] });
  assert.deepEqual(decodeLink(encodeLink(result)), { ok: true, type: 'FIZZ', hitCount: 2 });
});

test('decodeLink 接受查询串和 URLSearchParams 两种入参', () => {
  const link = encodeLink({ type: 'SNAP', hitCount: 4 });
  assert.deepEqual(decodeLink(link), decodeLink(new URLSearchParams(link)));
});

test('自相矛盾和被改动的链接全部回退', () => {
  const wrong = (type, hitCount) => (checksum(type, hitCount) === '000' ? 'fff' : '000');
  const cases = [
    ['', 'missing'],
    ['?x=1a3', 'missing'],
    ['?t=SODA', 'hits'],
    ['?t=SODA&d=7', 'checksum'],
    [`?t=SODA&d=0&x=${checksum('SODA', 0)}`, 'conflict'],
    [`?t=SODA&d=12&x=${checksum('SODA', 12)}`, 'conflict'],
    [`?t=EOD&d=3&x=${checksum('EOD', 3)}`, 'conflict'],
    [`?t=FIELD&d=11&x=${checksum('FIELD', 11)}`, 'conflict'],
    [`?t=POP&d=7&x=${wrong('POP', 7)}`, 'checksum'],
    [`?t=XXX&d=7&x=${checksum('SODA', 7)}`, 'type'],
    ['?t=soda&d=7&x=1a3', 'type'],
    [`?t=SODA&d=13&x=${checksum('SODA', 13)}`, 'hits'],
    [`?t=SODA&d=-1&x=${checksum('SODA', -1)}`, 'hits'],
    [`?t=SODA&d=07&x=${checksum('SODA', 7)}`, 'hits'],
    [`?t=SODA&d=abc&x=${checksum('SODA', 7)}`, 'hits'],
    [`?t=SODA&d=7.0&x=${checksum('SODA', 7)}`, 'hits'],
    [`?t=SODA&d=+7&x=${checksum('SODA', 7)}`, 'hits'],
  ];
  for (const [link, reason] of cases) {
    assert.deepEqual(decodeLink(link), { ok: false, reason }, `链接 ${link} 应以 ${reason} 回退`);
  }
});

test('校验位是三位小写十六进制，同一组参数恒定', () => {
  for (const code of [...Object.values(TYPE_CODES), ...Object.keys(HIDDEN_CODES)]) {
    for (let hitCount = 0; hitCount <= MAX_HITS; hitCount += 1) {
      const value = checksum(code, hitCount);
      assert.match(value, /^[0-9a-f]{3}$/);
      assert.equal(checksum(code, hitCount), value);
    }
  }
});
