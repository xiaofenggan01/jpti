/**
 * 背景：JPTI 的计分、隐藏型覆盖、乱序和分享链接编解码都集中在这里。
 *       页面层只负责渲染和收集答案，所有会算错分的逻辑都在本文件，单元测试直接打它。
 * 设计意图：引擎是纯函数模块，不碰 DOM、不碰 storage、不读时间。
 *           随机性通过 rng 参数注入，测试里换成可复现的种子。
 *           雷型代号表放在引擎里而不是文案表里，因为解码分享链接必须先认得代号，
 *           而文案表在施工顺序里晚一步才写，两者由 tests/content.test.mjs 对齐。
 *           代号统一为 2 到 5 个大写字母，用户 2026-12-20 指示，理由是太长的英文词看不懂。
 *           代号会进分享链接，所以改代号等于让旧链接失效。2026-12-20 把 CHERRY 改成 BOOM、
 *           RUMBLE 改成 GRRR，旧链接由 decodeLink 以代号不认识为由回退到首页，不另做兼容。
 * 约束：score 要求 20 道题和扫描题全部作答，缺答直接抛错，不做半程计分。
 *       勾了以上都不雷时命中数按 0 算，即使同时勾了别的雷点。
 *       分享链接的校验位只防手滑和随手改参数，不防有心人，不承担安全职责。
 */

import {
  DIMENSIONS,
  QUESTIONS,
  LANDMINES,
  NONE_OPTION,
  SCAN_PROMPT,
  SECTION_SIZES,
  SECTION_TITLES,
} from './data/questions.js';

/** 四维各取一极，按 DIMENSIONS 的顺序拼键，得到 16 种基础雷型的代号。 */
export const TYPE_CODES = Object.freeze({
  'ming-zha-nian-tang': 'POP',
  'ming-zha-tao-tang': 'SNAP',
  'an-zha-nian-tang': 'SODA',
  'an-zha-tao-tang': 'BOOM',
  'ming-men-nian-tang': 'SPARK',
  'ming-men-tao-tang': 'SMOKE',
  'an-men-nian-tang': 'FIZZ',
  'an-men-tao-tang': 'BOIL',
  'ming-zha-nian-sang': 'FRAG',
  'ming-zha-tao-sang': 'TICK',
  'an-zha-nian-sang': 'JUMP',
  'an-zha-tao-sang': 'MINE',
  'ming-men-nian-sang': 'FLARE',
  'ming-men-tao-sang': 'GRRR',
  'an-men-nian-sang': 'RAIN',
  'an-men-tao-sang': 'DUD',
});

/** 隐藏型代号，以及它成立所要求的雷点命中数。 */
export const HIDDEN_CODES = Object.freeze({ EOD: 0, FIELD: 12 });

/** 雷点总数，也是命中数的上限。 */
export const MAX_HITS = LANDMINES.length;

/** 答案对象里雷点扫描的键名。 */
export const SCAN_KEY = 'scan';

/** 分享链接校验位用的盐。 */
const LINK_SALT = 'jpti';

/**
 * 背景：测试需要可复现的乱序，页面需要真随机。
 * 设计意图：用 mulberry32 做种子随机数，周期足够长，实现只有几行，不引入依赖。
 * 约束：返回的函数每次产出 [0, 1) 的浮点数；同一个种子序列完全一致。
 */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 背景：题目顺序和选项顺序每次进入都要打乱，防止背题和位置偏差。
 * 设计意图：Fisher-Yates 原地洗牌后返回新数组，源数据保持不变。
 *           源数据不变是硬要求，源数据是模块级常量，被改一次后面所有会话都错。
 * 约束：rng 必须产出 [0, 1)。不传时用 Math.random。
 */
