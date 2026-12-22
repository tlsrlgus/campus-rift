import { attackSequence, counterDamage, landHits, expectedAttack } from "./job-combat.js";
// 100 real world universities for the virtual QC World University Gauntlet (#100 -> #1).
// Virtual game ranking — not an official QS or external university ranking.
const RAW_QC_UNIVERSITIES = [
  // QC #100 ~ #51 (TOP 100 Tier, 50 universities)
  ["leeds", 100, "리즈대학교", "영국", "heavy"],
  ["nottingham", 99, "노팅엄대학교", "영국", "dr"],
  ["sheffield", 98, "셰필드대학교", "영국", "ramp"],
  ["southampton", 97, "사우샘프턴대학교", "영국", "flat"],
  ["birmingham", 96, "버밍엄대학교", "영국", "weaken"],
  ["standrews", 95, "세인트앤드루스대학교", "영국", "regen"],
  ["glasgow", 94, "글래스고대학교", "영국", "heavy"],
  ["durham", 93, "더럼대학교", "영국", "dr"],
  ["warwick", 92, "워릭대학교", "영국", "ramp"],
  ["bristol", 91, "브리스톨대학교", "영국", "weaken"],
  ["auckland", 90, "오클랜드대학교", "뉴질랜드", "regen"],
  ["adelaide", 89, "애들레이드대학교", "호주", "heavy"],
  ["uwa", 88, "서호주대학교", "호주", "dr"],
  ["uts", 87, "시드니공과대학교", "호주", "ramp"],
  ["monash", 86, "모나시대학교", "호주", "flat"],
  ["uq", 85, "퀸즐랜드대학교", "호주", "weaken"],
  ["calgary", 84, "캘거리대학교", "캐나다", "regen"],
  ["mcmaster", 83, "맥마스터대학교", "캐나다", "heavy"],
  ["waterloo", 82, "워털루대학교", "캐나다", "ramp"],
  ["alberta", 81, "알버타대학교", "캐나다", "dr"],
  ["osaka", 80, "오사카대학교", "일본", "flat"],
  ["tohoku", 79, "도호쿠대학교", "일본", "weaken"],
  ["nagoya", 78, "나고야대학교", "일본", "regen"],
  ["kyushu", 77, "규슈대학교", "일본", "heavy"],
  ["hokkaido", 76, "홋카이도대학교", "일본", "dr"],
  ["waseda", 75, "와세다대학교", "일본", "ramp"],
  ["keio", 74, "게이오대학교", "일본", "weaken"],
  ["basel", 73, "바젤대학교", "스위스", "regen"],
  ["geneva", 72, "제네바대학교", "스위스", "flat"],
  ["lausanne", 71, "로잔대학교", "스위스", "heavy"],
  ["zurich", 70, "취리히대학교", "스위스", "dr"],
  ["uppsala", 69, "웁살라대학교", "스웨덴", "ramp"],
  ["lund", 68, "룬드대학교", "스웨덴", "weaken"],
  ["kth", 67, "스웨덴 왕립공과대학교", "스웨덴", "flat"],
  ["helsinki", 66, "헬싱키대학교", "핀란드", "regen"],
  ["oslo", 65, "오슬로대학교", "노르웨이", "heavy"],
  ["copenhagen", 64, "코펜하겐대학교", "덴마크", "dr"],
  ["bonn", 63, "본대학교", "독일", "ramp"],
  ["freiburg", 62, "프라이부르크대학교", "독일", "weaken"],
  ["rwth", 61, "아헨공과대학교", "독일", "flat"],
  ["humboldt", 60, "훔볼트대학교", "독일", "regen"],
  ["fuberlin", 59, "베를린 자유대학교", "독일", "heavy"],
  ["heidelberg", 58, "하이델베르크대학교", "독일", "dr"],
  ["ghent", 57, "겐트대학교", "벨기에", "ramp"],
  ["kuleuven", 56, "루뱅 가톨릭대학교", "벨기에", "weaken"],
  ["utrecht", 55, "위트레흐트대학교", "네덜란드", "flat"],
  ["leiden", 54, "라이덴대학교", "네덜란드", "regen"],
  ["amsterdam", 53, "암스테르담대학교", "네덜란드", "heavy"],
  ["tudelft", 52, "델프트공과대학교", "네덜란드", "dr"],
  ["sorbonne", 51, "소르본대학교", "프랑스", "ramp"],

  // QC #50 ~ #21 (TOP 50 Tier, 30 universities)
  ["melbourne", 50, "멜버른대학교", "호주", "dr"],
  ["unsw", 49, "뉴사우스웨일스대학교", "호주", "heavy"],
  ["sydney", 48, "시드니대학교", "호주", "ramp"],
  ["anu", 47, "호주국립대학교", "호주", "flat"],
  ["ubc", 46, "브리티시컬럼비아대학교", "캐나다", "weaken"],
  ["mcgill", 45, "맥길대학교", "캐나다", "regen"],
  ["toronto", 44, "토론토대학교", "캐나다", "heavy"],
  ["polyu", 43, "홍콩이공대학교", "홍콩", "dr"],
  ["cityu", 42, "홍콩시립대학교", "홍콩", "ramp"],
  ["hkust", 41, "홍콩과학기술대학교", "홍콩", "flat"],
  ["cuhk", 40, "홍콩중문대학교", "홍콩", "weaken"],
  ["hku", 39, "홍콩대학교", "홍콩", "regen"],
  ["zhejiang", 38, "저장대학교", "중국", "heavy"],
  ["sjtu", 37, "상하이교통대학교", "중국", "dr"],
  ["fudan", 36, "푸단대학교", "중국", "ramp"],
  ["kyoto", 35, "교토대학교", "일본", "flat"],
  ["tokyo", 34, "도쿄대학교", "일본", "weaken"],
  ["lmu", 33, "뮌헨대학교", "독일", "regen"],
  ["tum", 32, "뮌헨공과대학교", "독일", "heavy"],
  ["psl", 31, "파리문리대학교 (PSL)", "프랑스", "dr"],
  ["polytechnique", 30, "에콜 폴리테크니크", "프랑스", "ramp"],
  ["kcl", 29, "킹스 칼리지 런던", "영국", "flat"],
  ["manchester", 28, "맨체스터대학교", "영국", "weaken"],
  ["edinburgh", 27, "에든버러대학교", "영국", "regen"],
  ["lse", 26, "런던정치경제대학교", "영국", "antiContract"],
  ["brown", 25, "브라운대학교", "미국", "heavy"],
  ["northwestern", 24, "노스웨스턴대학교", "미국", "dr"],
  ["nyu", 23, "뉴욕대학교", "미국", "ramp"],
  ["michigan", 22, "미시간대학교", "미국", "flat"],
  ["ucla", 21, "캘리포니아대 로스앤젤레스 (UCLA)", "미국", "weaken"],

  // QC #20 ~ #11 (TOP 20 Tier, 10 universities)
  ["caltech", 20, "캘리포니아 공과대학교 (Caltech)", "미국", "ramp"],
  ["duke", 19, "듀크대학교", "미국", "heavy"],
  ["jhu", 18, "존스홉킨스대학교", "미국", "regen"],
  ["ntu", 17, "난양공과대학교 (NTU)", "싱가포르", "flat"],
  ["peking", 16, "베이징대학교", "중국", "dr"],
  ["tsinghua", 15, "칭화대학교", "중국", "antiContract"],
  ["epfl", 14, "로잔 연방공과대학교 (EPFL)", "스위스", "weaken"],
  ["cornell", 13, "코넬대학교", "미국", "heavy"],
  ["columbia", 12, "컬럼비아대학교", "미국", "ramp"],
  ["upenn", 11, "펜실베이니아대학교", "미국", "dr"],

  // QC #10 ~ #6 (TOP 10 Tier, 5 universities)
  ["cambridge", 10, "케임브리지대학교", "영국", "flat"],
  ["oxford", 9, "옥스퍼드대학교", "영국", "weaken"],
  ["ucl", 8, "유니버시티 칼리지 런던 (UCL)", "영국", "dr"],
  ["imperial", 7, "임페리얼 칼리지 런던", "영국", "ramp"],
  ["eth", 6, "취리히 연방공과대학교 (ETH)", "스위스", "heavy"],

  // QC #5 ~ #2 (TOP 5 Tier, 4 universities)
  ["stanford", 5, "스탠퍼드대학교", "미국", "antiContract"],
  ["harvard", 4, "하버드대학교", "미국", "regen"],
  ["princeton", 3, "프린스턴대학교", "미국", "flat"],
  ["chicago", 2, "시카고대학교", "미국", "weaken"],

  // QC #1 (TOP 1 Final Boss)
  ["mit", 1, "매사추세츠 공과대학교 (MIT)", "미국", "enrage"],
];

