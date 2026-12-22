import {migrate} from "./progress.js";
import { restoreHero } from "./hero.js";
import { CMAP, COMPANIES, MMAP, MODES, maxSafe } from "./config.js";
import { MAP, POOLS, getLogo } from "./data.js";
import { clamp, m } from "./utils.js";

const KEY = "campus-rift-save-v1";

const today = () => new Date(m() + 9 * 3600000).toISOString().slice(0, 10);
function newDaily() {
  return {
    date: today(),
    earned:0,
    gathered:0,
    draws: 0,
    upgrades: 0,
    wins: 0,
    side: 0,
    company: 0,
    promotions: 0,
    claimed: [],
  };
}
export function makeNew() {
  let pool = POOLS[6].filter((c) => getLogo(c)),
    c = pool[Math.floor(Math.random() * pool.length)] || POOLS[6][0];
  const state={
    version: 4,
    hero: restoreHero({}),
    coins: 5500,
    shards:0,
    stones: 0,
    materials: 0,
    seals: 0,
    xp: 0,
    cards: { [c[0]]: { level: 1, copies: 1, promotions: 0, contract: null } },
    equip: [c[0]],
    contractEquip: [],
    cslots: 0,
    slots: 3,
    lab: 0,
    library: 0,
    archive: 0,
    stage: 1,
    maxStage: 1,
    mode: "main",
    side: Object.fromEntries(
      MODES.slice(1).map((x) => [x.id, { stage: 1, maxStage: 1, wins: 0 }]),
    ),
    companies: Object.fromEntries(COMPANIES.map((x) => [x.id, 0])),
    wins: 0,
    draws: 0,

    recent: [],
    claimed: [],
    repeat: {},
    daily: newDaily(),
    running: true,
    recovery: 0,
    effects: true,
    sound: true,
    lastSave: m(),
    enemyHP: null,
    playerHP: null,
    upgrades: 0,
    promotions: 0,
    companyUp: 0,
    contracts: 0,
    sideWins: 0,
  };
  migrate(state);
  return state;
}
const number = (x, d, lo, hi) =>
  Number.isFinite(Number(x)) ? Math.floor(clamp(Number(x), lo, hi)) : d;
