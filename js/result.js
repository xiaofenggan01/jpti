/**
 * 背景：答完 21 题要出雷型页，别人打开分享链接要直接看到对方的雷型。
 * 设计意图：两处渲染都走同一组拼装函数，区别只在本人结果多两块：雷区分布图和四维倾向。
 *           分享链接只带代号和命中数，画不出这两块，所以分享视图不画。
 *           雷型页的类名是 css/jpti.css 头部注释里写好的渲染契约，这里按契约输出。
 * 约束：文案全部来自 js/data/types.js 和 js/data/questions.js，是静态数据，不含用户输入。
 *       隐藏型覆盖四维结果，所以隐藏型不画四维倾向。
 *       渲染是整段替换 root 的内容，调用方负责切视图和滚到页顶。
 */

import { TYPES, TYPE_ORDER, ANALYSIS_LABELS } from './data/types.js';
import { DIMENSIONS, LANDMINES } from './data/questions.js';
import { stickerSvg } from './stickers.js';

const MINE_ICON = '<svg class="icon" aria-hidden="true"><use href="#i-mine"/></svg>';

/** 雷型卡：贴纸、代号、名称、一句话、地雷浓度和拆除难度。本人结果和分享视图共用。 */
function typeCardHtml(type, hitCount) {
  const density = Math.round((hitCount / LANDMINES.length) * 100);
  return (
    '<article class="type-card">' +
    `<div class="type-card-sticker">${stickerSvg(type.sticker, { size: 136, label: `${type.name}贴纸` })}</div>` +
    '<div class="type-card-body">' +
    `<p class="type-code">${type.code}</p>` +
    `<h1 class="type-name">${type.name}</h1>` +
    `<p class="type-line">${type.line}</p>` +
    `<p class="type-meta"><span class="type-meta-item">地雷浓度 <span class="num">${density}</span>%</span>` +
    `<span class="type-meta-item">拆除难度 <span class="num">${type.level}</span> / 5</span></p>` +
    '</div></article>'
  );
}

/** 雷区分布图：12 个雷点按原始顺序排，命中的亮雷图标。 */
function mineGridHtml(hits) {
  const cells = LANDMINES.map((landmine) => {
    const hit = hits.includes(landmine.id);
    const state = hit ? '已命中' : '没命中';
    return (
      `<li class="mine-cell${hit ? ' is-hit' : ''}">` +
      `<span>${landmine.text}<span class="sr-only">，${state}</span></span>${MINE_ICON}</li>`
    );
  }).join('');
  return (
    '<section class="block">' +
    '<h2 class="block-title">你的雷区</h2>' +
    `<ul class="mine-grid">${cells}</ul>` +
    `<p class="block-note">命中 <span class="num">${hits.length}</span> / ${LANDMINES.length}</p>` +
    '</section>'
  );
}

/** 四维倾向：每维一条条形，条形从左极画到右极，占多数的一极加粗。 */
function dimListHtml(dims) {
  const items = DIMENSIONS.map((dimension) => {
    const [first, second] = dimension.poles;
    const score = dims[dimension.key];
    const firstCount = score[first.key];
    const secondCount = score[second.key];
    const percent = Math.round((firstCount / (firstCount + secondCount)) * 100);
    const firstWins = score.winner === first.key;
    const label = `${dimension.name}：${first.label} ${firstCount} 票，${second.label} ${secondCount} 票`;
    return (
      '<li class="dim">' +
      `<span class="dim-name">${dimension.name}</span>` +
      `<span class="dim-bar" role="img" aria-label="${label}"><span class="dim-fill" style="--pct: ${percent}%"></span></span>` +
      '<span class="dim-poles">' +
      `<span${firstWins ? ' class="is-win"' : ''}>${first.label} ${firstCount}</span>` +
      `<span${firstWins ? '' : ' class="is-win"'}>${second.label} ${secondCount}</span>` +
      '</span></li>'
    );
  }).join('');
  return '<section class="block"><h2 class="block-title">四维倾向</h2>' + `<ul class="dim-list">${items}</ul></section>`;
}

function analysisHtml(type) {
  const items = ['surface', 'inside', 'intimate']
    .map((key) => `<div class="analysis-item"><h2 class="block-title">${ANALYSIS_LABELS[key]}</h2><p>${type[key]}</p></div>`)
    .join('');
  return `<section class="block">${items}</section>`;
}

function guideHtml(type) {
  const items = type.guide.map((item) => `<li><span>${item}</span></li>`).join('');
  return `<section class="block"><h2 class="block-title">排雷指南</h2><ol class="guide-list">${items}</ol></section>`;
}

function quotesHtml(type) {
  const items = type.quotes.map((quote) => `<li>${quote}</li>`).join('');
  return `<section class="block"><h2 class="block-title">高频语录</h2><ul class="quote-list">${items}</ul></section>`;
}

function relationsHtml(type) {
  const rows = [
    ...type.match.map((code) => ({ code, kind: 'match', tag: '合拍' })),
    { code: type.clash, kind: 'clash', tag: '相克' },
  ];
  const items = rows
    .map(({ code, kind, tag }) => {
      const other = TYPES[code];
      return (
        `<li class="rel rel-${kind}">` +
        `<span class="rel-tag">${tag}</span>` +
        stickerSvg(other.sticker, { size: 44 }) +
        `<span class="rel-code">${other.code}</span>` +
        `<span class="rel-name">${other.name}</span></li>`
      );
    })
    .join('');
  return `<section class="block"><h2 class="block-title">合拍与相克</h2><ul class="rel-list">${items}</ul></section>`;
}

function typeListHtml(current) {
  const items = TYPE_ORDER.map((code) => {
    const type = TYPES[code];
    const state = code === current ? '，你的雷型' : '';
    return (
      `<li class="type-item${code === current ? ' is-current' : ''}">` +
      stickerSvg(type.sticker, { size: 56 }) +
      `<b>${type.code}</b><span>${type.name}<span class="sr-only">${state}</span></span></li>`
    );
  }).join('');
  return `<section class="block"><h2 class="block-title">全部雷型</h2><ul class="type-list">${items}</ul></section>`;
}

/**
 * 背景：本人答完题，main.js 拿到 score 的返回值后调用。
 * 设计意图：一次拼好整段 HTML 再替换，页面不做局部更新。
 * 约束：result 是 score 的返回值，含 type、hidden、dims、hits、hitCount。
 *       隐藏型不画四维倾向。
 */
export function renderResult(root, result) {
  const type = TYPES[result.type];
  const dims = result.hidden ? '' : dimListHtml(result.dims);
  root.innerHTML =
    typeCardHtml(type, result.hitCount) +
    mineGridHtml(result.hits) +
    dims +
    analysisHtml(type) +
    guideHtml(type) +
    quotesHtml(type) +
    relationsHtml(type) +
    typeListHtml(type.code);
}

/**
 * 背景：别人打开分享链接，main.js 解出代号和命中数后调用。
 * 设计意图：和本人结果同一个雷型卡和同一批文案块，去掉链接里带不出来的两块。
 * 约束：link 是 decodeLink 成功时的返回值，只有 type 和 hitCount。
 */
export function renderShared(root, link) {
  const type = TYPES[link.type];
  root.innerHTML =
    '<p class="shared-kicker">朋友的雷型</p>' +
    typeCardHtml(type, link.hitCount) +
    analysisHtml(type) +
    guideHtml(type) +
    quotesHtml(type) +
    relationsHtml(type) +
    typeListHtml(type.code);
}