function abilityLabel(type, hp) {
  switch (type) {
    case "heavy":
      return "강타 · 5초마다 공격력 2배";
    case "dr":
      return "견고 · 받는 피해 25% 감소";
    case "ramp":
      return "가속 · 매초 공격력 3% 증가";
    case "flat": {
      const cut = Math.round(hp * 0.0075);
      return `방벽 · 매 타격 피해 ${cut >= 1e6 ? (cut / 1e6).toFixed(1) + "M" : Math.round(cut / 1e4) + "만"} 차감`;
    }
    case "weaken":
      return "압박 · 연구팀 공격력 30% 감소";
    case "antiContract":
      return "견제 · 계약학과 공격력 60% 감소";
    case "regen":
      return "회복 · 매초 최대 체력 0.8% 회복";
    case "enrage":
      return "각성 · 체력 절반부터 공격력 2배";
    default:
      return "";
  }
}

// Smooth exponential curve from QC #100 -> QC #1 calibrated for 100-round continuous HP carry-over.
// Progress p goes from 0 (#100) to 1 (#1).
function bossCurve(rank) {
  const p = (100 - rank) / 99; // 0.0 at #100 -> 1.0 at #1
  // HP: 8M at #100 -> ~75M at #50 -> ~410M at #20 -> ~870M at #10 -> ~1.6B at #5 -> 2.8B at #1
  const hp = Math.round(8e6 * Math.pow(350, Math.pow(p, 1.06)));
  // ATK: 15K at #100 -> ~100K at #50 -> ~420K at #20 -> ~820K at #10 -> ~1.5M at #5 -> 2.6M at #1
  const atk = Math.round(15000 * Math.pow(174, Math.pow(p, 1.05)));
  return { hp, atk };
}

