import { MODES, maxSafe } from "./config.js";
import { short } from "./utils.js";

export const jobs = {
  blade: {
    name: "마검사",
    perk: "공격력 +18%",
    skill: "유성 참격",
  },
  arcane: {
    name: "마도사",
    perk: "치명 지수 +15 · 필살기 3배 피해",
    skill: "별빛 폭풍",
  },
  ward: {
    name: "수호기사",
    perk: "체력 +40% · 필살기 방어 2회",
    skill: "성역 강림",
  },
};

export const talents = {
  might: { name: "검술", perk: "공격력 +6%", icon: "swords", base: 1200, growth: 1.42 },
  vigor: { name: "불굴", perk: "체력 +10%", icon: "shield", base: 1000, growth: 1.4 },
  focus: {
    name: "예리함",
    perk: "치명 지수 +8 · 치피 +5%p",
    icon: "star",
    base: 2000,
    growth: 1.48,
  },
  haste: {
    name: "신속",
    perk: "자동 공격 속도 +8%",
    icon: "play",
    base: 2500,
    growth: 1.52,
  },
  timing: {
    name: "정밀 타격",
    perk: "타이밍 공격 배율 +10%",
    icon: "sparkles",
    base: 1600,
    growth: 1.44,
  },
  ultimate: {
    name: "필살 연마",
    perk: "필살기 배율 +15%",
    icon: "flame",
    base: 2200,
    growth: 1.46,
  },
  guard: {
    name: "강철 방벽",
    perk: "방어력 +6 (피해 감소)",
    icon: "gem",
    base: 1800,
    growth: 1.45,
  },
  greed: {
    name: "전리품 탐사",
    perk: "던전 연구비 보상 +8%",
    icon: "coins",
    base: 3000,
    growth: 1.55,
  },
};

export function statCost(id, rank = 0) {
  const t = talents[id];
  if (!t) return maxSafe;
  const v = Math.round(t.base * Math.pow(t.growth, Math.max(0, rank)));
  return Number.isFinite(v) ? Math.min(maxSafe, v) : maxSafe;
}

export function statBulkCost(id, rank = 0, count = 5) {
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const step = statCost(id, rank + i);
    sum += step;
    if (!Number.isFinite(sum) || sum >= maxSafe) return maxSafe;
  }
  return sum;
}

export const relics = {
  main: { name: "학장의 인장", stat: "공격력", cap: 120, icon: "stamp" },
  research: {
    name: "황금 나침반",
    stat: "연구비·던전 보상",
    cap: 80,
    icon: "coins",
  },
  promotion: { name: "천상의 깃털", stat: "치명 지수", cap: 150, icon: "gem" },
  industry: { name: "강철 심장", stat: "체력", cap: 160, icon: "shield" },
  contract: { name: "흑룡의 눈", stat: "치명타 피해", cap: 250, icon: "flame" },
};

const firstBoss = 5;
const lastFloor = 1000;
const maxRank = lastFloor - firstBoss + 1;
// Fourth decimal keeps consecutive high-floor bonuses distinct.
const percent = (value) => Number(value.toFixed(4));

export function relicRank(state, mode) {
  if (typeof mode !== "string" || !Object.hasOwn(relics, mode)) return 0;
  const progress = mode === "main" ? state : state.side[mode];
  // maxStage tracks the highest accessible floor, including the current fight.
  const cleared = progress.finalCleared ? lastFloor : progress.maxStage - 1;
  return Math.max(0, cleared - firstBoss + 1);
}

function relicPower(mode, rank) {
  if (!rank) return 0;
  // Diminishing returns, normalized so the last first-clear reaches the cap.
  return percent(
    (relics[mode].cap * rank * (maxRank + 30)) / (maxRank * (rank + 30)),
  );
}

function relicEffect(mode, rank) {
  const unit = mode === "promotion" ? "" : mode === "contract" ? "%p" : "%";
  return relicPower(mode, rank) + unit;
}

export function restoreHero(state, raw) {
  const job =
    typeof raw?.job === "string" && Object.hasOwn(jobs, raw.job)
      ? raw.job
      : "blade";
  const relic = relicRank(state, raw?.relic) ? raw.relic : null;
  const ranks = {};
  for (const id of Object.keys(talents)) {
    const value = raw?.ranks?.[id];
    ranks[id] = Number.isInteger(value)
      ? Math.max(0, Math.min(value, 1000000))
      : 0;
  }
  return { job, relic, ranks };
}

