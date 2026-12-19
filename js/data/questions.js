/**
 * 背景：JPTI 的题库是纯数据。页面渲染、计分引擎和内容校验测试都从这里读，
 *       改文案只需要动这一个文件。
 * 设计意图：每道题 3 到 4 个选项（用户 2026-12-20 指示控制在 3 到 4 个），
 *           全部属于该维两极，每个极两种表述。选项各自带计分键 pole，乱序时键跟着选项走，
 *           选中哪个极就给哪一极投一票，每维 5 题多数决，不会平局。
 *           界面拿不到计分键之外的任何信息，只渲染 text。
 *           雷点扫描的 12 项同样带 id，乱序后仍能按 id 还原成结果页的 4 乘 3 雷区图。
 * 约束：每维恰好 5 题，每题恰好 4 个选项且两极各出现两次，雷点恰好 12 个。
 *       这三条由 tests/content.test.mjs 机检，改结构必须同步改测试。
 *       文案受用户规则约束：不用破折号、引号、括号、感叹号、问号，不用卖萌语气词。
 */

/** 四个维度。poles 的顺序固定为该维的两极，引擎按这个顺序拼雷型键。 */
export const DIMENSIONS = [
  {
    key: 'bury',
    name: '埋法',
    hint: '你的雷，别人看不看得见',
    poles: [
      { key: 'ming', label: '明雷' },
      { key: 'an', label: '暗雷' },
    ],
  },
  {
    key: 'fuse',
    name: '引信',
    hint: '踩到以后响不响',
    poles: [
      { key: 'zha', label: '炸雷' },
      { key: 'men', label: '闷雷' },
    ],
  },
  {
    key: 'magnet',
    name: '磁性',
    hint: '安全感靠贴着人，还是靠距离',
    poles: [
      { key: 'nian', label: '黏雷' },
      { key: 'tao', label: '逃雷' },
    ],
  },
  {
    key: 'coat',
    name: '涂装',
    hint: '外壳是甜的，还是丧的',
    poles: [
      { key: 'tang', label: '糖雷' },
      { key: 'sang', label: '丧雷' },
    ],
  },
];