export function shuffle(list, rng = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 背景：选项乱序后，同一个极的两种表述可能挨在一起，一眼能看出它们是一伙的。
 * 设计意图：洗完牌再做一次重排，让相邻选项的键尽量不同。贪心策略：每次从
 *           剩余里挑一个键不等于上一个的；有多余时优先挑剩余最多的那一组。
 *           当最大键数量超过总数一半时无解，原样返回。
 * 约束：返回新数组，元素是原集合的排列；keyOf 缺省取选项的 pole。
 */
export function separateAdjacent(list, keyOf = (item) => item.pole) {
  const remaining = new Map();
  for (const item of list) {
    const key = keyOf(item);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  const limit = Math.ceil(list.length / 2);
  for (const size of remaining.values()) {
    if (size > limit) {
      return list.slice();
    }
  }
  const out = [];
  let previous = null;
  for (let i = 0; i < list.length; i += 1) {
    const lastRound = i === list.length - 1;
    let candidates = [...remaining.keys()].filter((key) => key !== previous);
    if (candidates.length === 0) {
      return list.slice();
    }
    let key;
    if (lastRound) {
      key = candidates[0];
    } else {
      key = candidates.reduce((a, b) => (remaining.get(b) > remaining.get(a) ? b : a));
    }
    remaining.set(key, remaining.get(key) - 1);
    if (remaining.get(key) === 0) {
      remaining.delete(key);
    }
    previous = key;
    out.push(list.find((item) => keyOf(item) === key && !out.includes(item)));
  }
  return out;
}

/**
 * 背景：答题区要按四段渲染，题目和选项都要乱序，页面拿到的模型必须自洽。
 * 设计意图：在这里一次做完打乱和分段，页面直接照着 sections 渲染，不再自己排序。
 *           雷点扫描的 12 项同样乱序，以上都不雷固定留在最后，它排中间会让人误选。
 * 约束：返回的每个选项都带 pole，计分键跟着选项走；sections 的顺序固定为
 *       三段二选一加一段扫描，total 等于 21。
 */
export function createQuiz(rng = Math.random) {
  const pool = shuffle(QUESTIONS, rng);
  const sections = [];
  let offset = 0;
  SECTION_SIZES.forEach((size, index) => {
    const slice = pool.slice(offset, offset + size);
    offset += size;
    sections.push({
      kind: 'choice',
      index,
      title: SECTION_TITLES[index],
      questions: slice.map((question) => ({
        id: question.id,
        dim: question.dim,
        prompt: question.prompt,
        options: separateAdjacent(shuffle(question.options, rng)),
      })),
    });
  });
  sections.push({
    kind: 'scan',
    index: sections.length,
    title: '雷点扫描',
    prompt: SCAN_PROMPT,
    landmines: shuffle(LANDMINES, rng),
    none: NONE_OPTION,
  });
  return { sections, total: QUESTIONS.length + 1 };
}

/**
 * 背景：用户没答完就点生成时，页面要滚到第一道空题并聚焦。
 * 设计意图：只找第一道，不做批量校验。批量校验留给 score，score 缺答直接抛错。
 * 约束：扫描题只要勾了任意一项就算答完，包括以上都不雷。
 *       返回 { kind, id, sectionIndex }，全部答完返回 null。
 */
export function firstUnanswered(quiz, answers) {
  for (const section of quiz.sections) {
    if (section.kind === 'choice') {
      for (const question of section.questions) {
        if (typeof answers?.[question.id] !== 'string' || answers[question.id] === '') {
          return { kind: 'choice', id: question.id, sectionIndex: section.index };
        }
      }
    } else if (!Array.isArray(answers?.[SCAN_KEY]) || answers[SCAN_KEY].length === 0) {
      return { kind: 'scan', id: SCAN_KEY, sectionIndex: section.index };
    }
  }
  return null;
}

/**
 * 背景：21 题答完要出雷型，这是整个站的核心计算。
 * 设计意图：四维各自数票，多数决出极，四个极拼成键查表得基础雷型。
 *           雷点命中数再门控一次：0 个是排雷兵，12 个是雷区本身，其余沿用基础雷型。
 *           hits 按雷点原始顺序排好，结果页的雷区分布图直接照着画。
 * 约束：答案不完整、计分键不认识、雷点 id 不认识，都抛错，不做容错推断。
 *       5 题不会平局，万一平局说明数据被改坏，同样抛错。
 */
export function score(answers) {
  const missing = QUESTIONS.filter(
    (question) => typeof answers?.[question.id] !== 'string' || answers[question.id] === '',
  ).map((question) => question.id);
  if (missing.length > 0) {
    throw new Error(`答案不完整，缺 ${missing.join('、')}`);
  }
  const scan = answers[SCAN_KEY];
  if (!Array.isArray(scan)) {
    throw new Error('答案不完整，缺雷点扫描');
  }

  const dims = {};
  for (const dimension of DIMENSIONS) {
    const [first, second] = dimension.poles.map((pole) => pole.key);
    const count = { [first]: 0, [second]: 0 };
    for (const question of QUESTIONS) {
      if (question.dim !== dimension.key) continue;
      const picked = answers[question.id];
      if (!(picked in count)) {
        throw new Error(`题目 ${question.id} 的计分键 ${picked} 不属于维度 ${dimension.key}`);
      }
      count[picked] += 1;
    }
    if (count[first] === count[second]) {
      throw new Error(`维度 ${dimension.key} 票数平局，数据已损坏`);
    }
    dims[dimension.key] = { [first]: count[first], [second]: count[second], winner: count[first] > count[second] ? first : second };
  }

  const key = DIMENSIONS.map((dimension) => dims[dimension.key].winner).join('-');
  const base = TYPE_CODES[key];
  if (!base) {
    throw new Error(`雷型键 ${key} 查不到代号`);
  }

  const known = new Set(LANDMINES.map((landmine) => landmine.id));
  for (const id of scan) {
    if (id !== NONE_OPTION.id && !known.has(id)) {
      throw new Error(`雷点 id ${id} 不存在`);
    }
  }
  const picked = scan.includes(NONE_OPTION.id)
    ? []
    : LANDMINES.filter((landmine) => scan.includes(landmine.id)).map((landmine) => landmine.id);

  const hitCount = picked.length;
  const hidden = hitCount === 0 ? 'EOD' : hitCount === MAX_HITS ? 'FIELD' : null;
  return {
    type: hidden ?? base,
    base,
    hidden,
    dims,
    hits: picked,
    hitCount,
    density: hitCount / MAX_HITS,
  };
}

/**
 * 背景：分享链接要能被一眼看出改过，也要让自相矛盾的参数进不了结果页。
 * 设计意图：FNV-1a 32 位哈希取低 12 位，输出三位小写十六进制。
 *           三位足够拦手滑和随手改，又不至于把链接撑长。
 * 约束：同一个 type 加 hitCount 永远得到同一个值。
 *       12 位空间里 192 种组合必然有碰撞，所以它只做一致性校验，不做唯一性保证。
 */
export function checksum(type, hitCount) {
  const text = `${type}:${hitCount}:${LINK_SALT}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash & 0xfff).toString(16).padStart(3, '0');
}

/**
 * 背景：结果页要给出可复制的分享链接。
 * 设计意图：只带雷型代号、命中数和校验位三项。链接越短，被社交软件截断的概率越低。
 * 约束：返回以问号开头的查询串，页面自己拼在站点地址后面。
 *       调用方传的是 score 的返回值。
 */
export function encodeLink(result) {
  const params = new URLSearchParams({
    t: result.type,
    d: String(result.hitCount),
    x: checksum(result.type, result.hitCount),
  });
  return `?${params.toString()}`;
}

/**
 * 背景：有人点开分享链接时要直接看到对方的结果，参数有问题时要回退到首页。
 * 设计意图：依次校验代号、命中数、两者是否自洽、校验位，任何一项不过都返回失败原因。
 *           自洽规则和 score 的门控一致：0 个只能是排雷兵，12 个只能是雷区本身，
 *           隐藏型只认自己的命中数，普通雷型的命中数必须在 1 到 11 之间。
 * 约束：入参是查询串或 URLSearchParams，不接受完整网址。
 *       参数区分大小写，命中数不接受前导零和正负号。
 *       没有 t 参数返回 missing，调用方据此判断这不是分享链接。
 */
export function decodeLink(input) {
  const params = input instanceof URLSearchParams ? input : new URLSearchParams(input);
  const type = params.get('t');
  if (type === null) {
    return { ok: false, reason: 'missing' };
  }
  const known = Object.values(TYPE_CODES).includes(type) || type in HIDDEN_CODES;
  if (!known) {
    return { ok: false, reason: 'type' };
  }
  const raw = params.get('d');
  if (raw === null || !/^(0|[1-9][0-9]?)$/.test(raw)) {
    return { ok: false, reason: 'hits' };
  }
  const hitCount = Number(raw);
  if (hitCount > MAX_HITS) {
    return { ok: false, reason: 'hits' };
  }
  const required = HIDDEN_CODES[type];
  const consistent =
    required === undefined ? hitCount > 0 && hitCount < MAX_HITS : hitCount === required;
  if (!consistent) {
    return { ok: false, reason: 'conflict' };
  }
  if (params.get('x') !== checksum(type, hitCount)) {
    return { ok: false, reason: 'checksum' };
  }
  return { ok: true, type, hitCount };
}
