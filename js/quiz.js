/**
 * 背景：答题区要按四段堆叠渲染，每段答完点继续才展开下一段，已答的题留在页面上可以改。
 *       顶部吸顶 21 格进度格，答一题翻开一格。
 * 设计意图：本文件只管渲染和把用户动作转成回调，不保存答案、不切视图。
 *           状态由 main.js 持有，变化后调用 sync 原地更新，不整段重绘，
 *           这样点选项时滚动位置和焦点都不动。
 *           渲染只在换了一套乱序题目时发生，刷新页面恢复进度走的是 sync。
 * 约束：选项按钮上带 data-pole，计分键跟着选项走，乱序后点击拿到的仍是这个键。
 *       以上都不雷与 12 个雷点互斥，勾选逻辑在 nextScan 里。
 *       题干和选项文案来自题库，插入页面时统一转义。
 */

import { SCAN_KEY } from './engine.js';
import { LANDMINES, NONE_OPTION } from './data/questions.js';

const CHECK_ICON = '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>';
const MINE_ICON = '<svg class="icon" aria-hidden="true"><use href="#i-mine"/></svg>';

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
 * 背景：main.js 持有题目乱序、答案和已展开的段数，这里负责把它们画出来。
 * 设计意图：render 重建整段 DOM，只在换了一套乱序题目时调用；
 *           sync 原地同步答案和展开状态，每次答题都调用，开销很小。
 *           事件用根节点委托，重建 DOM 不用重新绑定。
 * 约束：root 是 #quiz-sections，cells 是 #progress-cells，count 是 #progress-count。
 *       onAnswer(questionId, pole)、onScan(ids)、onUnlock(nextIndex) 由调用方提供。
 *       focusQuestion 的 delay 毫秒用于等展开动画结束，调用方在刚展开了一段时传 360。
 */
export function createQuizView({ root, cells, count, onAnswer, onScan, onUnlock }) {
  let state = null;
  let order = [];
  let cellList = [];
  let sections = [];

  function build() {
    order = [];
    const parts = [];
    state.quiz.sections.forEach((section, index) => {
      let body = '';
      let total = 0;
      if (section.kind === 'choice') {
        total = section.questions.length;
        body = section.questions
          .map((question) => {
            order.push(question.id);
            const number = String(order.length).padStart(2, '0');
            const options = question.options
              .map(
                (option) =>
                  `<button type="button" class="option" role="radio" aria-checked="false" data-q="${question.id}" data-pole="${option.pole}">` +
                  `<span>${escapeHtml(option.text)}</span><span class="option-mark">${CHECK_ICON}</span></button>`,
              )
              .join('');
            return (
              `<div class="q" data-q="${question.id}" role="radiogroup" aria-labelledby="q-label-${question.id}">` +
              `<p class="q-prompt" id="q-label-${question.id}"><span class="q-num">${number}</span>${escapeHtml(question.prompt)}</p>` +
              `<div class="q-options">${options}</div></div>`
            );
          })
          .join('');
        body += `<div class="section-foot"><button type="button" class="btn btn-secondary" data-continue="${index + 1}" disabled>继续</button></div>`;
      } else {
        order.push(SCAN_KEY);
        total = section.landmines.length;
        const mines = section.landmines
          .map(
            (landmine) =>
              `<button type="button" class="mine-option" aria-pressed="false" data-mine="${landmine.id}">` +
              `<span>${escapeHtml(landmine.text)}</span>${MINE_ICON}</button>`,
          )
          .join('');
        body =
          `<p class="q-prompt"><span class="q-num">${String(order.length).padStart(2, '0')}</span>${escapeHtml(section.prompt)}</p>` +
          `<div class="scan-grid" role="group" aria-label="雷点">${mines}</div>` +
          `<button type="button" class="mine-option" aria-pressed="false" data-mine="${NONE_OPTION.id}">` +
          `<span>${escapeHtml(section.none.text)}</span>${MINE_ICON}</button>`;
      }
      parts.push(
        `<section class="quiz-section" data-index="${index}" aria-labelledby="section-title-${index}">` +
          `<header class="section-head"><h2 class="section-title" id="section-title-${index}">${escapeHtml(section.title)}</h2>` +
          `<span class="section-count"></span></header>` +
          `<div class="section-body"><div class="section-clip"><div class="section-content">${body}</div></div></div></section>`,
      );
    });
    root.innerHTML = parts.join('');
    cells.innerHTML = order.map(() => '<li class="progress-cell"><span></span></li>').join('');
    cells.setAttribute('aria-hidden', 'true');
    cellList = [...cells.children];
    sections = [...root.querySelectorAll('.quiz-section')].map((element, index) => {
      const source = state.quiz.sections[index];
      return {
        element,
        kind: source.kind,
        total: source.kind === 'choice' ? source.questions.length : source.landmines.length,
        count: element.querySelector('.section-count'),
        body: element.querySelector('.section-body'),
        foot: element.querySelector('.section-foot'),
        continueButton: element.querySelector('[data-continue]'),
        questions: [...element.querySelectorAll('.q')].map((block) => block.dataset.q),
      };
    });
  }

  function sync() {
    const { answers, unlocked } = state;
    let done = 0;
    order.forEach((id, index) => {
      const answered = isAnswered(answers, id);
      cellList[index].classList.toggle('is-done', answered);
      if (answered) done += 1;
    });
    count.textContent = `已答 ${done} / ${order.length}`;

    for (const button of root.querySelectorAll('.option')) {
      button.setAttribute('aria-checked', String(answers[button.dataset.q] === button.dataset.pole));
    }
    const scan = Array.isArray(answers[SCAN_KEY]) ? answers[SCAN_KEY] : [];
    for (const button of root.querySelectorAll('.mine-option')) {
      button.setAttribute('aria-pressed', String(scan.includes(button.dataset.mine)));
    }

    sections.forEach((section, index) => {
      const locked = index >= unlocked;
      section.element.classList.toggle('is-locked', locked);
      section.body.inert = locked;
      if (locked) {
        section.count.textContent = '答完上一段展开';
        return;
      }
      if (section.kind === 'scan') {
        const hits = scan.filter((id) => id !== NONE_OPTION.id).length;
        section.count.textContent = `命中 ${hits} / ${section.total}`;
        return;
      }
      const answered = section.questions.filter((id) => isAnswered(answers, id)).length;
      section.count.textContent = `${answered} / ${section.total}`;
      section.continueButton.disabled = answered !== section.total;
      section.foot.hidden = unlocked > index + 1;
    });
  }

  root.addEventListener('click', (event) => {
    const option = event.target.closest('.option');
    if (option) {
      onAnswer(option.dataset.q, option.dataset.pole);
      return;
    }
    const mine = event.target.closest('.mine-option');
    if (mine) {
      onScan(nextScan(state.answers[SCAN_KEY], mine.dataset.mine));
      return;
    }
    const next = event.target.closest('[data-continue]');
    if (next && !next.disabled) {
      onUnlock(Number(next.dataset.continue));
    }
  });

  return {
    render(next) {
      state = next;
      build();
      sync();
    },
    sync(next) {
      state = next;
      sync();
    },
    scrollToSection(index) {
      sections[index].element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    focusQuestion(id, delay = 0) {
      const block =
        id === SCAN_KEY ? sections[sections.length - 1].element : root.querySelector(`.q[data-q="${id}"]`);
      const target = id === SCAN_KEY ? block.querySelector('.mine-option') : block.querySelector('.option');
      const run = () => {
        block.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.focus({ preventScroll: true });
      };
      if (delay > 0) {
        setTimeout(run, delay);
      } else {
        run();
      }
    },
  };
}