export const QC_BOSSES = RAW_QC_UNIVERSITIES.map(([id, rank, name, country, abilityType]) => {
  const { hp, atk } = bossCurve(rank);
  const flatCut = abilityType === "flat" ? Math.round(hp * 0.0075) : 0;
  return {
    id,
    rank,
    name,
    country,
    hp,
    atk,
    abilityType,
    flatCut,
    ability: abilityLabel(abilityType, hp),
  };
});

export const QC_BOSS_MAP = new Map(QC_BOSSES.map((b) => [b.id, b]));

const rangeIds = (hi, lo) => QC_BOSSES.filter((b) => b.rank <= hi && b.rank >= lo).map((b) => b.id);

// Milestone tiers: [milestoneRank, minContractsToEnter, rebirthPoints, title, requiredBossIds]
// All 100 enemies (#100 -> #1) are required across the 6 brackets: 50 + 30 + 10 + 5 + 4 + 1 = 100!
export const QC_MILESTONES = [
  [100, 1, 10, "세계 무대의 신입생", rangeIds(100, 51)],
  [50, 1, 20, "세계의 도전자", rangeIds(50, 21)],
  [20, 1, 40, "학문의 지배자", rangeIds(20, 11)],
  [10, 1, 80, "절대적 엘리트", rangeIds(10, 6)],
  [5, 1, 150, "학계의 정점", rangeIds(5, 2)],
  [1, 1, 300, "세계 대학의 정복자", rangeIds(100, 1)],
];

