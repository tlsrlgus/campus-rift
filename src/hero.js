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
    perk: "치명타 확률 +5%p · 필살기 3배 피해",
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
    name: "집중",
    perk: "치명타 +1.5%p(최대100%) · 치피 +5%p",
    icon: "star",
    base: 2000,
    growth: 1.48,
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
  promotion: { name: "천상의 깃털", stat: "치명타 확률", cap: 35, icon: "gem" },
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
  const unit = mode === "promotion" || mode === "contract" ? "%p" : "%";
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
  return {
    attack:
      (1 + ranks.might * 0.06) *
      (job === "blade" ? 1.18 : 1) *
      (relic === "main" ? 1 + power / 100 : 1),
    health:
      (1 + ranks.vigor * 0.1) *
      (job === "ward" ? 1.4 : 1) *
      (relic === "industry" ? 1 + power / 100 : 1),
    income: relic === "research" ? 1 + power / 100 : 1,
    critical: Math.min(
      100,
      percent(
        5 +
          (job === "arcane" ? 5 : 0) +
          ranks.focus * 1.5 +
          (relic === "promotion" ? power : 0),
      ),
    ),
    multiplier: percent(
      2 + ranks.focus * 0.05 + (relic === "contract" ? power / 100 : 0),
    ),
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

export function heroPanel(state, stats) {
  const { job, ranks, relic } = state.hero;
  const choice = (action, id, label, desc, art, selected, disabled = false) =>
    `<button class="choice" data-action="${action}" data-id="${id}" aria-pressed="${selected}" ${disabled ? "disabled" : ""}>
       ${art}<b>${label}</b><small>${desc}</small></button>`;
  const icon = (name) => `<i class="icon icon-${name}" aria-hidden="true"></i>`;
  const effectText = (id) =>
    id === "might"
      ? `현재 +${(ranks.might * 6).toLocaleString("ko-KR")}%`
      : id === "vigor"
        ? `현재 +${(ranks.vigor * 10).toLocaleString("ko-KR")}%`
        : `현재 치명 +${(ranks.focus * 1.5).toFixed(1)}%p · 치피 +${(ranks.focus * 5).toLocaleString("ko-KR")}%p`;
  return `<div class="section-title first"><h2>대표 학생 직업</h2><small>공격력 ${stats.atk.toLocaleString("ko-KR")} · 체력 ${stats.hp.toLocaleString("ko-KR")} · 치명타 ${stats.critical}%</small></div>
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
      .join("")}</div>
    <div class="section-title"><div><h2>학생 능력치 강화</h2><small>연구비로 상한 없이 영구 강화 · 단계별 가격 지수 상승 (환생 시 초기화)</small></div></div>
    <div class="talents">${Object.entries(talents)
      .map(([id, t]) => {
        const c1 = statCost(id, ranks[id]);
        const c5 = statBulkCost(id, ranks[id], 5);
        return `<div class="talent">${icon(t.icon)}<div><b>${t.name} Lv.${ranks[id]}</b><small>${t.perk} · ${effectText(id)}</small></div>
    <div class="talent-actions">
      <button class="btn sm primary" data-action="talent" data-id="${id}" data-cost="${c1}" aria-label="${t.name} 1단계 강화" ${state.coins < c1 ? "disabled" : ""}>+1 · ◈ ${short(c1)}</button>
      <button class="btn sm" data-action="talent5" data-id="${id}" data-cost="${c5}" aria-label="${t.name} 5단계 강화" ${state.coins < c5 ? "disabled" : ""}>+5 · ◈ ${short(c5)}</button>
    </div></div>`;
      })
      .join("")}</div>
    <div class="section-title"><h2>보스 유물</h2><small>5층 보스 획득 · 새 층 돌파마다 자동 성장</small></div>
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
        `${icon(item.icon)}<small>${name}</small><span class="relic-rank">${rank ? "Lv." + rank : "미획득"}${relic === id ? " · 장착 중" : ""}</span>`,
        relic === id,
        !rank,
      );
    }).join("")}</div>`;
}