export function validate(raw) {
  if (
    !raw ||
    typeof raw !== "object" ||
    !raw.cards ||
    !Array.isArray(raw.equip)
  )
    throw Error("잘못된 저장 파일");
  let n = makeNew();
  n.cards = {};
  const occupied = new Set();
  for (let [id, o] of Object.entries(raw.cards)) {
    const c = MAP.get(id);
    if (!c || !o || typeof o !== "object") continue;
    let promotions = number(o.promotions, 0, 0, Math.max(0, c[3] - 1)),
      contract =
        typeof o.contract === "string" &&
        CMAP.has(o.contract) &&
        c[3] !== 0 &&
        c[3] - promotions === 1 &&
        !occupied.has(o.contract)
          ? o.contract
          : null;
    if (contract) occupied.add(contract);
    n.cards[id] = {
      level: number(o.level, 1, 1, 30),
      copies: number(o.copies, 1, 1, 999999),
      promotions,
      contract,
    };
    if (contract) n.cards[id].level = 30;
  }
  if (!Object.keys(n.cards).length) throw Error("보유 카드 없음");
  for (let k of [
    "coins",
    "shards",
    "stones",
    "materials",
    "seals",
    "xp",
    "wins",
    "draws",
    "upgrades",
    "promotions",
    "companyUp",
    "contracts",
    "sideWins",
  ])
    n[k] = number(raw[k], n[k], 0, maxSafe);
  for (let k of ["lab", "library", "archive"])
    n[k] = number(raw[k], n[k], 0, 25);
  n.slots = number(raw.slots, 3, 3, 8);
  n.cslots = number(raw.cslots, 0, 0, 8);
  if (occupied.size) n.cslots = Math.max(n.cslots, 1);
  n.stage = number(raw.stage, 1, 1, 1000);
  n.maxStage = number(raw.maxStage, 1, 1, 1000);
  n.stage = Math.min(n.stage, n.maxStage);

  n.equip = [
    ...new Set(raw.equip.filter((id) => n.cards[id] && !n.cards[id].contract)),
  ].slice(0, n.slots);
  n.contractEquip = [
    ...new Set(
      (Array.isArray(raw.contractEquip) ? raw.contractEquip : []).filter(
        (id) => n.cards[id]?.contract,
      ),
    ),
  ].slice(0, n.cslots);
  if (!n.equip.length && !n.contractEquip.length) {
    let id = Object.keys(n.cards).find((id) => !n.cards[id].contract);
    if (id) n.equip = [id];
    else {
      n.cslots = Math.max(1, n.cslots);
      n.contractEquip = [Object.keys(n.cards)[0]];
    }
  }
  for (let x of COMPANIES)
    n.companies[x.id] = occupied.has(x.id)
      ? 20
      : number(raw.companies?.[x.id], 0, 0, 20);
  for (let x of MODES.slice(1)) {
    let y = raw.side?.[x.id];
    n.side[x.id] = {
      stage: number(y?.stage, 1, 1, 1000),
      maxStage: number(y?.maxStage, 1, 1, 1000),
      wins: number(y?.wins, 0, 0, maxSafe),
    };
    n.side[x.id].stage = Math.min(n.side[x.id].stage, n.side[x.id].maxStage);
  }
  // At the final floor unlocking and clearing can no longer be distinguished by maxStage.
  for (const mode of MODES) {
    const progress = mode.id === "main" ? n : n.side[mode.id];
    const saved = mode.id === "main" ? raw : raw.side?.[mode.id];
    progress.finalCleared =
      progress.maxStage === 1000 && saved?.finalCleared === true;
  }
  n.mode =
    MMAP.has(raw.mode) && MMAP.get(raw.mode).unlock <= n.maxStage
      ? raw.mode
      : "main";
  n.recent = Array.isArray(raw.recent)
    ? raw.recent.filter((id) => MAP.has(id)).slice(0, 50)
    : [];
  n.claimed = Array.isArray(raw.claimed)
    ? raw.claimed.filter((x) => typeof x === "string").slice(0, 500)
    : [];
  if (raw.repeat && typeof raw.repeat === "object")
    for (let k of ["wins", "draws", "upgrades", "sideWins"])
      n.repeat[k] = number(raw.repeat[k], 0, 0, 1e9);
  if (raw.daily?.date === today()) {
    for (let k of [
      "earned","gathered","draws",
      "upgrades",
      "wins",
      "side",
      "company",
      "promotions",
    ])
      n.daily[k] = number(raw.daily[k], 0, 0, maxSafe);
    n.daily.claimed = Array.isArray(raw.daily.claimed)
      ? raw.daily.claimed.filter((x) => typeof x === "string").slice(0, 50)
      : [];
  }
  n.hero = restoreHero(n, raw.hero);
  // Removed manual talents: refund their original per-rank prices once on migration.
  // Their keys are omitted from the new save, so subsequent loads cannot refund again.
  if (Number(raw.version || 0) < 4) {
    for (const [id, base, growth] of [["timing", 1600, 1.44], ["ultimate", 2200, 1.46]]) {
      const rank = number(raw.hero?.ranks?.[id], 0, 0, 1000000);
      for (let i = 0; i < rank && n.coins < maxSafe; i++) {
        n.coins = Math.min(maxSafe, n.coins + Math.min(maxSafe, Math.round(base * Math.pow(growth, i))));
      }
    }
  }
  n.recovery = number(raw.recovery, 0, 0, 3);
  for (let k of ["running", "effects", "sound"])
    if (typeof raw[k] === "boolean") n[k] = raw[k];
  n.lastSave = number(raw.lastSave, m(), 0, m());
  n.enemyHP =
    raw.enemyHP == null ? null : number(raw.enemyHP, null, 0, maxSafe);
  n.playerHP =
    raw.playerHP == null ? null : number(raw.playerHP, null, 0, maxSafe);
  n.promotions = Math.max(
    n.promotions,
    Object.values(n.cards).reduce((t, x) => t + x.promotions, 0),
  );
  n.contracts = occupied.size;
  migrate(n,raw);
  return n;
}
export let S = loadSave();

function loadSave() {
  try {
    const saved = localStorage.getItem(KEY);
    return saved ? validate(JSON.parse(saved)) : makeNew();
  } catch {
    return makeNew();
  }
}

export function replaceSave(save) {
  S = save;
}

export function snapshot(){return {...S, discovered:[...S.discovered]}}
export function writeSave() {
  S.coins = clamp(S.coins, 0, maxSafe);
  S.lastSave = m();
  localStorage.setItem(KEY, JSON.stringify(snapshot()));
}

export function dailyCheck() {
  if (S.daily.date !== today()) S.daily = newDaily();
}
