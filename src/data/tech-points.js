// Core technique study points — 30 techniques × 4 phases
// (chamber → rotation → impact → rechamber).
//
// These are ORIGINAL TEACHING CUES written for this project from public
// taekwondo teaching material and our own 3D pose breakdown. They are NOT
// quoted from Kukkiwon or WT textbooks; every UI surface must keep the label
// 「教学要点（非官方原文）」. Keys match TECHS codes in src/data/poomsae.js,
// except the two exam-only kicks (naeryeochagi / dwichagi) which have no
// poomsae code. Drill kick ids map via DRILL_KICK_TECH.

export const TECH_POINT_NOTE = '教学要点（非官方原文）';

export const PHASES = [
  { id: 'chamber', zh: '蓄势', en: 'Chamber' },
  { id: 'rotation', zh: '转体发力', en: 'Rotation' },
  { id: 'impact', zh: '击打定格', en: 'Impact' },
  { id: 'rechamber', zh: '回收复位', en: 'Rechamber' },
];

export const TECH_POINTS = {
  // ------------------------------------------------ blocks / strikes (poomsae) ---
  punch: {
    zh: '中段冲拳', ko: '몸통 지르기', en: 'Middle Punch', group: 'strike',
    chamber: '拳从腰间出发、拳心向上，肘向后收；另一手在胸前辅助，肩沉腰正。',
    rotation: '出拳时腰部向击打方向转动，髋带肩、肩催肘，步法落定与出拳同步。',
    impact: '拳心转下、拳面正对中段目标，手臂伸直但不锁死，呼气发力。',
    rechamber: '击中后沿原路收拳回腰，恢复准备姿势，再接下动。',
  },
  'high-punch': {
    zh: '高段冲拳', ko: '얼굴 지르기', en: 'High Punch', group: 'strike',
    chamber: '拳收腰间、拳心向上，另一手前伸辅助，重心稳定不后坐。',
    rotation: '转腰带肩，拳沿直线向高段高度打出，与步法落定同时完成。',
    impact: '拳面正对高段（面部高度），臂伸直不锁肘，肩下沉不耸。',
    rechamber: '沿直线收拳回腰，重心回中，保持站姿稳定。',
  },
  'double-punch': {
    zh: '双冲拳', ko: '두 번 지르기', en: 'Double Punch', group: 'strike',
    chamber: '双拳同时收于腰间，两肘后收，身体正直、气沉丹田。',
    rotation: '双拳同时沿直线向前打出，腰腹收紧，步法落定的同时送肩。',
    impact: '双拳拳心转下，拳面并齐击向中段，手臂伸直而不僵。',
    rechamber: '双拳同时收回腰侧，恢复准备姿势，再作下一动。',
  },
  arae: {
    zh: '下格挡', ko: '아래막기', en: 'Low Block', group: 'block',
    chamber: '格挡臂放松收于腰侧，另一臂在胸前辅助，同时下沉重心。',
    rotation: '格挡前臂由内向外下方划弧，转腰带肩，护在身体中线前下方。',
    impact: '前臂在体前下方定住，腕部略内扣，肩沉肘不僵。',
    rechamber: '格挡后不甩臂，沿原弧线轻收回到准备位，保持重心。',
  },
  an: {
    zh: '中段内格挡', ko: '몸통 안막기', en: 'Inward Block', group: 'block',
    chamber: '格挡臂屈肘收于体侧，另一手在腹前辅助，重心稳定。',
    rotation: '前臂由外向内横格，转腰送肩，肘尖对准身体中线。',
    impact: '前臂内侧在胸前中线定住，腕部平直，肘与身体保持一拳距离。',
    rechamber: '沿原弧线收回到准备姿势，另一手同时回位。',
  },
  eolgul: {
    zh: '上格挡', ko: '얼굴막기', en: 'High Block', group: 'block',
    chamber: '格挡臂屈肘收于胸前，另一臂在侧下方辅助，身体正直。',
    rotation: '前臂沿身体中线向上架起，转腰带肩，肘部不过眉。',
    impact: '前臂在额前上方横架定住，与头保持一拳距离，肩沉不耸。',
    rechamber: '沿原路收臂回准备位，保持上体稳定。',
  },
  bakkat: {
    zh: '前臂外格挡', ko: '바깥막기', en: 'Outward Block', group: 'block',
    chamber: '格挡臂屈肘收于异侧胸前，手背朝外，另一手在下方辅助。',
    rotation: '前臂以肘为轴由内向外侧摆出，腰髋随动，肩不抬。',
    impact: '前臂外侧在肩胸之间定住，肘微屈不僵，拳心朝内。',
    rechamber: '顺着原弧线收回胸前准备位，保持重心。',
  },
  'sonnal-bakkat': {
    zh: '单手刀外侧格挡', ko: '한손날 바깥막기', en: 'Single Knifehand Block', group: 'block',
    chamber: '格挡手立掌（四指并拢、拇指内扣）置于对侧肩前，另一手辅助。',
    rotation: '手掌由内向外上方划弧，转腰拧肩，以手刀外侧切入。',
    impact: '手刀在体侧外缘定住，掌心向外，肘微屈，腕不塌。',
    rechamber: '手刀沿弧线回收至准备位，手腕保持立直。',
  },
  'sonnal-geodeureo': {
    zh: '双手刀外侧格挡', ko: '손날 거들어 바깥막기', en: 'Double Knifehand Block', group: 'block',
    chamber: '双手立掌叠放于胸前一侧（辅助手在外侧），双肘收拢。',
    rotation: '双手同时由内向外划弧，转腰带肩，双掌保持并拢。',
    impact: '双掌手刀在体侧外缘定住，掌心朝外，肘微屈。',
    rechamber: '双手沿原弧线回到准备位，保持手刀形状。',
  },
  'batangson-an': {
    zh: '掌根内格挡', ko: '바탕손 안막기', en: 'Inward Palmheel Block', group: 'block',
    chamber: '格挡手掌根朝前、掌心向内，屈肘收于体侧，另一手辅助。',
    rotation: '掌根由外向内推格，转腰送肩，肘部下沉。',
    impact: '掌根在胸前中线定住，手指自然向上，腕部微扣。',
    rechamber: '沿原路收回到准备位，手腕放松。',
  },
  'sonnal-anchigi': {
    zh: '手刀砍颈', ko: '목 손날 안치기', en: 'Knifehand Neck Strike', group: 'strike',
    chamber: '攻击手立掌提至肩上方，另一手在胸前辅助，重心稳定。',
    rotation: '转腰拧肩，手刀由外向内斜下砍出，步法与手法同时完成。',
    impact: '手刀落在颈侧高度，手臂斜伸不锁肘，掌刃绷紧。',
    rechamber: '顺着砍击弧线收回胸前，恢复准备姿势。',
  },
  deungjumeok: {
    zh: '背拳击面', ko: '얼굴 등주먹 앞치기', en: 'Backfist Strike', group: 'strike',
    chamber: '握拳屈肘，拳背朝前收于肩前，另一手辅助，重心稳定。',
    rotation: '前臂弹出时转腰送肩，拳走直线弹向面部高度。',
    impact: '拳背在面部高度定住，手臂半伸不僵，肩下沉。',
    rechamber: '迅速屈肘收拳回肩前，恢复准备姿势。',
  },
  palkkumchi: {
    zh: '肘击', ko: '팔꿈치 돌려치기', en: 'Elbow Strike', group: 'strike',
    chamber: '屈肘夹紧，肘尖蓄于体侧，另一手辅助固定，重心下沉。',
    rotation: '转腰拧髋，肘尖沿水平或斜线向目标撞出，步法配合贴靠。',
    impact: '肘尖在目标高度定住，前臂收紧，力量来自转腰而非甩臂。',
    rechamber: '收肘回体侧，恢复准备姿势。',
  },
  jebipum: {
    zh: '燕形手刀砍颈', ko: '목 제비품 안치기', en: 'Swallowform Strike', group: 'strike',
    chamber: '一手立掌前伸、另一手立掌收于肩前，呈燕形，重心稳定。',
    rotation: '转腰拧肩，双手一前一后合劲，前手回带、后手下砍。',
    impact: '手刀落在颈侧高度，两臂形成前后张力，腕部挺直。',
    rechamber: '收双手回胸前准备位，保持手刀形状。',
  },
  mejumeok: {
    zh: '锤拳下砸', ko: '메주먹 내려치기', en: 'Hammerfist Strike', group: 'strike',
    chamber: '握锤拳屈肘举至肩前，另一手辅助，沉肩蓄势。',
    rotation: '转腰带肩，锤拳由高向斜下砸出，重心随之下沉。',
    impact: '锤拳在体前中下段定住，手臂斜伸不锁肘，拳面绷紧。',
    rechamber: '沿原路收拳回准备位，恢复站位。',
  },
  pyeonsonkkeut: {
    zh: '立指刺喉', ko: '거들어 세워찌르기', en: 'Vertical Fingertip Thrust', group: 'strike',
    chamber: '并指立掌、指尖向上收于腰侧，另一手辅助，肘部收拢。',
    rotation: '转腰送肩，指尖沿直线向前刺出，步法落定同时完成。',
    impact: '指尖在喉部高度定住，手臂伸直不锁肘，腕指绷直。',
    rechamber: '沿直线收指回腰侧，恢复准备姿势。',
  },
  gawi: {
    zh: '剪刀格挡', ko: '가위막기', en: 'Scissors Block', group: 'block',
    chamber: '双臂交叉收于胸前（一拳一掌），上下错开，肘部收拢。',
    rotation: '双臂同时上下分展，转腰带肩，形成一上一下的剪刀形。',
    impact: '一臂上架、一臂下格，两臂在体前定住，间距适中。',
    rechamber: '双臂沿原路收回交叉准备位，保持肩沉。',
  },
  geumgangmakgi: {
    zh: '金刚格挡（菱形）', ko: '금강막기', en: 'Diamond Block', group: 'block',
    chamber: '双臂屈肘交叉收于胸前，一拳一掌上下相对，沉肩蓄势。',
    rotation: '双臂同时向内旋拧展开，肘尖下垂，在体前形成菱形框架。',
    impact: '双腕在体前中线上方扣合定形，肘部微屈，框架不散。',
    rechamber: '沿原轨迹收臂回胸前，保持肩沉。',
  },
  taesanmakgi: {
    zh: '泰山格挡', ko: '태산막기', en: 'Mountain Block', group: 'block',
    chamber: '双手立掌屈肘收于体侧，重心下沉，肩部放松。',
    rotation: '转腰送肩，双手由内向外推出，臂与腰同时发力。',
    impact: '双掌在体前定住成山形，肘微屈，掌根绷紧。',
    rechamber: '双手回收至准备位，恢复重心。',
  },
  doljjeogwi: {
    zh: '铰手击', ko: '돌쩌귀', en: 'Hinge Strike', group: 'strike',
    chamber: '一手屈肘收于耳侧，另一手在胸前辅助，重心稳定。',
    rotation: '转腰拧肩，弯曲的肘与前臂如门铰般向内旋转击出。',
    impact: '肘尖或前臂内侧在目标高度定住，肩肘收紧不甩。',
    rechamber: '顺原路收回准备姿势，恢复重心。',
  },
  // -------------------------------------------------------------- kicks ---
  apchagi: {
    zh: '前踢', ko: '앞차기', en: 'Front Kick', group: 'kick',
    chamber: '重心移至支撑腿，提膝至腰腹高度，折叠小腿，脚掌朝前，双手护于体前。',
    rotation: '髋部前送，膝盖朝目标直线弹出，支撑脚微转，上体不后仰。',
    impact: '腿在击中瞬间伸直不锁膝，力达脚掌（品势）或脚背（实战）。',
    rechamber: '迅速折膝收腿回腰前，再落地成步法，恢复准备姿势。',
  },
  dollyeochagi: {
    zh: '横踢', ko: '돌려차기', en: 'Roundhouse Kick', group: 'kick',
    chamber: '提膝转髋，支撑脚外转，膝盖指向目标，脚背绷直，小腿折叠。',
    rotation: '支撑脚碾地，髋部翻转送出，大小腿沿弧线弹出。',
    impact: '脚背（或脚掌）在目标高度定住，膝盖与目标成线，上体侧倾保持平衡。',
    rechamber: '顺着弧线折膝收腿，落回原位成准备姿势。',
  },
  yeopchagi: {
    zh: '侧踢', ko: '옆차기', en: 'Side Kick', group: 'kick',
    chamber: '转体提膝，脚掌勾起朝前，膝盖与脚跟在一条线，双手护于体前。',
    rotation: '支撑脚外转，髋部向目标直线送髋，腿沿直线蹬出。',
    impact: '脚掌（脚跟）在目标高度定住，腿伸直不锁膝，身体侧成一线。',
    rechamber: '沿直线收腿回膝前，再落回准备姿势。',
  },
  mureup: {
    zh: '膝撞', ko: '무릎차기', en: 'Knee Strike', group: 'kick',
    chamber: '双手前伸固定目标（想象抓肩颈），重心移至支撑腿，提膝蓄势。',
    rotation: '髋部向上前方顶送，支撑腿蹬地，上体略后仰配合。',
    impact: '膝尖在上段或中段目标定住，脚背绷直，核心收紧。',
    rechamber: '收膝回落，恢复准备姿势与重心。',
  },
  pyojeok: {
    zh: '目标踢（半月踢）', ko: '표적차기', en: 'Target Kick', group: 'kick',
    chamber: '提膝转髋，小腿折叠，脚背或脚掌对准目标高度，支撑脚外转。',
    rotation: '髋部翻转，腿沿半月弧线由外向内摆击，转腰送髋。',
    impact: '脚掌或脚背在目标高度定住，膝盖微屈不锁死。',
    rechamber: '顺弧线收腿回膝前，落回准备姿势。',
  },
  dubaldangseong: {
    zh: '双飞前踢', ko: '두발당성', en: 'Double Front Kick', group: 'kick',
    chamber: '腾空提膝，第一腿先蓄于腰前，双臂护于体前，前脚蹬地起跳。',
    rotation: '空中第一腿弹出后迅速折膝，髋部转动带第二腿接上。',
    impact: '两腿在空中先后击中同一高度目标，脚背绷直，核心收紧。',
    rechamber: '双膝折叠收腿，轻落地成准备姿势，缓冲重心。',
  },
  'ttwieo-ap': {
    zh: '腾空前踢', ko: '뛰어앞차기', en: 'Jumping Front Kick', group: 'kick',
    chamber: '助跑或前脚蹬地起跳，提膝至腰腹高度，脚掌朝前。',
    rotation: '空中送髋，膝盖向目标弹出，上体略后倾保持平衡。',
    impact: '腿在空中伸直不锁膝，力达脚掌或脚背，击中后立即准备落地。',
    rechamber: '折膝收腿，双脚轻落地缓冲，恢复准备姿势。',
  },
  huryeochagi: {
    zh: '勾踢', ko: '후려차기', en: 'Hook Kick', group: 'kick',
    chamber: '转体提膝，脚掌勾起，膝盖内扣蓄力，双手护于体前。',
    rotation: '支撑脚碾转，髋部翻转，腿沿弧线由外向内勾摆。',
    impact: '脚跟或脚掌在目标高度定住，膝微屈，身体侧倾平衡。',
    rechamber: '顺弧线折膝收腿，落回原位成准备姿势。',
  },
  naeryeochagi: {
    zh: '下劈', ko: '내려차기', en: 'Axe Kick', group: 'kick',
    chamber: '提膝高举过胸，脚背绷直或脚掌朝前，重心移至支撑腿。',
    rotation: '髋部前送，腿由最高点向下劈落，上体微后仰配合。',
    impact: '脚跟或脚掌在目标高度定住，腿伸直不锁膝，核心收紧。',
    rechamber: '折膝收腿回身前，落回准备姿势。',
  },
  dwichagi: {
    zh: '后踢', ko: '뒤차기', en: 'Back Kick', group: 'kick',
    chamber: '背对目标转体提膝，脚掌勾起，膝盖收向胸前，回头看目标方向。',
    rotation: '支撑脚碾地，髋部向后送出，腿沿直线向后蹬出。',
    impact: '脚跟或脚掌在目标定住，腿伸直不锁膝，上体前倾保持平衡。',
    rechamber: '沿直线收腿回膝前，转体回正成准备姿势。',
  },
};