export function bonuses(state) {
  const { job, ranks, relic } = state.hero;
  const power = relicPower(relic, relicRank(state, relic));
  const might = ranks.might || 0;
  const vigor = ranks.vigor || 0;
  const focus = ranks.focus || 0;
  const haste = ranks.haste || 0;
  const timing = ranks.timing || 0;
  const ultimate = ranks.ultimate || 0;
  const guard = ranks.guard || 0;
  const greed = ranks.greed || 0;
  const critRating = percent(
    5 +
      (job === "arcane" ? 15 : 0) +
      focus * 8 +
      (relic === "promotion" ? power : 0),
  );
  const critical = percent((critRating / (critRating + 100)) * 100);
  const armor = percent(guard * 6);
  const damageReduction = percent(armor / (armor + 100));
  return {
    attack:
      (1 + might * 0.06) *
      (job === "blade" ? 1.18 : 1) *
      (relic === "main" ? 1 + power / 100 : 1),
    health:
      (1 + vigor * 0.1) *
      (job === "ward" ? 1.4 : 1) *
      (relic === "industry" ? 1 + power / 100 : 1),
    income: relic === "research" ? 1 + power / 100 : 1,
    critRating,
    critical,
    multiplier: percent(
      2 + focus * 0.05 + (relic === "contract" ? power / 100 : 0),
    ),
    attackSpeed: percent(1 + haste * 0.08),
    timingMult: percent(1 + timing * 0.1),
    ultimateMult: percent(1 + ultimate * 0.15),
    armor,
    damageReduction,
    dungeonCoin: percent(1 + greed * 0.08),
  };
}

export function changeHero(state, action, id) {
  const hero = state.hero;
  switch (action) {
    case "job":
      if (!Object.hasOwn(jobs, id) || hero.job === id) return false;
      hero.job = id;
      break;
    case "talent": {
      if (!Object.hasOwn(talents, id)) return false;
      const cost = statCost(id, hero.ranks[id]);
      if (state.coins < cost) return false;
      state.coins -= cost;
      hero.ranks[id]++;
      break;
    }
    case "talent5": {
      if (!Object.hasOwn(talents, id)) return false;
      const cost = statBulkCost(id, hero.ranks[id], 5);
      if (state.coins < cost) return false;
      state.coins -= cost;
      hero.ranks[id] += 5;
      break;
    }
    case "relic":
      if (!relicRank(state, id)) return false;
      hero.relic = hero.relic === id ? null : id;
      break;
    default:
      return false;
  }
  return true;
}

