import {permanent} from "./progress.js";
import { bonuses } from "./hero.js";
import { encounter } from "./scenes.js";
import {
  BASEATK,
  BASEHP,
  COST,
  INCOME,
  MMAP,
  BALANCE as B,
  RN,
  maxSafe,
} from "./config.js";
import { MAP, school } from "./data.js";
import { S, dailyCheck } from "./save.js";
import { clamp, m } from "./utils.js";

let statCache = null;
export const owned = (card) => S?.cards?.[card[0]];
export function grade(card) {
  const entry = owned(card);
  return entry?.contract
    ? 9
    : card[3] === 0
      ? 0
      : Math.max(1, card[3] - (entry?.promotions || 0));
}

function invalidate() {
  statCache = null;
}
const boost = (c, t = grade(c)) =>
  t === 0 && c[9] != null
    ? 1 + (5 - c[9]) * 0.12
    : c[4] === "이과" && t !== 9
      ? 1.06
      : 1;
function promotedCycle(c, t = grade(c)) {
  return t > 0 && t < 9 && owned(c)?.promotions > 0 && t === grade(c) && t < c[3];
}
function levelGrowth(f, early, lv) {
  const earlySteps = B.upgrades.earlyEnd - 1;
  const steps = Math.max(0, Math.min(29, lv - 1));
  const late = Math.pow(Math.pow(f, 29) / Math.pow(early, earlySteps), 1 / (29 - earlySteps));
  return Math.pow(early, Math.min(steps, earlySteps)) * Math.pow(late, Math.max(0, steps - earlySteps));
}
function fullGrowth(f, early, lv) {
  return levelGrowth(f, early, lv) * (lv >= 2 ? B.upgrades.firstGrowth / early : 1);
}
function scaled(c, bases, f, early, t, lv) {
  let v = bases[t] * fullGrowth(f, early, lv);
  if (promotedCycle(c, t)) {
    const maxGrowth = fullGrowth(f, early, 30);
    const top = bases[t] * maxGrowth;
    const start = Math.min(top, bases[t + 1] * maxGrowth * B.upgrades.promotionBonus);
    // Front-load a substantial share of the remaining tier gap into the first upgrade.
    const progress = lv <= 1 ? 0 : 0.5 + 0.5 * Math.log(levelGrowth(f, early, lv) / levelGrowth(f, early, 2)) / Math.log(levelGrowth(f, early, 30) / levelGrowth(f, early, 2));
    v = start * Math.pow(top / start, progress);
  }
  return v * boost(c, t);
}
export function cardAtk(c, t = grade(c), lv = owned(c)?.level || 1) {
  return Math.round(scaled(c, BASEATK, B.upgrades.attackGrowth, B.upgrades.earlyAttackGrowth, t, lv));
}
export function cardHP(c, t = grade(c), lv = owned(c)?.level || 1) {
  return Math.round(scaled(c, BASEHP, B.upgrades.hpGrowth, B.upgrades.earlyHpGrowth, t, lv));
}
export function cardIncome(c, t = grade(c), lv = owned(c)?.level || 1) {
  if (promotedCycle(c, t)) {
    const maxLevelMult = 1 + B.economy.incomeStep * 29;
    const start = INCOME[t + 1] * maxLevelMult;
    const end = INCOME[t] * maxLevelMult;
    return start + (end - start) * (lv - 1) / 29;
  }
  return INCOME[t]*(1+B.economy.incomeStep*(lv-1));
}
const economy=B.economy;
export function supportCard(c) {
  return {atk:cardAtk(c)*economy.support,hp:cardHP(c)*economy.support,inc:cardIncome(c)*economy.supportIncome};
}

export function synergy(ids){
 const universities=new Map();
 let name="",count=0;
 for(const id of new Set(ids)){
  const card=MAP.get(id);
  if(!card||!owned(card)||owned(card).contract)continue;
  const university=school(card)[0];
  if(!universities.has(university))universities.set(university,new Set());
  const majors=universities.get(university);
  majors.add(card[2].normalize("NFKC").replace(/\s/g,""));
  if(majors.size>count){name=university;count=majors.size}
 }
 const percent=B.synergy.find(([minimum])=>count>=minimum)?.[1]||0;
 return {name,count,percent};
}

