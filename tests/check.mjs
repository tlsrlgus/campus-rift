import assert from "node:assert/strict";
import "./setup.mjs";
import { BALANCE as B, COMPANIES, INCOME, TIERS } from "../src/config.js";
import { DB, MAP, POOLS, school } from "../src/data.js";
import {
  advanceRaid,
  estimate,
  gate,
  permanent,
  reborn,
  settleExpeditionClear,
  settleRaid,
  startRaid,
  syncAchievements,
  tierClear,
  titles,
} from "../src/progress.js";
import {
  QC_BOSSES,
  QC_BOSS_MAP,
  advanceExpedition,
  autoDraft,
  chooseBossBan,
  commitDraft,
  nextStage,
  startExpedition,
  togglePick,
  toggleTacticalBan,
} from "../src/qc.js";
import { bonuses, changeHero, relics, restoreHero, statBulkCost, statCost } from "../src/hero.js";
import {
  applyOfflineProgress,
  canPromote,
  cardAtk,
  cardHP,
  cardIncome,
  dungeon,
  dungeonCoin,
  eligibleContracts,
  extraCopies,
  giveWin,
  grade,
  invalidateRoster,
  normalizeHP,
  stats,
  supportCard,
  synergy,
  upgradeCost,
  upgradeShards,
} from "../src/rules.js";
import { S, makeNew, replaceSave, snapshot, validate } from "../src/save.js";
import {
  FIELD_PICKUPS,
  UNIVERSITY_PICKUPS,
  banner,
  drawCost,
  recruit,
  rotation,
  sample,
  schools,
  targetRate,
} from "../src/summons.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS:", name);
}

const sum = (arr) => arr.reduce((a, b) => a + b, 0);

// 1. SUMMON TESTS
test("All summon odds sum to 100%", () => {
  for (const [k, cfg] of Object.entries(B.summons)) {
    assert.ok(Math.abs(sum(cfg.odds) - 100) < 1e-9, `${k} odds sum != 100`);
  }
  assert.ok(Math.abs(sum(B.medical) - 100) < 1e-9, "medical special odds sum != 100");
});

test("Pickup rotation is deterministic, updates daily KST, has no empty pools, no rapid repeats", () => {
  const day0 = Date.UTC(2026, 11, 22, 0, 0, 0); // 09:00 KST
  const day0Late = Date.UTC(2026, 11, 22, 14, 59, 0); // 23:59 KST
  const day1 = Date.UTC(2026, 11, 22, 15, 1, 0); // 00:01 KST next day
  const r0a = rotation(day0);
  const r0b = rotation(day0Late);
  const r1 = rotation(day1);
  assert.equal(r0a.day, r0b.day);
  assert.equal(r0a.university.title, r0b.university.title);
  assert.equal(r0a.field.title, r0b.field.title);
  assert.equal(r1.day, r0a.day + 1);
  assert.notEqual(r1.university.title, r0a.university.title);
  assert.notEqual(r1.field.title, r0a.field.title);

  // Check consecutive days cover entire catalog without empty pools or immediate repeats
  const seenFields = new Set();
  const nFields = FIELD_PICKUPS.length;
  for (let d = 0; d < nFields; d++) {
    const r = rotation(day0 + d * 86400000);
    assert.ok(r.university.totalCards > 0, "empty university pickup");
    assert.ok(r.field.totalCards > 0, "empty field pickup");
    seenFields.add(r.field.title);
  }
  assert.equal(seenFields.size, nFields, "field cycle should visit every field without repeating");
  assert.equal(UNIVERSITY_PICKUPS.length, 58, "should contain only the 58 universities with Medical departments");
  for (const u of UNIVERSITY_PICKUPS) {
    assert.ok(u.cards.some((c) => c[3] === 0), `${u.title} must have a Medical department`);
  }
});

test("University pickup boosts target frequency without altering tier odds, handles empty tiers, never drops contract", () => {
  const snu = schools.get("서울대학교");
  const byTier = POOLS.map(() => []);
  for (const c of snu) byTier[c[3]].push(c);
  // Ensure there is at least one tier where SNU has 0 cards (e.g. normal tier 8)
  assert.equal(byTier[8].length, 0, "SNU has no normal tier cards");

  const customBanner = {
    ...B.summons.university,
    type: "university",
    target: { title: "서울대학교", byTier, totalCards: snu.length, special: false },
  };
  let tierCounts = Array(9).fill(0);
  let snuHits = 0;
  const N = 25000;
  for (let i = 0; i < N; i++) {
    const c = sample(customBanner, 8);
    assert.notEqual(c[3], 9, "contract card must never drop");
    tierCounts[c[3]]++;
    if (school(c)[0] === "서울대학교") snuHits++;
  }
  // Tier 8 (where SNU has 0 cards) should still be near 29%
  const t8Rate = (tierCounts[8] / N) * 100;
  assert.ok(t8Rate > 27 && t8Rate < 31, `Tier 8 rate ${t8Rate}% drifted`);
  // Medical tier 0 should stay near 0.02% (definitely < 0.15%)
  const t0Rate = (tierCounts[0] / N) * 100;
  assert.ok(t0Rate < 0.15, `Medical tier rate ${t0Rate}% inflated by university pickup`);
  // Expected SNU hit rate vs baseline (SNU already owns a large share of Mystic, so 5x weight yields ~2x overall)
  const baseExpected = B.summons.normal.odds.reduce((acc, o, i) => acc + (o / 100) * (byTier[i].length / POOLS[i].length), 0);
  const pickupExpected = B.summons.university.odds.reduce((acc, o, i) => acc + (o / 100) * targetRate(POOLS[i], byTier[i]), 0);
  const actualRate = snuHits / N;
  assert.ok(actualRate > baseExpected * 1.5, `SNU actual ${actualRate} not boosted over base ${baseExpected}`);
  assert.ok(Math.abs(actualRate - pickupExpected) < 0.003, `SNU actual ${actualRate} far from expected ${pickupExpected}`);

  // Also test a regional university (강원대학교) where 5x weight gives ~4x+ boost
  const knu = schools.get("강원대학교");
  const knuByTier = POOLS.map(() => []);
  for (const c of knu) knuByTier[c[3]].push(c);
  const knuBanner = {
    ...B.summons.university,
    type: "university",
    target: { title: "강원대학교", byTier: knuByTier, totalCards: knu.length, special: false },
  };
  let knuHits = 0;
  for (let i = 0; i < N; i++) {
    const c = sample(knuBanner, 8);
    if (school(c)[0] === "강원대학교") knuHits++;
  }
  const knuBase = B.summons.normal.odds.reduce((acc, o, i) => acc + (o / 100) * (knuByTier[i].length / POOLS[i].length), 0);
  const knuPickup = B.summons.university.odds.reduce((acc, o, i) => acc + (o / 100) * targetRate(POOLS[i], knuByTier[i]), 0);
  const knuActual = knuHits / N;
  assert.ok(knuActual > knuBase * 3.5, `KNU actual ${knuActual} not strongly boosted over base ${knuBase}`);
  assert.ok(Math.abs(knuActual - knuPickup) < 0.01, `KNU actual ${knuActual} far from expected ${knuPickup}`);
});

