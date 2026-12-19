import { YUDANJA_FORMS } from './yudanja.js';

// Taegeuk 1–8 data. Movement order, left/right hand, stance and turns were
// cross-checked against Snapkick, Lehigh Valley TKD, taekwondo-ai.com step
// tables and the Taekwondo Wiki (Fandom) written instructions.
// Floor positions are computed by integrating `turn` (deg, + = left/CCW) and
// `adv` (step units; negative = moving backward). The path is a schematic
// (走位示意，非比例尺) and is auto-calibrated so each form closes at its start.

export const TECHS = {
  // ---------------- blocks ----------------
  'arae': { ko: '아래막기', zh: '下格挡', en: 'Low Block', lane: 'block' },
  'an': { ko: '몸통 안막기', zh: '中段内格挡', en: 'Inward Block', lane: 'block' },
  'eolgul': { ko: '얼굴막기', zh: '上格挡', en: 'High Block', lane: 'block' },
  'bakkat': { ko: '바깥막기', zh: '前臂外格挡', en: 'Outward Block', lane: 'block' },
  'sonnal-bakkat': { ko: '한손날 바깥막기', zh: '单手刀外侧格挡', en: 'Single Knifehand Block', lane: 'block' },
  'sonnal-geodeureo': { ko: '손날 거들어 바깥막기', zh: '双手刀外侧格挡', en: 'Double Knifehand Block', lane: 'block' },
  'sonnal-biteureo': { ko: '얼굴 손날 비틀어 바깥막기', zh: '刀手旋腕外格挡', en: 'Knifehand High Twist Block', lane: 'block' },
  'sonnal-low': { ko: '아래 손날 거들어막기', zh: '低位双手刀格挡', en: 'Low Knifehand Block', lane: 'block' },
  'batangson-an': { ko: '바탕손 안막기', zh: '掌根内格挡', en: 'Inward Palmheel Block', lane: 'block' },
  'batangson-geodeureo': { ko: '바탕손 거들어 안막기', zh: '辅助掌根内格挡', en: 'Augmented Palmheel Block', lane: 'block' },
  'palmok-oesan': { ko: '팔목 외산막기', zh: '单臂山形格挡', en: 'Single Mountain Block', lane: 'block' },
  'gawi': { ko: '가위막기', zh: '剪刀格挡', en: 'Scissors Block', lane: 'block' },
  'eotgeoreo': { ko: '아래 엇걸어막기', zh: '低位交叉格挡', en: 'Low Cross Block', lane: 'block' },
  'hecheo-bakkat': { ko: '바깥팔목 헤쳐막기', zh: '中段开合格挡', en: 'Middle Opening Block', lane: 'block' },
  'hecheo-arae': { ko: '아래 헤쳐막기', zh: '低位开合格挡', en: 'Low Opening Block', lane: 'block' },
  'geodeureo-arae': { ko: '아래 거들어막기', zh: '辅助下格挡', en: 'Augmented Low Block', lane: 'block' },
  'geodeureo-bakkat': { ko: '거들어 바깥막기', zh: '辅助外格挡', en: 'Augmented Outward Block', lane: 'block' },
  'bojumeok': { ko: '보주먹준비', zh: '抱拳准备', en: 'Covered Fist Ready', lane: 'block' },
  'sonnal-yeop': { ko: '한손날 옆막기', zh: '单手刀侧格挡', en: 'Single Knifehand Side Block', lane: 'block' },
  // ---------------- strikes ----------------
  'punch': { ko: '몸통 지르기', zh: '中段冲拳', en: 'Middle Punch', lane: 'strike' },
  'high-punch': { ko: '얼굴 지르기', zh: '高段冲拳', en: 'High Punch', lane: 'strike' },
  'double-punch': { ko: '두 번 지르기', zh: '双冲拳', en: 'Double Punch', lane: 'strike' },
  'sonnal-anchigi': { ko: '목 손날 안치기', zh: '手刀砍颈', en: 'Knifehand Neck Strike', lane: 'strike' },
  'jebipum': { ko: '목 제비품 안치기', zh: '燕形手刀砍颈', en: 'Swallowform Strike', lane: 'strike' },
  'deungjumeok': { ko: '얼굴 등주먹 앞치기', zh: '背拳击面', en: 'Backfist Strike', lane: 'strike' },
  'deungjumeok-bakkat': { ko: '얼굴 등주먹 바깥치기', zh: '背拳外侧击', en: 'Outward Backfist', lane: 'strike' },
  'palkkumchi': { ko: '팔꿈치 돌려치기', zh: '肘击', en: 'Elbow Strike', lane: 'strike' },
  'palkkumchi-target': { ko: '팔꿈치 표적 앞치기', zh: '肘部目标击', en: 'Elbow Target Strike', lane: 'strike' },
  'mejumeok': { ko: '메주먹 내려치기', zh: '锤拳下砸', en: 'Hammerfist Strike', lane: 'strike' },
  'pyeonsonkkeut': { ko: '거들어 세워찌르기', zh: '立指刺喉', en: 'Vertical Fingertip Thrust', lane: 'strike' },
  'jeocheo': { ko: '젖혀지르기', zh: '翻拳双勾击', en: 'Turn-over Punch', lane: 'strike' },
  'teok': { ko: '턱 당겨지르기', zh: '拉拽上勾拳', en: 'Pulling Uppercut', lane: 'strike' },
  'yeopjireugi': { ko: '옆지르기', zh: '侧冲拳', en: 'Side Punch', lane: 'strike' },
  // ---------------- kicks ----------------
  'apchagi': { ko: '앞차기', zh: '前踢', en: 'Front Kick', lane: 'kick' },
  'yeopchagi': { ko: '옆차기', zh: '侧踢', en: 'Side Kick', lane: 'kick' },
  'dollyeochagi': { ko: '돌려차기', zh: '横踢', en: 'Roundhouse Kick', lane: 'kick' },
  'mureup': { ko: '무릎 올려치기', zh: '膝撞', en: 'Knee Strike', lane: 'kick' },
  'pyojeok': { ko: '표적차기', zh: '目标踢（半月踢）', en: 'Target Kick', lane: 'kick' },
  'dubaldangseong': { ko: '두발당성차기', zh: '双飞前踢', en: 'Double Front Kick', lane: 'kick' },
  'ttwieo-ap': { ko: '뛰어 앞차기', zh: '腾空前踢', en: 'Jumping Front Kick', lane: 'kick' },
  // ---------------- Yudanja (black-belt forms) hand techniques ----------------
  'geumgangmakgi': { ko: '금강막기', zh: '金刚格挡（菱形）', en: 'Diamond Block', lane: 'block' },
  'hansonnal-an': { ko: '한손날 안막기', zh: '单手刀内格挡', en: 'Knifehand Inward Block', lane: 'block' },
  'batangson-ap': { ko: '얼굴 바탕손 앞치기', zh: '掌根击面', en: 'Palmheel Jaw Strike', lane: 'strike' },
  'taesanmakgi': { ko: '태산막기', zh: '泰山格挡', en: 'Mountain Block', lane: 'block' },
  'meongechigi': { ko: '멍에치기', zh: '双肘侧击', en: 'Double Elbow Side Strike', lane: 'strike' },
  'hwangsomakgi': { ko: '황소막기', zh: '黄牛格挡', en: 'Bull Block', lane: 'block' },
  'eotgeoreo-eolgul': { ko: '얼굴 엇걸어막기', zh: '上段交叉格挡', en: 'High Cross Block', lane: 'block' },
  'dujumeok-heori': { ko: '두 주먹 허리', zh: '双拳收腰', en: 'Twin-Fist Waist Posture', lane: 'block' },
  'eopeojjireugi': { ko: '엎어찌르기', zh: '并指平刺', en: 'Horizontal Fingertip Thrust', lane: 'strike' },
  'chetdarijireugi': { ko: '쳇다리지르기', zh: '双拳齐出', en: 'Simultaneous Punch', lane: 'strike' },
  // ---------------- more Yudanja techniques ----------------
  'huryeochagi': { ko: '후려차기', zh: '勾踢 / 转身侧踢', en: 'Hook / Turning Side Kick', lane: 'kick' },
  'mok-sonnal-bakkat': { ko: '목 손날 바깥치기', zh: '手刀外砍颈', en: 'Outward Knifehand Strike', lane: 'strike' },
  'hansonnal-arae': { ko: '한손날 아래막기', zh: '单手刀下格挡', en: 'Low Knifehand Block', lane: 'block' },
  'ageumson': { ko: '아금손 앞치기', zh: '虎口击喉', en: 'Arc-Hand Strike', lane: 'strike' },
  'mureup-nulleo': { ko: '무릎 눌러꺾기', zh: '压膝下砸', en: 'Knee Break', lane: 'block' },
  'anpalmok-hecheo': { ko: '안팔목 헤쳐막기', zh: '前臂开合格挡', en: 'Inner Forearm Opening Block', lane: 'block' },
  'arae-jeocheo': { ko: '아래 젖혀지르기', zh: '低位翻拳刺', en: 'Low Turn-over Fingertip Thrust', lane: 'strike' },
  'batangson-nulleo': { ko: '바탕손 눌러막기', zh: '掌根压挡', en: 'Palmheel Pressing Block', lane: 'block' },
  'palkkumchi-yeop': { ko: '팔꿈치 옆치기', zh: '肘部侧击', en: 'Elbow Side Strike', lane: 'strike' },
  'doljjeogwi': { ko: '돌쩌귀', zh: '铰手击', en: 'Hinge Strike', lane: 'strike' },
  'hwidulleo-jabadanggi': { ko: '휘둘러 잡아당기기', zh: '缠抱拉拽', en: 'Twist & Pull', lane: 'strike' },
  'tongmilgi': { ko: '통밀기', zh: '双掌推', en: 'Pushing Hands', lane: 'block' },
  'anpalmok-geodeureo-bakkat': { ko: '안팔목 거들어 바깥막기', zh: '辅助前臂外格挡', en: 'Augmented Inner Forearm Block', lane: 'block' },
  'taesanmilgi': { ko: '태산밀기', zh: '泰山推', en: 'Mountain Push', lane: 'strike' },
  'nalgae': { ko: '날개펴기', zh: '展翅', en: 'Wing Spread', lane: 'block' },
  'du-bamjumeok': { ko: '두 밤주먹 치기', zh: '双栗拳击', en: 'Twin Knuckle Strike', lane: 'strike' },
  'hansonnal-biteureo': { ko: '한손날 비틀어 바깥막기', zh: '单手刀旋腕外格挡', en: 'Knifehand Twist Block', lane: 'block' },
  'hwidulleo-makgi': { ko: '휘둘러막기', zh: '挥臂格挡', en: 'Twisting Block', lane: 'block' },
  'geumgang-yeopjireugi': { ko: '금강 옆지르기', zh: '金刚侧冲拳', en: 'Diamond Side Punch', lane: 'strike' },
  'oesanmakgi': { ko: '외산막기', zh: '外山格挡', en: 'Single Mountain Block', lane: 'block' },
};