export function milestoneClear(ids, rank) {
  const row = QC_MILESTONES.find(([r]) => r === rank);
  if (!row) return false;
  return row[4].every((id) => ids.includes(id));
}

export function bestRankCleared(ids) {
  let best = 0;
  for (const id of ids) {
    const b = QC_BOSS_MAP.get(id);
    if (b && (best === 0 || b.rank < best)) best = b.rank;
  }
  return best;
}

export function canStartExpedition(state) {
  if (state.contractEquip.length < 1 && state.contracts < 1) {
    return "계약학과 1개 이상 설립 후 QC 원정 개방";
  }
  if (!Object.keys(state.cards).length) return "보유 학과가 없습니다";
  return "";
}

// Compute round combat stats for ONLY the picked squad (scaled by global Lab/Hero/Rebirth/Company + picked squad synergy).
export function computePickedStats(state, pickedIds, helpers) {
  const { MAP, owned, cardAtk, synergy, permanent, bonuses, companiesCfg } = helpers;
  let normalAtk = 0;
  let contractAtk = 0;
  const normalIds = [];
  for (const id of pickedIds) {
    const c = MAP.get(id);
    const o = c && owned(c);
    if (!c || !o) continue;
    const a = cardAtk(c);
    if (o.contract) contractAtk += a;
    else {
      normalAtk += a;
      normalIds.push(id);
    }
  }
  const baseAtk = normalAtk + contractAtk;
  const team = synergy(normalIds);
  const cp = Object.values(state.companies).reduce((sum, v) => sum + v, 0);
  const buffs = permanent(state.rebirth.totalPoints);
  const bonus = bonuses(state);
  const strength = buffs.combat * (1 + team.percent / 100);
  const atk = baseAtk
    ? Math.round(
        bonus.attack *
          strength *
          baseAtk *
          (1 + state.lab * 0.16) *
          (1 + cp * companiesCfg.attack),
      )
    : 0;
  return {
    atk,
    team,
    alliance: team.percent,
    job: bonus.job,
    critical: bonus.critical,
    multiplier: bonus.multiplier,
    attackSpeed: bonus.attackSpeed,
    damageReduction: bonus.damageReduction,
    contractShare: baseAtk ? contractAtk / baseAtk : 0,
    normalCount: normalIds.length,
    contractCount: pickedIds.length - normalIds.length,
  };
}

export function buildThreatPair(state, exp, helpers) {
  const { MAP, cardAtk } = helpers;
  const available = Object.keys(state.cards)
    .filter((id) => !exp.bannedIds.has(id) && MAP.has(id))
    .sort((a, b) => cardAtk(MAP.get(b)) - cardAtk(MAP.get(a)));
  if (available.length < 2) return [];
  const boss = QC_BOSSES[exp.bossIndex];
  const n = available.length;
  // Early stages threaten mid/upper cards; TOP 20~1 threaten top aces!
  const seed = (boss.rank * 37 + exp.bannedIds.size * 13 + n) >>> 0;
  let i1, i2;
  if (boss.rank <= 20) {
    i1 = seed % Math.min(4, n);
    i2 = (i1 + 1 + ((seed >> 2) % Math.min(5, n - 1))) % Math.min(8, n);
  } else if (boss.rank <= 50) {
    const band = Math.max(2, Math.floor(n * 0.35));
    i1 = seed % Math.min(band, n);
    i2 = (i1 + 1 + ((seed >> 3) % Math.min(band, n - 1))) % n;
  } else {
    const start = Math.floor(n * 0.15);
    const span = Math.max(2, n - start);
    i1 = start + (seed % span);
    i2 = start + ((i1 - start + 1 + ((seed >> 2) % (span - 1))) % span);
  }
  if (i1 === i2) i2 = (i1 + 1) % n;
  return [available[i1], available[i2]];
}