test("Medical special pickup increases medical odds to 0.1% and sums to 100%", () => {
  const baseDay = Date.UTC(2026, 11, 22, 0, 0, 0);
  let medDay = null;
  for (let d = 0; d < FIELD_PICKUPS.length; d++) {
    const b = banner("field", baseDay + d * 86400000);
    if (b.target?.special) {
      medDay = baseDay + d * 86400000;
      break;
    }
  }
  assert.ok(medDay !== null, "Medical special pickup must appear in field rotation");
  const b = banner("field", medDay);
  assert.equal(b.odds[0], 0.1);
  assert.ok(Math.abs(sum(b.odds) - 100) < 1e-9);
});

test("Independent pity per banner persists across date changes and never drops contract", () => {
  replaceSave(makeNew());
  S.coins = 1e9;
  const day0 = Date.UTC(2026, 11, 22, 0, 0, 0);
  const day1 = day0 + 86400000;
  // Force non-legendary roll (0.99 -> Normal tier)
  recruit(S, "university", 1, day0, () => 0.99);
  assert.equal(S.summons.university, 1);
  assert.equal(S.summons.normal, 0);
  assert.equal(S.summons.premium, 0);
  assert.equal(S.summons.field, 0);
  // Next day, university pickup changes, pity stays and increments
  recruit(S, "university", 1, day1, () => 0.99);
  assert.equal(S.summons.university, 2);
  // Trigger pity at pity-1 -> final pull guaranteed tier <= 2
  S.summons.university = B.pity - 1;
  const res = recruit(S, "university", 1, day1, () => 0.99);
  assert.ok(res[0].t <= 2, `${B.pity}th pity pull must be Legendary or higher`);
  assert.equal(S.summons.university, 0, "pity resets after Legendary+");
  assert.equal(B.pity, 100, "pity tightened to 100");
  // Progressive draw cost scaling (freshman 50% discount -> 1x -> 2.5x -> 6x -> 12x -> 25x)
  assert.equal(drawCost("normal", 50, 0), 11250, "freshman 50% discount");
  assert.equal(drawCost("normal", 50, 300), 22500, "standard price after 300 pulls");
  assert.equal(drawCost("university", 50, 300), 27000, "university banner 1.2x");
  assert.equal(drawCost("premium", 50, 300), 78750, "premium banner 3.5x");
  assert.equal(drawCost("normal", 50, 1000), 56250, "2.5x tier after 1000 pulls");
  assert.equal(drawCost("normal", 50, 2500), 135000, "6x tier after 2500 pulls");
  assert.equal(drawCost("normal", 50, 5000), 270000, "12x tier after 5000 pulls");
  assert.equal(drawCost("normal", 50, 10000), 562500, "25x tier after 10000 pulls");
});

// 2. UPGRADE & PROMOTION TESTS
test("Main dungeon shard farming buff scales with floors and boss kills, without changing other resources", () => {
  replaceSave(makeNew());
  assert.equal(dungeon(1, "main").quantity, 5);
  assert.equal(dungeon(5, "main").quantity, 10);
  assert.equal(dungeon(30, "main").quantity, 30);
  assert.equal(dungeon(60, "main").quantity, 50);
  assert.equal(dungeon(166, "main").quantity, 60);
  assert.equal(dungeon(240, "main").quantity, 120);
  assert.equal(dungeon(30, "research").quantity, 0);
  for (const mode of ["promotion", "industry", "contract"]) {
    assert.equal(dungeon(1, mode).quantity, 1);
    assert.equal(dungeon(30, mode).quantity, 4);
    assert.equal(dungeon(240, mode).quantity, 16);
  }
  const d = dungeon(30, "main");
  const initial = S.shards;
  const gathered = S.daily.gathered;
  giveWin(d, 3, "main");
  assert.equal(S.shards - initial, 90);
  assert.equal(S.daily.gathered - gathered, 90);
});