export const STANCE_ZH = {
  walking: '行步站姿（앞서기）',
  front: '前屈立（앞굽이）',
  back: '后屈立（뒷굽이）',
  tiger: '虎步（범서기）',
  horse: '骑马站姿（주춤서기）',
  closed: '并步（모아서기）',
  parallel: '平行站姿（나란히서기）',
  kick: '踢腿支撑',
  kkoa: '后交叉步（뒤꼬아서기）',
};

// c(turn, adv, stance, side, parts, kihap)
const c = (turn, adv, stance, side, parts, kihap = false) => ({ turn, adv, stance, side, parts, kihap });

export const FORMS = [
  {
    id: 't1', num: 1, ko: '태극 1장', name: '太极一章', hanja: '太極一章', trigram: '☰', trigramName: '乾 · 天',
    grade: '8 级（白带）', line: '王', kihap: '第 18 动 · 右中段冲拳（前屈立）',
    meaning: '乾为天、为光，万物之始。以最基础的站姿、格挡、冲拳与前踢构成，是跆拳道修行的起点。',
    cue: '动作朴素，但每一动都要“肩沉、腰拧、气合于末”。行步站姿与出拳落点一致，别抢拍。',
    version: '国技院标准 18 动',
    counts: [
      c(90, 1, 'walking', 'L', [['arae', 'L']]),
      c(0, 1, 'walking', 'R', [['punch', 'R']]),
      c(-180, 1, 'walking', 'R', [['arae', 'R']]),
      c(0, 1, 'walking', 'L', [['punch', 'L']]),
      c(90, 1.5, 'front', 'L', [['arae', 'L']]),
      c(0, 0, 'front', 'L', [['punch', 'R']]),
      c(-90, 1, 'walking', 'R', [['an', 'L']]),
      c(0, 1, 'walking', 'L', [['punch', 'R']]),
      c(180, 1, 'walking', 'L', [['an', 'R']]),
      c(0, 1, 'walking', 'R', [['punch', 'L']]),
      c(-90, 1.5, 'front', 'R', [['arae', 'R']]),
      c(0, 0, 'front', 'R', [['punch', 'L']]),
      c(90, 1, 'walking', 'L', [['eolgul', 'L']]),
      c(0, 1, 'walking', 'R', [['apchagi', 'R'], ['punch', 'R']]),
      c(-180, 1, 'walking', 'R', [['eolgul', 'R']]),
      c(0, 1, 'walking', 'L', [['apchagi', 'L'], ['punch', 'L']]),
      c(-90, 1.5, 'front', 'L', [['arae', 'L']]),
      c(0, 1.5, 'front', 'R', [['punch', 'R']], true),
    ],
  },
  {
    id: 't2', num: 2, ko: '태극 2장', name: '太极二章', hanja: '太極二章', trigram: '☱', trigramName: '兑 · 泽',
    grade: '7 级', line: '王', kihap: '第 18 动 · 右中段冲拳',
    meaning: '兑为泽，外柔内刚。动作如湖水般流畅，但收势坚定；前踢落地成前屈立，体会重心下沉生力。',
    cue: '前踢接高段冲拳（8、10 动）落地要稳，前屈立比行步站姿更长；最后三动连续前踢接冲拳，节奏不要赶。',
    version: '国技院标准 18 动',
    counts: [
      c(90, 1, 'walking', 'L', [['arae', 'L']]),
      c(0, 1.5, 'front', 'R', [['punch', 'R']]),
      c(-180, 1, 'walking', 'R', [['arae', 'R']]),
      c(0, 1.5, 'front', 'L', [['punch', 'L']]),
      c(90, 1, 'walking', 'L', [['an', 'R']]),
      c(0, 1, 'walking', 'R', [['an', 'L']]),
      c(90, 1, 'walking', 'L', [['arae', 'L']]),
      c(0, 1.5, 'front', 'R', [['apchagi', 'R'], ['high-punch', 'R']]),
      c(180, 1, 'walking', 'R', [['arae', 'R']]),
      c(0, 1.5, 'front', 'L', [['apchagi', 'L'], ['high-punch', 'L']]),
      c(90, 1, 'walking', 'L', [['eolgul', 'L']]),
      c(0, 1, 'walking', 'R', [['eolgul', 'R']]),
      c(-90, 1, 'walking', 'L', [['an', 'R']]),
      c(180, 1, 'walking', 'R', [['an', 'L']]),
      c(90, 1, 'walking', 'L', [['arae', 'L']]),
      c(0, 1, 'walking', 'R', [['apchagi', 'R'], ['punch', 'R']]),
      c(0, 1, 'walking', 'L', [['apchagi', 'L'], ['punch', 'L']]),
      c(0, 1, 'walking', 'R', [['apchagi', 'R'], ['punch', 'R']], true),
    ],
  },
  {
    id: 't3', num: 3, ko: '태극 3장', name: '太极三章', hanja: '太極三章', trigram: '☲', trigramName: '离 · 火',
    grade: '6 级', line: '王', kihap: '第 20 动 · 左中段冲拳',
    meaning: '离为火，象征热情与光明。首次引入手刀技术、后屈立与“前踢—双冲拳”组合，动作要像火一样有爆发力。',
    cue: '第 7、9 动单手刀格挡在后屈立中完成，重心 70% 留在后腿；第 19、20 动是“前踢—下格挡—冲拳”三连，一气呵成。',
    version: '国技院标准 20 动',
    counts: [
      c(90, 1, 'walking', 'L', [['arae', 'L']]),
      c(0, 1.5, 'front', 'R', [['apchagi', 'R'], ['double-punch', 'B']]),
      c(-180, 1, 'walking', 'R', [['arae', 'R']]),
      c(0, 1.5, 'front', 'L', [['apchagi', 'L'], ['double-punch', 'B']]),
      c(90, 1, 'walking', 'L', [['sonnal-anchigi', 'R']]),
      c(0, 1, 'walking', 'R', [['sonnal-anchigi', 'L']]),
      c(90, 0.9, 'back', 'L', [['sonnal-bakkat', 'L']]),
      c(0, 1.4, 'front', 'L', [['punch', 'R']]),
      c(-180, 0.9, 'back', 'R', [['sonnal-bakkat', 'R']]),
      c(0, 1.4, 'front', 'R', [['punch', 'L']]),
      c(90, 1, 'walking', 'L', [['an', 'R']]),
      c(0, 1, 'walking', 'R', [['an', 'L']]),
      c(-90, 1, 'walking', 'L', [['arae', 'L']]),
      c(0, 1.5, 'front', 'R', [['apchagi', 'R'], ['double-punch', 'B']]),
      c(-180, 1, 'walking', 'R', [['arae', 'R']]),
      c(0, 1.5, 'front', 'L', [['apchagi', 'L'], ['double-punch', 'B']]),
      c(90, 1, 'walking', 'L', [['arae', 'L'], ['punch', 'R']]),
      c(0, 1, 'walking', 'R', [['arae', 'R'], ['punch', 'L']]),
      c(0, 1, 'walking', 'L', [['apchagi', 'L'], ['arae', 'L'], ['punch', 'R']]),
      c(0, 1, 'walking', 'R', [['apchagi', 'R'], ['arae', 'R'], ['punch', 'L']], true),
    ],
  },
  {
    id: 't4', num: 4, ko: '태극 4장', name: '太极四章', hanja: '太極四章', trigram: '☳', trigramName: '震 · 雷',
    grade: '5 级', line: '王（先第三线后第二线）', kihap: '第 20 动 · 双冲拳',
    meaning: '震为雷，威严而有力量。首次出现侧踢、立指刺喉、燕形手刀与背拳，动作要像雷一样果敢有力。',
    cue: '第 7—8 动是左、右侧踢连踢接双手刀；第 15—18 动原地转身的内格挡冲拳，拧腰方向与转身方向相反，最易做错。',
    version: '国技院标准 20 动',
    counts: [
      c(90, 0.91, 'back', 'L', [['sonnal-geodeureo', 'L']]),
      c(0, 1.41, 'front', 'R', [['pyeonsonkkeut', 'R']]),
      c(-180, 0.69, 'back', 'R', [['sonnal-geodeureo', 'R']]),
      c(0, 1.19, 'front', 'L', [['pyeonsonkkeut', 'L']]),
      c(90, 1.21, 'front', 'L', [['jebipum', 'R']]),
      c(0, 1.31, 'front', 'R', [['apchagi', 'R'], ['punch', 'L']]),
      c(0, 0, 'kick', 'R', [['yeopchagi', 'L']]),
      c(0, 1.11, 'back', 'R', [['yeopchagi', 'R'], ['sonnal-geodeureo', 'R']]),
      c(-90, 0.69, 'back', 'L', [['bakkat', 'L']]),
      c(0, 0, 'back', 'L', [['apchagi', 'R'], ['an', 'R']]),
      c(-180, 0, 'back', 'R', [['bakkat', 'R']]),
      c(0, 0, 'back', 'R', [['apchagi', 'L'], ['an', 'L']]),
      c(90, 0.79, 'front', 'L', [['jebipum', 'R']]),
      c(0, 0.89, 'front', 'R', [['apchagi', 'R'], ['deungjumeok', 'R']]),
      c(90, 0.69, 'walking', 'L', [['an', 'L']]),
      c(0, 0, 'walking', 'L', [['punch', 'R']]),
      c(180, 0.91, 'walking', 'R', [['an', 'R']]),
      c(0, 0, 'walking', 'R', [['punch', 'L']]),
      c(90, 0.99, 'front', 'L', [['an', 'L'], ['double-punch', 'B']]),
      c(0, 0.99, 'front', 'R', [['an', 'R'], ['double-punch', 'B']], true),
    ],
  },
  {
    id: 't5', num: 5, ko: '태극 5장', name: '太极五章', hanja: '太極五章', trigram: '☴', trigramName: '巽 · 风',
    grade: '4 级', line: '王（先第三线后第二线）', kihap: '第 20 动 · 背拳',
    meaning: '巽为风，时而强劲时而柔和。以锤拳下砸、肘击、侧踢接肘部目标击为主，刚柔交替，如风之变化。',
    cue: '第 2、4 动锤拳下砸前要有提拳高弧线；第 16、18 动侧踢后落脚成前屈立，用另一侧肘击入掌，气合在第 20 动。',
    version: '国技院标准 20 动',
    counts: [
      c(90, 1, 'front', 'L', [['arae', 'L']]),
      c(0, 0.35, 'walking', 'L', [['mejumeok', 'L']]),
      c(-180, 1, 'front', 'R', [['arae', 'R']]),
      c(0, 0.35, 'walking', 'R', [['mejumeok', 'R']]),
      c(90, 0.95, 'front', 'L', [['an', 'L'], ['an', 'R']]),
      c(0, 1.05, 'front', 'R', [['apchagi', 'R'], ['deungjumeok', 'R'], ['an', 'L']]),
      c(0, 1.05, 'front', 'L', [['apchagi', 'L'], ['deungjumeok', 'L'], ['an', 'R']]),
      c(0, 0.95, 'front', 'R', [['deungjumeok', 'R']]),
      c(270, 0.8, 'back', 'L', [['sonnal-bakkat', 'L']]),
      c(0, 1.1, 'front', 'R', [['palkkumchi', 'R']]),
      c(-180, 0.8, 'back', 'R', [['sonnal-bakkat', 'R']]),
      c(0, 1.1, 'front', 'L', [['palkkumchi', 'L']]),
      c(90, 1.05, 'front', 'L', [['arae', 'L'], ['an', 'R']]),
      c(0, 1.15, 'front', 'R', [['apchagi', 'R'], ['arae', 'R'], ['an', 'L']]),
      c(90, 1, 'front', 'L', [['eolgul', 'L']]),
      c(0, 0.9, 'front', 'R', [['yeopchagi', 'R'], ['palkkumchi-target', 'L']]),
      c(-180, 1, 'front', 'R', [['eolgul', 'R']]),
      c(0, 0.9, 'front', 'L', [['yeopchagi', 'L'], ['palkkumchi-target', 'R']]),
      c(90, 1.05, 'front', 'L', [['arae', 'L'], ['an', 'R']]),
      c(0, 0.75, 'kkoa', 'R', [['apchagi', 'R'], ['deungjumeok', 'R']], true),
    ],
  },
  {
    id: 't6', num: 6, ko: '태극 6장', name: '太极六章', hanja: '太極六章', trigram: '☵', trigramName: '坎 · 水',
    grade: '3 级', line: '王（后段向后行进）', kihap: '第 19 动 · 左中段冲拳',
    meaning: '坎为水，柔韧而深远。引入横踢、旋腕刀手格挡与掌根格挡，后半段向后退步完成，如水之回旋。',
    cue: '第 6、12 动横踢在转身之前完成（踢完再转）；第 10 动低位开合格挡要慢；第 16—19 动向后退步，重心别前倾。',
    version: '国技院标准 19 动',
    counts: [
      c(90, 1.06, 'front', 'L', [['arae', 'L']]),
      c(0, 0.46, 'back', 'L', [['apchagi', 'R'], ['bakkat', 'L']]),
      c(-180, 0.94, 'front', 'R', [['arae', 'R']]),
      c(0, 0.34, 'back', 'R', [['apchagi', 'L'], ['bakkat', 'R']]),
      c(90, 0.98, 'front', 'L', [['sonnal-biteureo', 'R']]),
      c(90, 0.86, 'front', 'L', [['dollyeochagi', 'R'], ['bakkat', 'L'], ['punch', 'R']]),
      c(0, 1.26, 'front', 'R', [['apchagi', 'R'], ['punch', 'L']]),
      c(180, 0.94, 'front', 'R', [['bakkat', 'R'], ['punch', 'L']]),
      c(0, 1.14, 'front', 'L', [['apchagi', 'L'], ['punch', 'R']]),
      c(90, 0.68, 'parallel', 'R', [['hecheo-arae', 'B']]),
      c(0, 0.98, 'front', 'R', [['sonnal-biteureo', 'L']]),
      c(90, 0.56, 'front', 'R', [['dollyeochagi', 'L'], ['arae', 'R']]),
      c(0, 0.46, 'back', 'R', [['apchagi', 'L'], ['bakkat', 'R']]),
      c(180, 0.94, 'front', 'L', [['arae', 'L']]),
      c(0, 0.34, 'back', 'L', [['apchagi', 'R'], ['bakkat', 'L']]),
      c(90, 0, 'back', 'L', [['sonnal-geodeureo', 'L']]),
      c(0, -0.62, 'back', 'R', [['sonnal-geodeureo', 'R']]),
      c(0, -1.02, 'front', 'L', [['batangson-an', 'L'], ['punch', 'R']]),
      c(0, -1.02, 'front', 'R', [['batangson-an', 'R'], ['punch', 'L']], true),
    ],
  },
  {
    id: 't7', num: 7, ko: '태극 7장', name: '太极七章', hanja: '太極七章', trigram: '☶', trigramName: '艮 · 山',
    grade: '2 级', line: '王', kihap: '第 25 动 · 侧冲拳',
    meaning: '艮为山，稳重而不可动摇。虎步、剪刀格挡、膝撞、交叉格挡与马步侧击相继出现，要求下盘沉稳如山。',
    cue: '虎步重心在后腿；第 12—13 动每步要做两次剪刀格挡；第 15、18 动膝撞后跳入后交叉步双翻拳；第 24—25 动马步先看左再打右。',
    version: '国技院标准 25 动',
    counts: [
      c(90, 0.7, 'tiger', 'L', [['batangson-an', 'R']]),
      c(0, 0.25, 'tiger', 'L', [['apchagi', 'R'], ['an', 'L']]),
      c(-180, 0.7, 'tiger', 'R', [['batangson-an', 'L']]),
      c(0, 0.25, 'tiger', 'R', [['apchagi', 'L'], ['an', 'R']]),
      c(90, 0.68, 'back', 'L', [['sonnal-low', 'L']]),
      c(0, 0.68, 'back', 'R', [['sonnal-low', 'R']]),
      c(90, 0.8, 'tiger', 'L', [['batangson-geodeureo', 'R']]),
      c(0, 0, 'tiger', 'L', [['deungjumeok', 'R']]),
      c(-180, 0.8, 'tiger', 'R', [['batangson-geodeureo', 'L']]),
      c(0, 0, 'tiger', 'R', [['deungjumeok', 'L']]),
      c(90, 0.18, 'closed', 'L', [['bojumeok', 'B']]),
      c(0, 0.78, 'front', 'L', [['gawi', 'B']]),
      c(0, 0.78, 'front', 'R', [['gawi', 'B']]),
      c(270, 0.9, 'front', 'L', [['hecheo-bakkat', 'B']]),
      c(0, 0.5, 'kkoa', 'R', [['mureup', 'R'], ['jeocheo', 'B']]),
      c(0, 0.9, 'front', 'R', [['eotgeoreo', 'B']]),
      c(-180, 0.9, 'front', 'R', [['hecheo-bakkat', 'B']]),
      c(0, 0.5, 'kkoa', 'L', [['mureup', 'L'], ['jeocheo', 'B']]),
      c(0, 0.9, 'front', 'L', [['eotgeoreo', 'B']]),
      c(90, 0.92, 'walking', 'L', [['deungjumeok-bakkat', 'L']]),
      c(0, 0.42, 'horse', 'L', [['pyojeok', 'R'], ['palkkumchi-target', 'R']]),
      c(0, 0.92, 'walking', 'R', [['deungjumeok-bakkat', 'R']]),
      c(0, 0.42, 'horse', 'R', [['pyojeok', 'L'], ['palkkumchi-target', 'L']]),
      c(0, 0, 'horse', 'L', [['sonnal-yeop', 'L']]),
      c(0, 0.42, 'horse', 'L', [['yeopjireugi', 'R']], true),
    ],
  },
  {
    id: 't8', num: 8, ko: '태극 8장', name: '太极八章', hanja: '太極八章', trigram: '☷', trigramName: '坤 · 地',
    grade: '1 级', line: '王（倒序：先行进至第三线）', kihap: '第 2 动（双飞前踢）· 第 18 动（腾空前踢）',
    meaning: '坤为地，厚德载物，是太极八章的收官。动作最丰富：双飞前踢、山形格挡、拉拽上勾拳、腾空前踢，象征大地的包容与厚重。',
    cue: '第 2 动双飞前踢一次起跳连踢两脚；第 18 动则是先左前踢、再跳右前踢，两者不同。全程共两个气合。',
    version: '国技院标准 24 动（部分流派细分 27 个动作）',
    counts: [
      c(0, 0.35, 'front', 'L', [['geodeureo-bakkat', 'L'], ['punch', 'R']]),
      c(0, 0.55, 'front', 'L', [['dubaldangseong', 'B'], ['an', 'L'], ['double-punch', 'B']], true),
      c(0, 0.85, 'front', 'R', [['punch', 'R']]),
      c(270, 0.9, 'front', 'R', [['arae', 'L'], ['palmok-oesan', 'R']]),
      c(0, 1.1, 'front', 'L', [['teok', 'R']]),
      c(180, 0.9, 'front', 'L', [['arae', 'R'], ['palmok-oesan', 'L']]),
      c(0, 1.1, 'front', 'R', [['teok', 'L']]),
      c(270, 0.55, 'back', 'L', [['sonnal-geodeureo', 'L']]),
      c(0, 0.65, 'front', 'L', [['punch', 'R']]),
      c(0, -0.75, 'tiger', 'L', [['apchagi', 'R'], ['batangson-an', 'R']]),
      c(90, 0.8, 'tiger', 'L', [['sonnal-geodeureo', 'B']]),
      c(0, 0.9, 'front', 'L', [['apchagi', 'L'], ['punch', 'R']]),
      c(0, -0.3, 'tiger', 'L', [['batangson-an', 'L']]),
      c(180, 0.8, 'tiger', 'R', [['sonnal-geodeureo', 'B']]),
      c(0, 0.9, 'front', 'R', [['apchagi', 'R'], ['punch', 'L']]),
      c(0, -0.3, 'tiger', 'R', [['batangson-an', 'R']]),
      c(-90, 1.05, 'back', 'R', [['geodeureo-arae', 'R']]),
      c(0, 1.15, 'front', 'R', [['apchagi', 'L'], ['ttwieo-ap', 'R'], ['an', 'R'], ['double-punch', 'B']], true),
      c(270, 0.7, 'back', 'L', [['sonnal-bakkat', 'L']]),
      c(0, 1, 'front', 'L', [['palkkumchi', 'R']]),
      c(0, 0, 'front', 'L', [['deungjumeok', 'R'], ['punch', 'L']]),
      c(180, 0.7, 'back', 'R', [['sonnal-bakkat', 'R']]),
      c(0, 1, 'front', 'R', [['palkkumchi', 'L']]),
      c(0, 0, 'front', 'R', [['deungjumeok', 'L'], ['punch', 'R']]),
    ],
  },
];

