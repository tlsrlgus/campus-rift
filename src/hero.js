import { MODES } from "./config.js";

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
  might: { name: "검술", perk: "공격력 +5%", icon: "swords" },
  vigor: { name: "불굴", perk: "체력 +8%", icon: "shield" },
  focus: { name: "집중", perk: "치명타 확률 +2%p", icon: "star" },
};

export const relics = {
  main: { name: "학장의 인장", stat: "공격력", cap: 8, icon: "stamp" },
  research: {
    name: "황금 나침반",
    stat: "초당 연구비",
    cap: 20,
    icon: "coins",
  },
  promotion: { name: "천상의 깃털", stat: "치명타 확률", cap: 7, icon: "gem" },
  industry: { name: "강철 심장", stat: "체력", cap: 16, icon: "shield" },
  contract: { name: "흑룡의 눈", stat: "치명타 피해", cap: 50, icon: "flame" },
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
    (relics[mode].cap * rank * (maxRank + 100)) / (maxRank * (rank + 100)),
  );
}

function relicEffect(mode, rank) {
  const unit = mode === "promotion" || mode === "contract" ? "%p" : "%";
  return relicPower(mode, rank) + unit;
}

export const heroLevel = (xp) => Math.floor(Math.sqrt(xp / 70)) + 1;
const talentLimit = 15;
const earned = (xp) =>
  Math.min(talentLimit * Object.keys(talents).length, heroLevel(xp));
export const points = (state) =>
  earned(state.xp) -
  Object.values(state.hero.ranks).reduce((sum, n) => sum + n, 0);

export function restoreHero(state, raw) {
  const job =
    typeof raw?.job === "string" && Object.hasOwn(jobs, raw.job)
      ? raw.job
      : "blade";
  const relic = relicRank(state, raw?.relic) ? raw.relic : null;
  const ranks = {};
  let budget = earned(state.xp);
  for (const id of Object.keys(talents)) {
    const value = raw?.ranks?.[id];
    ranks[id] = Number.isInteger(value)
      ? Math.max(0, Math.min(value, budget, talentLimit))
      : 0;
    budget -= ranks[id];
  }
  return { job, relic, ranks };
}

export function bonuses(state) {
  const { job, ranks, relic } = state.hero;
  const power = relicPower(relic, relicRank(state, relic));
  return {
    attack:
      (1 + ranks.might * 0.05) *
      (job === "blade" ? 1.18 : 1) *
      (relic === "main" ? 1 + power / 100 : 1),
    health:
      (1 + ranks.vigor * 0.08) *
      (job === "ward" ? 1.4 : 1) *
      (relic === "industry" ? 1 + power / 100 : 1),
    income: relic === "research" ? 1 + power / 100 : 1,
    critical: percent(
      5 + (job === "arcane" ? 5 : 0) + ranks.focus * 2 + (relic === "promotion" ? power : 0),
    ),
    multiplier: relic === "contract" ? 2 + power / 100 : 2,
  };
}

export function changeHero(state, action, id) {
  const hero = state.hero;
  switch (action) {
    case "job":
      if (!Object.hasOwn(jobs, id) || hero.job === id) return false;
      hero.job = id;
      break;
    case "talent":
      if (
        !Object.hasOwn(talents, id) ||
        !points(state) ||
        hero.ranks[id] >= talentLimit
      )
        return false;
      hero.ranks[id]++;
      break;
    case "refund":
      for (const key of Object.keys(talents)) hero.ranks[key] = 0;
      break;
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
  const left = points(state);
  const choice = (action, id, label, desc, art, selected, disabled = false) =>
    `<button class="choice" data-action="${action}" data-id="${id}" aria-pressed="${selected}" ${disabled ? "disabled" : ""}>
       ${art}<b>${label}</b><small>${desc}</small></button>`;
  const icon = (name) => `<i class="icon icon-${name}" aria-hidden="true"></i>`;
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
    <div class="section-title"><div><h2>특성 · ${left}점 남음</h2><small>레벨당 1점 · 최대 45점</small></div>
    <button class="btn sm" data-action="refund" ${left === earned(state.xp) ? "disabled" : ""}>무료 재분배</button></div>
    <div class="talents">${Object.entries(talents)
      .map(
        ([
          id,
          t,
        ]) => `<div class="talent">${icon(t.icon)}<div><b>${t.name} ${ranks[id]}/15</b><small>단계당 ${t.perk}</small></div>
    <button class="btn sm primary" data-action="talent" data-id="${id}" aria-label="${t.name} 강화" ${!left || ranks[id] >= talentLimit ? "disabled" : ""}>＋</button></div>`,
      )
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
