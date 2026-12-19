/**
 * 背景：答题区采用渐进式披露，一次只显示一题。用户 2026-12-20 指示：21 道题改成
 *       每次只答一题，同时兼顾方便阅读。吸顶进度格、上一题返回、题卡上的段名与题号
 *       共同承担阅读上下文。
 * 设计意图：本文件只管渲染和把用户动作转成回调，不保存答案、不切视图。
 *           状态由 main.js 持有，变化后调用 sync 原地更新当前题卡的选中态和进度格。
 *           renderCard 只重建当前一张题卡，每次切换带淡入上移动画。
 *           二选一选中后停 320 毫秒让反馈可见，再自动前进；期间用户点了上一题就取消前进。
 *           回看已答题时出现下一题按钮，不改答案也能跳过。
 *           雷点扫描是最后一屏：12 项多选加互斥的以上都不雷，点生成雷型卡交回调。
 * 约束：选项按钮带 data-pole，计分键跟着选项走；以上都不雷与雷点互斥在 nextScan 里。
 *       题干与选项来自题库静态数据，插入页面前统一转义。
 *       回调：onAnswer(id, pole)、onScan(ids)、onNavigate(index)、onGenerate()。
 */

import { SCAN_KEY } from './engine.js';
import { LANDMINES, NONE_OPTION } from './data/questions.js';

const CHECK_ICON = '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>';
const MINE_ICON = '<svg class="icon" aria-hidden="true"><use href="#i-mine"/></svg>';
const ADVANCE_DELAY = 320;

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
}

/**
 * 背景：雷点扫描是多选，另有一个互斥的以上都不雷。
 * 设计意图：勾以上都不雷时清空其他项，勾其他项时去掉以上都不雷。
 *           返回值按雷点原始顺序排好，结果页的雷区分布图直接照着画。
 * 约束：入参是当前勾选的 id 数组，出参是新数组，不改入参。
 */
function nextScan(current, id) {
  if (id === NONE_OPTION.id) {
    return [NONE_OPTION.id];
  }
  const picked = new Set(current.filter((item) => item !== NONE_OPTION.id));
  if (picked.has(id)) {
    picked.delete(id);
  } else {
    picked.add(id);
  }
  return LANDMINES.filter((landmine) => picked.has(landmine.id)).map((landmine) => landmine.id);
}

function isAnswered(answers, id) {
  if (id === SCAN_KEY) {
    return Array.isArray(answers[SCAN_KEY]) && answers[SCAN_KEY].length > 0;
  }
  return typeof answers[id] === 'string' && answers[id] !== '';
}

/**
 * 背景：main.js 持有题目乱序、答案和当前题号，这里负责把它们画出来。
 * 设计意图：render 把 21 个条目拍平成数组，建进度格，再画当前一张题卡。
 *           go 题时整卡重建，动画走 CSS 的 q-in；sync 只改类名与 aria，不重建。
 * 约束：root 是 #quiz-stage，cells 是 #progress-cells，count 是 #progress-count。
 */