export function prepareDraft(state, exp, helpers) {
  const { MAP } = helpers;
  const available = Object.keys(state.cards).filter((id) => !exp.bannedIds.has(id) && MAP.has(id));
  if (!available.length) {
    exp.phase = "defeat";
    exp.endReason = "출전 가능한 미밴 학과가 모두 소진되었습니다";
    return null;
  }
  const threatPair = buildThreatPair(state, exp, helpers);
  exp.draft = {
    threatPair,
    bossBanId: null,
    tacticalBanId: null,
    pickedIds: [],
  };
  exp.phase = "draft";
  return exp.draft;
}

export function startExpedition(state, baseStats, helpers) {
  const lock = canStartExpedition(state);
  if (lock) return null;
  const exp = {
    bossIndex: 0, // Starts at QC #100 (index 0) -> QC #1 (index 99)
    maxHp: baseStats.hp,
    hp: baseStats.hp,
    bannedIds: new Set(),
    bossBanLog: [],
    playerBanLog: [],
    usedLog: [],
    cleared: [],
    speed: 1,
    phase: "draft",
    draft: null,
    fight: null,
    endReason: "",
    settledRun: false,
  };
  prepareDraft(state, exp, helpers);
  return exp;
}

export function chooseBossBan(exp, cardId) {
  const d = exp?.draft;
  if (!d || !d.threatPair.includes(cardId)) return false;
  d.bossBanId = cardId;
  if (d.tacticalBanId === cardId) d.tacticalBanId = null;
  d.pickedIds = d.pickedIds.filter((id) => id !== cardId);
  return true;
}

export function toggleTacticalBan(state, exp, cardId) {
  const d = exp?.draft;
  if (!d || exp.bannedIds.has(cardId) || cardId === d.bossBanId || !state.cards[cardId]) return false;
  if (d.tacticalBanId === cardId) {
    d.tacticalBanId = null;
    return true;
  }
  // Ensure at least 1 other card remains pickable
  const remaining = Object.keys(state.cards).filter(
    (id) => !exp.bannedIds.has(id) && id !== d.bossBanId && id !== cardId,
  );
  if (!remaining.length) return false;
  d.tacticalBanId = cardId;
  d.pickedIds = d.pickedIds.filter((id) => id !== cardId);
  return true;
}

export function togglePick(state, exp, cardId) {
  const d = exp?.draft;
  if (!d || exp.bannedIds.has(cardId) || cardId === d.bossBanId || cardId === d.tacticalBanId) return false;
  const o = state.cards[cardId];
  if (!o) return false;
  const idx = d.pickedIds.indexOf(cardId);
  if (idx >= 0) {
    d.pickedIds.splice(idx, 1);
    return true;
  }
  const isContract = !!o.contract;
  const curCount = d.pickedIds.filter((id) => !!state.cards[id]?.contract === isContract).length;
  const limit = isContract ? Math.max(1, state.cslots) : state.slots;
  if (curCount >= limit) return false;
  d.pickedIds.push(cardId);
  return true;
}