let roster;
export function invalidateRoster(){roster=null;invalidate()}
function rosterStats(){
 if(roster?.cards===S.cards)return roster;
 const deck=equipSet(),support={atk:0,hp:0,inc:0},equipped={atk:6,hp:150,inc:1};
 let contracts=0,mystics=0,full=0,eligible=0;
 const companies=new Map();
 for(const id of Object.keys(S.cards)){
   const c=MAP.get(id),o=owned(c),t=grade(c);
   if(deck.has(id)){
     equipped.atk+=cardAtk(c);equipped.hp+=cardHP(c);equipped.inc+=cardIncome(c);
     if(o.contract)contracts+=cardAtk(c);
   }else{
     const v=supportCard(c);
     support.atk+=v.atk;support.hp+=v.hp;support.inc+=v.inc;
   }
   if(o.contract)companies.set(o.contract,c);
   if(t===0)S.milestones.medical=1;
   if(t===1||o.contract){
    mystics++;
    if(o.promotions)S.milestones.promoted=1;
    if(o.level===30){full++;if(!o.contract)eligible++}
   }
   if(o.level===30||o.promotions)S.milestones.maxLevel=1;
 }
 const team=synergy(S.equip);
 S.records.syn=Math.max(S.records.syn,team.count);
 S.milestones.syn=Math.max(S.milestones.syn,team.count);
 S.milestones.mysticFull=Math.max(S.milestones.mysticFull,full);
 S.milestones.mystic=Math.max(S.milestones.mystic,mystics);
 S.milestones.company=Math.max(...Object.values(S.companies));
 return roster={cards:S.cards,support,equipped,team,companies,contracts,eligible,mystics,ownedCount:Object.keys(S.cards).length};
}
export function stats() {
  if(statCache?.owner===S)return statCache;
  const {support:p,equipped:a,team,contracts,eligible,mystics,ownedCount}=rosterStats();
  const cp=Object.values(S.companies).reduce((sum,v)=>sum+v,0);
  const alliance=team.percent;
  const buffs=permanent(S.rebirth.totalPoints);
  const bonus = bonuses(S);
  const strength=buffs.combat*(1+alliance/100);
  const atk=Math.round(bonus.attack*strength*(a.atk+p.atk)*(1+S.lab*.16)*(1+cp*B.companies.attack));
  const hp=Math.round(bonus.health*strength*(a.hp+p.hp)*(1+S.lab*.08)*(1+cp*B.companies.hp));
  const incomeBonus=bonus.income+buffs.income+S.library*economy.library+cp*economy.company;
  const inc=(a.inc+p.inc)*incomeBonus+p.inc*S.archive*economy.archive;
  const power=Math.min(maxSafe,Math.round(atk+hp/15));
  S.records.power=Math.max(S.records.power,power);
  S.records.stage=Math.max(S.records.stage,S.maxStage);
  return (statCache = {
    owner:S,alliance,team,eligible,mystics,ownedCount,incomeBonus,contractShare:contracts/(a.atk+p.atk),
    critRating: bonus.critRating,
    critical: bonus.critical,
    multiplier: bonus.multiplier,
    attackSpeed: bonus.attackSpeed,
    armor: bonus.armor,
    damageReduction: bonus.damageReduction,
    dungeonCoinMult: bonus.dungeonCoin,
    atk: Math.min(maxSafe, atk),
    hp: Math.min(maxSafe, hp),
    inc: Math.min(maxSafe, inc),
    power,
    support: p,
    companyLevels: cp,
  });
}
export function activeProgress() {
  return S.mode === "main" ? S : S.side[S.mode];
}
export function dungeon(stage = activeProgress().stage, mode = S.mode) {
  let z = MMAP.get(mode),
    enemy = encounter(mode, stage),
    boss = enemy.boss,
    g = Math.pow(z.growth, Math.min(stage - 1, 200));
  return {
    ...enemy,
    hp: Math.min(maxSafe, Math.round(z.hp * g * (boss ? 2.25 : 1))),
    atk: Math.min(maxSafe, Math.round(z.atk * g * (boss ? 1.45 : 1))),
    coin: Math.min(
      maxSafe,
      Math.round(
        z.coin *
          economy.rewardScale *
          (1 + economy.rewardStep * Math.pow(stage - 1, economy.rewardPower)) *
          (boss ? 2.5 : 1),
      ),
    ),
    resource: z.resource,
    quantity: z.resource
      ? (z.resource === "shards"
          ? 5 * Math.min(12, 1 + Math.floor(stage / 15))
          : Math.min(8, 1 + Math.floor(stage / 30))) * (boss ? 2 : 1)
      : 0,
  };
}
export function resetHP() {
  invalidate();
  S.playerHP = stats().hp;
  S.enemyHP = dungeon().hp;
}
export function normalizeHP() {
  invalidateRoster();
  let a = stats(),
    d = dungeon();
  S.playerHP =
    S.playerHP == null || S.playerHP <= 0 ? a.hp : clamp(S.playerHP, 1, a.hp);
  S.enemyHP =
    S.enemyHP == null || S.enemyHP <= 0 ? d.hp : clamp(S.enemyHP, 1, d.hp);
}
export function addResources(reward,track=true) {
  dailyCheck();
  if(track) S.daily.earned+=reward.coins||0;
  if(track) S.daily.gathered+=(reward.shards||0)+(reward.materials||0);
  for (let k of Object.keys(RN))
    S[k] = Math.min(maxSafe, S[k] + (reward[k] || 0));
}
export const dungeonCoin = (d) => {
  const b = bonuses(S);
  return Math.min(maxSafe, Math.round(d.coin * b.income * b.dungeonCoin));
};
export function giveWin(d, n = 1, mode = S.mode) {
  dailyCheck();
  addResources({
    coins: dungeonCoin(d) * n,
    ...(d.resource ? { [d.resource]: d.quantity * n } : {}),
  });
  S.wins += n;
  S.daily.wins += n;
  if (mode !== "main") {
    S.side[mode].wins += n;
    S.sideWins += n;
    S.daily.side += n;
  }
  invalidate();
}
export const getAll = () => Object.keys(S.cards).map((id) => MAP.get(id));
export const equipSet = () => new Set([...S.equip, ...S.contractEquip]);
const cycleCostMult = (c) => promotedCycle(c) ? B.upgrades.promotedCost : 1;
const earlyCostMult = (lv) => B.upgrades.earlyCost + (1 - B.upgrades.earlyCost) * clamp((lv - 1) / (B.upgrades.earlyEnd - 1), 0, 1);
export const upgradeCost = (c, lv = owned(c)?.level || 1) =>
  Math.ceil(COST[grade(c)] * Math.pow(B.upgrades.growth, lv - 1) * cycleCostMult(c) * earlyCostMult(lv) * (1-permanent(S.rebirth.totalPoints).discount));
