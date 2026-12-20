/**
 * 背景：JPTI 的题库是纯数据。页面渲染、计分引擎和内容校验测试都从这里读，
 *       改文案只需要动这一个文件。
 * 设计意图：每道题 3 到 4 个选项（用户 2026-12-20 指示控制在 3 到 4 个），
 *           全部属于该维两极，每个极两种表述。选项各自带计分键 pole，乱序时键跟着选项走，
 *           选中哪个极就给哪一极投一票，每维 5 题多数决，不会平局。
 *           选项写第一人称能认领的真实日常行为，参考同类测试的选项设计，
 *           具体而不夸张，幽默留给雷型解读页。用户 2026-12-20 指示。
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
      { pole: 'ming', text: '会直接说清楚，我忌讳什么。' },
      { pole: 'ming', text: '聊到相关话题时会顺口提一句。' },
      { pole: 'an', text: '不主动提，相处久了自然会知道。' },
      { pole: 'an', text: '说出来显得事多，踩到了再讲。' },
    ],
  },
  {
    id: 'q02',
    dim: 'bury',
    prompt: '对方说了一句让你不舒服的话。',
    options: [
      { pole: 'ming', text: '当场说出来，这句话让我不舒服。' },
      { pole: 'ming', text: '当下忍住，过后找机会把话说开。' },
      { pole: 'an', text: '笑笑带过，但这话会记很久。' },
      { pole: 'an', text: '当没听出来，照常聊。' },
    ],
  },
  {
    id: 'q03',
    dim: 'bury',
    prompt: '想要什么生日礼物。',
    options: [
      { pole: 'ming', text: '直接说想要什么，让对方照着买。' },
      { pole: 'ming', text: '发个链接过去，剩下的自己领会。' },
      { pole: 'an', text: '说随便，其实希望对方猜中。' },
      { pole: 'an', text: '让对方自己准备，收到什么是什么。' },
    ],
  },
  {
    id: 'q04',
    dim: 'bury',
    prompt: '朋友约你周末出门，你其实不想去。',
    options: [
      { pole: 'ming', text: '直接回不去，想在家待着。' },
      { pole: 'ming', text: '把不去的原因说清楚，不绕弯子。' },
      { pole: 'an', text: '回个看情况，之后慢慢找理由推掉。' },
      { pole: 'an', text: '先答应下来，临近再找借口说不去。' },
    ],
  },
  {
    id: 'q05',
    dim: 'bury',
    prompt: '对方终于发现你在生气，问你哪里不高兴。',
    options: [
      { pole: 'ming', text: '一条条说清楚，哪件事让我不舒服。' },
      { pole: 'ming', text: '承认在生气，把原因直接讲出来。' },
      { pole: 'an', text: '说没事，让对方自己想哪里错了。' },
      { pole: 'an', text: '嘴上说没事，然后冷淡好几天。' },
    ],
  },
  {
    id: 'q06',
    dim: 'fuse',
    prompt: '消息显示已读，三个小时没有回复。',
    options: [
      { pole: 'zha', text: '过一会儿就打电话过去问清楚。' },
      { pole: 'zha', text: '忍不住追问，连着发好几条。' },
      { pole: 'men', text: '不催，之后热情也慢慢降下来。' },
      { pole: 'men', text: '什么都不说，等对方找我时我也慢回。' },
    ],
  },
  {
    id: 'q07',
    dim: 'fuse',
    prompt: '吵架吵到最凶的时候。',
    options: [
      { pole: 'zha', text: '必须当场把话说完，谁劝都没用。' },
      { pole: 'zha', text: '越吵越大声，情绪压不住。' },
      { pole: 'men', text: '忽然沉默，自己去另一个房间待着。' },
      { pole: 'men', text: '不想说了，当晚一句都不再开口。' },
    ],
  },
  {
    id: 'q08',
    dim: 'fuse',
    prompt: '群里有人发了一句让你血压升高的话。',
    options: [
      { pole: 'zha', text: '当场回一句，把话说开。' },
      { pole: 'zha', text: '当众反驳，不给人留台阶。' },
      { pole: 'men', text: '不吭声，之后把这个人设成免打扰。' },
      { pole: 'men', text: '当作没看见，慢慢跟这个人疏远。' },
    ],
  },
  {
    id: 'q09',
    dim: 'fuse',
    prompt: '你情绪崩溃的时候，通常是什么样。',
    options: [
      { pole: 'zha', text: '找信得过的人，把情绪全倒出来。' },
      { pole: 'zha', text: '当场绷不住，有什么情绪都写在脸上。' },
      { pole: 'men', text: '一个人待着，谁问都说没事。' },
      { pole: 'men', text: '照常上班吃饭，只是话变少了。' },
    ],
  },
  {
    id: 'q10',
    dim: 'fuse',
    prompt: '一段关系走到尽头，你怎么告别。',
    options: [
      { pole: 'zha', text: '约对方当面谈，把该说的都说完。' },
      { pole: 'zha', text: '写一段很长的话发过去，把想法讲清楚。' },
      { pole: 'men', text: '慢慢减少联系，淡出这段关系。' },
      { pole: 'men', text: '不说再见，聊天停在某一天。' },
    ],
  },
  {
    id: 'q11',
    dim: 'magnet',
    prompt: '恋爱里的安全感，对你来说更像什么。',
    options: [
      { pole: 'nian', text: '对方回消息快，我心里才踏实。' },
      { pole: 'nian', text: '需要反复确认对方的态度。' },
      { pole: 'tao', text: '各自有空间，感情反而更稳。' },
      { pole: 'tao', text: '对方管得少，我反而贴得更近。' },
    ],
  },
  {
    id: 'q12',
    dim: 'magnet',
    prompt: '对方说今晚想一个人待着。',
    options: [
      { pole: 'nian', text: '嘴上说好，心里已经不安了。' },
      { pole: 'nian', text: '会忍不住多想，翻来覆去看聊天记录。' },
      { pole: 'tao', text: '觉得挺好，正好忙自己的。' },
      { pole: 'tao', text: '有点意外，但很快能接受。' },
    ],
  },
  {
    id: 'q13',
    dim: 'magnet',
    prompt: '一段关系升温特别快。',
    options: [
      { pole: 'nian', text: '越热烈我越投入，跟着节奏走。' },
      { pole: 'nian', text: '容易上头，很快开始规划两个人的以后。' },
      { pole: 'tao', text: '会先冷静，观察一段时间再说。' },
      { pole: 'tao', text: '想把节奏慢下来，太快让我不安。' },
    ],
  },
  {
    id: 'q14',
    dim: 'magnet',
    prompt: '对象一下午没找你。',
    options: [
      { pole: 'nian', text: '忍不住主动发消息，忍不到晚上。' },
      { pole: 'nian', text: '装作不在意，其实一直看手机。' },
      { pole: 'tao', text: '挺正常，各忙各的。' },
      { pole: 'tao', text: '晚上才发现，一下午没说过一句话。' },
    ],
  },
  {
    id: 'q15',
    dim: 'magnet',
    prompt: '你理想中的关系距离。',
    options: [
      { pole: 'nian', text: '每天都得联系，最好经常见面。' },
      { pole: 'nian', text: '空间可以有，但日常得报备。' },
      { pole: 'tao', text: '平时各过各的，见面时好好相处。' },
      { pole: 'tao', text: '有自己的日程，不想被感情牵着走。' },
    ],
  },
  {
    id: 'q16',
    dim: 'coat',
    prompt: '不熟的人第一次见你，多半觉得你。',
    options: [
      { pole: 'tang', text: '开朗爱笑，自来熟。' },
      { pole: 'tang', text: '好脾气，怎么聊都不会恼。' },
      { pole: 'sang', text: '话少，不太好接近。' },
      { pole: 'sang', text: '面无表情，看着不好惹。' },
    ],
  },
  {
    id: 'q17',
    dim: 'coat',
    prompt: '你的头像和朋友圈画风。',
    options: [
      { pole: 'tang', text: '头像鲜亮，朋友圈热闹。' },
      { pole: 'tang', text: '自拍、美食、日常，什么都发。' },
      { pole: 'sang', text: '头像低调，朋友圈几乎不发。' },
      { pole: 'sang', text: '偶尔发一条，过几分钟就删。' },
    ],
  },
  {
    id: 'q18',
    dim: 'coat',
    prompt: '你打字的习惯。',
    options: [
      { pole: 'tang', text: '语气词多，句尾常带波浪号。' },
      { pole: 'tang', text: '一句话拆成好几条发。' },
      { pole: 'sang', text: '回复很短，嗯、哦、行。' },
      { pole: 'sang', text: '能不回就不回，回了也就一两个字。' },
    ],
  },
  {
    id: 'q19',
    dim: 'coat',
    prompt: '心情跌到谷底的那天，你发的朋友圈。',
    options: [
      { pole: 'tang', text: '照常发日常，看不出一点异常。' },
      { pole: 'tang', text: '发一张状态很好的自拍。' },
      { pole: 'sang', text: '发一条带情绪的，很快删掉。' },
      { pole: 'sang', text: '什么都不发，安静刷一晚上手机。' },
    ],
  },
  {
    id: 'q20',
    dim: 'coat',
    prompt: '别人对你最常见的评价。',
    options: [
      { pole: 'tang', text: '性格好，没见过你生气的样子。' },
      { pole: 'tang', text: '好说话，从来不跟人计较。' },
      { pole: 'sang', text: '高冷，不好相处。' },
      { pole: 'sang', text: '话少，没人知道在想什么。' },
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
