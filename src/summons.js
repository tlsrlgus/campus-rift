import {BALANCE as B,TIERS,COLORS} from "./config.js";
import {DB,school,POOLS,MAP as DBIndex} from "./data.js";
import {esc,fmt} from "./utils.js";

export const schools=new Map(), fields=new Map();
export const fieldOf=c=>c[4] || (/공학|과학|수학/.test(c[2])?"이과":"기타");
function index(map,key,c){
 if(!map.has(key))map.set(key,[]);
 map.get(key).push(c);
}
for(const c of DB.cards){
 index(schools,school(c)[0],c);
 index(fields,fieldOf(c),c);
}

// University pickups include ONLY universities that have at least one Medical (tier 0) department.
export const UNIVERSITY_PICKUPS=[...schools.entries()]
 .filter(([,cards])=>cards.some(c=>c[3]===0))
 .sort((a,b)=>a[0].localeCompare(b[0],"ko"))
 .map(([title,cards])=>({title,cards,kind:"single"}));

const medical="메디컬 특별";
const fieldDefs=[
 ["컴퓨터공학",c=>/컴퓨터|소프트웨어|정보통신|전산|사이버|데이터사이언스|정보보안|SW/i.test(c[2])],
 ["인공지능",c=>/(?:^|[^A-Za-z])AI(?![A-Za-z])|인공지능|빅데이터|지능형|로봇/i.test(c[2])],
 ["반도체",c=>/반도체|전자공학|전기전자|신소재|나노/i.test(c[2])],
 ["공학계열",c=>c[4]==="이과"&&/공학|건축|기계|전기|전자|화공|토목|항공|조선|시스템|소프트웨어|컴퓨터|에너지|소재|로봇|자동차|인공지능|반도체/i.test(c[2])],
 ["자연과학계열",c=>c[4]==="이과"&&/수학|수리|물리|화학|생명|생물|지구|천문|통계|자연|환경|해양|식품|영양|간호|보건/i.test(c[2])],
 ["인문계열",c=>c[4]==="문과"&&!/교육/.test(c[2])&&/국어|국문|영어|영문|중어|중문|일어|일문|불어|독어|노어|스페인|철학|사학|역사|고고|문헌|인문|언어|문학|종교|신학|기독|불교/i.test(c[2])],
 ["사회과학계열",c=>c[4]==="문과"&&/정치|외교|행정|법학|법과|사회|심리|미디어|언론|신문|방송|광고|홍보|복지|아동|청소년|경찰|소방|군사|국제|지리|도시|부동산/i.test(c[2])],
 ["경영·경제계열",c=>c[4]==="문과"&&/경영|경제|무역|회계|세무|금융|재무|통상|물류|호텔|관광|마케팅|비즈니스|글로벌비즈|상경/i.test(c[2])],
 ["교육계열",c=>/교육|사범|유아|초등|특수교육/i.test(c[2])],
 ["예체능계열",c=>c[4]==="예체능"],
 [medical,c=>c[3]===0]
];
export const FIELD_PICKUPS=fieldDefs
 .map(([title,fn])=>({title,cards:DB.cards.filter(fn),special:title===medical}))
 .filter(entry=>entry.cards.length>0);

function seededRng(seed){
 let s=seed>>>0;
 return ()=>{
  s=(s+0x6d2b79f5)>>>0;
  let t=Math.imul(s^(s>>>15),1|s);
  t=(t+Math.imul(t^(t>>>7),61|t))^t;
  return ((t^(t>>>14))>>>0)/4294967296;
 };
}
function shuffleOnce(catalog,salt){
 const perm=catalog.slice();
 const rng=seededRng(salt);
 for(let i=perm.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1));
  [perm[i],perm[j]]=[perm[j],perm[i]];
 }
 return perm;
}
const universityOrder=shuffleOnce(UNIVERSITY_PICKUPS,0x51a7c3d1);
const fieldOrder=shuffleOnce(FIELD_PICKUPS,0x9e3779b9);
function pickFromCycle(order,day){
 const n=order.length;
 return order[((day%n)+n)%n];
}