export function heroPanel(state, stats, tab = "stats", step = 1) {
  const { job, ranks, relic } = state.hero;
  const b = bonuses(state);
  const choice = (action, id, label, desc, art, selected, disabled = false) =>
    `<button class="choice" data-action="${action}" data-id="${id}" aria-pressed="${selected}" ${disabled ? "disabled" : ""}>
       ${art}<b>${label}</b><small>${desc}</small></button>`;
  const icon = (name) => `<i class="icon icon-${name}" aria-hidden="true"></i>`;
  const bonusLabel = (id) => {
    const r = ranks[id] || 0;
    switch (id) {
      case "might":
        return `+${(r * 6).toLocaleString("ko-KR")}%`;
      case "vigor":
        return `+${(r * 10).toLocaleString("ko-KR")}%`;
      case "focus":
        return `지수 ${b.critRating.toFixed(0)} (${b.critical.toFixed(1)}%) · 치피 ×${b.multiplier.toFixed(2)}`;
      case "haste":
        return `${b.attackSpeed.toFixed(2)}/s`;
      case "timing":
        return `×${b.timingMult.toFixed(2)}`;
      case "ultimate":
        return `×${((job === "arcane" ? 3 : 2) * b.ultimateMult).toFixed(2)}`;
      case "guard":
        return `방어 ${b.armor.toFixed(0)} (피해 -${(b.damageReduction * 100).toFixed(1)}%)`;
      case "greed":
        return `+${(r * 8).toLocaleString("ko-KR")}%`;
      default:
        return "";
    }
  };
  const statBar = `<div class="hero-stat-bar">
    <div class="hero-stat-grid">
      <div><small>공격력</small><b>${short(stats.atk)}</b></div>
      <div><small>체력</small><b>${short(stats.hp)}</b></div>
      <div><small>공속</small><b>${stats.attackSpeed.toFixed(2)}/s</b></div>
      <div><small>치명타</small><b>${stats.critical.toFixed(1)}% <span class="stat-sub">(${b.critRating.toFixed(0)})</span></b></div>
      <div><small>치피</small><b>×${stats.multiplier.toFixed(2)}</b></div>
      <div><small>피해감소</small><b>-${(b.damageReduction * 100).toFixed(1)}% <span class="stat-sub">(${b.armor.toFixed(0)})</span></b></div>
    </div>
    <button type="button" class="btn sm hero-stat-more" data-action="statSheet">전체 능력치 ›</button>
  </div>`;
  const tabs = `${statBar}<div class="sub-tabs" role="tablist">
    <button type="button" data-hero-tab="stats" class="${tab === "stats" ? "active" : ""}">능력치 (8)</button>
    <button type="button" data-hero-tab="jobs" class="${tab === "jobs" ? "active" : ""}">직업 (3)</button>
    <button type="button" data-hero-tab="relics" class="${tab === "relics" ? "active" : ""}">유물 (5)</button>
  </div>`;
  if (tab === "jobs") {
    return `${tabs}
    <div class="section-title first"><div><h2>대표 학생 직업</h2><small>전투 중 언제든 자유롭게 변경</small></div></div>
    <div class="qc-kpis" style="margin-bottom:12px">
      <div><small>공격력</small><b>${short(stats.atk)}</b></div>
      <div><small>체력</small><b>${short(stats.hp)}</b></div>
      <div><small>공속 · 치명</small><b>${stats.attackSpeed.toFixed(2)}/s · ${stats.critical}%</b></div>
    </div>
    <div class="job-list">${Object.entries(jobs)
      .map(([id, j]) =>
        choice(
          "job",
          id,
          j.name,
          j.perk,
          `<span class="avatar ${id}"></span>`,
          id === job,
        ),
      )
      .join("")}</div>`;
  }
  if (tab === "relics") {
    return `${tabs}
    <div class="section-title first"><div><h2>보스 유물</h2><small>5층 보스 획득 · 돌파마다 자동 성장 (1개 장착)</small></div></div>
    <div class="relics">${MODES.map(({ id, name }) => {
      const item = relics[id];
      const rank = relicRank(state, id);
      const next =
        rank === maxRank
          ? "최고 레벨"
          : rank + firstBoss + "층 돌파 시 +" + relicEffect(id, rank + 1);
      return choice(
        "relic",
        id,
        item.name,
        `${item.stat} ${rank ? "+" + relicEffect(id, rank) : ""}<span class="next-rank">${next}</span>`,
        `${icon(item.icon)}<small>${name}</small><span class="relic-rank">${rank ? "Lv." + rank : "미획득"}${relic === id ? " · 장착" : ""}</span>`,
        relic === id,
        !rank,
      );
    }).join("")}</div>`;
  }
  const bulk = step === 5;
  return `${tabs}
    <div class="section-title first">
      <div><h2>능력치 강화</h2><small>상한 없음 · 치명/방어는 R/(R+100) 공식 적용</small></div>
      <div class="step-toggle" role="group" aria-label="강화 단위">
        <button type="button" data-stat-step="1" class="${!bulk ? "active" : ""}">×1</button>
        <button type="button" data-stat-step="5" class="${bulk ? "active" : ""}">×5</button>
      </div>
    </div>
    <div class="talents">${Object.entries(talents)
      .map(([id, t]) => {
        const r = ranks[id] || 0;
        const cost = bulk ? statBulkCost(id, r, 5) : statCost(id, r);
        const action = bulk ? "talent5" : "talent";
        return `<div class="talent">${icon(t.icon)}<div><div class="talent-head"><b>${t.name} Lv.${r}</b><span class="talent-bonus">${bonusLabel(id)}</span></div><small>${t.perk}</small></div>
      <button class="btn sm primary talent-buy" data-action="${action}" data-id="${id}" data-cost="${cost}" aria-label="${t.name} ${bulk ? "5단계" : "1단계"} 강화" ${state.coins < cost ? "disabled" : ""}>${bulk ? "+5 · " : ""}◈ ${short(cost)}</button></div>`;
      })
      .join("")}</div>`;
}