export function createQuizView({ root, cells, count, onAnswer, onScan, onNavigate, onGenerate }) {
  let state = null;
  let items = [];
  let cellList = [];
  let advanceToken = 0;
  // 同一个极有两种表述，选中的是哪一种要单独记，否则回看时同极选项会一起亮。
  // 键是题目 id，值是选项在题卡里的下标；刷新恢复后没有记录，回落到该极第一个表述。
  const pickedIndex = new Map();

  function flatten() {
    items = [];
    for (const section of state.quiz.sections) {
      if (section.kind === 'choice') {
        for (const question of section.questions) {
          items.push({ kind: 'choice', title: section.title, question });
        }
      } else {
        items.push({ kind: 'scan', title: section.title, section });
      }
    }
  }

  function renderCard() {
    const index = Math.min(Math.max(state.current, 0), items.length - 1);
    state.current = index;
    const item = items[index];
    let body = '';
    let controls = index > 0 ? '<button type="button" class="btn btn-ghost" data-nav="-1">上一题</button>' : '';
    if (item.kind === 'choice') {
      const question = item.question;
      const options = question.options
        .map(
          (option, position) =>
            `<button type="button" class="option" role="radio" aria-checked="false" data-q="${question.id}" data-pole="${option.pole}" data-oi="${position}">` +
            `<span>${escapeHtml(option.text)}</span><span class="option-mark">${CHECK_ICON}</span></button>`,
        )
        .join('');
      body =
        `<div class="q" role="radiogroup" aria-labelledby="q-label">` +
        `<p class="q-prompt" id="q-label">${escapeHtml(question.prompt)}</p>` +
        `<div class="q-options">${options}</div></div>`;
      if (isAnswered(state.answers, question.id)) {
        controls += '<button type="button" class="btn btn-secondary" data-nav="1">下一题</button>';
      }
    } else {
      const section = item.section;
      const mines = section.landmines
        .map(
          (landmine) =>
            `<button type="button" class="mine-option" aria-pressed="false" data-mine="${landmine.id}">` +
            `<span>${escapeHtml(landmine.text)}</span>${MINE_ICON}</button>`,
        )
        .join('');
      body =
        `<div class="q" role="group" aria-labelledby="q-label">` +
        `<p class="q-prompt" id="q-label">${escapeHtml(section.prompt)}</p>` +
        `<div class="scan-grid" role="group" aria-label="雷点">${mines}</div>` +
        `<button type="button" class="mine-option" aria-pressed="false" data-mine="${NONE_OPTION.id}">` +
        `<span>${escapeHtml(section.none.text)}</span>${MINE_ICON}</button></div>`;
      controls += '<button type="button" class="btn btn-primary" data-generate>生成雷型卡</button>';
    }
    root.innerHTML =
      `<section class="quiz-card" data-index="${index}" aria-labelledby="q-label">` +
      `<p class="q-kicker">${escapeHtml(item.title)} · 第 ${index + 1} 题</p>${body}` +
      `<div class="quiz-controls">${controls}</div></section>`;
  }

  function sync() {
    const { answers } = state;
    let done = 0;
    items.forEach((item, index) => {
      const id = item.kind === 'choice' ? item.question.id : SCAN_KEY;
      const answered = isAnswered(answers, id);
      cellList[index].classList.toggle('is-done', answered);
      if (answered) done += 1;
    });
    count.textContent = `已答 ${done} / ${items.length}`;

    // 每道题内按题目 id 分组，只在答案极匹配的选项里点亮被选中的那一个表述
    const groups = new Map();
    for (const button of root.querySelectorAll('.option')) {
      const qid = button.dataset.q;
      if (!groups.has(qid)) groups.set(qid, []);
      groups.get(qid).push(button);
    }
    for (const [qid, buttons] of groups) {
      const answer = answers[qid];
      const wanted = pickedIndex.get(qid);
      const match = buttons.map((button) => answer === button.dataset.pole);
      const first = match.indexOf(true);
      buttons.forEach((button, position) => {
        const chosen = match[position] && (wanted === undefined ? position === first : wanted === position);
        button.setAttribute('aria-checked', String(chosen));
      });
    }
    const scan = Array.isArray(answers[SCAN_KEY]) ? answers[SCAN_KEY] : [];
    for (const button of root.querySelectorAll('.mine-option')) {
      button.setAttribute('aria-pressed', String(scan.includes(button.dataset.mine)));
    }
  }

  function go(next) {
    const target = Math.min(Math.max(next, 0), items.length - 1);
    if (target === state.current) {
      return;
    }
    state.current = target;
    onNavigate(target);
    renderCard();
    sync();
  }

  root.addEventListener('click', (event) => {
    const option = event.target.closest('.option');
    if (option) {
      const from = state.current;
      pickedIndex.set(option.dataset.q, Number(option.dataset.oi));
      onAnswer(option.dataset.q, option.dataset.pole);
      const token = ++advanceToken;
      setTimeout(() => {
        if (advanceToken === token && state.current === from) {
          go(from + 1);
        }
      }, ADVANCE_DELAY);
      return;
    }
    const mine = event.target.closest('.mine-option');
    if (mine) {
      onScan(nextScan(state.answers[SCAN_KEY], mine.dataset.mine));
      return;
    }
    const nav = event.target.closest('[data-nav]');
    if (nav) {
      advanceToken += 1;
      go(state.current + Number(nav.dataset.nav));
      return;
    }
    if (event.target.closest('[data-generate]')) {
      onGenerate();
    }
  });

  return {
    render(next) {
      state = next;
      pickedIndex.clear();
      flatten();
      cells.innerHTML = items.map(() => '<li class="progress-cell"><span></span></li>').join('');
      cells.setAttribute('aria-hidden', 'true');
      cellList = [...cells.children];
      state.current = Math.min(Math.max(state.current, 0), items.length - 1);
      renderCard();
      sync();
    },
    sync(next) {
      state = next;
      sync();
    },
    /** 题目 id 到拍平后位置的映射，校验跳回第一道空题时用。 */
    indexOf(id) {
      return items.findIndex((item) => (item.kind === 'choice' ? item.question.id : SCAN_KEY) === id);
    },
    jumpTo(index) {
      state.current = index;
      renderCard();
      sync();
      const target = root.querySelector('.option, .mine-option');
      if (target) {
        target.focus({ preventScroll: true });
      }
    },
  };
}