export function upgradeShards(c, target = (owned(c)?.level || 1) + 1) {
  if (target <= 10) return 0;
  const tierMult = (1 + (8 - grade(c)) * 0.22) * cycleCostMult(c);
  if (target <= 20) {
    return Math.ceil(B.upgrades.mid * tierMult * Math.pow(1.14, target - 11));
  }
  return Math.ceil(B.upgrades.high * tierMult * Math.pow(1.18, target - 21));
}
export function extraCopies(c){
 return Math.max(0,(owned(c)?.copies||1)-1);
}
export function promotePrice(c) {
  let t = grade(c);
  return {
    coins: Math.round(B.promotions.coins * Math.pow(B.promotions.growth, 8 - t)),
    stones: Math.round(B.promotions.stones * Math.pow(B.promotions.stoneGrowth, 8 - t)),
  };
}
export function canPromote(c) {
  let o = owned(c);
  return !!o && !o.contract && grade(c) > 1 && o.level === 30;
}
export function isEquipped(id) {
  return S.equip.includes(id) || S.contractEquip.includes(id);
}
export function facilityCost(k) {
  if (k === "slots") return Math.round(B.facilities.slots * Math.pow(B.facilities.slotGrowth, S.slots - 3));
  return Math.round(
    B.facilities[k] * Math.pow(B.facilities.growth, S[k]),
  );
}
export function companyCost(id) {
  let lv = S.companies[id];
  return {
    coins: Math.round(B.companies.base * Math.pow(B.companies.growth, lv)),
    materials: B.companies.materials+lv*B.companies.step,
  };
}
export function companyCard(id) {
  return rosterStats().companies.get(id);
}
export function eligibleContracts() {
  return getAll().filter(
    (c) => grade(c) === 1 && !owned(c).contract && owned(c).level === 30,
  );
}
export function cslotPrice() {
  return {
    coins: Math.round(B.contracts.slot * Math.pow(B.contracts.growth, Math.max(0, S.cslots - 1))),
    seals: B.contracts.seals + S.cslots * B.contracts.step,
  };
}
export function applyOfflineProgress() {
  normalizeHP();
  let offline = null;
  const elapsed = Math.max(0, Math.min(28800, (m() - S.lastSave) / 1000));
  if (elapsed > 15) {
    let income = stats().inc * elapsed * economy.offline;
    addResources({ coins: income });
    let won = 0;
    const pg = activeProgress();
    if (
      S.running &&
      pg.maxStage > 1 &&
      S.equip.length + S.contractEquip.length
    ) {
      const a = stats();
      let d = dungeon(pg.maxStage - 1),
        hits = Math.ceil(d.hp / a.atk),
        dmgTaken = Math.max(1, Math.round(d.atk * (1 - a.damageReduction)));
      if ((hits - 1) * dmgTaken < a.hp) {
        won = Math.floor(
          (elapsed * economy.offline) / (hits / a.attackSpeed + 0.5),
        );
        giveWin(d, won);
        offline = {
          elapsed,
          income,
          won,
          bonus: dungeonCoin(d) * won,
          resource: d.resource,
          quantity: d.quantity * won,
        };
      }
    }
    offline = offline || { elapsed, income, won: 0, bonus: 0 };
    resetHP();
  }
  return offline;
}
