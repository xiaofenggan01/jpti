/**
 * 背景：页面有首页、答题区、结果区、分享视图四个视图，本文件是唯一入口。
 *       它持有乱序后的题目、答案和已展开的段数，负责视图切换、分享参数路由和会话存储。
 * 设计意图：状态只有一份，存在 sessionStorage 里，刷新页面按同一套乱序恢复进度。
 *           storage 不可用时退到内存态，并在答题区顶部提示刷新会丢答案。
 *           结果页和分享卡的代码在答完题或打开分享链接时才加载，首页和答题区不等它。
 * 约束：分享链接参数不合法时一律回退到首页并提示，不进答题区。
 *       结果模块的接口是 renderResult(root, result)、renderShared(root, link)、
 *       openCard(result)、copyLink(result)，后两个在 js/share.js。
 *       导入路径带版本号，改完脚本后无头浏览器不会测到旧文件。
 */

import { createQuiz, firstUnanswered, score, decodeLink, SCAN_KEY } from './engine.js';
import { QUESTIONS, LANDMINES, NONE_OPTION } from './data/questions.js';
import { TYPES, TYPE_ORDER } from './data/types.js';
import { stickerSvg } from './stickers.js';
import { createQuizView } from './quiz.js';

const STORAGE_KEY = 'jpti.session.v1';
const VERSION = '20261219';
const TOTAL = QUESTIONS.length + 1;
const SECTION_COUNT = 4;

const byId = (id) => document.getElementById(id);

const dom = {
  views: {
    home: byId('view-home'),
    quiz: byId('view-quiz'),
    result: byId('view-result'),
    shared: byId('view-shared'),
  },
  wall: byId('sticker-wall'),
  start: byId('btn-start'),
  backHome: byId('btn-back-home'),
  submit: byId('btn-submit'),
  form: byId('quiz-form'),
  cells: byId('progress-cells'),
  count: byId('progress-count'),
  result: byId('result'),
  shared: byId('shared'),
  saveCard: byId('btn-save-card'),
  copyLink: byId('btn-copy-link'),
  retry: byId('btn-retry'),
  tryIt: byId('btn-try'),
  toast: byId('toast'),
};

const state = {
  quiz: null,
  answers: null,
  unlocked: 1,
  persistent: true,
};

let view = null;
let currentResult = null;
let resultModules = null;
let toastTimer = 0;

const notice = document.createElement('p');
notice.className = 'notice';
notice.hidden = true;
notice.textContent = '当前浏览器不允许保存进度，刷新页面会丢答案。';
dom.form.parentNode.insertBefore(notice, dom.form);

function toast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('is-on'), 2600);
}

function showNotice() {
  notice.hidden = false;
}

/**
 * 背景：存进去的进度可能来自旧版题库，也可能被改坏，直接用会让页面算错分或报错。
 * 设计意图：恢复前逐项核对：题目和选项必须与当前题库逐字一致，答案只认题库里的键。
 *           任何一项对不上就整份丢弃，重新出一套乱序题目。
 * 约束：只做结构核对，不修正。宁可丢进度，不能带着坏数据进答题区。
 */
function isUsableSession(saved) {
  if (!saved || saved.v !== 1 || !saved.quiz || !saved.answers) {
    return false;
  }
  const sections = saved.quiz.sections;
  if (!Array.isArray(sections) || sections.length !== SECTION_COUNT) {
    return false;
  }
  const scan = sections[SECTION_COUNT - 1];
  if (!scan || scan.kind !== 'scan' || !Array.isArray(scan.landmines) || scan.landmines.length !== LANDMINES.length) {
    return false;
  }
  const seen = new Set();
  for (const section of sections.slice(0, -1)) {
    if (section.kind !== 'choice' || !Array.isArray(section.questions)) {
      return false;
    }
    for (const question of section.questions) {
      const source = QUESTIONS.find((item) => item.id === question.id);
      if (!source || seen.has(question.id) || !Array.isArray(question.options)) {
        return false;
      }
      seen.add(question.id);
      const expected = source.options.map((option) => `${option.pole}:${option.text}`).sort().join('|');
      const actual = question.options.map((option) => `${option.pole}:${option.text}`).sort().join('|');
      if (question.options.length !== source.options.length || expected !== actual) {
        return false;
      }
    }
  }
  if (seen.size !== QUESTIONS.length) {
    return false;
  }
  for (const [key, value] of Object.entries(saved.answers)) {
    if (key === SCAN_KEY) {
      const known = value.every((id) => id === NONE_OPTION.id || LANDMINES.some((landmine) => landmine.id === id));
      if (!Array.isArray(value) || !known) {
        return false;
      }
    } else if (!QUESTIONS.some((question) => question.id === key && question.options.some((option) => option.pole === value))) {
      return false;
    }
  }
  return true;
}

function readSession() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn('[jpti] 读取进度失败，本次不保存进度', error);
    state.persistent = false;
    return null;
  }
}

function writeSession() {
  if (!state.persistent) {
    return;
  }
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ v: 1, quiz: state.quiz, answers: state.answers, unlocked: state.unlocked }),
    );
  } catch (error) {
    console.warn('[jpti] 保存进度失败，本次不保存进度', error);
    state.persistent = false;
    showNotice();
  }
}

