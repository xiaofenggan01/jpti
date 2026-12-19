/**
 * 背景：结果页要能保存一张雷型卡，还要能复制一条分享链接。
 * 设计意图：雷型卡用 Canvas 2D 画成 1080 乘 1440 的 PNG，贴纸由同一个生成函数转成图片后合成，
 *           页面和卡片不会出现两套画法。弹层里展示图片，手机上长按保存。
 *           复制链接先走 Clipboard API，失败时降级到 execCommand，把成败交回调用方提示用户。
 * 约束：卡片内容全部来自题库和雷型文案，是静态数据，不含用户输入。
 *       标题字体在步骤 8 才接入，画之前先等它加载，等不到就用系统字体。
 *       弹层打开时锁住页面滚动，关闭后焦点回到触发它的按钮。
 */

import { encodeLink } from './engine.js';
import { LANDMINES } from './data/questions.js';
import { TYPES } from './data/types.js';
import { stickerSvg } from './stickers.js';

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1440;
const FRAME = { x: 60, y: 60, w: 960, h: 1320, r: 48 };
const STICKER_SIZE = 480;
const STICKER_TOP = 290;
const CODE_SIZE = 220;
const CODE_MAX_WIDTH = 820;
const LINE_MAX_WIDTH = 840;

const INK = '#1B1420';
const INK_SOFT = '#6B5F6E';
const CREAM = '#FFF7FA';
const YELLOW = '#FFD23F';
const WHITE = '#FFFFFF';
const GINGHAM = 'rgba(243, 167, 195, 0.3)';

const WEB_FONT = '"ZCOOL QingKe HuangYou"';
const DISPLAY_FONT = `${WEB_FONT}, "PingFang SC", "Source Han Sans SC", "Noto Sans SC", sans-serif`;
const BODY_FONT = '"PingFang SC", "Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';

const CLOSE_BUTTON =
  '<button type="button" class="btn-icon" aria-label="关闭"><svg class="icon" aria-hidden="true"><use href="#i-x"/></svg></button>';

let lastTrigger = null;
let wired = false;

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * 背景：卡片上的一句话长短不一，最长的一句在 840 像素宽里要折成两行。
 * 设计意图：先贪心折行得到行数。恰好两行时再选断点，优先断在标点后面，
 *           这样句子不会从词中间断开；标点后面没有能放下的断点时，退到最均衡的位置。
 * 约束：只处理中文短句，不处理英文单词断词。最多两行，三行及以上直接用贪心结果。
 */
function wrapText(ctx, text, maxWidth) {
  const chars = [...text];
  const noLineStart = '，。、：；！？';
  const width = (from, to) => ctx.measureText(chars.slice(from, to).join('')).width;
  const greedy = [];
  let start = 0;
  while (start < chars.length) {
    let end = start + 1;
    while (end < chars.length && width(start, end + 1) <= maxWidth) {
      end += 1;
    }
    while (end < chars.length && noLineStart.includes(chars[end])) {
      end += 1;
    }
    greedy.push(chars.slice(start, end).join(''));
    start = end;
  }
  if (greedy.length !== 2) {
    return greedy;
  }

  const cuts = [];
  for (let cut = 1; cut < chars.length; cut += 1) {
    if (noLineStart.includes(chars[cut])) {
      continue;
    }
    const first = width(0, cut);
    const second = width(cut, chars.length);
    if (first > maxWidth || second > maxWidth) {
      continue;
    }
    cuts.push({ cut, gap: Math.abs(first - second), afterPunctuation: noLineStart.includes(chars[cut - 1]) });
  }
  const preferred = cuts.filter((item) => item.afterPunctuation);
  const pool = preferred.length > 0 ? preferred : cuts;
  if (pool.length === 0) {
    return greedy;
  }
  const best = pool.reduce((a, b) => (b.gap < a.gap ? b : a));
  return [chars.slice(0, best.cut).join(''), chars.slice(best.cut).join('')];
}

function drawBackground(ctx) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.fillStyle = GINGHAM;
  const cell = 72;
  for (let x = 0; x < CARD_WIDTH; x += cell * 2) {
    ctx.fillRect(x, 0, cell, CARD_HEIGHT);
  }
  for (let y = 0; y < CARD_HEIGHT; y += cell * 2) {
    ctx.fillRect(0, y, CARD_WIDTH, cell);
  }
}

function drawFrame(ctx) {
  roundRectPath(ctx, FRAME.x + 16, FRAME.y + 18, FRAME.w, FRAME.h, FRAME.r);
  ctx.fillStyle = INK;
  ctx.fill();
  roundRectPath(ctx, FRAME.x, FRAME.y, FRAME.w, FRAME.h, FRAME.r);
  ctx.fillStyle = WHITE;
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, FRAME.x, FRAME.y, FRAME.w, FRAME.h, FRAME.r);
  ctx.clip();
  const band = 56;
  ctx.fillStyle = YELLOW;
  ctx.fillRect(FRAME.x, FRAME.y, FRAME.w, band);
  ctx.fillStyle = INK;
  for (let x = FRAME.x - band; x < FRAME.x + FRAME.w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, FRAME.y + band);
    ctx.lineTo(x + band, FRAME.y);
    ctx.lineTo(x + band + 24, FRAME.y);
    ctx.lineTo(x + 24, FRAME.y + band);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(FRAME.x, FRAME.y + band - 4, FRAME.w, 8);
  ctx.restore();

  roundRectPath(ctx, FRAME.x, FRAME.y, FRAME.w, FRAME.h, FRAME.r);
  ctx.lineWidth = 8;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function drawBrand(ctx) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = `800 100px ${DISPLAY_FONT}`;
  ctx.fillText('JPTI', 130, 250);
  const width = ctx.measureText('JPTI').width;
  ctx.font = `700 34px ${BODY_FONT}`;
  ctx.fillText('地雷系人格类型指标', 130 + width + 28, 244);
}