test("Upgrade shards (Lv.11+/21+), no mandatory card-copy gate, NO battle drops, optional duplicate coin-waiver", () => {
  replaceSave(makeNew());
  const normalCard = POOLS[8][0];
  S.cards = { [normalCard[0]]: { level: 1, copies: 1, promotions: 0, contract: null } };
  S.equip = [normalCard[0]];
  invalidateRoster();
  assert.equal(upgradeShards(normalCard, 2), 0);
  assert.equal(upgradeShards(normalCard, 10), 0);
  const s11 = upgradeShards(normalCard, 11);
  const s20 = upgradeShards(normalCard, 20);
  const s21 = upgradeShards(normalCard, 21);
  assert.ok(s11 > 0, "Lv.10->11 must require shards");
  assert.ok(s21 > s20, "Lv.20->21 must require increased shards");
  assert.equal(extraCopies(normalCard), 0, "fresh card has 0 extra copies");

  // Battle wins must NEVER drop card copies
  S.wins = 0;
  giveWin({ coin: 10, xp: 5, resource: null, quantity: 0 }, 50, "main");
  assert.equal(extraCopies(normalCard), 0, "dungeon wins must drop 0 card copies");

  // Duplicate coin-waiver cannot bypass shards at Lv.11+
  S.cards[normalCard[0]] = { level: 10, copies: 5, promotions: 0, contract: null };
  S.shards = 0;
  assert.ok(S.shards < upgradeShards(normalCard), "Lv.10->11 still requires shards even with duplicates");

  // Gacha duplicates grant +1 (normal) / +2 (pickup target)
  S.coins = 1e9;
  const day0 = Date.UTC(2026, 11, 22, 0, 0, 0);
  const normCard2 = POOLS[8][0];
  S.cards = { [normCard2[0]]: { level: 1, copies: 1, promotions: 0, contract: null } };
  const nIdx = 8;
  const nCum = B.summons.normal.odds.slice(0, nIdx).reduce((a, v) => a + v, 0) + B.summons.normal.odds[nIdx] * 0.5;
  let seqN = [nCum / 100, 0]; // index 0 in POOLS[8]
  const resNorm = recruit(S, "normal", 1, day0, () => seqN.shift() ?? 0);
  assert.equal(resNorm[0].c[0], normCard2[0]);
  assert.equal(resNorm[0].gained, 1, "normal duplicate grants +1 copy");
  assert.equal(S.cards[normCard2[0]].copies, 2);

  const ub = banner("university", day0);
  const tIdx = ub.target.byTier.findIndex((g) => g.length > 0);
  const targetCard = ub.target.byTier[tIdx][0];
  S.cards = { [targetCard[0]]: { level: 1, copies: 1, promotions: 0, contract: null } };
  const tCum = ub.odds.slice(0, tIdx).reduce((a, v) => a + v, 0) + ub.odds[tIdx] * 0.5;
  let seqP = [tCum / 100, 0.9999]; // lands in pickup extra ticket section
  const resPick = recruit(S, "university", 1, day0, () => seqP.shift() ?? 0.9999);
  assert.equal(resPick[0].c[0], targetCard[0]);
  assert.equal(resPick[0].isTarget, true);
  assert.equal(resPick[0].gained, 2, "pickup target duplicate grants +2 copies");
});

test("Normal card promotes all the way to Mystic without stat decrease; Mystic/Medical cannot promote", () => {
  replaceSave(makeNew());
  const normalCard = POOLS[8][0];
  S.cards[normalCard[0]] = { level: 30, copies: 1, promotions: 0, contract: null };
  invalidateRoster();
  assert.equal(grade(normalCard), 8);
  assert.equal(canPromote(normalCard), true);

  for (let step = 0; step < 7; step++) {
    const atkBefore = cardAtk(normalCard);
    const hpBefore = cardHP(normalCard);
    const incomeBefore = cardIncome(normalCard);
    S.cards[normalCard[0]].promotions++;
    S.cards[normalCard[0]].level = 1;
    invalidateRoster();
    const atkAfter = cardAtk(normalCard);
    const hpAfter = cardHP(normalCard);
    assert.ok(atkAfter >= atkBefore, `ATK dropped on promotion step ${step}: ${atkBefore} -> ${atkAfter}`);
    assert.ok(hpAfter >= hpBefore * 1.09, `HP must increase on promotion step ${step}`);
    assert.ok(atkAfter >= atkBefore * 1.09, `ATK must increase on promotion step ${step}`);
    assert.ok(cardIncome(normalCard) >= incomeBefore - 1e-9, "promotion must preserve passive income");
    S.cards[normalCard[0]].level = 30;
    invalidateRoster();
  }
  assert.equal(grade(normalCard), 1, "reached Mystic");
  assert.equal(canPromote(normalCard), false, "Mystic cannot promote to Medical");

  const medCard = POOLS[0][0];
  S.cards[medCard[0]] = { level: 30, copies: 1, promotions: 0, contract: null };
  invalidateRoster();
  assert.equal(canPromote(medCard), false, "Medical cannot promote");
});

test("University growth is stronger and cheaper; promoted cycles remain affordable and converge", () => {
  replaceSave(makeNew());
  const c = POOLS[4][0];
  S.cards = { [c[0]]: { level: 1, copies: 1, promotions: 0, contract: null } };
  S.equip = [c[0]];
  invalidateRoster();
  assert.ok(cardAtk(c, 4, 30) > cardAtk(c, 4, 1) * Math.pow(1.17, 29) * 2.5);
  assert.ok(cardHP(c, 4, 30) > cardHP(c, 4, 1) * Math.pow(1.15, 29) * 2.5);
  assert.ok(upgradeCost(c, 29) < upgradeCost(c, 1) / B.upgrades.earlyCost * Math.pow(1.245, 28) * 0.29);
  const initialAtk = stats().atk;
  S.cards[c[0]].level = 10;
  invalidateRoster();
  assert.ok(stats().atk > initialAtk * 4, "equipped university levels must meaningfully boost actual team combat");
  S.cards[c[0]].promotions = 1;
  S.cards[c[0]].level = 1;
  const natural = POOLS[3][0];
  assert.ok(Math.abs(upgradeCost(c, 29) - upgradeCost(natural, 29) * 0.25) <= 1);
  assert.ok(Math.abs(upgradeShards(c, 30) - upgradeShards(natural, 30) * 0.25) <= 1);
  assert.equal(cardIncome(c, 3, 30), cardIncome(natural, 3, 30));
  assert.ok(cardAtk(natural, 3, 10) > cardAtk(natural, 3, 1) * Math.pow(1.21, 9) * 1.8);
  assert.ok(cardHP(natural, 3, 15) > cardHP(natural, 3, 1) * Math.pow(1.19, 14) * 2.5);
  assert.ok(upgradeCost(natural, 1) <= Math.ceil(750 * 0.6));
});