export function autoDraft(state, exp, mode, helpers) {
  const d = exp?.draft;
  if (!d) return;
  const { MAP, cardAtk, school } = helpers;
  // Auto-select boss ban (sacrifice the lower-ATK threat to protect the stronger card!)
  if (d.threatPair.length === 2 && !d.bossBanId) {
    const [a, b] = d.threatPair;
    d.bossBanId = cardAtk(MAP.get(a)) <= cardAtk(MAP.get(b)) ? a : b;
  }
  if (mode === "clear") {
    d.pickedIds = [];
    d.tacticalBanId = null;
    return;
  }
  const pool = Object.keys(state.cards).filter(
    (id) => !exp.bannedIds.has(id) && id !== d.bossBanId && id !== d.tacticalBanId && MAP.has(id),
  );
  const normals = pool.filter((id) => !state.cards[id].contract);
  const contracts = pool.filter((id) => !!state.cards[id].contract);
  const byAtkDesc = (a, b) => cardAtk(MAP.get(b)) - cardAtk(MAP.get(a));
  const byAtkAsc = (a, b) => cardAtk(MAP.get(a)) - cardAtk(MAP.get(b));
  const maxC = Math.max(0, state.cslots);

  if (mode === "max") {
    d.pickedIds = [
      ...normals.sort(byAtkDesc).slice(0, state.slots),
      ...contracts.sort(byAtkDesc).slice(0, maxC),
    ];
    return;
  }

  if (mode === "synergy") {
    const bySchool = new Map();
    for (const id of normals) {
      const c = MAP.get(id);
      const sName = school(c)[0];
      const majorKey = c[2].normalize("NFKC").replace(/\s/g, "");
      if (!bySchool.has(sName)) bySchool.set(sName, new Map());
      const majors = bySchool.get(sName);
      if (!majors.has(majorKey) || cardAtk(c) > cardAtk(MAP.get(majors.get(majorKey)))) {
        majors.set(majorKey, id);
      }
    }
    let bestIds = [];
    let bestScore = -1;
    for (const majors of bySchool.values()) {
      const ids = [...majors.values()].sort(byAtkDesc).slice(0, state.slots);
      if (ids.length < 2) continue;
      const st = computePickedStats(state, ids, helpers);
      if (st.atk > bestScore) {
        bestScore = st.atk;
        bestIds = ids;
      }
    }
    if (bestIds.length) {
      d.pickedIds = bestIds;
      return;
    }
    d.pickedIds = normals.sort(byAtkDesc).slice(0, Math.min(2, state.slots));
    return;
  }

  // "minimal": Minimize BOTH card count burned AND card tier wasted!
  // First try 1 solo card (weakest card able to clear in <=18s), then 2 cards, then 3 cards, etc.
  const boss = QC_BOSSES[exp.bossIndex];
  const passiveMult = boss.abilityType === "dr" || boss.abilityType === "weaken" ? 1.45 : boss.abilityType === "regen" ? 1.35 : 1.15;
  const targetDps = (boss.hp / 16) * passiveMult;
  const asc = normals.slice().sort(byAtkAsc);
  const dps = ids => { const st=computePickedStats(state,ids,helpers); return expectedAttack(st,boss.hp*.5)*st.attackSpeed + counterDamage(st); };
  // 1-card solo: find weakest single normal card that clears cleanly
  for (const id of asc) {
    if (dps([id]) >= targetDps) {
      d.pickedIds = [id];
      return;
    }
  }
  // 2..slots cards: build from weakest sufficient high-end normal cards (fewest cards first!)
  const descNormals = normals.slice().sort(byAtkDesc);
  const descContracts = contracts.slice().sort(byAtkDesc);
  for (let k = 2; k <= Math.min(state.slots, descNormals.length); k++) {
    // Check if k cards can reach targetDps using the weakest possible k-slice from asc
    let chosen = null;
    for (let start = 0; start <= asc.length - k; start++) {
      const slice = asc.slice(start, start + k);
      if (dps(slice) >= targetDps) {
        chosen = slice;
        break;
      }
    }
    if (chosen) {
      d.pickedIds = chosen;
      return;
    }
  }
  // Otherwise combine top normals + minimum contracts needed
  const strong = descNormals.slice(0, state.slots);
  for (const id of descContracts.slice(0, maxC)) {
    if (dps(strong) >= targetDps) break;
    strong.push(id);
  }
  d.pickedIds = strong.length ? strong : pool.slice(0, 1);
}

export function commitDraft(state, exp, helpers, now) {
  const d = exp?.draft;
  if (!d || exp.phase !== "draft") return false;
  if (d.threatPair.length >= 2 && !d.bossBanId) return false;
  if (!d.pickedIds.length) return false;
  for (const id of d.pickedIds) {
    if (exp.bannedIds.has(id) || id === d.bossBanId || id === d.tacticalBanId) return false;
  }
  const boss = QC_BOSSES[exp.bossIndex];
  const rStats = computePickedStats(state, d.pickedIds, helpers);
  if (rStats.atk <= 0) return false;
  exp.phase = "combat";
  exp.fight = {
    boss,
    stats: rStats,
    suppressed: !!d.tacticalBanId,
    pickedIds: [...d.pickedIds],
    bossBanId: d.bossBanId,
    tacticalBanId: d.tacticalBanId,
    start: now,
    elapsed: 0,
    remaining: boss.hp,
    startHp: exp.hp,
    damage: 0,
    lastHits: [],
    result: "",
  };
  return true;
}

