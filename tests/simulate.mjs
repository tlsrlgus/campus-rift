import "./setup.mjs";
import {S,replaceSave,makeNew} from "../src/save.js";
import {POOLS,MAP,school} from "../src/data.js";
import {BALANCE as B,COMPANIES} from "../src/config.js";
import {drawCost,recruit,schools} from "../src/summons.js";
import {permanent} from "../src/progress.js";
import {QC_BOSSES,startExpedition,autoDraft,commitDraft,advanceExpedition,nextStage} from "../src/qc.js";
import {bonuses,changeHero,statCost} from "../src/hero.js";
import {expectedTurns} from "../src/job-combat.js";
import {giveWin,stats,dungeon,cardAtk,upgradeCost,upgradeShards,companyCost,facilityCost,cslotPrice,normalizeHP,grade,synergy} from "../src/rules.js";
// Farm the last survivable floor. Active for the first hour and 15 minutes per hour thereafter.
// Passive approximation uses the same time and payout factors as offline play. No mission rewards.
const cache={};
function run(){
 replaceSave(makeNew());
 let t=0;
 const marks=[];
 const mark=()=>marks.push(+(t/3600).toFixed(1));
 function farm(mode){
 const dt=300;
 const a=stats();
 let d,hits,stage=1;
 for(;stage<200;stage++){
 const next=cache[stage+mode]??=dungeon(stage,mode),n=expectedTurns(a,next.hp);
 const dmgTaken=Math.max(1,Math.round(next.atk*(1-a.damageReduction)));
 if((n-1)*dmgTaken>=a.hp)break;
 d=next;hits=n;
 }
 if(!d)throw Error(mode);
 const active=t<3600||t%3600<900;
 const seconds=dt*(active?1:B.economy.offline),wins=Math.floor(seconds/(hits/a.attackSpeed+(active?0:0.5)));
 S.coins+=a.inc*seconds;
 giveWin(d,wins,mode);t+=dt;
 for(const k of ["might","vigor","focus","haste","guard","greed"]){
  if(statCost(k,S.hero.ranks[k])<=S.coins*0.2){changeHero(S,"talent",k);normalizeHP();}
 }
 if(t>3600*24*120)throw Error("stalled");
 }
 function pay(cost,mode="main"){
 for(const [k,v] of Object.entries(cost)){
 while(S[k]<v)farm(k==="materials"?"industry":k==="seals"?"contract":mode);
 S[k]-=v;
 }
 }
 function draw(type="normal"){
 const c=drawCost(type,10,S.draws);
 while(S.coins<c)farm("main");
 recruit(S,type,10);S.equip=Object.keys(S.cards).sort((a,b)=>cardAtk(MAP.get(b))-cardAtk(MAP.get(a))).slice(0,S.slots);normalizeHP();
 }
 for(let i=0;i<10;i++)draw();
 for(;S.slots<8;S.slots++){pay({coins:facilityCost("slots")});normalizeHP()}
 mark();
 for(let i=0;i<8;i++){
 let c;
 while(!(c=POOLS[1].find(c=>S.cards[c[0]]&&grade(c)===1)))draw("premium");
 const o=S.cards[c[0]];
 if(!S.equip.includes(c[0])){S.equip[S.equip.length-1]=c[0];normalizeHP();}
 while(o.level<30){
  pay({coins:upgradeCost(c),shards:upgradeShards(c)});o.level++;normalizeHP();
 }
 if(i===0)mark();
 const id=COMPANIES[i].id;
 while(S.companies[id]<20){pay(companyCost(id),"industry");S.companies[id]++;normalizeHP()}
 pay(B.contracts.price,"contract");
 if(i)pay(cslotPrice(),"contract");
 S.cslots++;o.contract=id;S.contractEquip.push(c[0]);S.equip=S.equip.filter(k=>k!==c[0]);normalizeHP();
 if(i===0||i===7)mark();
 }
 return marks;
}
const runs=Array.from({length:9},run);
console.log("hours (min/median/max): slots, mystic, contract, eight",runs[0].map((_,i)=>runs.map(row=>row[i]).sort((a,b)=>a-b).filter((_,j)=>j%4===0)));
const team=Array.from(schools.values()).find(cs=>new Set(cs.filter(c=>c[3]===8).map(c=>c[2])).size>=8);
const qcHelpers={MAP,school,owned:c=>S.cards[c[0]],cardAtk,grade,synergy,permanent,bonuses,companiesCfg:B.companies,logo:()=>""};
for(const [contracts,lab,rank,points,rosterSize] of [[1,10,12,0,40],[4,15,18,0,120],[8,20,24,0,220],[8,24,30,600,320],[8,25,36,2400,450]]){
 replaceSave(makeNew());
 Object.assign(S,{lab,cards:{},equip:[],slots:8,cslots:contracts,contracts,maxStage:90});
 S.hero.ranks={might:rank,vigor:rank,focus:Math.round(rank*0.75),haste:Math.round(rank*0.4),guard:Math.round(rank*0.5),greed:0};S.hero.job="blade";S.rebirth.totalPoints=points;
 for(let i=0;i<contracts;i++){
  let id=POOLS[1][i][0],company=COMPANIES[i].id;S.cards[id]={level:30,copies:1,promotions:0,contract:company};S.companies[company]=20;S.contractEquip.push(id);
 }
 // Deep roster of leveled cards (as collected through draws/upgrades over a run)
 let added=0;
 for(const tier of [1,2,3,4]){
  for(const c of POOLS[tier]){
   if(S.cards[c[0]])continue;
   S.cards[c[0]]={level:tier<=2?30:22,copies:1,promotions:0,contract:null};
   if(S.equip.length<8)S.equip.push(c[0]);
   if(++added>=rosterSize)break;
  }
  if(added>=rosterSize)break;
 }
 const a=stats();
 const exp=startExpedition(S,a,qcHelpers);
 while(exp&&exp.phase==="draft"){
  const rank=QC_BOSSES[exp.bossIndex].rank;
  autoDraft(S,exp,rank<=3?"max":"minimal",qcHelpers);
  if(!commitDraft(S,exp,qcHelpers,0))break;
  advanceExpedition(exp,60000,60);
  if(exp.phase==="stageClear")nextStage(S,exp,qcHelpers);
 }
 const reached=exp.cleared.length?QC_BOSSES[exp.cleared.length-1].rank:"-";
 console.log(`QC Gauntlet [contracts=${contracts}, lab=${lab}, pts=${points}, roster=${rosterSize}] -> cleared=${exp.cleared.length}/100, bestRank=#${reached}, hpLeft=${(100*exp.hp/exp.maxHp).toFixed(1)}%, banned=${exp.bannedIds.size}`);
}