export const YUDANJA = [
  { id: 'koryo', name: '高丽', ko: '고려', hanja: '高麗', dan: '一段', symbol: '선비精神', meaning: '取自高丽王朝之名，象征“선비（士人）”的忠义与气节。动作由云手、山形格挡、锤拳等组成，吞吐有致、刚柔并济。', kihap: '2 次', moves: '30 动' },
  { id: 'keumgang', name: '金刚', ko: '금강', hanja: '金剛', dan: '二段', symbol: '山', meaning: '以金刚山为喻，象征坚不可摧。以金刚格挡、鹤步、泰山格挡等构成，动作沉稳，气度如山。', kihap: '2 次', moves: '27 动' },
  { id: 'taebaek', name: '太白', ko: '태백', hanja: '太白', dan: '三段', symbol: '山', meaning: '以太白山（白头山）为喻，象征民族的根与脊梁。动作大开大合，掌、拳、腿法交汇，气势磅礴。', kihap: '2 次', moves: '26 动' },
  { id: 'pyongwon', name: '平原', ko: '평원', hanja: '平原', dan: '四段', symbol: '大地', meaning: '以广阔平原为喻，象征大地的包容与无限。开合、下格挡、冲拳连绵不断，讲求节奏的起伏与延展。', kihap: '2 次', moves: '21 动' },
  { id: 'sipjin', name: '十进', ko: '십진', hanja: '十進', dan: '五段', symbol: '十', meaning: '取“十进”之意，象征十方无尽与修养的精进。动作中含单手刀、双手刀、目标击等，讲究变化与收放。', kihap: '3 次', moves: '31 动' },
  { id: 'jitae', name: '地跆', ko: '지태', hanja: '地跆', dan: '六段', symbol: '地', meaning: '以大地为形，象征脚踏实地、承载万物。动作多低势沉稳，以防守反击与下盘功夫见长。', kihap: '2 次', moves: '28 动' },
  { id: 'cheonkwon', name: '天拳', ko: '천권', hanja: '天拳', dan: '七段', symbol: '天', meaning: '仰望苍天之意。动作含大鹏展翅、拳击等，讲求气度恢宏、开合有度。', kihap: '1 次', moves: '26 动' },
  { id: 'hansu', name: '汉水', ko: '한수', hanja: '漢水', dan: '八段', symbol: '水', meaning: '取汉江之水，象征水的智慧与韧劲。如水流连绵，动作节奏自然，刚柔相济。', kihap: '2 次', moves: '27 动' },
  { id: 'ilyeo', name: '一如', ko: '일여', hanja: '一如', dan: '九段', symbol: '佛', meaning: '取“一”与“如”合一之意，象征万法归一、身心一体。为黑带九段品势，动作圆融内敛。', kihap: '2 次', moves: '23 动' },
];