/** 20 道题。dim 指向 DIMENSIONS 的 key，options 的 pole 是该维两极之一，每极两种表述。 */
export const QUESTIONS = [
  {
    id: 'q01',
    dim: 'bury',
    prompt: '刚跟一个人熟起来，你的雷区怎么交代。',
    options: [
      { pole: 'ming', text: '开场就说清楚。我有三个雷点，现在背一下。' },
      { pole: 'ming', text: '直接发文档。雷区清单，季度更新。' },
      { pole: 'an', text: '不交代。懂的人自然懂，不懂的人踩了就记住了。' },
      { pole: 'an', text: '说自己没脾气。第一次踩完你就知道了。' },
    ],
  },
  {
    id: 'q02',
    dim: 'bury',
    prompt: '对方说了一句让你不舒服的话。',
    options: [
      { pole: 'ming', text: '当场说明。这句我不爱听，下次换种说法。' },
      { pole: 'ming', text: '当天必须谈完。过夜的误会都是债。' },
      { pole: 'an', text: '笑一下说没事。然后这句话在脑子里循环播放到下周三。' },
      { pole: 'an', text: '照常聊天。只是从那天起，对方被挪进了二级名单。' },
    ],
  },
  {
    id: 'q03',
    dim: 'bury',
    prompt: '想要什么生日礼物。',
    options: [
      { pole: 'ming', text: '提前把链接发过去，精确到型号和颜色。' },
      { pole: 'ming', text: '列一张表格。预算、品类、禁购清单，三列齐全。' },
      { pole: 'an', text: '不说。说出来的礼物，到手就掉价。' },
      { pole: 'an', text: '说随便。收到的每一个都记在心上。' },
    ],
  },
  {
    id: 'q04',
    dim: 'bury',
    prompt: '朋友约你周末出门，你其实不想去。',
    options: [
      { pole: 'ming', text: '直接回。不去，想在家躺着，下周再约。' },
      { pole: 'ming', text: '回得很快。不行，这周日留给身体放假。' },
      { pole: 'an', text: '回一句看情况。然后在群里潜水，等他们自己改期。' },
      { pole: 'an', text: '先答应下来。周五晚上开始找借口，周六上午准时生病。' },
    ],
  },
  {
    id: 'q05',
    dim: 'bury',
    prompt: '对方终于发现你在生气，问你哪里不高兴。',
    options: [
      { pole: 'ming', text: '列清单。第一条、第二条、第三条，最后附整改建议。' },
      { pole: 'ming', text: '承认在生气。几点开始的、因为什么，逐条报给你。' },
      { pole: 'an', text: '回四个字。你自己想。想不出来，罪加一等。' },
      { pole: 'an', text: '说没生气。然后把对方的备注改成了风景一号。' },
    ],
  },
  {
    id: 'q06',
    dim: 'fuse',
    prompt: '消息显示已读，三个小时没有回复。',
    options: [
      { pole: 'zha', text: '消息连击刷到九十九加。打字跟不上，直接上语音。' },
      { pole: 'zha', text: '直接打电话。不接就再打，接通先问为什么。' },
      { pole: 'men', text: '一个字不发。等对方回过来，我只回一个嗯。' },
      { pole: 'men', text: '截图留证。三天后闲聊时，淡淡提上一句。' },
    ],
  },
  {
    id: 'q07',
    dim: 'fuse',
    prompt: '吵架吵到最凶的时候。',
    options: [
      { pole: 'zha', text: '音量拉满，逻辑在线，今天必须把话说完。' },
      { pole: 'zha', text: '一条六十秒的语音不够，就连发十条。' },
      { pole: 'men', text: '突然闭麦。戴上耳机，关门。门关得很有分寸，也很响。' },
      { pole: 'men', text: '开始收拾房间。地板擦完，气消一半，话一句没说。' },
    ],
  },
  {
    id: 'q08',
    dim: 'fuse',
    prompt: '群里有人发了一句让你血压升高的话。',
    options: [
      { pole: 'zha', text: '当场艾特对方，表情包火力覆盖。' },
      { pole: 'zha', text: '反手一个六十秒语音，条条踩点，火力不断。' },
      { pole: 'men', text: '不说话。取消群置顶，顺手把对方设成仅聊天。' },
      { pole: 'men', text: '退群。三个月后再进，就当无事发生。' },
    ],
  },
  {
    id: 'q09',
    dim: 'fuse',
    prompt: '你崩溃的时候，通常是什么画面。',
    options: [
      { pole: 'zha', text: '外放。哭到打嗝，边哭边控诉，有理有据。' },
      { pole: 'zha', text: '打给三个朋友，轮流讲一遍，意见一个不落。' },
      { pole: 'men', text: '内收。关灯，躺平，面无表情，脑内小剧场连播四百集。' },
      { pole: 'men', text: '一个人去走夜路。凑够一万步，回家当没事发生。' },
    ],
  },
  {
    id: 'q10',
    dim: 'fuse',
    prompt: '一段关系走到尽头，你怎么告别。',
    options: [
      { pole: 'zha', text: '一篇千字小作文。结构完整，情绪饱满，可以直接投稿。' },
      { pole: 'zha', text: '当面谈两个小时。条理清晰，对方插不上话。' },
      { pole: 'men', text: '什么都不说。头像换全黑，签名清空，人间蒸发。' },
      { pole: 'men', text: '慢慢降温。回复周期拉到一周，等对方先开口。' },
    ],
  },
  {
    id: 'q11',
    dim: 'magnet',
    prompt: '恋爱里的安全感，对你来说更像什么。',
    options: [
      { pole: 'nian', text: '秒回，报备，每天一句晚安。一项都不能少。' },
      { pole: 'nian', text: '五分钟没回消息，已经开始预演最坏的剧情。' },
      { pole: 'tao', text: '各忙各的。不用查岗，也不用汇报。' },
      { pole: 'tao', text: '一天不说话正好。话攒多了，感情反而淡。' },
    ],
  },
  {
    id: 'q12',
    dim: 'magnet',
    prompt: '对方说今晚想一个人待着。',
    options: [
      { pole: 'nian', text: '完了。对方不爱我了。开始复盘最近三天的聊天记录。' },
      { pole: 'nian', text: '每隔十分钟发一句你还好吗，连发九遍。' },
      { pole: 'tao', text: '正好。我也是这么想的。' },
      { pole: 'tao', text: '默默把游戏更新完，一晚上过得像过节。' },
    ],
  },
  {
    id: 'q13',
    dim: 'magnet',
    prompt: '一段关系升温特别快。',
    options: [
      { pole: 'nian', text: '上头。恨不得这周见家长，下周一起养猫。' },
      { pole: 'nian', text: '备注改好了，未来三个月的约会也排满了。' },
      { pole: 'tao', text: '后背发凉。开始琢磨怎么让它慢下来。' },
      { pole: 'tao', text: '找个理由出差。降温需要物理距离。' },
    ],
  },
  {
    id: 'q14',
    dim: 'magnet',
    prompt: '对象一下午没找你。',
    options: [
      { pole: 'nian', text: '点开对方主页十八次，顺便检查新增关注。' },
      { pole: 'nian', text: '消息写了又删，最后只发出去一个表情。' },
      { pole: 'tao', text: '睡前刷手机才发现。哦，今天好像没说过话。' },
      { pole: 'tao', text: '一下午忙自己的，晚上想起来回一句在忙。' },
    ],
  },
  {
    id: 'q15',
    dim: 'magnet',
    prompt: '你理想中的关系距离。',
    options: [
      { pole: 'nian', text: '连体。你的手机就是我的手机。' },
      { pole: 'nian', text: '同一个房间，各玩各的手机，脚要碰着脚。' },
      { pole: 'tao', text: '邻居星球。有引力，各转各的。' },
      { pole: 'tao', text: '两个城市。周末视频，平时各自发光。' },
    ],
  },
  {
    id: 'q16',
    dim: 'coat',
    prompt: '不熟的人第一次见你，多半觉得你。',
    options: [
      { pole: 'tang', text: '好乖，好相处，应该不会生气的那种。' },
      { pole: 'tang', text: '好接触，话多，笑点低，自来熟。' },
      { pole: 'sang', text: '不好惹。还是保持一点距离比较安全。' },
      { pole: 'sang', text: '高冷，生人勿近，朋友圈三天可见。' },
    ],
  },
  {
    id: 'q17',
    dim: 'coat',
    prompt: '你的头像和朋友圈画风。',
    options: [
      { pole: 'tang', text: '粉色系，小动物，奶茶，带贴纸的自拍。' },
      { pole: 'tang', text: '九宫格生活流，配文带波浪号。' },
      { pole: 'sang', text: '黑白灰，局部特写，一句看不懂的话，发布时间凌晨三点。' },
      { pole: 'sang', text: '一年两条，全是风景，图里没有自己。' },
    ],
  },
  {
    id: 'q18',
    dim: 'coat',
    prompt: '你打字的习惯。',
    options: [
      { pole: 'tang', text: '叠词，波浪号，颜文字，句尾带语气词。' },
      { pole: 'tang', text: '一句话拆成五条发，条条都有表情。' },
      { pole: 'sang', text: '短句，句号。哦。嗯。随便。' },
      { pole: 'sang', text: '能不回就不回，回了就是一个字。' },
    ],
  },
  {
    id: 'q19',
    dim: 'coat',
    prompt: '心情跌到谷底的那天，你发的朋友圈。',
    options: [
      { pole: 'tang', text: '一张笑得很甜的自拍。配文：今天也是元气满满的一天。' },
      { pole: 'tang', text: '发一张新店的美食图。配文打卡，真的很好吃。' },
      { pole: 'sang', text: '一张纯黑的图。配文只有一个句号。' },
      { pole: 'sang', text: '分享一首歌，歌词就是心情，一分钟之后删掉。' },
    ],
  },
  {
    id: 'q20',
    dim: 'coat',
    prompt: '别人对你最常见的评价。',
    options: [
      { pole: 'tang', text: '看不出来，你居然也会生气。' },
      { pole: 'tang', text: '全场最好说话的那个人。' },
      { pole: 'sang', text: '你不用说话，脸上就写着别惹我。' },
      { pole: 'sang', text: '看一眼就想绕路走，生人勿近四个字写在头上。' },
    ],
  },
];

