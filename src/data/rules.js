// Competition rules knowledge base for the Rules Hall (规则馆) and the quiz.
// Primary source: World Taekwondo Competition Rules & Interpretation in force
// as of June 1, 2026 (research/wt_rules_2026-06.pdf); every WT card / quiz
// carries a `ref` line range into the local text extraction
// research/wt_rules_2026-06.txt so the quoted clause can be checked directly.
// Poomsae cards follow the WT Poomsae Competition Rules in effect 2024-09-30
// via a secondary reproduction (Taekwondo Compendium) — clause numbers are not
// verified against the official PDF and are marked as such.

export const RULES_META = {
  rulesVersion: 'WT 2026-06-01',
  poomsaeVersion: 'WT Poomsae 2024-09-30',
  reviewedAt: '2026-12-17',
};

export const RULE_SOURCES = [
  { id: 'wt', label: 'World Taekwondo Competition Rules & Interpretation', date: '2026-06-01 生效', version: 'WT 2026-06-01', file: 'research/wt_rules_2026-06.pdf', textFile: 'research/wt_rules_2026-06.txt', reviewedAt: '2026-12-17' },
  { id: 'wtca', label: 'Taekwondo Canada — WT 2026 规则变化指南', date: '2026-09', version: 'WT 2026-06-01', file: 'research/wt_canada_guide_2026-09.pdf', reviewedAt: '2026-12-17' },
  { id: 'poomsae', label: 'WT Poomsae Competition Rules & Interpretation', date: '2024-09-30 生效（Taekwondo Compendium 转载）', version: 'WT Poomsae 2024-09-30', file: 'https://www.nbtkda.com/poomsae-rules', reviewedAt: '2026-12-17' },
];

const POOMSAE_REF = 'WT Poomsae Competition Rules 2024-09-30（Taekwondo Compendium 转载；二手来源，官方条号未核）';