export function advanceExpedition(exp, now, raidTime = 60, random = Math.random) {
  if (!exp || exp.phase !== "combat" || !exp.fight || exp.fight.result) return;
  const f = exp.fight;
  const b = f.boss;
  const a = f.stats;
  const mult = exp.speed || 1;
  const targetSec = Math.min(raidTime, Math.floor(((now - f.start) * mult) / 1000));
  const sup = f.suppressed ? 0.5 : 1; // Player tactical ban halves boss passive!
  while (f.elapsed < targetSec && !f.result) {
    f.elapsed++;
    let hit = a.atk * (a.attackSpeed || 1);
    let received = b.atk * (1 - (a.damageReduction || 0));
    switch (b.abilityType) {
      case "heavy":
        if (f.elapsed % 5 === 0) received *= 1 + 1 * sup; // 2x (or 1.5x suppressed)
        break;
      case "dr":
        hit *= 1 - 0.25 * sup;
        break;
      case "ramp":
        received *= 1 + 0.03 * sup * f.elapsed;
        break;
      case "flat":
        hit = Math.max(1, hit - Math.round(b.flatCut * sup));
        break;
      case "weaken":
        hit *= 1 - 0.3 * sup;
        break;
      case "antiContract":
        hit *= 1 - 0.6 * sup * a.contractShare;
        break;
      case "regen":
        if (f.elapsed > 1) {
          f.remaining = Math.min(b.hp, f.remaining + Math.round(0.008 * sup * b.hp));
        }
        break;
      case "enrage":
        if (f.remaining <= b.hp / 2) received *= 1 + 1 * sup;
        break;
    }
    // Preserve the original one-second QC attack packet and boss mitigation.
    const attack = landHits(attackSequence(a, f.remaining, hit, random), f.remaining);
    f.remaining = attack.remaining;
    f.damage += attack.damage;
    f.lastHits = attack.hits;
    if (f.remaining && received > 0) {
      exp.hp = Math.max(0, exp.hp - Math.round(received));
      if (exp.hp > 0 && a.job === "ward") {
        const counter = landHits([{damage:counterDamage(a, hit / (a.attackSpeed || 1)),kind:"counter"}],f.remaining);
        f.remaining=counter.remaining;
        f.damage+=counter.damage;
        f.lastHits.push(...counter.hits);
      }
    }
    if (!f.remaining) {
      f.result = "토벌 성공";
      // Fearless Draft rule: ALL banned cards + ALL picked/used cards become permanently banned for next rounds!
      if (f.bossBanId) {
        exp.bannedIds.add(f.bossBanId);
        exp.bossBanLog.push(f.bossBanId);
      }
      if (f.tacticalBanId) {
        exp.bannedIds.add(f.tacticalBanId);
        exp.playerBanLog.push(f.tacticalBanId);
      }
      for (const id of f.pickedIds) {
        exp.bannedIds.add(id);
        exp.usedLog.push(id);
      }
      exp.cleared.push(b.id);
      exp.phase = b.rank === 1 ? "victory" : "stageClear";
    } else {
      if (!exp.hp) {
        f.result = "체력 소진 패배";
        exp.phase = "defeat";
        exp.endReason = `QC #${b.rank} ${b.name}에서 원정대 체력이 소진되었습니다.`;
      } else if (f.elapsed === raidTime) {
        f.result = "제한 시간 초과";
        exp.phase = "defeat";
        exp.endReason = `QC #${b.rank} ${b.name} 제한 시간(${raidTime}초)을 초과했습니다.`;
      }
    }
  }
}

export function nextStage(state, exp, helpers) {
  if (!exp || exp.phase !== "stageClear") return false;
  if (exp.bossIndex + 1 >= QC_BOSSES.length) {
    exp.phase = "victory";
    return false;
  }
  exp.bossIndex++;
  exp.fight = null;
  return !!prepareDraft(state, exp, helpers);
}