test("Raw university stats triple, first upgrade doubles, and late upgrades remain impactful", () => {
  replaceSave(makeNew());
  const c = POOLS[4][0];
  const oldAtk = 42 * (c[4] === "이과" ? 1.06 : 1);
  const oldHP = 425 * (c[4] === "이과" ? 1.06 : 1);
  assert.equal(cardAtk(c, 4, 1), Math.round(oldAtk * 3));
  assert.equal(cardHP(c, 4, 1), Math.round(oldHP * 3));
  for (let tier = 0; tier < 9; tier++) {
    const card = POOLS[tier][0];
    assert.ok(Math.abs(cardAtk(card, tier, 2) - 2 * cardAtk(card, tier, 1)) <= 1);
    assert.ok(Math.abs(cardHP(card, tier, 2) - 2 * cardHP(card, tier, 1)) <= 1);
  }
  assert.ok(cardAtk(c, 4, 30) / cardAtk(c, 4, 29) > 1.39);
  assert.ok(cardHP(c, 4, 30) / cardHP(c, 4, 29) > 1.39);
  S.cards = Object.fromEntries(POOLS[4].slice(0, 100).map(x => [x[0], {level: 29, copies: 1, promotions: 0, contract: null}]));
  S.equip = [c[0]];
  invalidateRoster();
  const before = stats().power;
  S.cards[c[0]].level++;
  invalidateRoster();
  assert.ok(stats().power > before * 1.02, "equipped upgrades should matter even with a large support roster");
  S.cards[c[0]].promotions = 1;
  S.cards[c[0]].level = 1;
  const low = cardAtk(c, 3, 1), high = cardAtk(c, 3, 30), first = cardAtk(c, 3, 2);
  assert.ok(Math.abs(first - Math.sqrt(low * high)) <= 1);
});

// 3. CONTRACT DEPT TESTS
test("Contract eligibility: natural & promoted Mystic Lv.30 equal; Medical & Lv.29 blocked; no double slot counting; max 8", () => {
  replaceSave(makeNew());
  const natMystic = POOLS[1][0];
  const promNormal = POOLS[8][0];
  const medCard = POOLS[0][0];
  const lv29Mystic = POOLS[1][1];
  S.cards = {
    [natMystic[0]]: { level: 30, copies: 1, promotions: 0, contract: null },
    [promNormal[0]]: { level: 30, copies: 1, promotions: 7, contract: null },
    [medCard[0]]: { level: 30, copies: 1, promotions: 0, contract: null },
    [lv29Mystic[0]]: { level: 29, copies: 1, promotions: 0, contract: null },
  };
  S.equip = [natMystic[0]];
  invalidateRoster();
  const elig = eligibleContracts().map((c) => c[0]);
  assert.ok(elig.includes(natMystic[0]), "natural Mystic Lv.30 eligible");
  assert.ok(elig.includes(promNormal[0]), "promoted Normal->Mystic Lv.30 eligible");
  assert.ok(!elig.includes(medCard[0]), "Medical blocked from contract");
  assert.ok(!elig.includes(lv29Mystic[0]), "Mystic Lv.29 blocked from contract");

  // Validate duplicate company & max 8 contract slots enforcement
  const raw = snapshot();
  raw.cards[natMystic[0]].contract = "samsung";
  raw.cards[promNormal[0]].contract = "samsung"; // duplicate company!
  raw.cslots = 12;
  const validated = validate(raw);
  const contractsUsingSamsung = Object.values(validated.cards).filter((x) => x.contract === "samsung").length;
  assert.equal(contractsUsingSamsung, 1, "same company cannot hold 2 contracts");
  assert.equal(validated.cslots, 8, "contract slots capped at 8");
  assert.ok(!validated.equip.includes(natMystic[0]), "contract card removed from normal equip");
});

// 4. ECONOMY TESTS
test("Economy: linear income scaling, exact support ratios (6%/6%/5%), additive facility bonuses, 8h offline cap", () => {
  replaceSave(makeNew());
  const c = POOLS[4][0]; // Epic
  assert.equal(cardIncome(c, 4, 1), INCOME[4] * 1.0);
  assert.ok(Math.abs(cardIncome(c, 4, 10) - INCOME[4] * 1.45) < 1e-9);
  assert.ok(Math.abs(cardIncome(c, 4, 30) - INCOME[4] * 2.45) < 1e-9);

  S.cards = { [c[0]]: { level: 15, copies: 1, promotions: 0, contract: null } };
  S.equip = [];
  invalidateRoster();
  const sup = supportCard(c);
  assert.ok(Math.abs(sup.atk - cardAtk(c) * 0.06) < 1e-6);
  assert.ok(Math.abs(sup.hp - cardHP(c) * 0.06) < 1e-6);
  assert.ok(Math.abs(sup.inc - cardIncome(c) * 0.05) < 1e-6);

  // Additive income bonuses (Library + Company + Rebirth)
  S.equip = [c[0]];
  S.library = 25; // +100%
  for (const co of COMPANIES) S.companies[co.id] = 20; // 160 * 0.0015 = +24%
  S.rebirth.totalPoints = 10000; // capped +20%
  invalidateRoster();
  const a = stats();
  assert.ok(Math.abs(a.incomeBonus - (1 + 1.0 + 0.24 + 0.20)) < 1e-9, `expected additive 2.44, got ${a.incomeBonus}`);

  // Offline cap at 8 hours (28800s)
  S.lastSave = Date.now() - 24 * 3600 * 1000;
  S.running = false;
  const off = applyOfflineProgress();
  assert.ok(off.elapsed <= 28800, "offline elapsed must cap at 8h");
  assert.ok(Math.abs(off.income - a.inc * 28800 * B.economy.offline) < 1, "offline income uses reduced efficiency");
});

