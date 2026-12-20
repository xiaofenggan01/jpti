/**
 * 背景：18 种雷型各有一张贴纸，首页贴纸墙、结果页雷型卡和分享卡都要用。
 * 设计意图：贴纸用代码画，不走生图。每张贴纸由圆、椭圆、圆角矩形、多边形、折线拼成，
 *           不带人脸，烟雾、火花、气泡用漫画符号式的几何形表达。
 *           同一个函数同时供页面内联和分享卡导出，所以输出是自包含的 SVG 字符串，
 *           不依赖外部样式和字体，可以直接转成图片。
 *           白边和硬投影的做法是把同一组图形再画两遍：一遍加粗成白底，一遍加粗成近黑并偏移。
 * 约束：画布是 200 乘 200，图形要留在 18 到 182 之间，给白边和投影留出位置。
 *       描边宽度和颜色只在 kit 里定义，改风格只改常量，不改单张贴纸。
 *       新增贴纸必须同步 STICKER_IDS 和 tests/content.test.mjs 里的贴纸键检查。
 */

const INK = '#1B1420';
const PINK = '#F3A7C3';
const PINK_LIGHT = '#FAD3E2';
const PINK_DEEP = '#E57FA6';
const CREAM = '#FFF7FA';
const YELLOW = '#FFD23F';

const VIEW = 200;
const OUTLINE = 5;
const BORDER = 20;
const SHADOW_X = 6;
const SHADOW_Y = 7;

/**
 * 背景：贴纸要分三层画，底层做投影和白边，顶层做图形本身，三层的几何必须完全一致。
 * 设计意图：kit 按层产出同一组图形。顶层带自己的填充和描边，底层不带，
 *           由外层分组统一给白边或投影的颜色和线宽，这样底层不会露出图形本来的颜色。
 * 约束：line 和 ring 在底层仍然不带填充，避免折线被填成一块多边形；
 *       环在底层继承分组的填充，白边里不留洞。
 */
function kit(layer) {
  const art = layer === 'art';
  const paint = (fill) => (art ? ` fill="${fill}" stroke="${INK}" stroke-width="${OUTLINE}"` : '');
  const stroke = (width, color) =>
    art
      ? ` fill="none" stroke="${color}" stroke-width="${width}"`
      : ` fill="none" stroke-width="${width + BORDER - OUTLINE}"`;
  return {
    circle: (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}"${paint(fill)}/>`,
    ellipse: (cx, cy, rx, ry, fill, rotate = 0) =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${rotate ? ` transform="rotate(${rotate} ${cx} ${cy})"` : ''}${paint(fill)}/>`,
    rect: (x, y, w, h, rx, fill, rotate = 0) => {
      const cx = x + w / 2;
      const cy = y + h / 2;
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"${rotate ? ` transform="rotate(${rotate} ${cx} ${cy})"` : ''}${paint(fill)}/>`;
    },
    poly: (points, fill) => `<polygon points="${points}"${paint(fill)}/>`,
    line: (points, width = OUTLINE, color = INK) => `<polyline points="${points}"${stroke(width, color)}/>`,
    ring: (cx, cy, rx, ry, width = OUTLINE, color = INK) => {
      const attrs = `cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"`;
      return art
        ? `<ellipse ${attrs} fill="none" stroke="${color}" stroke-width="${width}"/>`
        : `<ellipse ${attrs} stroke-width="${width + BORDER - OUTLINE}"/>`;
    },
    /** 只在顶层出现的小细节，比如高光，不参与白边轮廓。 */
    bare: (markup) => (art ? markup : ''),
    group: (transform, inner) => `<g transform="${transform}">${inner}</g>`,
  };
}

/**
 * 背景：火花、爆炸、警示这类形状要反复用，手写坐标容易不对称。
 * 设计意图：按角度均匀生成星形顶点，外径和内径交替，默认尖角朝上。
 * 约束：返回的是 SVG polygon 的 points 字符串，坐标保留一位小数。
 */