function drawType(ctx, type, hitCount) {
  const center = CARD_WIDTH / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = `800 ${CODE_SIZE}px ${DISPLAY_FONT}`;
  const codeWidth = ctx.measureText(type.code).width;
  if (codeWidth > CODE_MAX_WIDTH) {
    ctx.font = `800 ${Math.floor((CODE_SIZE * CODE_MAX_WIDTH) / codeWidth)}px ${DISPLAY_FONT}`;
  }
  ctx.fillText(type.code, center, 940);
  ctx.font = `800 60px ${BODY_FONT}`;
  ctx.fillText(type.name, center, 1024);

  ctx.font = `400 46px ${BODY_FONT}`;
  wrapText(ctx, type.line, LINE_MAX_WIDTH).forEach((line, index) => {
    ctx.fillText(line, center, 1108 + index * 68);
  });

  const density = Math.round((hitCount / LANDMINES.length) * 100);
  const meta = `地雷浓度 ${density}%　拆除难度 ${type.level} / 5`;
  ctx.font = `700 40px ${BODY_FONT}`;
  const pillWidth = ctx.measureText(meta).width + 72;
  const pillHeight = 84;
  const pillX = (CARD_WIDTH - pillWidth) / 2;
  const pillY = 1228;
  roundRectPath(ctx, pillX, pillY, pillWidth, pillHeight, 42);
  ctx.fillStyle = YELLOW;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillText(meta, center, pillY + 56);
}

function drawFooter(ctx) {
  const host = window.location.host;
  if (host === '') {
    return;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = INK_SOFT;
  ctx.font = `400 30px ${BODY_FONT}`;
  ctx.fillText(host, CARD_WIDTH / 2, 1352);
}

function loadSticker(id, size) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`贴纸 ${id} 转成图片失败`));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(stickerSvg(id, { size }))}`;
  });
}

async function drawCard(result) {
  const type = TYPES[result.type];
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器不支持 Canvas 2D');
  }
  try {
    await document.fonts.load(`800 100px ${WEB_FONT}`);
  } catch (error) {
    console.warn('[jpti] 标题字体加载失败，卡片改用系统字体', error);
  }
  drawBackground(ctx);
  drawFrame(ctx);
  drawBrand(ctx);
  const sticker = await loadSticker(type.sticker, STICKER_SIZE);
  ctx.drawImage(sticker, (CARD_WIDTH - STICKER_SIZE) / 2, STICKER_TOP, STICKER_SIZE, STICKER_SIZE);
  drawType(ctx, type, result.hitCount);
  drawFooter(ctx);
  return canvas.toDataURL('image/png');
}

function getModal() {
  const overlay = document.getElementById('ov-card');
  const modal = document.getElementById('card-modal');
  if (!wired) {
    wired = true;
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay || event.target.closest('.btn-icon')) {
        closeCard();
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && overlay.getAttribute('aria-hidden') === 'false') {
        closeCard();
      }
    });
  }
  return { overlay, modal };
}

function closeCard() {
  const overlay = document.getElementById('ov-card');
  if (overlay.getAttribute('aria-hidden') === 'true') {
    return;
  }
  overlay.setAttribute('aria-hidden', 'true');
  document.getElementById('card-modal').innerHTML = '';
  document.body.style.overflow = '';
  if (lastTrigger && typeof lastTrigger.focus === 'function') {
    lastTrigger.focus();
  }
  lastTrigger = null;
}

/**
 * 背景：结果页的保存雷型卡按钮。
 * 设计意图：画好卡片后放进弹层。生成失败时也在弹层里说明原因，不让按钮点了没反应。
 * 约束：result 是 score 的返回值。弹层只负责展示，保存靠用户长按图片。
 */
export async function openCard(result) {
  const { overlay, modal } = getModal();
  lastTrigger = document.activeElement;
  let content;
  try {
    const url = await drawCard(result);
    const type = TYPES[result.type];
    content =
      `<img class="card-image" src="${url}" alt="${type.code} ${type.name} 雷型卡">` +
      '<p class="card-hint">手机上长按图片保存。</p>';
  } catch (error) {
    console.error('[jpti] 雷型卡生成失败', error);
    content = '<p class="card-hint">雷型卡生成失败，请重试。</p>';
  }
  modal.innerHTML = CLOSE_BUTTON + content;
  overlay.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  modal.querySelector('.btn-icon').focus();
}

/**
 * 背景：结果页的复制链接按钮。
 * 设计意图：链接是站点地址加 encodeLink 的查询串。Clipboard API 不可用或被拒时降级到 execCommand。
 * 约束：返回布尔值表示是否复制成功，由调用方提示用户。
 *       降级用的文本框是只读的，复制完立即移除。
 */
export async function copyLink(result) {
  const url = `${window.location.origin}${window.location.pathname}${encodeLink(result)}`;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch (error) {
      console.warn('[jpti] Clipboard API 复制失败，改用 execCommand', error);
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = url;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  } catch (error) {
    console.warn('[jpti] execCommand 复制失败', error);
    return false;
  }
}