// 5. SYNERGY TESTS
test("Same-university synergy: distinct depts only, 2/4/6/8 non-cumulative, excludes contracts, no income boost", () => {
  replaceSave(makeNew());
  const univCards = schools.get("서울대학교").filter((c) => c[3] !== 0);
  const distinct = [];
  const seen = new Set();
  for (const c of univCards) {
    const key = c[2].normalize("NFKC").replace(/\s/g, "");
    if (!seen.has(key)) {
      seen.add(key);
      distinct.push(c);
      if (distinct.length === 8) break;
    }
  }
  assert.equal(distinct.length, 8);
  S.cards = {};
  S.slots = 8;
  for (const c of distinct) S.cards[c[0]] = { level: 10, copies: 1, promotions: 0, contract: null };

  const expected = [0, 0, 10, 10, 25, 25, 50, 50, 100];
  for (let n = 1; n <= 8; n++) {
    S.equip = distinct.slice(0, n).map((c) => c[0]);
    invalidateRoster();
    const syn = synergy(S.equip);
    assert.equal(syn.count, n);
    assert.equal(syn.percent, expected[n], `synergy at ${n} depts`);
  }

  // Contract slot excluded from normal synergy
  const extraCard = POOLS[1].find((c) => school(c)[0] === "서울대학교" && !S.cards[c[0]]) || distinct[7];
  S.cards[extraCard[0]] = { level: 30, copies: 1, promotions: 0, contract: "samsung" };
  S.equip = distinct.slice(0, 7).map((c) => c[0]);
  S.contractEquip = [extraCard[0]];
  invalidateRoster();
  assert.equal(synergy(S.equip).percent, 50, "contract slot must not count toward 8-dept synergy");

  // Synergy does NOT boost income
  const otherUniv = POOLS[distinct[1][3]].find((c) => school(c)[0] !== "서울대학교");
  S.cards = {
    [distinct[0][0]]: { level: 1, copies: 1, promotions: 0, contract: null },
    [distinct[1][0]]: { level: 1, copies: 1, promotions: 0, contract: null },
    [otherUniv[0]]: { level: 1, copies: 1, promotions: 0, contract: null },
  };
  S.contractEquip = [];
  S.equip = [distinct[0][0], distinct[1][0]]; // 2-dept synergy (+10% ATK/HP)
  invalidateRoster();
  const withSyn = stats();
  S.equip = [distinct[0][0], otherUniv[0]]; // no synergy, same tier income
  invalidateRoster();
  const withoutSyn = stats();
  assert.equal(withSyn.inc, withoutSyn.inc, "synergy must not change income");
  assert.ok(withSyn.atk > withoutSyn.atk, "synergy must increase ATK");

  // Unequip immediately removes synergy
  S.equip = [distinct[0][0]];
  invalidateRoster();
  assert.equal(stats().alliance, 0);
});

// 6. REBIRTH & SAVE MIGRATION TESTS
test("Rebirth rules, score non-duplication, permanent retention, reset completeness, and v1 migration", () => {
  replaceSave(makeNew());
  assert.equal(reborn(S, makeNew(), 0), null, "cannot rebirth before 1st contract");

  const c1 = POOLS[1][0], c2 = POOLS[1][1];
  S.cards[c1[0]] = { level: 30, copies: 1, promotions: 0, contract: "samsung" };
  S.cards[c2[0]] = { level: 30, copies: 1, promotions: 0, contract: null };
  S.discovered.add(c1[0]);
  S.discovered.add(c2[0]);
  S.contracts = 1;
  S.cslots = 1;
  S.contractEquip = [c1[0]];
  S.maxStage = 55;
  S.coins = 999999;
  S.shards = 500;
  S.lab = 12;
  S.companies.samsung = 20;
  S.summons.normal = 33;
  const top100Ids = QC_BOSSES.slice(0, 50).map((b) => b.id);
  S.raids.run = [...top100Ids];
  S.raids.lifetime = [...top100Ids];
  S.raids.best.leeds = 32e6;
  S.daily.claimed = ["dDraw"];
  invalidateRoster();

  const st = stats();
  assert.equal(st.eligible, 1, "contract card must not be double-counted as Mystic Lv.30");
  const est = estimate(S, st.eligible);
  // floor(55/10)=5 + 1*2(mystic) + 1*10(contract) + 10(TOP 100: all 50 cleared) = 27
  assert.equal(est.total, 27);

  const next = reborn(S, makeNew(), st.eligible);
  assert.equal(next.rebirth.count, 1);
  assert.equal(next.rebirth.totalPoints, 27);
  assert.equal(next.contracts, 0);
  assert.equal(next.cslots, 0);
  assert.equal(next.lab, 0);
  assert.equal(next.companies.samsung, 0);
  assert.equal(next.summons.normal, 0);
  assert.equal(next.raids.run.length, 0);
  assert.deepEqual(next.raids.lifetime, top100Ids);
  assert.equal(next.raids.best.leeds, 32e6);
  assert.ok(next.discovered.has(c1[0]) && next.discovered.has(c2[0]), "lifetime collection preserved");
  assert.ok(titles(next).includes("세계 무대의 신입생"), "QC title preserved");
  assert.ok(next.records.achievements.includes("rebirth1"), "rebirth achievement tracked");
  assert.ok(next.daily.claimed.includes("dDraw"), "daily claims preserved across rebirth");

  // Save & reload round-trip after rebirth
  replaceSave(next);
  const roundTrip = validate(JSON.parse(JSON.stringify(snapshot())));
  assert.equal(roundTrip.rebirth.count, 1);
  assert.equal(roundTrip.rebirth.totalPoints, 27);
  assert.ok(roundTrip.discovered.has(c1[0]));
  assert.deepEqual(roundTrip.raids.lifetime, top100Ids);

  // Legacy v1 save migration (no rebirth, no summons object, single pity, no discovered, large existing coins kept)
  const legacyV1 = {
    coins: 12345678,
    cards: { [c2[0]]: { level: 12, copies: 3, promotions: 0, contract: null } },
    equip: [c2[0]],
    pity: 25,
    maxStage: 18,
    stage: 18,
  };
  const migrated = validate(legacyV1);
  assert.equal(migrated.coins, 12345678, "existing player coins must not be wiped");
  assert.equal(migrated.summons.normal, 25, "legacy pity migrated to normal banner");
  assert.ok(migrated.discovered.has(c2[0]), "legacy owned cards registered in lifetime collection");
  assert.equal(migrated.rebirth.count, 0);
});