function starPoints(cx, cy, outer, inner, count, rotate = -90) {
  const points = [];
  for (let i = 0; i < count * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = ((rotate + (i * 180) / count) * Math.PI) / 180;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return points.join(' ');
}

/** 一颗带四根引信的小雷，FIELD 的雷区图里重复用。 */
function tinyMine(k, cx, cy) {
  return [
    k.line(`${cx},${cy - 16} ${cx},${cy + 16}`, 4),
    k.line(`${cx - 16},${cy} ${cx + 16},${cy}`, 4),
    k.circle(cx, cy, 9, INK),
  ].join('');
}

const DRAW = {
  /** 气球：粉气球加打结的尾巴，右上三道短线表示随时会爆。 */
  pop(k) {
    return [
      k.line('150,38 164,24', 6),
      k.line('160,56 176,52', 6),
      k.line('138,26 142,14', 6),
      k.ellipse(96, 80, 50, 54, PINK),
      k.bare(`<ellipse cx="76" cy="58" rx="9" ry="15" fill="${PINK_LIGHT}" transform="rotate(-28 76 58)"/>`),
      k.poly('96,132 86,148 106,148', PINK_DEEP),
      k.line('96,148 104,158 94,166 102,174'),
    ].join('');
  },

  /** 摔炮：一截斜放的小炮仗，引信顶端一朵黄色火花，旁边几片彩纸屑。 */
  snap(k) {
    return [
      k.line('124,96 140,80 150,84 160,68'),
      k.poly(starPoints(160, 60, 18, 7, 4), YELLOW),
      k.line('140,46 134,36', 5),
      k.line('172,82 182,86', 5),
      k.group(
        'rotate(-18 92 108)',
        [k.rect(62, 90, 60, 36, 8, PINK), k.rect(84, 90, 16, 36, 0, CREAM)].join(''),
      ),
      k.poly('44,64 56,56 54,70', YELLOW),
      k.poly('40,136 52,132 48,146', PINK_DEEP),
      k.poly('150,136 162,140 152,150', PINK_LIGHT),
    ].join('');
  },

  /** 可乐：一瓶拧紧的汽水，瓶身有标签和气泡，瓶口上方几颗冲出来的气泡，两侧是被晃过的短线。 */
  soda(k) {
    return [
      k.circle(118, 26, 7, YELLOW),
      k.circle(136, 20, 5, PINK),
      k.circle(82, 22, 5, YELLOW),
      k.rect(84, 34, 32, 14, 5, INK),
      k.rect(88, 46, 24, 24, 4, PINK_LIGHT),
      k.poly('74,92 86,66 114,66 126,92', PINK),
      k.rect(68, 88, 64, 84, 16, PINK),
      k.rect(68, 116, 64, 26, 0, CREAM),
      k.circle(100, 129, 7, PINK_DEEP),
      k.bare(`<circle cx="86" cy="152" r="5" fill="${CREAM}"/><circle cx="108" cy="158" r="4" fill="${CREAM}"/><circle cx="100" cy="144" r="3" fill="${CREAM}"/>`),
      k.line('50,96 42,92'),
      k.line('48,112 38,112'),
      k.line('50,128 42,132'),
      k.line('150,96 158,92'),
      k.line('152,112 162,112'),
      k.line('150,128 158,132'),
    ].join('');
  },

  /** 樱桃炸弹：两颗樱桃挂在同一根梗上，梗顶一朵火花，一瓣黄叶。键是 boom，代号改短后中文名没变。 */
  boom(k) {
    return [
      k.line('72,104 100,56'),
      k.line('128,104 100,56'),
      k.ellipse(128, 54, 15, 7, YELLOW, -25),
      k.poly(starPoints(100, 42, 20, 8, 4), YELLOW),
      k.circle(70, 130, 32, PINK_DEEP),
      k.circle(130, 130, 32, PINK_DEEP),
      k.bare(`<ellipse cx="58" cy="118" rx="6" ry="10" fill="${PINK_LIGHT}" transform="rotate(-30 58 118)"/><ellipse cx="118" cy="118" rx="6" ry="10" fill="${PINK_LIGHT}" transform="rotate(-30 118 118)"/>`),
    ].join('');
  },

  /** 仙女棒：一根细棒斜着举，顶端一朵大火花，周围三朵小火花和三道放射短线。 */
  spark(k) {
    return [
      k.line('58,170 126,66', 10),
      k.poly(starPoints(132, 58, 32, 12, 4), YELLOW),
      k.poly(starPoints(92, 44, 15, 6, 4), PINK),
      k.poly(starPoints(164, 104, 13, 5, 4), PINK_DEEP),
      k.poly(starPoints(108, 100, 10, 4, 4), CREAM),
      k.line('150,32 158,22', 5),
      k.line('172,64 184,62', 5),
      k.line('106,28 102,18', 5),
    ].join('');
  },

  /** 烟雾弹：一个带黄箍的小罐子，上方四团叠在一起的彩色烟。 */
  smoke(k) {
    return [
      k.circle(84, 74, 24, PINK_LIGHT),
      k.circle(118, 58, 30, PINK),
      k.circle(146, 88, 20, YELLOW),
      k.circle(60, 98, 12, CREAM),
      k.rect(78, 104, 32, 14, 4, INK),
      k.rect(62, 116, 64, 58, 10, PINK_DEEP),
      k.rect(62, 136, 64, 14, 0, YELLOW),
    ].join('');
  },

  /** 跳跳糖：一袋歪着放的糖，袋口袋底是锯齿封边，四周蹦着几颗小糖。 */
  fizz(k) {
    return [
      k.group(
        'rotate(-10 100 116)',
        [
          k.poly('60,74 68,64 78,74 88,64 98,74 108,64 118,74 128,64 138,74 138,84 60,84', PINK_DEEP),
          k.rect(60, 80, 78, 72, 4, YELLOW),
          k.poly('60,150 68,160 78,150 88,160 98,150 108,160 118,150 128,160 138,150 138,142 60,142', PINK_DEEP),
          k.circle(99, 114, 18, CREAM),
          k.bare(`<circle cx="93" cy="110" r="3" fill="${PINK}"/><circle cx="104" cy="119" r="3" fill="${PINK_DEEP}"/><circle cx="102" cy="107" r="2.5" fill="${YELLOW}"/>`),
        ].join(''),
      ),
      k.circle(40, 56, 8, PINK),
      k.poly('160,52 168,62 160,72 152,62', CREAM),
      k.circle(168, 118, 6, PINK_DEEP),
      k.poly('34,118 42,128 34,138 26,128', YELLOW),
      k.circle(152, 166, 7, PINK),
      k.circle(50, 168, 5, PINK_LIGHT),
    ].join('');
  },

  /** 高压锅：粉锅身、深粉锅盖、黄限压阀，两侧黑把手，锅盖上方三道蒸汽短线。 */
  boil(k) {
    return [
      k.line('74,46 74,28', 6),
      k.line('100,40 100,22', 6),
      k.line('126,46 126,28', 6),
      k.circle(100, 60, 10, YELLOW),
      k.rect(40, 70, 120, 26, 12, PINK_DEEP),
      k.rect(24, 100, 26, 16, 7, INK),
      k.rect(150, 100, 26, 16, 7, INK),
      k.rect(46, 92, 108, 76, 16, PINK),
      k.bare(`<line x1="64" y1="110" x2="64" y2="150" stroke="${PINK_LIGHT}" stroke-width="6" stroke-linecap="round"/>`),
    ].join('');
  },

  /** 手雷：近黑弹体配米白分格，顶上一个黄拉环，侧面挂一个拉环圈。 */
  frag(k) {
    return [
      k.ring(66, 58, 13, 13, 5),
      k.rect(92, 38, 60, 13, 6, YELLOW, 15),
      k.rect(84, 54, 32, 22, 5, INK),
      k.ellipse(100, 122, 46, 52, INK),
      k.bare(
        `<path d="M58 108H142M56 138H144M100 74V172" fill="none" stroke="${CREAM}" stroke-width="4"/>` +
          `<ellipse cx="78" cy="92" rx="6" ry="10" fill="${CREAM}" transform="rotate(-30 78 92)"/>`,
      ),
    ].join('');
  },

  /** 定时炸弹：近黑圆弹体中间嵌一块米白表盘，指针指向快到点，引信顶端一朵火花。 */
  tick(k) {
    return [
      k.line('120,74 134,56 146,60 156,46'),
      k.poly(starPoints(160, 38, 16, 6, 4), YELLOW),
      k.circle(120, 74, 9, PINK_DEEP),
      k.circle(96, 120, 50, INK),
      k.circle(96, 120, 30, CREAM),
      k.line('96,120 96,100'),
      k.line('96,120 110,128'),
      k.line('96,93 96,96', 3),
      k.line('123,120 120,120', 3),
      k.line('96,147 96,144', 3),
      k.line('69,120 72,120', 3),
    ].join('');
  },

  /** 跳雷：圆盘雷体顶着三根黄刺，底下压着一根折线弹簧，两侧是往上蹿的短线。 */
  jump(k) {
    return [
      k.line('34,150 34,130', 5),
      k.line('24,142 24,126', 5),
      k.line('166,150 166,130', 5),
      k.line('176,142 176,126', 5),
      k.line('100,130 80,140 120,150 80,160 120,170 100,178', 6),
      k.rect(52, 92, 96, 38, 14, INK),
      k.ellipse(100, 92, 48, 16, PINK_DEEP),
      k.poly('74,84 80,66 86,84', YELLOW),
      k.poly('94,82 100,62 106,82', YELLOW),
      k.poly('114,84 120,66 126,84', YELLOW),
    ].join('');
  },

  /** 水雷：近黑球体伸出六根触角，每根顶端一颗粉球，球心一颗黄螺栓，脚下两道波浪折线。 */
  mine(k) {
    const horns = [0, 60, 120, 180, 240, 300].map((deg) => {
      const cos = Math.cos((deg * Math.PI) / 180);
      const sin = Math.sin((deg * Math.PI) / 180);
      const x1 = (100 + 44 * cos).toFixed(1);
      const y1 = (92 + 44 * sin).toFixed(1);
      const x2 = (100 + 62 * cos).toFixed(1);
      const y2 = (92 + 62 * sin).toFixed(1);
      return [k.line(`${x1},${y1} ${x2},${y2}`, 6), k.circle(Number(x2), Number(y2), 6, PINK)].join('');
    });
    return [
      ...horns,
      k.circle(100, 92, 46, INK),
      k.circle(100, 92, 11, YELLOW),
      k.line('36,164 52,156 68,164 84,156 100,164 116,156 132,164 148,156 164,164', 6, PINK_DEEP),
      k.line('52,180 68,172 84,180 100,172 116,180 132,172 148,180', 6, PINK),
    ].join('');
  },

  /** 信号弹：一根斜放的深粉弹筒，顶上炸开一朵八角黄星，星心一颗米白圆点，四周几颗小火星。 */
  flare(k) {
    return [
      k.rect(60, 100, 18, 80, 7, PINK_DEEP, 22),
      k.line('88,98 94,88', 5),
      k.line('99,82 103,76', 5),
      k.poly(starPoints(124, 62, 42, 26, 8, 0), YELLOW),
      k.circle(124, 62, 13, CREAM),
      k.circle(62, 50, 7, PINK),
      k.circle(170, 104, 6, PINK_LIGHT),
      k.circle(166, 34, 5, PINK_DEEP),
      k.circle(92, 34, 4, PINK),
    ].join('');
  },

  /** 闷雷：一朵深粉的云，云下两道锯齿线表示远处一直在响。键是 grrr。 */
  grrr(k) {
    return [
      k.circle(68, 92, 28, PINK_DEEP),
      k.circle(104, 74, 34, PINK_DEEP),
      k.circle(140, 94, 26, PINK_DEEP),
      k.rect(54, 92, 94, 30, 15, PINK_DEEP),
      k.line('54,146 66,138 78,148 90,138 102,148 114,138 126,148 138,138 150,146', 6),
      k.line('70,168 82,160 94,170 106,160 118,170 130,162', 6),
    ].join('');
  },

  /**
   * 晴天娃娃：一个倒挂的布娃娃，白色圆头，方布身子垂在两头，绳子从顶端一根横杆上垂下来。
   * 脸上两道竖着的短泪线和一个下弯的嘴，都是折线和圆点，不带有机曲线。
   * 两侧各三道斜线，是它一直在淋的那场雨。键沿用 rain，分享链接里的代号没变。
   */
  rain(k) {
    return [
      k.line('36,30 164,30', 8),
      k.line('100,30 100,46', 5),
      k.poly('100,40 84,62 116,62', CREAM),
      k.group(
        'rotate(180 100 104)',
        [
          k.poly('100,62 70,88 130,88', PINK_DEEP),
          k.circle(100, 108, 34, CREAM),
          k.poly('64,140 136,140 124,166 76,166', PINK),
        ].join(''),
      ),
      k.line('90,104 90,116', 5, INK),
      k.line('110,104 110,116', 5, INK),
      k.line('88,88 92,96', 5, INK),
      k.line('112,88 108,96', 5, INK),
      k.line('58,52 52,68', 5, PINK_DEEP),
      k.line('46,46 40,62', 5, PINK_DEEP),
      k.line('34,40 28,56', 5, PINK_DEEP),
      k.line('142,52 148,68', 5, PINK_DEEP),
      k.line('154,46 160,62', 5, PINK_DEEP),
      k.line('166,40 172,56', 5, PINK_DEEP),
    ].join('');
  },

  /** 哑雷：一颗近黑哑雷半埋在浅粉土里，雷面一个米白叉，土里几道短横。 */
  dud(k) {
    return [
      k.line('112,92 122,78 134,82'),
      k.circle(100, 130, 42, INK),
      k.line('88,106 112,130', 6, CREAM),
      k.line('112,106 88,130', 6, CREAM),
      k.rect(30, 138, 140, 36, 10, PINK_LIGHT),
      k.bare(`<path d="M48 156H60M84 162H100M128 154H144" fill="none" stroke="${PINK_DEEP}" stroke-width="4" stroke-linecap="round"/>`),
    ].join('');
  },

  /** 排雷兵：一台探雷器，黄盒子上打着一个大勾，长杆连着椭圆线圈，线圈旁两道探测波纹。 */
  eod(k) {
    return [
      k.rect(106, 28, 56, 48, 10, YELLOW),
      k.line('118,52 128,62 150,40', 7),
      k.line('134,76 100,150', 8),
      k.ring(86, 160, 36, 15, 7),
      k.line('38,148 32,160 38,172', 5, PINK_DEEP),
      k.line('26,140 18,160 26,180', 5, PINK),
    ].join('');
  },

  /** 雷区本身：一张米白地图分成九格，八格各埋一颗小雷，右下角立一块黄色警示牌。 */
  field(k) {
    const cells = [
      [56, 61],
      [100, 61],
      [144, 61],
      [56, 103.5],
      [100, 103.5],
      [144, 103.5],
      [56, 146.5],
      [100, 146.5],
    ];
    return [
      k.rect(34, 40, 132, 128, 14, CREAM),
      k.line('78,40 78,168', 3),
      k.line('122,40 122,168', 3),
      k.line('34,82 166,82', 3),
      k.line('34,125 166,125', 3),
      ...cells.map(([cx, cy]) => tinyMine(k, cx, cy)),
      k.poly('144,116 172,166 116,166', YELLOW),
      k.line('144,134 144,150', 5),
      k.circle(144, 158, 3, INK),
    ].join('');
  },
};

/** 全部贴纸的键，顺序与 js/data/types.js 的 sticker 字段对应。 */
export const STICKER_IDS = Object.keys(DRAW);

/**
 * 背景：页面内联贴纸和分享卡导出贴纸走同一个入口。
 * 设计意图：返回自包含的 SVG 字符串。传 label 时作为图片朗读，不传时对读屏隐藏。
 *           投影和白边各画一遍底层图形，白边永远在最外圈，投影只在右下露出来。
 * 约束：id 不存在时抛错，不返回空图，避免页面静默少一张贴纸。
 *       size 同时决定宽和高，贴纸是正方形。
 */
export function stickerSvg(id, { size = 160, label = '' } = {}) {
  const draw = DRAW[id];
  if (!draw) {
    throw new Error(`贴纸 ${id} 不存在`);
  }
  const safeLabel = label.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
  const a11y = label ? ` role="img" aria-label="${safeLabel}"` : ' aria-hidden="true"';
  const backing = `fill="__FILL__" stroke="__FILL__" stroke-width="${BORDER}" stroke-linejoin="round" stroke-linecap="round"`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}" width="${size}" height="${size}"${a11y} focusable="false">`,
    `<g transform="translate(${SHADOW_X} ${SHADOW_Y})" ${backing.replaceAll('__FILL__', INK)}>${draw(kit('back'))}</g>`,
    `<g ${backing.replaceAll('__FILL__', '#FFFFFF')}>${draw(kit('back'))}</g>`,
    `<g stroke-linejoin="round" stroke-linecap="round">${draw(kit('art'))}</g>`,
    '</svg>',
  ].join('');
}