/** 雷点扫描题干。 */
export const SCAN_PROMPT = '下面这些事，哪些会让你瞬间血压升高。凭直觉勾选，可多选。';

/** 12 个雷点。顺序是结果页雷区分布图的格子顺序，不要随意调整。 */
export const LANDMINES = [
  { id: 'l01', text: '已读不回，对方却在朋友圈给别人点赞' },
  { id: 'l02', text: '一个哦，一个嗯，或者冷冰冰的句号' },
  { id: 'l03', text: '你想多了。至于吗。' },
  { id: 'l04', text: '忘记生日，忘记纪念日' },
  { id: 'l05', text: '说在忙，转头看到对方游戏在线' },
  { id: 'l06', text: '发了朋友圈，对象没点赞' },
  { id: 'l07', text: '当众被拆台，被开涮' },
  { id: 'l08', text: '被放鸽子，还不提前说' },
  { id: 'l09', text: '计划做好了，临时被改' },
  { id: 'l10', text: '差不多行了。别作了。' },
  { id: 'l11', text: '对象和异性走得很近' },
  { id: 'l12', text: '回消息很慢，还理直气壮：我刚看到' },
];

/** 与 12 个雷点互斥的选项。勾它等于命中 0 个。 */
export const NONE_OPTION = { id: 'none', text: '以上都不雷' };

/** 答题区三段的题量，合计必须等于 QUESTIONS 的长度。段只是阅读上的分组，计分不分组。 */
export const SECTION_SIZES = [7, 7, 6];

/** 答题区三段的标题。 */
export const SECTION_TITLES = ['第一段', '第二段', '第三段'];