// ------------------------------------------------------- basic + all forms ---
// 基本动作（10 级 → 9 级入门教学组合，非官方品势）：八个基础格挡 + 行步冲拳 + 前踢。
export const BASIC_FORM = {
  id: 'basic', num: 0, ko: '기본동작', name: '基本动作', hanja: '基本', trigram: '基', trigramName: '白带入门',
  grade: '10 级（白带）→ 9 级（白黄带）', line: '直线往返', kihap: '第 10 动 · 双冲拳',
  meaning: '白带的第一套组合练习：在平行站姿里把下格挡、中格挡、上格挡各做左右两次，再以行步冲拳与前踢接冲拳体会重心的移动。',
  cue: '每一动都以腰带为参照：格挡回到腰侧、冲拳从腰间出发；行步落步与出拳同时完成。',
  version: '入门教学组合（非官方品势）', basic: true,
  counts: [
    c(0, 0, 'parallel', 'L', [['arae', 'L']]),
    c(0, 0, 'parallel', 'R', [['arae', 'R']]),
    c(0, 0, 'parallel', 'L', [['an', 'L']]),
    c(0, 0, 'parallel', 'R', [['an', 'R']]),
    c(0, 0, 'parallel', 'L', [['eolgul', 'L']]),
    c(0, 0, 'parallel', 'R', [['eolgul', 'R']]),
    c(0, 0.62, 'walking', 'L', [['punch', 'R']]),
    c(0, 0.78, 'walking', 'R', [['apchagi', 'R'], ['punch', 'R']]),
    c(0, 0.78, 'walking', 'L', [['apchagi', 'L'], ['punch', 'L']]),
    c(0, 0, 'parallel', 'L', [['double-punch', 'B']], true),
  ],
};