function startNewSession() {
  state.quiz = createQuiz();
  state.answers = { [SCAN_KEY]: [] };
  state.unlocked = 1;
  writeSession();
}

function restoreSession() {
  const saved = readSession();
  if (saved && isUsableSession(saved)) {
    state.quiz = saved.quiz;
    state.answers = saved.answers;
    state.unlocked = Number.isInteger(saved.unlocked) ? Math.min(Math.max(saved.unlocked, 1), SECTION_COUNT) : 1;
    return;
  }
  startNewSession();
}

function answeredCount() {
  let done = QUESTIONS.filter((question) => typeof state.answers[question.id] === 'string' && state.answers[question.id] !== '').length;
  if (state.answers[SCAN_KEY].length > 0) {
    done += 1;
  }
  return done;
}

function setView(name) {
  for (const [key, element] of Object.entries(dom.views)) {
    element.hidden = key !== name;
  }
  window.scrollTo(0, 0);
}

function refreshHome() {
  dom.start.childNodes[0].nodeValue = answeredCount() === TOTAL ? '查看雷型卡' : '开始排雷';
}

/**
 * 背景：结果页和分享卡只在答完题或打开分享链接时用得到。
 * 设计意图：按需加载，首页和答题区不等这份代码。加载失败时下次点击会重试。
 * 约束：两个模块一起加载，任一个失败都算失败，由调用方提示用户。
 */
async function loadResultModules() {
  if (!resultModules) {
    const [result, share] = await Promise.all([
      import(`./result.js?v=${VERSION}`),
      import(`./share.js?v=${VERSION}`),
    ]);
    resultModules = {
      renderResult: result.renderResult,
      renderShared: result.renderShared,
      openCard: share.openCard,
      copyLink: share.copyLink,
    };
  }
  return resultModules;
}

async function openResult() {
  let modules;
  try {
    modules = await loadResultModules();
  } catch (error) {
    console.error('[jpti] 结果页模块加载失败', error);
    toast('结果页加载失败，请刷新重试。');
    return;
  }
  currentResult = score(state.answers);
  modules.renderResult(dom.result, currentResult);
  setView('result');
}

async function openShared(link) {
  let modules;
  try {
    modules = await loadResultModules();
  } catch (error) {
    console.error('[jpti] 结果页模块加载失败', error);
    toast('结果页加载失败，请刷新重试。');
    refreshHome();
    setView('home');
    return;
  }
  modules.renderShared(dom.shared, link);
  setView('shared');
}

function submit() {
  const missing = firstUnanswered(state.quiz, state.answers);
  if (!missing) {
    openResult();
    return;
  }
  const needed = missing.sectionIndex + 1;
  const revealed = state.unlocked < needed;
  if (revealed) {
    state.unlocked = needed;
    writeSession();
    view.sync(state);
  }
  view.focusQuestion(missing.id, revealed ? 360 : 0);
  toast(`还有 ${TOTAL - answeredCount()} 题没答`);
}

function restart() {
  startNewSession();
  view.render(state);
  setView('quiz');
}

function route() {
  const link = decodeLink(window.location.search);
  if (link.ok) {
    openShared(link);
    return;
  }
  if (link.reason !== 'missing') {
    toast('这个分享链接不完整或被改过，已回到首页。');
    refreshHome();
    setView('home');
    return;
  }
  const done = answeredCount();
  if (done > 0 && done < TOTAL) {
    setView('quiz');
    return;
  }
  refreshHome();
  setView('home');
}

function init() {
  dom.wall.innerHTML = TYPE_ORDER.map((code) => stickerSvg(TYPES[code].sticker, { size: 96 })).join('');
  restoreSession();
  if (!state.persistent) {
    showNotice();
  }

  view = createQuizView({
    root: byId('quiz-sections'),
    cells: dom.cells,
    count: dom.count,
    onAnswer(id, pole) {
      state.answers[id] = pole;
      writeSession();
      view.sync(state);
    },
    onScan(ids) {
      state.answers[SCAN_KEY] = ids;
      writeSession();
      view.sync(state);
    },
    onUnlock(next) {
      state.unlocked = Math.max(state.unlocked, next + 1);
      writeSession();
      view.sync(state);
      view.scrollToSection(next);
    },
  });
  view.render(state);

  dom.start.addEventListener('click', () => {
    if (answeredCount() === TOTAL) {
      openResult();
    } else {
      setView('quiz');
    }
  });
  dom.backHome.addEventListener('click', () => {
    refreshHome();
    setView('home');
  });
  dom.submit.addEventListener('click', submit);
  dom.form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit();
  });
  dom.retry.addEventListener('click', restart);
  dom.tryIt.addEventListener('click', restart);
  dom.saveCard.addEventListener('click', () => {
    if (currentResult && resultModules) {
      resultModules.openCard(currentResult);
    }
  });
  dom.copyLink.addEventListener('click', async () => {
    if (!currentResult || !resultModules) {
      return;
    }
    const copied = await resultModules.copyLink(currentResult);
    toast(copied ? '链接已复制，去发给朋友吧。' : '复制失败，请手动复制地址栏里的链接。');
  });

  route();
}

init();