export const RULE_SECTIONS = [
  {
    id: 'scoring', title: '有效得分', sub: 'Scoring', icon: '點',
    items: [
      {
        id: 'tech', art: '第 11 条', title: '允许的技术与得分部位',
        body: '拳法：用紧握拳的指节部位直线击打；脚法：踝关节以下任何部位。躯干得分区为护具覆盖部位（不得击打脊柱）；头部为锁骨以上区域，仅允许脚法。',
        source: 'WT Rules 2026-06 · Art. 11',
        ref: 'research/wt_rules_2026-06.txt:2437-2450',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'valid', art: '第 12.2 条', title: '有效得分的三个前提',
        body: '① 使用允许的技术；② 具备适当程度的击打力度（PSS 判定）；③ 命中得分部位。躯干与头部的腿法得分由电子护具系统（PSS）判定，拳法得分使用感应手套时需 PSS 与边裁共同确认。',
        source: 'WT Rules 2026-06 · Art. 12.2',
        ref: 'research/wt_rules_2026-06.txt:2491-2507；2634-2646',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'points', art: '第 12.3 条', title: '分值表',
        table: [
          ['拳击躯干', '1 分'], ['脚踢躯干', '2 分'], ['脚踢头部', '3 分'],
          ['转身踢 · 躯干', '4 分'], ['转身踢 · 头部', '6 分'],
        ],
        body: '有效转身踢击中躯干护具或头部时，在相应基础分上加倍：躯干 4 分、头部 6 分。后踢（Dwichagi）属于转身踢的一种——头与肩必须同时转动，才被认定为转身踢；没有同时转动的后踢不加倍。',
        source: 'WT Rules 2026-06 · Art. 12.3.1–3.4；Art. 12 解释 #1',
        ref: 'research/wt_rules_2026-06.txt:2509-2519；2610-2615',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'gjpoint', art: '第 12.3.5 条', title: '判罚带来的得分',
        body: '对手每收到 1 次 Gam-jeom，你得到 1 分。特别规定（12.3.5.1）：每局最后 10 秒内，因消极行为被判 Gam-jeom 时，记该选手 1 次 Gam-jeom，同时给对方 2 分。消极行为包括：① 越出边界线；② 倒地；③ 逃避对手或躲避。',
        source: 'WT Rules 2026-06 · Art. 12.3.5 / 12.3.5.1',
        ref: 'research/wt_rules_2026-06.txt:2520-2527；2740-2743',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'invalidate', art: '第 12.5 条', title: '得分无效：先犯规、后得分',
        body: '选手先有禁止行为、随后又得分的，主裁宣布该禁止行为的判罚，并取消随后的得分。',
        source: 'WT Rules 2026-06 · Art. 12.5',
        ref: 'research/wt_rules_2026-06.txt:2533-2537',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'ivr', art: '第 12.2.3 条', title: '电子护具的判定与录像回放',
        body: 'PSS（电子护具系统）对力度与有效接触的判定不属于即时录像回放（IVR）的审查范围。例外：当踢击命中头部但未得分时，只有主裁可以请求 IVR。',
        source: 'WT Rules 2026-06 · Art. 12.2.3（原文另引 Art. 21.3.2）',
        ref: 'research/wt_rules_2026-06.txt:2499-2503',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'matchscore', art: '第 12.4 条', title: '比赛得分',
        body: '常规赛制：比赛得分为三局得分之和，总分高者胜。三局两胜制（best of three）：比赛得分为三局中获胜局数之和。',
        source: 'WT Rules 2026-06 · Art. 12.4 / 12.4.1',
        ref: 'research/wt_rules_2026-06.txt:2529-2531',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
    ],
  },
  {
    id: 'fouls', title: '禁止行为与判罚', sub: 'Gam-jeom', icon: '判',
    items: [
      {
        id: 'gj-basic', art: '第 13.1–13.3 条', title: 'Gam-jeom 的效力',
        body: '判罚由主裁宣布。第 14 条列出的禁止行为均判 Gam-jeom；每次 Gam-jeom 记为对方 1 分（最后 10 秒因消极被判时记 2 分，见 12.3.5.1）。',
        source: 'WT Rules 2026-06 · Art. 13.1–13.3',
        ref: 'research/wt_rules_2026-06.txt:2733-2743',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'gj-list', art: '第 14.4.1 条', title: 'Gam-jeom 清单',
        body: '4.1.1 越出边界线 · 4.1.2 倒地 · 4.1.3 逃避或拖延比赛 · 4.1.4 抓抱或推对手 · 4.1.5 (a) 举腿阻挡、(b) 踢对手腿部以妨碍其腿法、(c) 以腰部以下为目标踢击、(d) 腰部以上举腿空踢 4 次及以上、(e) 举腿或空踢超过 3 秒以阻碍对手进攻 · 4.1.6 踢击腰部以下 · 4.1.7 主裁「Kal-yeo」后攻击对手 · 4.1.8 用手击打头部 · 4.1.9 膝顶或头撞 · 4.1.10 攻击已倒地对手 · 4.1.11 搂抱中用手/脚底攻击护具 · 4.1.12 搂抱中攻击后脑 · 4.1.13 选手或教练不当行为。',
        source: 'WT Rules 2026-06 · Art. 14.4.1',
        ref: 'research/wt_rules_2026-06.txt:2745-2779',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'gj-fall', art: '第 14 条解释', title: '倒地：什么时候不判？',
        body: '因偶然碰撞而倒地不判；但以倒地回避对手进攻、或倒地后拖延比赛，判 Gam-jeom。以转身踢得分后倒地不判罚。转身背对对手、以逃跑方式躲避攻击，同样视为消极。',
        source: 'WT Rules 2026-06 · Art. 14 解释 #1 ii / iii b',
        ref: 'research/wt_rules_2026-06.txt:2926-2930；2941-2944',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'gj-leg', art: '第 14 条解释', title: '举腿阻挡与空踢',
        body: '单纯举腿阻挡或剪腿动作本身受罚；但举腿后随即完成拳或腿法攻击则不判。腰部以上举腿空踢累计 4 次及以上，或持续举腿/空踢超过 3 秒以阻碍对手潜在进攻，判 Gam-jeom。',
        source: 'WT Rules 2026-06 · Art. 14.4.1.5 及解释 #1 v',
        ref: 'research/wt_rules_2026-06.txt:2753-2760；2976-2978',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'gj-10', art: '第 13.7 条', title: '10 次 Gam-jeom：主裁直权负（PUN）',
        body: '选手累计收到 10 次 Gam-jeom 时，主裁宣布其因主裁直权负（PUN）而负。三局两胜制中改为：单局收到 5 次 Gam-jeom，对手赢得该局。',
        source: 'WT Rules 2026-06 · Art. 13.7 / 13.7.1',
        ref: 'research/wt_rules_2026-06.txt:2794-2801',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'gj-serious', art: '第 14.4.1.13(g) 条', title: '「Kal-yeo」后攻击与严重不当行为',
        body: '选手先有禁止行为，随后又出现「Kal-yeo 后攻击」或其他违背体育精神的行为时，主裁可针对「Kal-yeo 后攻击」或「不当行为」再判第 2 次 Gam-jeom。',
        source: 'WT Rules 2026-06 · Art. 14.4.1.13(g)',
        ref: 'research/wt_rules_2026-06.txt:2777-2779',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'gj-coach', art: '第 14.4.2 / 14.5 条', title: '教练不当行为与黄牌',
        body: '教练或选手严重不当、不服从主裁指令时，主裁可出示黄牌并提交竞赛监督委员会调查处理。选手故意且反复拒绝遵守规则或主裁指令的，主裁可出示黄牌、直接判对方获胜。',
        source: 'WT Rules 2026-06 · Art. 14.4.2 / 14.5',
        ref: 'research/wt_rules_2026-06.txt:2780-2787',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
    ],
  },
  {
    id: 'win', title: '胜负判定', sub: 'Decision', icon: '勝',
    items: [
      {
        id: 'win-methods', art: '第 16 条', title: '九种获胜方式',
        body: 'RSC 主裁中止比赛 · PTF 最终得分 · PTG 分差 · GDP 黄金局得分 · SUP 优势判定 · WDR 弃权 · DSQ 取消资格 · PUN 主裁直权负 · DQB 严重违背体育精神取消资格。',
        source: 'WT Rules 2026-06 · Art. 16',
        ref: 'research/wt_rules_2026-06.txt:3404-3429',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'win-ptf', art: '第 16.2 条', title: 'PTF · 最终得分胜',
        body: '常规赛制：三局得分之和高者胜。三局两胜制：三局中获胜局数多者胜。',
        source: 'WT Rules 2026-06 · Art. 16 解释 #2',
        ref: 'research/wt_rules_2026-06.txt:3505-3509',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'win-ptg', art: '第 16.3 条', title: 'PTG · 分差胜',
        body: '常规赛制：双方分差达到 20 分（第 2 局结束或第 3 局任意时刻），主裁中止比赛并宣布分差胜。三局两胜制：单局分差达到 15 分即中止该局并宣布该局分差胜。成年组半决赛、决赛依赛事规程可不适用。',
        source: 'WT Rules 2026-06 · Art. 16 解释 #3',
        ref: 'research/wt_rules_2026-06.txt:3512-3519',
        note: '原文冲突：同一文件第 48 页 Explanation #8(ii)（research/wt_rules_2026-06.txt:3582-3585）仍写「单局 12 分」，与 Explanation #3 的 15 分不一致，疑为旧版条文残留。本游戏采用 15 分。',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'win-golden', art: '第 15 条', title: '黄金局（GDP）',
        body: '三局战平后，休息 1 分钟进行 1 分钟黄金局。前三局得分全部清零。黄金局中先得 2 分及以上、或对手收到 2 次 Gam-jeom 者获胜。若黄金局结束仍无人达到 2 分，则按优势判定：① 黄金局中拳法得分者；② 黄金局 PSS 有效命中数多者；③ 前三局胜局数多者；④ 四局累计 Gam-jeom 少者；⑤ 裁判与边裁依据黄金局内容判定。',
        source: 'WT Rules 2026-06 · Art. 15 / 16.4',
        ref: 'research/wt_rules_2026-06.txt:3168-3177；3179-3208',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'win-sup', art: '第 15.5 条', title: 'SUP · 三局两胜制的单局平局判定',
        body: '单局比分相同时，依次比较：① 转身/旋转踢得分多者；② 技术得分相同，按「头部 > 躯干 > 拳法 > Gam-jeom」的高价值得分多者；③ 上述相同，PSS 有效命中数多者；④ 仍相同，由裁判与边裁判定优势。',
        source: 'WT Rules 2026-06 · Art. 15.5',
        ref: 'research/wt_rules_2026-06.txt:3197-3208',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'win-pun', art: '第 16.8 条', title: 'PUN · 主裁直权负',
        body: '选手累计 10 次 Gam-jeom 时宣布 PUN（常规赛制）。三局两胜制下单局 5 次 Gam-jeom 即为该局负。',
        source: 'WT Rules 2026-06 · Art. 16 解释 #6 / 13.7',
        ref: 'research/wt_rules_2026-06.txt:3542-3546；2795-2798',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
    ],
  },
  {
    id: 'format', title: '赛制与场地', sub: 'Format', icon: '則',
    items: [
      {
        id: 'time', art: '第 7 条', title: '比赛时间',
        body: '每场 3 局、每局 2 分钟，局间休息 1 分钟；三局平局后休息 1 分钟加赛 1 分钟黄金局。技术代表可决定调整为：每局 1 分钟 × 3 局、1 分 30 秒 × 3 局、2 分钟 × 2 局，或 5 分钟 × 1 局（双方各 1 次 30 秒暂停）。',
        source: 'WT Rules 2026-06 · Art. 7.1–7.2',
        ref: 'research/wt_rules_2026-06.txt:2010-2029',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'area', art: '第 3 条', title: '比赛区域',
        body: '竞赛区（Contest Area）为 8m × 8m 正方形（含 60cm 边界线）或直径约 8m 的八边形（每边约 3.3m）。包含安全区的比赛区域不小于 10m × 10m、不大于 12m × 12m。必要时可设置于高出地面 0.6–1m 的平台上。',
        source: 'WT Rules 2026-06 · Art. 3（原文 1.1–1.2）',
        ref: 'research/wt_rules_2026-06.txt:357-379',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'weights-wc', art: '第 5 条', title: '世锦赛体重级别（8 级）',
        body: '男子：-54kg / -58kg / -63kg / -68kg / -74kg / -80kg / -87kg / +87kg。女子：-46kg / -49kg / -53kg / -57kg / -62kg / -67kg / -73kg / +73kg。另有 6 级体系（男子 -54/-60/-67/-74/-82/+82；女子 -46/-51/-57/-63/-70/+70）。',
        source: 'WT Rules 2026-06 · Art. 5.1',
        ref: 'research/wt_rules_2026-06.txt:1056-1124',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
      {
        id: 'weights-ol', art: '第 5.2 条', title: '奥运体重级别',
        body: '男子：-58kg / -68kg / -80kg / +80kg。女子：-49kg / -57kg / -67kg / +67kg。',
        source: 'WT Rules 2026-06 · Art. 5.2',
        ref: 'research/wt_rules_2026-06.txt:1127-1147',
        rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
      },
    ],
  },
  {
    id: 'poomsae', title: '品势评分', sub: 'Poomsae', icon: '勢',
    items: [
      {
        id: 'p-scale', art: '品势规则', title: '总分 10.0 的两大板块',
        body: '公认品势（Recognized Poomsae）满分 10.0：准确性（Technical Accuracy）4.0 + 表现力（Presentation）6.0。',
        source: 'WT Poomsae Competition Rules, 2024-09-30 生效版',
        ref: POOMSAE_REF,
        rulesVersion: 'WT Poomsae 2024-09-30', reviewedAt: '2026-12-17',
      },
      {
        id: 'p-acc', art: '品势规则 · 准确性', title: '准确性 4.0 与扣分',
        body: '考察基本动作准确性、各品势动作准确性、平衡。扣分：每次轻微动作失误 −0.1；每次重大失误 −0.3；无论已完成多少动作而重新开始品势 −0.6。',
        source: 'WT Poomsae Competition Rules, 2024-09-30 生效版',
        ref: POOMSAE_REF,
        rulesVersion: 'WT Poomsae 2024-09-30', reviewedAt: '2026-12-17',
      },
      {
        id: 'p-pres', art: '品势规则 · 表现力', title: '表现力 6.0 的三个维度',
        body: '速度与力量 2.0；力量、速度与节奏的控制 2.0；气的表现 2.0。表现力针对整套品势的整体表现评分，不对单个小失误逐次扣分。',
        source: 'WT Poomsae Competition Rules, 2024-09-30 生效版',
        ref: POOMSAE_REF,
        rulesVersion: 'WT Poomsae 2024-09-30', reviewedAt: '2026-12-17',
      },
      {
        id: 'p-free', art: '品势规则 · 自由品势', title: '自由品势（Freestyle）',
        body: '技术 6.0（跳侧踢、腾空连踢、旋转踢、格斗式连踢、特技踢、基本动作与实用性各 1.0）+ 表现力 4.0（创意、和谐、气的表现、音乐与编排各 1.0）。',
        source: 'WT Poomsae Competition Rules, 2024-09-30 生效版',
        ref: POOMSAE_REF,
        rulesVersion: 'WT Poomsae 2024-09-30', reviewedAt: '2026-12-17',
      },
      {
        id: 'p-game', art: '本游戏说明', title: '训练参考分，非官方裁判评分',
        body: '「节奏演武」把准确性 4.0 映射为按键判定（Good −0.05、Miss −0.3、误键 −0.1），把表现力 6.0 映射为节奏稳定度、连击完整度与气合完成度。得分仅用于训练反馈，不代表任何官方裁判评分。',
        source: '本游戏设计说明',
        ref: '本作设计说明（非 WT 规则）',
        rulesVersion: '本作说明', reviewedAt: '2026-12-17',
      },
    ],
  },
];

export const WEIGHT_TABLE = {
  wc8: {
    men: ['-54', '-58', '-63', '-68', '-74', '-80', '-87', '+87'],
    women: ['-46', '-49', '-53', '-57', '-62', '-67', '-73', '+73'],
  },
  olympic: { men: ['-58', '-68', '-80', '+80'], women: ['-49', '-57', '-67', '+67'] },
};

// 13 scenario questions. Every question carries its clause (`ref`, with exact
// line numbers in research/wt_rules_2026-06.txt for WT rules) and the rules
// version it was reviewed against (`rulesVersion` + `reviewedAt`).
export const QUIZ = [
  {
    id: 'q1', tag: '分值', q: '你以一记转身踢（转身成立）踢中对手躯干护具，PSS 有效，应得几分？',
    options: ['2 分', '4 分', '3 分', '6 分'], answer: 1,
    explain: '转身踢击中躯干在基础分（2 分）上加倍为 4 分；踢中头部才是 6 分。后踢需头肩同时转动才认定为转身踢。',
    ref: 'WT Rules 2026-06 · Art. 12.3.4 · research/wt_rules_2026-06.txt:2517-2519',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q2', tag: '分值', q: '拳法击中躯干护具、被判有效，得几分？',
    options: ['1 分', '2 分', '3 分', '0.5 分'], answer: 0,
    explain: '拳击中躯干护具 1 分；脚踢躯干 2 分，脚踢头部 3 分。',
    ref: 'WT Rules 2026-06 · Art. 12.3.1–3.3 · research/wt_rules_2026-06.txt:2511-2516',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q3', tag: '判罚', q: '第 3 局最后 8 秒，落后一方因出界被主裁判 Gam-jeom。比分应如何变化？',
    options: ['对手 +1 分', '对手 +2 分，该选手记 1 次 Gam-jeom', '对手 +1 分，该选手记 2 次 Gam-jeom', '只得 1 分且不给对手加分'], answer: 1,
    explain: '每局最后 10 秒内因消极行为（出界、倒地、逃跑/躲避）被判 Gam-jeom 时，记 1 次 Gam-jeom，并给对方 2 分。',
    ref: 'WT Rules 2026-06 · Art. 12.3.5.1 / 13.3.1 · research/wt_rules_2026-06.txt:2522-2527；2742-2743',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q4', tag: '判罚', q: '常规赛制中，一名选手累计收到多少次 Gam-jeom 会被主裁宣布 PUN 告负？',
    options: ['5 次', '8 次', '10 次', '12 次'], answer: 2,
    explain: '常规赛制累计 10 次 Gam-jeom 判 PUN；三局两胜制改为单局 5 次即该局负。',
    ref: 'WT Rules 2026-06 · Art. 13.7 / 13.7.1 · research/wt_rules_2026-06.txt:2794-2798',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q5', tag: '胜负', q: '常规赛制打满三局后双方比分相同，黄金局开始前比分如何处理？',
    options: ['带入黄金局', '清零，前 3 局得分作废', '领先方先加 1 分', '只保留第 3 局得分'], answer: 1,
    explain: '进入黄金局后，前三局所有得分清零。黄金局 1 分钟，先得 2 分或对手收到 2 次 Gam-jeom 者胜。',
    ref: 'WT Rules 2026-06 · Art. 15.2–15.3 · research/wt_rules_2026-06.txt:3172-3177',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q6', tag: '胜负', q: '黄金局打满 1 分钟，双方都未达到 2 分，也没有人收到 2 次 Gam-jeom。优势判定的第一顺位是什么？',
    options: ['前三局胜局数多者', '黄金局中拳法得分者', '四局 Gam-jeom 少者', '黄金局 PSS 命中数多者'], answer: 1,
    explain: '优势判定顺序：① 黄金局拳法得分 → ② 黄金局 PSS 有效命中数 → ③ 前三局胜局数 → ④ 四局 Gam-jeom 少者 → ⑤ 裁判判定。',
    ref: 'WT Rules 2026-06 · Art. 15.4 · research/wt_rules_2026-06.txt:3179-3195',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q7', tag: '胜负', q: '常规赛制中，分差达到多少分时主裁会中止比赛、宣布分差胜（PTG）？',
    options: ['10 分', '12 分', '15 分', '20 分'], answer: 3,
    explain: '常规赛制：分差 20 分（第 2 局结束或第 3 局任意时刻）。三局两胜制为单局 15 分。注意规则原文后文 Explanation #8 残留「单局 12 分」的旧条文，与 Explanation #3 冲突。',
    ref: 'WT Rules 2026-06 · Art. 16 解释 #3 · research/wt_rules_2026-06.txt:3512-3519',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q8', tag: '技术', q: '关于电子护具（PSS）对踢击的判定，下列说法正确的是？',
    options: ['PSS 判定可以通过 IVR 复核改判', '任何未得分情况主裁都可请求 IVR', 'PSS 判定不属于 IVR 范围；只有踢中头部却未得分时主裁可请求 IVR', '教练可以对 PSS 判定随时提出 IVR'], answer: 2,
    explain: 'PSS 对力度、有效接触的判定不接受 IVR 审查；例外是踢击头部未得分时，仅主裁可请求 IVR。',
    ref: 'WT Rules 2026-06 · Art. 12.2.3 · research/wt_rules_2026-06.txt:2499-2503',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q9', tag: '判罚', q: '对手连续举手表示抗议并持续抓抱你，以下哪项属于第 14 条列出的 Gam-jeom？',
    options: ['抓抱或推对手', '得分后倒地', '偶然碰撞倒地', '踢击后收回原位'], answer: 0,
    explain: '抓抱或推对手（14.4.1.4）判 Gam-jeom；得分后倒地与偶然碰撞倒地不判。',
    ref: 'WT Rules 2026-06 · Art. 14.4.1.4 及解释 · research/wt_rules_2026-06.txt:2752；2926-2930；2960-2974',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q10', tag: '判罚', q: '某选手举起脚阻挡对手进攻，随后没有接任何拳法或腿法攻击。裁判应如何处理？',
    options: ['不判，属于合法防守', '判 Gam-jeom', '直接判 PUN', '口头警告即可'], answer: 1,
    explain: '举腿阻挡或剪腿本身受罚；只有举腿后随即完成拳或腿法攻击才不判。',
    ref: 'WT Rules 2026-06 · Art. 14.4.1.5 及解释 · research/wt_rules_2026-06.txt:2753-2760；2976-2978',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
  {
    id: 'q11', tag: '品势', q: '公认品势满分 10.0 分中，准确性与表现力各占多少？',
    options: ['准确性 5.0 + 表现力 5.0', '准确性 4.0 + 表现力 6.0', '准确性 6.0 + 表现力 4.0', '技术 6.0 + 表现力 4.0'], answer: 1,
    explain: '公认品势：准确性 4.0 + 表现力 6.0（速度与力量 2.0、节奏控制 2.0、气的表现 2.0）。技术 6.0 + 表现力 4.0 是自由品势的结构。',
    ref: 'WT Poomsae Competition Rules, 2024-09-30 生效版（二手转载，条号未核）',
    rulesVersion: 'WT Poomsae 2024-09-30', reviewedAt: '2026-12-17',
  },
  {
    id: 'q12', tag: '品势', q: '品势比赛中，选手做到第 12 个动作时意识到站姿错误，于是从头重新开始整套品势。准确性扣分是多少？',
    options: ['−0.1', '−0.3', '−0.6', '不扣分'], answer: 2,
    explain: '不论已完成多少动作，只要重新开始品势即扣 0.6 分；轻微动作失误每次 −0.1，重大失误每次 −0.3。',
    ref: 'WT Poomsae Competition Rules, 2024-09-30 生效版（二手转载，条号未核）',
    rulesVersion: 'WT Poomsae 2024-09-30', reviewedAt: '2026-12-17',
  },
  {
    id: 'q13', tag: '赛制', q: '以下哪一组是 2026 年世锦赛的女子 8 个级别？',
    options: ['-46 / -49 / -53 / -57 / -62 / -67 / -73 / +73', '-49 / -57 / -67 / +67', '-46 / -49 / -53 / -57 / -63 / -67 / -73 / +73', '-45 / -49 / -53 / -57 / -62 / -67 / -73 / +73'], answer: 0,
    explain: '世锦赛 8 级：女子 -46/-49/-53/-57/-62/-67/-73/+73，男子 -54/-58/-63/-68/-74/-80/-87/+87。第二项是奥运级别（4 级）。',
    ref: 'WT Rules 2026-06 · Art. 5.1 · research/wt_rules_2026-06.txt:1056-1094',
    rulesVersion: 'WT 2026-06-01', reviewedAt: '2026-12-17',
  },
];