export const ALL_FORMS = [BASIC_FORM, ...FORMS, ...YUDANJA_FORMS];
export { YUDANJA_FORMS };
export const TAEGEUK_FORMS = FORMS;
export const FORM_BY_ID = Object.fromEntries(ALL_FORMS.map((f) => [f.id, f]));
export function getForm(id) { return FORM_BY_ID[id] || null; }

// Integrate the floor path for a form. Returns array of {x,z,yaw} (radians),
// length counts.length + 1; index 0 is the start (origin facing +Z).
export function buildPath(form) {
  const pts = [{ x: 0, z: 0, yaw: 0 }];
  let x = 0, z = 0, yaw = 0;
  for (const ct of form.counts) {
    yaw += ((ct.turn || 0) * Math.PI) / 180;
    x += Math.sin(yaw) * (ct.adv || 0);
    z += Math.cos(yaw) * (ct.adv || 0);
    pts.push({ x, z, yaw });
  }
  return pts;
}

export function partLane(code) {
  return TECHS[code]?.lane || 'strike';
}

// Lanes a player must hit for a count: F (block) / J (strike) / K (kick) + Space (kihap)
export function countLanes(ct) {
  const set = new Set(ct.parts.map((p) => partLane(p[0])));
  if (set.size === 3) set.delete('block'); // keep 3-key chords playable
  const lanes = ['block', 'strike', 'kick'].filter((l) => set.has(l));
  if (ct.kihap) lanes.push('kihap');
  return lanes;
}

export const LANE_KEYS = { block: 'F', strike: 'J', kick: 'K', kihap: 'Space' };
export const LANE_ZH = { block: '防 · 格挡手技', strike: '攻 · 拳掌手技', kick: '腿 · 腿法膝撞', kihap: '气合' };

export function countTitle(ct) {
  return ct.parts.map((p) => `${TECHS[p[0]].zh}${p[1] === 'B' ? '' : p[1] === 'L' ? '（左）' : '（右）'}`).join(' + ');
}