export const TECH_POINT_IDS = Object.keys(TECH_POINTS);

// Exam drill kick ids (src/data/ranks.js DRILL_KICKS) → TECH_POINTS keys.
export const DRILL_KICK_TECH = {
  apchagi: 'apchagi', dollyeochagi: 'dollyeochagi', naeryeochagi: 'naeryeochagi',
  yeopchagi: 'yeopchagi', mureup: 'mureup', dwichagi: 'dwichagi',
  huryeochagi: 'huryeochagi', ttwieoap: 'ttwieo-ap', dubaldangseong: 'dubaldangseong',
  pyojeok: 'pyojeok',
};

export function techPoint(id) {
  const p = TECH_POINTS[id];
  return p ? { id, ...p } : null;
}

export function techPointsForCodes(codes) {
  const out = [];
  const seen = new Set();
  for (const raw of codes || []) {
    const id = raw;
    if (seen.has(id) || !TECH_POINTS[id]) continue;
    seen.add(id);
    out.push({ id, ...TECH_POINTS[id] });
  }
  return out;
}

// Core techniques used by a form, in order of first appearance.
export function techPointsForForm(form) {
  if (!form || !Array.isArray(form.counts)) return [];
  const codes = [];
  for (const ct of form.counts) {
    for (const part of ct.parts || []) codes.push(part[0]);
  }
  return techPointsForCodes(codes);
}

export function techPointsForKicks(kickIds) {
  return techPointsForCodes((kickIds || []).map((id) => DRILL_KICK_TECH[id] || id));
}