// 7. QC 100-UNIVERSITY FEARLESS BAN/PICK GAUNTLET TESTS
test("QC 100 world universities (#100->#1), fearless cumulative ban/pick, HP carry-over, boss abilities, and one-time rewards", () => {
  // 100 unique universities ordered #100 -> #1
  assert.equal(QC_BOSSES.length, 100, "must have exactly 100 QC universities");
  assert.equal(new Set(QC_BOSSES.map((b) => b.id)).size, 100, "all 100 QC IDs unique");
  assert.equal(QC_BOSSES[0].rank, 100);
  assert.equal(QC_BOSSES[0].id, "leeds");
  assert.equal(QC_BOSSES[99].rank, 1);
  assert.equal(QC_BOSSES[99].id, "mit");
  for (let i = 1; i < QC_BOSSES.length; i++) {
    assert.equal(QC_BOSSES[i].rank, QC_BOSSES[i - 1].rank - 1);
    assert.ok(QC_BOSSES[i].hp > QC_BOSSES[i - 1].hp, "boss HP increases from #100 to #1");
  }

  // Fearless Ban/Pick + HP carry-over test across consecutive stages (#100 -> #99 -> #98)
  replaceSave(makeNew());
  const helpers = { MAP, school, owned: (c) => S.cards[c[0]], cardAtk, grade, synergy, permanent, bonuses, companiesCfg: B.companies, logo: () => "" };
  // Locked before 1st contract
  assert.equal(startExpedition(S, stats(), helpers), null, "QC expedition requires at least 1 contract");

  // Populate roster with 1 contract + 20 strong cards
  const c0 = POOLS[1][0];
  S.cards = { [c0[0]]: { level: 30, copies: 1, promotions: 0, contract: "samsung" } };
  S.companies.samsung = 20;
  S.contracts = 1;
  S.cslots = 1;
  S.contractEquip = [c0[0]];
  S.slots = 8;
  S.lab = 10;
  S.xp = 5e7;
  S.rebirth.totalPoints = 0;
  for (let i = 1; i <= 20; i++) {
    const c = POOLS[1][i];
    S.cards[c[0]] = { level: 30, copies: 1, promotions: 0, contract: null };
  }
  S.equip = Object.keys(S.cards).filter((id) => !S.cards[id].contract).slice(0, 8);
  invalidateRoster();

  const exp = startExpedition(S, stats(), helpers);
  assert.ok(exp, "expedition starts with 1 contract");
  assert.equal(QC_BOSSES[exp.bossIndex].rank, 100, "starts at QC #100");
  assert.equal(exp.hp, exp.maxHp, "starts at full expedition HP");
  assert.equal(exp.draft.threatPair.length, 2, "boss threatens 2 cards");

  // Round 1 (#100): choose boss ban + tactical ban + pick 2 cards
  const bossBan1 = exp.draft.threatPair[0];
  const saved1 = exp.draft.threatPair[1];
  assert.equal(chooseBossBan(exp, bossBan1), true);
  // Cannot pick banned card
  assert.equal(togglePick(S, exp, bossBan1), false, "cannot pick boss-banned card");
  const poolAfterBossBan = Object.keys(S.cards).filter((id) => id !== bossBan1);
  const tactBan1 = poolAfterBossBan[poolAfterBossBan.length - 1];
  assert.equal(toggleTacticalBan(S, exp, tactBan1), true);
  assert.equal(togglePick(S, exp, saved1), true, "can pick the protected card");
  const pick2 = poolAfterBossBan.find((id) => id !== saved1 && id !== tactBan1);
  assert.equal(togglePick(S, exp, pick2), true);

  // Commit & fight #100
  assert.equal(commitDraft(S, exp, helpers, 0), true);
  // Fixed multi-hit fixture for HP carry-over, independent of live card balance.
  exp.fight.stats.atk = Math.ceil(exp.fight.boss.hp / 4);
  const noCrit = () => 0.99;
  advanceExpedition(exp, 60000, 60, noCrit);
  assert.equal(exp.phase, "stageClear", "cleared QC #100");
  const hpAfter100 = exp.hp;
  assert.ok(hpAfter100 < exp.maxHp && hpAfter100 > 0, "HP took real damage and remained positive");
  // Fearless cumulative ban check: bossBan1 + tactBan1 + saved1 + pick2 ALL permanently banned!
  for (const usedOrBanned of [bossBan1, tactBan1, saved1, pick2]) {
    assert.ok(exp.bannedIds.has(usedOrBanned), "every banned and used card must be permanently banned");
  }

  // Advance to Round 2 (#99): HP carries over, previous bans + used cards cannot be picked!
  assert.equal(nextStage(S, exp, helpers), true);
  assert.equal(QC_BOSSES[exp.bossIndex].rank, 99, "advanced to QC #99");
  assert.equal(exp.hp, hpAfter100, "exact HP carried over into QC #99 with zero free heal");
  for (const usedOrBanned of [bossBan1, tactBan1, saved1, pick2]) {
    assert.equal(togglePick(S, exp, usedOrBanned), false, "previously banned/used card blocked in #99");
  }
  // Auto-draft minimal works cleanly on #99
  autoDraft(S, exp, "minimal", helpers);
  assert.ok(exp.draft.bossBanId && exp.draft.pickedIds.length >= 1);

  // Deterministic boss mechanics verification (all 8 ability types)
  const baseStats = { atk: 10000000, hp: 1e12, critical: 5, multiplier: 2, contractShare: 0.5 };
  const fMel = startRaid(S, "melbourne", baseStats, 0);
  advanceRaid(fMel, 1000, noCrit);
  assert.equal(fMel.damage, 7500000, "Melbourne 25% DR");

  const cam = QC_BOSS_MAP.get("cambridge");
  const fCam = startRaid(S, "cambridge", { ...baseStats, atk: 20000000 }, 0);
  advanceRaid(fCam, 1000, noCrit);
  assert.equal(fCam.damage, 20000000 - cam.flatCut, "Cambridge flat defense");

  const fOxf = startRaid(S, "oxford", baseStats, 0);
  advanceRaid(fOxf, 1000, noCrit);
  assert.equal(fOxf.damage, 7000000, "Oxford -30% ATK");

  const fSta = startRaid(S, "stanford", baseStats, 0);
  advanceRaid(fSta, 1000, noCrit);
  assert.equal(fSta.damage, 7000000, "Stanford -60% contract share");

  const fHar = startRaid(S, "harvard", { ...baseStats, atk: 30000000 }, 0);
  advanceRaid(fHar, 2000, noCrit);
  assert.equal(fHar.remaining, fHar.boss.hp - 30000000 + Math.round(0.008 * fHar.boss.hp) - 30000000, "Harvard regen");

  const fLee = startRaid(S, "leeds", { ...baseStats, atk: 100 }, 0);
  advanceRaid(fLee, 5000, noCrit);
  assert.equal(fLee.stats.hp - fLee.hp, fLee.boss.atk * 6, "Leeds 5s heavy hit");

  const fCal = startRaid(S, "caltech", { ...baseStats, atk: 100 }, 0);
  advanceRaid(fCal, 2000, noCrit);
  assert.equal(fCal.stats.hp - fCal.hp, Math.round(fCal.boss.atk * 1.03) + Math.round(fCal.boss.atk * 1.06), "Caltech ramp");

  const fMit = startRaid(S, "mit", { ...baseStats, atk: 1600e6 }, 0);
  advanceRaid(fMit, 1000, noCrit);
  assert.equal(fMit.stats.hp - fMit.hp, fMit.boss.atk, "MIT normal ATK above 50% HP");
  advanceRaid(fMit, 2000, noCrit);
  assert.equal(fMit.result, "토벌 성공");

  // Timeout & HP 0 defeat
  const fTimeout = startRaid(S, "leeds", { ...baseStats, atk: 100, hp: 1e12 }, 0);
  advanceRaid(fTimeout, 60000, noCrit);
  assert.equal(fTimeout.result, "시간 초과");

  const fDead = startRaid(S, "leeds", { ...baseStats, atk: 100, hp: 1000 }, 0);
  advanceRaid(fDead, 1000, noCrit);
  assert.equal(fDead.result, "패배");

  // One-time lifetime milestone reward requires clearing ALL 50 enemies in TOP 100 bracket (#100~#51)
  replaceSave(makeNew());
  S.contractEquip = [c0[0]];
  S.shards = 0;
  settleExpeditionClear(S, QC_BOSS_MAP.get("leeds"), 12e6);
  assert.equal(S.shards, 0, "clearing only #100 must NOT grant TOP 100 bracket reward");
  for (const b of QC_BOSSES.slice(0, 50)) {
    settleExpeditionClear(S, b, b.hp);
  }
  assert.equal(S.shards, 50, "clearing all 50 enemies (#100~#51) grants TOP 100 first-clear reward 50 shards");
  settleExpeditionClear(S, QC_BOSS_MAP.get("leeds"), 12e6);
  assert.equal(S.shards, 50, "second clear must not duplicate milestone reward");
});