const dayMs=86400000;
const kstOffset=9*3600000;
let cached;
export function rotation(now=Date.now()){
 const day=Math.floor((now+kstOffset)/dayMs);
 if(cached?.day===day)return cached;
 const uEntry=pickFromCycle(universityOrder,day);
 const fEntry=pickFromCycle(fieldOrder,day);
 function pickup(entry){
  const byTier=POOLS.map(()=>[]);
  const idSet=new Set();
  for(const card of entry.cards){byTier[card[3]].push(card);idSet.add(card[0]);}
  return {title:entry.title,byTier,idSet,sampleCard:entry.cards[0],totalCards:entry.cards.length,special:!!entry.special};
 }
 const until=(day+1)*dayMs-kstOffset;
 const nextDate=new Date(until+kstOffset).toISOString().slice(0,10);
 cached={day,until,nextRefresh:nextDate+" 00:00 KST",
  university:pickup(uEntry),
  field:pickup(fEntry)};
 return cached;
}
export function banner(type,now=Date.now()){
 const cycle=rotation(now), config=B.summons[type], target=cycle[type];
 const odds=target?.special?B.medical:config.odds;
 return {...config,type,odds,target,until:cycle.until,nextRefresh:cycle.nextRefresh};
}
export function drawTier(totalDraws=0){
 const draws=Math.max(0,Math.floor(totalDraws||0));
 const tier=B.drawScaling.find(row=>draws<row.until)||B.drawScaling.at(-1);
 return {...tier,remaining:tier.until===Infinity?null:tier.until-draws};
}
export const drawCost=(type,n,totalDraws=0)=>Math.round(B.drawPrices[n]*B.summons[type].cost*drawTier(totalDraws).mult);
export function targetRate(pool,group){
 if(!pool.length||!group.length)return 0;
 return group.length*B.weight/(pool.length+group.length*(B.weight-1));
}
export function sample(b,limit=8,random=Math.random,focusIds=null){
 const total=b.odds.slice(0,limit+1).reduce((sum,v)=>sum+v,0);
 let roll=random()*total,t=0;
 while(t<limit && roll>=b.odds[t])roll-=b.odds[t++];
 const pool=POOLS[t], matching=b.target?.byTier[t]||[];
 const focused=focusIds&&focusIds.size?pool.filter(c=>focusIds.has(c[0])):[];
 const pickupExtra=matching.length*(B.weight-1);
 const focusExtra=focused.length*(B.equipFocusWeight||0);
 // One normal entry per card, plus pickup weight bonus and equipped-card duplicate focus inside the already-rolled tier.
 const ticket=Math.floor(random()*(pool.length+pickupExtra+focusExtra));
 if(ticket<pool.length)return pool[ticket];
 if(ticket<pool.length+pickupExtra)return matching[(ticket-pool.length)%matching.length];
 return focused[(ticket-pool.length-pickupExtra)%focused.length];
}
export function recruit(state,type,count,now=Date.now(),random=Math.random){
 const cost=drawCost(type,count,state.draws);
 if(![1,10,50].includes(count)||state.coins<cost)return [];
 const b=banner(type,now);
 const focusIds=new Set(state.equip||[]);
 const results=[];
 state.coins-=cost;
 let rare=false;
 for(let i=0;i<count;i++){
  if(i%10===0)rare=false;
  const limit=state.summons[type]>=B.pity-1?2:i%10===9&&!rare?5:8;
  const c=sample(b,limit,random,focusIds),t=c[3],id=c[0],existing=state.cards[id];
  const isTarget=!!b.target?.idSet?.has(id);
  const gained=existing?(isTarget?B.pickupDupeCopies:B.dupeCopies):1;
  if(existing)existing.copies+=gained;
  else state.cards[id]={level:1,copies:1,promotions:0,contract:null};
  state.discovered.add(id);
  if(state.equip.length<state.slots&&!state.equip.includes(id)&&!existing?.contract){state.equip.push(id);focusIds.add(id);}
  state.summons[type]=t<=2?0:state.summons[type]+1;
  state.draws++;
  state.daily.draws++;
  state.recent.unshift(id);
  results.push({c,t,dupe:!!existing,gained,isTarget});
  if(t<=5)rare=true;
 }
 state.recent.length=Math.min(50,state.recent.length);
 return results;
}

export function oddsHTML(b){
 let overall=0,baseOverall=0;
 const rows=b.odds.map((odds,i)=>{
  const group=b.target?b.target.byTier[i]:[];
  const rate=b.target?targetRate(POOLS[i],group):0;
  const baseRate=b.target&&POOLS[i].length?group.length/POOLS[i].length:0;
  overall+=odds*rate;
  baseOverall+=B.summons.normal.odds[i]*baseRate;
  const targetNote=b.target?(group.length?"대상 "+(rate*100).toFixed(1)+"%":"대상 없음"):fmt(POOLS[i].length)+"종";
  return `<div class="odds-item" style="--tc:${COLORS[i]}"><span class="tier">${TIERS[i]}</span><b>${odds}%</b><small>${targetNote}</small></div>`;
 }).join("");
 const summary=b.target
  ? (b.target.special
   ? `<p><b>${esc(b.target.title)}</b> · 메디컬 <b>0.1% → ${b.odds[0]}%</b> (특별 확률표)</p>`
   : `<p><b>${esc(b.target.title)}</b> (${fmt(b.target.totalCards)}학과) · 가중치 <b>×${B.weight}</b> · 1회 대상 <b>${overall.toFixed(2)}%</b> <small>(일반 ${baseOverall.toFixed(2)}%)</small></p>`)
  : "";
 return {rows,summary};
}

export function countdown(now=Date.now()){
 const seconds=Math.max(0,Math.ceil((rotation(now).until-now)/1000));
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,"0")).join(":");
}

export function collectionHTML(state){
 const known=state.discovered;
 const ratio=group=>{
  const found=group.reduce((sum,c)=>sum+Number(known.has(c[0])),0);
  return found+"/"+group.length+" · "+(100*found/group.length).toFixed(1)+"%";
 };
 const breakdown=(title,groups)=>`<details><summary>${title}별 발견율</summary><div class="breakdown">${Array.from(groups,([key,group])=>`<p>${esc(key)} <b>${ratio(group)}</b></p>`).join("")}</div></details>`;
 const names=group=>new Set(group.filter(Boolean).map(c=>school(c)[0])).size;
 const owned=Object.keys(state.cards).map(id=>DBIndex.get(id)).filter(Boolean);
 const knownCards=Array.from(known,id=>DBIndex.get(id)).filter(Boolean);
 const pct=(100*known.size/DB.cards.length).toFixed(2);
 return `<div class="col-kpis">
  <div><small>역대 발견</small><b>${fmt(known.size)} / ${fmt(DB.cards.length)} (${pct}%)</b></div>
  <div><small>현재 보유</small><b>${names(owned)}대학 · ${fmt(owned.length)}학과</b></div>
 </div>
 <details class="compact-help"><summary>등급·대학·계열별 발견율</summary>${breakdown("원본 등급",POOLS.map((group,i)=>[TIERS[i],group]))}${breakdown("대학",schools)}${breakdown("계열",fields)}</details>`;
}