// 8. COIN-PURCHASED UNCAPPED STATS, BUFFED RELICS, AND DUNGEON REWARDS TESTS
test("Uncapped exponential coin stats, buffed relics, and buffed dungeon payouts with unchanged university income", () => {
  replaceSave(makeNew());
  // Exponential stat pricing & uncapped purchase past old limit (15)
  assert.ok(statCost("might", 1) > statCost("might", 0));
  assert.ok(statCost("might", 20) > statCost("might", 10) * 20);
  assert.equal(statBulkCost("might", 0, 5), statCost("might", 0) + statCost("might", 1) + statCost("might", 2) + statCost("might", 3) + statCost("might", 4));
  S.coins = 1e14;
  const c0 = statCost("might", 0);
  assert.equal(changeHero(S, "talent", "might"), true);
  assert.equal(S.hero.ranks.might, 1);
  assert.equal(S.coins, 1e14 - c0);
  assert.equal(changeHero(S, "talent5", "might"), true);
  assert.equal(S.hero.ranks.might, 6);
  for (let i = 0; i < 14; i++) assert.equal(changeHero(S, "talent", "might"), true);
  assert.equal(S.hero.ranks.might, 20, "must allow buying past old cap of 15");
  // Focus (예리함) uses LoL-style R/(R+100) critRating -> critical% with no hard 100% cap, while crit damage keeps scaling uncapped
  S.hero.ranks.focus = 80;
  const bFocus = bonuses(S);
  assert.equal(bFocus.critRating, 645);
  assert.equal(bFocus.critical, Number(((645 / 745) * 100).toFixed(4)));
  assert.equal(bFocus.multiplier, 6);
  S.hero.ranks.focus = 10000;
  assert.ok(bonuses(S).critical < 100 && bonuses(S).critical > bFocus.critical, "critical must approach 100% asymptotically");
  // Save restore preserves ranks > 15 without XP budget clamping
  const restored = restoreHero(S, { job: "blade", relic: null, ranks: { might: 42, vigor: 35, focus: 80 } });
  assert.equal(restored.ranks.might, 42);
  assert.equal(restored.ranks.vigor, 35);
  assert.equal(restored.ranks.focus, 80);

  // Buffed relics
  assert.equal(relics.main.cap, 120);
  assert.equal(relics.research.cap, 80);
  assert.equal(relics.promotion.cap, 150);
  assert.equal(relics.industry.cap, 160);
  assert.equal(relics.contract.cap, 250);
  const bNone = bonuses(S);
  S.maxStage = 35; // rank 30
  const bMain = bonuses(S);
  assert.ok(bMain.attack / bNone.attack > 1.5, "main relic at floor 35 should give >50% ATK");

  // Buffed dungeon coin payouts + research relic bonus, while university income stays untouched
  const cEpic = POOLS[4][0];
  assert.equal(cardIncome(cEpic, 4, 1), INCOME[4] * 1.0);
  assert.ok(Math.abs(cardIncome(cEpic, 4, 30) - INCOME[4] * 2.45) < 1e-9);
  const dMain1 = dungeon(1, "main");
  const dRes30 = dungeon(30, "research");
  assert.equal(dMain1.xp, undefined, "dungeon must no longer award XP");
  assert.ok(dRes30.coin > 20000, `expected buffed Stage 30 research coin > 20K, got ${dRes30.coin}`);
  S.side.research.maxStage = 35;
  S.side.promotion.maxStage = 35;
  S.side.industry.maxStage = 35;
  S.side.contract.maxStage = 35;
  const all = bonuses(S);
  assert.ok(dungeonCoin(dRes30) > dRes30.coin * 1.35, "research relic must buff dungeon coin payout");
  assert.equal(all.attack, bMain.attack, "main relic remains active alongside all others");
  assert.ok(all.health > bNone.health && all.critRating > bNone.critRating && all.multiplier > bNone.multiplier);
  assert.equal(changeHero(S, "relic", "main"), false);
  for (const mode of ["research","promotion","industry","contract"]) S.side[mode].maxStage = 1;
  S.maxStage = 1;
  assert.equal(dungeonCoin(dRes30), dRes30.coin);

  // Old save with XP & refund (and only legacy 3 stats) shouldn't break validate()
  const legacy = validate({ coins: 5000, xp: 999999, cards: { [cEpic[0]]: { level: 5, copies: 1, promotions: 0, contract: null } }, equip: [cEpic[0]], hero: { job: "arcane", ranks: { might: 25, vigor: 10, focus: 5 } } });
  assert.equal(legacy.hero.ranks.might, 25, "high ranks preserved on load");
  assert.equal(legacy.hero.ranks.haste, 0, "new stats default to 0 on legacy load");
  assert.equal(legacy.hero.ranks.timing, undefined);
  assert.equal(legacy.hero.ranks.ultimate, undefined);
  assert.equal(legacy.hero.ranks.guard, 0);
  assert.equal(legacy.hero.ranks.greed, 0);
  const old = {...snapshot(), version:3, coins:100, hero:{job:"blade",relic:"main",ranks:{timing:2,ultimate:1,might:3}}};
  const migrated = validate(old);
  assert.equal(migrated.coins, 100 + 1600 + Math.round(1600*1.44) + 2200);
  assert.equal(migrated.hero.ranks.might,3);
  assert.equal(migrated.hero.relic,undefined);
  assert.equal(validate({...migrated,discovered:[...migrated.discovered]}).coins,migrated.coins);
  assert.equal(migrated.version,4);

  // Verify remaining automatic stats (haste, guard, greed)
  replaceSave(makeNew());
  S.coins = 1e14;
  S.cards = { [cEpic[0]]: { level: 10, copies: 1, promotions: 0, contract: null } };
  S.equip = [cEpic[0]];
  invalidateRoster();
  const baseInc = stats().inc;
  const baseCoin = dungeonCoin(dRes30);
  for (const key of ["haste", "guard", "greed"]) {
    assert.equal(changeHero(S, "talent5", key), true, `buy 5 ranks of ${key}`);
  }
  invalidateRoster();
  const bNew = bonuses(S);
  const stNew = stats();
  assert.equal(stNew.attackSpeed, 1.4, "5 haste ranks = 1.4x attack speed");
  assert.equal(changeHero(S, "talent", "timing"), false);
  assert.equal(changeHero(S, "talent", "ultimate"), false);
  assert.equal(bNew.armor, 30, "5 guard ranks = 30 armor");
  assert.equal(bNew.damageReduction, Number((30 / 130).toFixed(4)), "damageReduction uses armor/(armor+100)");
  S.hero.ranks.guard = 10000;
  assert.ok(bonuses(S).damageReduction < 1, "damage reduction must remain asymptotically below 100%");
  assert.equal(dungeonCoin(dRes30), Math.round(baseCoin * 1.4), "5 greed ranks = 1.4x dungeon coins");
  assert.equal(stats().inc, baseInc, "greed must NOT change passive university income");

  // Rebalanced shard sink for mid/high university upgrades
  assert.equal(upgradeShards(POOLS[1][0], 10), 0);
  assert.equal(upgradeShards(POOLS[1][0], 30), Math.ceil(100 * (1 + 7 * 0.22) * Math.pow(1.18, 9)));
});

console.log(`\nALL ${passed} TEST SUITES PASSED!`);
