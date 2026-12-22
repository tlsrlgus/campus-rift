import { expectedAttack, counterDamage, attackSequence, landHits } from "./job-combat.js";
import {BALANCE as B,COLORS,TIERS,maxSafe} from "./config.js";
import {MAP,school} from "./data.js";
import {
 QC_BOSSES,
 QC_BOSS_MAP,
 QC_MILESTONES,
 bestRankCleared,
 canStartExpedition,
 computePickedStats,
 milestoneClear,
} from "./qc.js";
import {esc,fmt,short} from "./utils.js";

const validCount=value=>Number.isSafeInteger(value)&&value>=0?Math.min(value,maxSafe):0;
const list=value=>Array.isArray(value)?value:[];
export const tierClear=(ids,rank)=>milestoneClear(ids,rank);

export const ACHIEVEMENTS=[
 ["col100","전국 캠퍼스 입문자","역대 학과 100종 발견",s=>s.discovered.size,100],
 ["col500","대학 백과사전","역대 학과 500종 발견",s=>s.discovered.size,500],
 ["col2000","대한민국 대학 순례자","역대 학과 2,000종 발견",s=>s.discovered.size,2000],
 ["col5000","전국 대학 마스터","역대 학과 5,000종 발견",s=>s.discovered.size,5000],
 ["draws500","대규모 모집관","누적 모집 500회",s=>s.records.draws+s.draws,500],
 ["upgrades300","연구 장인","누적 강화 300회",s=>s.records.upgrades+s.upgrades,300],
 ["promo10","한계 돌파자","누적 승급 10회",s=>s.records.promotions+s.promotions,10],
 ["promo50","승급의 전설","누적 승급 50회",s=>s.records.promotions+s.promotions,50],
 ["contract1","산학 개척자","누적 계약학과 1개 설립",s=>s.records.contracts+s.contracts,1],
 ["contract8","산학 그랜드마스터","누적 계약학과 8개 설립",s=>s.records.contracts+s.contracts,8],
 ["wins1000","균열 정복자","누적 던전 승리 1,000회",s=>s.records.wins+s.wins,1000],
 ["rebirth1","첫 번째 환생","환생 1회 달성",s=>s.rebirth.count,1],
 ["rebirth5","윤회의 학자","환생 5회 달성",s=>s.rebirth.count,5],
 ["rebirth15","영원의 총장","환생 15회 달성",s=>s.rebirth.count,15],
 ["qc100","QC TOP 100 정복","#100~#51 50개 대학 전원 토벌",s=>Number(tierClear(s.raids.lifetime,100)),1],
 ["qc20","QC TOP 20 정복","#20~#11 10개 대학 전원 토벌",s=>Number(tierClear(s.raids.lifetime,20)),1],
 ["qc5","QC TOP 5 정복","#5~#2 4개 대학 전원 토벌",s=>Number(tierClear(s.raids.lifetime,5)),1],
 ["qc1","QC TOP 1 최종 토벌","100개 세계 대학 + MIT 전원 토벌",s=>Number(tierClear(s.raids.lifetime,1)),1]
];

export function syncAchievements(state){
 const set=new Set(state.records.achievements||[]);
 for(const [id,,,get,goal] of ACHIEVEMENTS){
  if(get(state)>=goal)set.add(id);
 }
 state.records.achievements=[...set];
 return state.records.achievements;
}

export function bestQcRank(state){
 let best=null;
 for(const [rank,,,title] of B.ranks){
  if(tierClear(state.raids.lifetime,rank))best={rank,title};
 }
 return best;
}

export function migrate(state,raw={}){
 const rawDiscovered=list(raw.discovered).length?list(raw.discovered):list(raw.collection?.discoveredIds);
 state.discovered=new Set([...rawDiscovered.filter(id=>MAP.has(id)),...Object.keys(state.cards)]);
 state.summons={};
 const pityAlias={normal:"normalPity",premium:"premiumPity",university:"universityPickupPity",field:"departmentPickupPity"};
 for(const type in B.summons){
  const value=raw.summons?.[type]??raw.summons?.[pityAlias[type]]??(type==="normal"?raw.pity:0);
  state.summons[type]=Math.min(B.pity-1,validCount(value));
 }
 const rb=raw.rebirth;
 state.rebirth={count:validCount(rb?.count),totalPoints:validCount(rb?.totalPoints)};
 const records=raw.records;
 state.records={};
 for(const key of ["power","stage","draws","upgrades","promotions","contracts","wins","syn"]){
  const fallback=key==="power"?records?.highestPower:key==="stage"?records?.highestStage:0;
  state.records[key]=validCount(records?.[key]??fallback);
 }
 const validAchIds=new Set(ACHIEVEMENTS.map(a=>a[0]));
 state.records.achievements=list(records?.achievements).filter(id=>validAchIds.has(id));
 const bosses=raw.raids;
 function clears(ids){
  const set=new Set(list(ids).filter(id=>QC_BOSS_MAP.has(id)));
  return QC_BOSSES.filter(b=>set.has(b.id)).map(b=>b.id);
 }
 const rawRun=list(bosses?.run).length?bosses.run:bosses?.currentRunClears;
 const rawLife=list(bosses?.lifetime).length?bosses.lifetime:bosses?.lifetimeClears;
 const rawBest=bosses?.best||bosses?.bestRecords||{};
 const run=clears(rawRun);
 const lifetime=clears([...list(rawLife),...run]);
 const best={};
 for(const boss of QC_BOSSES){
  const v=validCount(rawBest?.[boss.id]);
  if(v)best[boss.id]=v;
 }
 const claimedMilestones=list(bosses?.milestones).filter(r=>QC_MILESTONES.some(([rank])=>rank===r));
 for(const [rank] of QC_MILESTONES){
  if(tierClear(lifetime,rank)&&!claimedMilestones.includes(rank))claimedMilestones.push(rank);
 }
 state.raids={run,lifetime,best,milestones:claimedMilestones};
 state.milestones={};
 for(const key of ["syn","mystic","promoted","maxLevel","medical","company","mysticFull"])state.milestones[key]=validCount(raw.milestones?.[key]);
 syncAchievements(state);
}

export function permanent(points){
 const root=Math.sqrt(points),cfg=B.rebirth;
 return {combat:1+root*cfg.combat,income:Math.min(cfg.maxIncome,root*cfg.income),discount:Math.min(cfg.maxDiscount,root*cfg.discount)};
}
export function titles(state){
 return B.ranks.filter(([rank])=>tierClear(state.raids.lifetime,rank)).map(row=>row[3]);
}
export function estimate(state,mystics){
 const cfg=B.rebirth;
 const qc=B.ranks.reduce((sum,[rank,,score])=>sum+(tierClear(state.raids.run,rank)?score:0),0);
 const floor=Math.floor(state.maxStage/cfg.stageStep);
 const total=floor+cfg.mystic*mystics+cfg.contract*state.contracts+qc;
 return {qc,floor,total};
}
export function reborn(state,fresh,mystics){
 if(!state.contracts)return null;
 syncAchievements(state);
 const {total}=estimate(state,mystics);
 fresh.rebirth={count:state.rebirth.count+1,totalPoints:state.rebirth.totalPoints+total};
 fresh.records={...state.records,achievements:[...(state.records.achievements||[])]};
 fresh.records.stage=Math.max(fresh.records.stage,state.maxStage);
 for(const k of ["draws","upgrades","promotions","contracts","wins"])fresh.records[k]+=state[k];
 fresh.discovered=new Set([...state.discovered,...Object.keys(fresh.cards)]);
 fresh.raids={
  run:[],
  lifetime:[...state.raids.lifetime],
  best:{...state.raids.best},
  milestones:[...(state.raids.milestones||[])]
 };
 if(state.daily&&fresh.daily&&state.daily.date===fresh.daily.date){
  fresh.daily={...state.daily,claimed:[...state.daily.claimed]};
 }
 fresh.effects=state.effects;
 fresh.sound=state.sound;
 syncAchievements(fresh);
 return fresh;
}

function bonusText(points){
 const b=permanent(points);
 return `공격·체력 +${((b.combat-1)*100).toFixed(1)}% · 생산 +${(b.income*100).toFixed(1)}% · 강화 연구비 −${(b.discount*100).toFixed(1)}%`;
}
export function rebirthConfirmModal(s,mystics){
 const {totalPoints}=s.rebirth;
 const {qc,floor,total}=estimate(s,mystics);
 const nextPoints=totalPoints+total;
 return `<div class="modal-head"><div><h2>환생 최종 확인</h2><small>실행 후에는 현재 회차 진행도를 되돌릴 수 없습니다.</small></div><button class="close" data-action="close">×</button></div>
 <div class="detail-meta">
  <div><small>현재 누적 점수</small><b>${fmt(totalPoints)}점</b></div>
  <div><small>이번 획득 점수</small><b>+${fmt(total)}점</b></div>
  <div style="grid-column:1/-1"><small>현재 영구 보너스</small><b>${bonusText(totalPoints)}</b></div>
  <div style="grid-column:1/-1"><small>환생 후 영구 보너스 (${fmt(nextPoints)}점)</small><b style="color:#78e4a5">${bonusText(nextPoints)}</b></div>
  <div style="grid-column:1/-1"><small>점수 산정 내역</small><b>최고 층수 ${floor} + 미스틱 Lv.30 ${mystics*B.rebirth.mystic} + 계약학과 ${s.contracts*B.rebirth.contract} + 회차 QC ${qc}</b></div>
 </div>
 <div class="detail-note"><b>초기화 항목:</b> 연구비, 강화석·승급석·기업 소재·계약 인장, 보유 대학·강화·승급·장착 상태, 계약학과, 기업·시설·슬롯, 던전·회차 QC·성장 임무 진행도, 뽑기 천장<br><br><b>영구 유지 항목:</b> 누적 환생 횟수·점수·영구 보너스, 역대 도감 발견 기록, QC 칭호·역대 토벌 기록, 최고 전투력·층수, 장기 업적</div>
 <div class="btn-row"><button class="btn" data-action="close">취소</button><button class="btn primary" data-action="confirmRebirth">환생 실행 (+${fmt(total)}점)</button></div>`;
}
export function rebirthPanel(s,mystics,tab="rebirth"){
 syncAchievements(s);
 const {count,totalPoints}=s.rebirth;
 const {qc,floor,total}=estimate(s,mystics);
 const unlocked=new Set(s.records.achievements||[]);
 const achList=ACHIEVEMENTS.map(([id,name,desc,get,goal])=>{
  const value=get(s);
  const done=unlocked.has(id)||value>=goal;
  return `<div class="ach-item ${done?"done":""}"><span>${done?"★":"☆"} <b>${name}</b> <small>${desc}</small></span><small>${fmt(Math.min(value,goal))} / ${fmt(goal)}</small></div>`;
 }).join("");
 return `<div class="sub-tabs two">
  <button type="button" data-rebirth-tab="rebirth" class="${tab==="rebirth"?"active":""}">환생</button>
  <button type="button" data-rebirth-tab="ach" class="${tab==="ach"?"active":""}">장기 업적 (${unlocked.size}/${ACHIEVEMENTS.length})</button>
 </div>
 ${tab==="rebirth"?`<div class="panel legacy">
  <div class="section-title first"><h2 class="title-with-info">환생 · 영구 성장 <button type="button" class="info-btn" data-info="rebirth" aria-label="환생 상세 설명">i</button></h2><span class="pill">제${count+1}회차</span></div>
  <div class="qc-kpis">
   <div><small>현재 회차</small><b>제${count+1}회차</b></div>
   <div><small>누적 점수</small><b>${fmt(totalPoints)}점</b></div>
   <div><small>예상 획득</small><b style="color:#78e4a5">+${fmt(total)}점</b></div>
  </div>
  <div class="compact-kv">
   <div><small>현재 보너스</small><b>${bonusText(totalPoints)}</b></div>
   <div><small>환생 후 (${fmt(totalPoints+total)}점)</small><b style="color:#78e4a5">${bonusText(totalPoints+total)}</b></div>
   <div><small>점수 내역</small><b>층수 ${floor} · 미스틱 ${mystics*B.rebirth.mystic} · 계약 ${s.contracts*B.rebirth.contract} · QC ${qc}</b></div>
  </div>
  <details class="compact-help"><summary>초기화 · 영구 유지 항목 보기</summary>
   <p><b>초기화:</b> 연구비·재료, 보유 대학·강화·승급·장착, 계약학과, 시설·기업·슬롯, 던전·회차 QC·임무, 천장</p>
   <p><b>유지:</b> 환생 점수·영구 보너스, 역대 도감, 최고 기록, QC 칭호·역대 토벌, 장기 업적</p>
  </details>
  <button class="btn primary" data-action="rebirth" ${s.contracts?"":"disabled"}>${s.contracts?"환생 확인 및 실행":"첫 계약학과 설립 후 개방"}</button>
 </div>`:`<div class="panel legacy">
  <div class="qc-kpis">
   <div><small>최고 전투력</small><b>${short(s.records.power)}</b></div>
   <div><small>최고 층수</small><b>${s.records.stage}층</b></div>
   <div><small>역대 QC</small><b>${s.raids.lifetime.length}/100</b></div>
  </div>
  <p style="font-size:.8rem">칭호: <b>${titles(s).join(" · ")||"없음"}</b></p>
  <div class="ach-list">${achList}</div>
 </div>`}`;
}

// Legacy single-boss gate helper kept for compatibility
export function gate(s,boss){
 return canStartExpedition(s);
}

export function settleExpeditionClear(s,boss,damage){
 const {run,lifetime,best}=s.raids;
 best[boss.id]=Math.max(best[boss.id]||0,damage||0);
 if(!run.includes(boss.id))run.push(boss.id);
 if(!lifetime.includes(boss.id))lifetime.push(boss.id);
 if(!Array.isArray(s.raids.milestones))s.raids.milestones=[];
 const gained=[];
 for(const [rank,,,title] of QC_MILESTONES){
  if(tierClear(lifetime,rank)&&!s.raids.milestones.includes(rank)){
   s.raids.milestones.push(rank);
   s.shards=Math.min(maxSafe,s.shards+50);
   gained.push(`QC TOP ${rank} 최초 돌파 · ${title} (+강화석 50)`);
  }
 }
 syncAchievements(s);
 return gained;
}

export function raidList(s,bandFilter="all"){
 const bestRank=bestQcRank(s);
 const runBest=bestRankCleared(s.raids.run);
 const lifeBest=bestRankCleared(s.raids.lifetime);
 const lock=canStartExpedition(s);
 const ownedTotal=Object.keys(s.cards).length;
 const pct=s.raids.lifetime.length;
 const bandTabs=[
  ["all","전체 (100)",QC_BOSSES],
  ["100","#100~51 (50)",QC_BOSSES.filter(b=>b.rank<=100&&b.rank>=51)],
  ["50","#50~21 (30)",QC_BOSSES.filter(b=>b.rank<=50&&b.rank>=21)],
  ["20","#20~11 (10)",QC_BOSSES.filter(b=>b.rank<=20&&b.rank>=11)],
  ["10","#10~1 (10)",QC_BOSSES.filter(b=>b.rank<=10&&b.rank>=1)],
 ];
 const activeBand=bandTabs.find(([k])=>k===bandFilter)||bandTabs[0];
 const milestonesHtml=QC_MILESTONES.map(([rank,,points,title,reqIds])=>{
  const lifeDone=tierClear(s.raids.lifetime,rank);
  const runCount=reqIds.filter(id=>s.raids.run.includes(id)).length;
  const lifeCount=reqIds.filter(id=>s.raids.lifetime.includes(id)).length;
  return `<div class="qc-milestone ${lifeDone?"done":""}">
   <b>TOP ${rank} (${lifeCount}/${reqIds.length})</b>
   <span>${title}</span>
   <small>${runCount===reqIds.length?"회차 완료":lifeDone?"역대 완료":"진행 중"} · +${points}점</small>
  </div>`;
 }).join("");
 const rosterHtml=activeBand[2].map(b=>{
  const runC=s.raids.run.includes(b.id), lifeC=s.raids.lifetime.includes(b.id);
  return `<div class="qc-boss-chip ${runC?"run-clear":lifeC?"life-clear":""}">
   <span class="qc-rank">#${b.rank}</span>
   <div class="grow"><b>${esc(b.name)}</b><small>${b.country} · HP ${short(b.hp)} · ATK ${short(b.atk)} · ${b.ability}</small></div>
   <span class="qc-status">${runC?"★":lifeC?"✓":"·"}</span>
  </div>`;
 }).join("");
 return `<div class="panel legacy qc-lobby ${bestRank?"qc-frame-"+bestRank.rank:""}">
  <div class="qc-lobby-head">
   <div>
    <span class="eyebrow">피어리스 밴픽 · 100개 대학 연속 서바이벌</span>
    <h2 class="title-with-info">QC 세계 대학 레이드 (#100 → #1) <button type="button" class="info-btn" data-info="qc" aria-label="QC 레이드 상세 설명">i</button></h2>
   </div>
   <div class="qc-badge-rank">${lifeBest?"최고 #"+lifeBest:"0 / 100"}</div>
  </div>
  <div class="qc-hp-carry">
   <div class="qc-hp-label"><b>전체 100개 세계 대학 토벌 진행도</b><span>${pct} / 100 대학 (${pct}%)</span></div>
   <div class="progress"><div style="width:${pct}%;background:linear-gradient(90deg,#58d6af,#ffda76)"></div></div>
  </div>
  <div class="qc-kpis">
   <div><small>이번 회차 토벌</small><b>${s.raids.run.length} / 100</b></div>
   <div><small>회차 최고 돌파</small><b>${runBest?"#"+runBest:"-"}</b></div>
   <div><small>보유 학과 풀</small><b>${fmt(ownedTotal)}개</b></div>
  </div>
  <button class="btn primary qc-start-btn" data-action="startQc" ${lock?"disabled":""}>${lock||"QC #100부터 원정 시작 ⚔"}</button>
 </div>
 <div class="ux-folds">
  <details class="ux-fold">
   <summary><span>6대 구간 정복 보상</span><small>총 100개 대학</small></summary>
   <div class="ux-fold-body"><div class="qc-milestone-grid">${milestonesHtml}</div></div>
  </details>
  <details class="ux-fold" ${bandFilter!=="all"?"open":""}>
   <summary><span>출전 세계 대학 100선</span><small>#100 리즈대 → #1 MIT</small></summary>
   <div class="ux-fold-body">
    <div class="qc-band-tabs">${bandTabs.map(([k,label])=>`<button type="button" data-qc-band="${k}" class="${k===activeBand[0]?"active":""}">${label}</button>`).join("")}</div>
    <div class="qc-roster-grid qc-roster-scroll">${rosterHtml}</div>
   </div>
  </details>
 </div>`;
}

export function raidDraftPanel(s,exp,helpers,search=""){
 const boss=QC_BOSSES[exp.bossIndex];
 const d=exp.draft;
 const {MAP,cardAtk,grade,logo}=helpers;
 const hpPct=Math.max(0,Math.min(100,(100*exp.hp/exp.maxHp))).toFixed(1);
 const allAvailable=Object.keys(s.cards).filter(id=>!exp.bannedIds.has(id)&&MAP.has(id));
 const pickable=allAvailable.filter(id=>id!==d.bossBanId&&id!==d.tacticalBanId);
 const rStats=computePickedStats(s,d.pickedIds,helpers);
 const effAtk=rStats.atk
  ? Math.max(1,Math.round(
     (() => {
       const sup=d.tacticalBanId ? .5 : 1;
       const raw=rStats.atk*rStats.attackSpeed;
       const base=boss.abilityType==="dr"?raw*(1-.25*sup)
         :boss.abilityType==="weaken"?raw*(1-.3*sup)
         :boss.abilityType==="antiContract"?raw*(1-.6*sup*rStats.contractShare)
         :boss.abilityType==="flat"?Math.max(1,raw-Math.round(boss.flatCut*sup)):raw;
       return expectedAttack(rStats,boss.hp*.5,base)+counterDamage(rStats,base/rStats.attackSpeed);
     })()
    ))
  : 0;
 const estSec=effAtk?Math.ceil(boss.hp/effAtk):999;
 const estLoss=estSec<=B.raidTime?Math.round(boss.atk*Math.max(0,estSec-1)):boss.atk*B.raidTime;
 const estLossPct=Math.min(100,(100*estLoss/exp.maxHp)).toFixed(1);

 const threatHtml=d.threatPair.length===2
  ? `<div class="qc-step-box">
     <div class="qc-step-head"><b>STEP 1 · 보스 견제 밴</b><small>${d.bossBanId?"밴 확정 완료 · 다른 1장 보호됨":"2장 중 밴할 1장을 선택하세요 (나머지 1장 보호)"}</small></div>
     <div class="qc-threat-grid">${d.threatPair.map(id=>{
      const c=MAP.get(id), o=s.cards[id], t=grade(c);
      const isBanned=d.bossBanId===id;
      const isSaved=d.bossBanId&&d.bossBanId!==id;
      return `<button type="button" class="qc-threat-card ${isBanned?"banned":isSaved?"saved":""}" data-action="qcBossBan" data-id="${id}">
       ${logo(c)}
       <div class="grow">
        <span class="tier" style="--tc:${COLORS[t]}">${TIERS[t]} Lv.${o.level}</span>
        <b>${esc(school(c)[0])}</b>
        <small>${esc(c[2])} · ⚔ ${short(cardAtk(c))}</small>
       </div>
       <span class="qc-threat-state">${isBanned?"밴 확정":isSaved?"보호됨":"밴 선택"}</span>
      </button>`;
     }).join("")}</div>
    </div>`
  : `<div class="qc-step-box"><small>남은 카드가 1장뿐이어서 보스 견제 밴이 면제됩니다.</small></div>`;

 const q=search.trim().toLowerCase();
 const sortedPool=pickable
  .filter(id=>{
   if(!q)return true;
   const c=MAP.get(id);
   return (school(c)[0]+" "+c[2]+" "+TIERS[grade(c)]).toLowerCase().includes(q);
  })
  .sort((a,b)=>{
   const pa=d.pickedIds.includes(a)?1:0, pb=d.pickedIds.includes(b)?1:0;
   if(pa!==pb)return pb-pa;
   return cardAtk(MAP.get(b))-cardAtk(MAP.get(a));
  });
 const shownPool=sortedPool.slice(0,40);

 const tactCard=d.tacticalBanId?MAP.get(d.tacticalBanId):null;
 const ready=!(d.threatPair.length===2&&!d.bossBanId)&&d.pickedIds.length>0;

 const bannedPreview=[...exp.bannedIds].slice(-12).reverse().map(id=>{
  const c=MAP.get(id);
  return c?`<span class="qc-ban-pill">${esc(school(c)[0].replace("대학교","대"))} ${esc(c[2])}</span>`:"";
 }).join("");

 return `<div class="qc-draft-wrap">
  <div class="panel legacy qc-boss-header">
   <div class="qc-boss-top">
    <div><span class="pill">QC #${boss.rank} / 100 · ${boss.country}</span><h2 class="title-with-info">${esc(boss.name)} <button type="button" class="info-btn" data-info="qc" aria-label="QC 밴픽 규칙 설명">i</button></h2></div>
    <button type="button" class="btn sm danger" data-action="qcAbandon">원정 종료</button>
   </div>
   <div class="qc-boss-stats">
    <span>토벌 <b>${exp.cleared.length}/100</b> · 남은 대학 <b>${100-exp.cleared.length}개</b></span>
    <span>보스 HP <b>${short(boss.hp)}</b></span>
    <span>보스 ATK <b>${short(boss.atk)}</b></span>
    <span>${d.tacticalBanId?"🛡 능력 50% 억제됨":"⚠ "+boss.ability}</span>
   </div>
   <div class="qc-hp-carry">
    <div class="qc-hp-label"><b>원정대 잔여 체력 (연속 유지)</b><span>${short(exp.hp)} / ${short(exp.maxHp)} (${hpPct}%)</span></div>
    <div class="progress"><div style="width:${hpPct}%;background:${Number(hpPct)<25?"#ff5c6c":"#58d6af"}"></div></div>
   </div>
   <div class="qc-ban-meta">
    <span>누적 밴 <b>${exp.bannedIds.size}장</b> (보스밴 ${exp.bossBanLog.length} · 전술밴 ${exp.playerBanLog.length} · 사용 ${exp.usedLog.length})</span>
    <span>잔여 풀 <b>${allAvailable.length}장</b></span>
   </div>
   ${exp.bannedIds.size?`<details class="qc-ban-details"><summary>누적 영구 밴 목록 보기 (${exp.bannedIds.size}장)</summary><div class="qc-ban-pills">${bannedPreview}${exp.bannedIds.size>12?`<span class="qc-ban-pill">외 ${exp.bannedIds.size-12}장</span>`:""}</div></details>`:""}
  </div>

  ${threatHtml}

  <div class="qc-step-box">
   <div class="qc-step-head">
    <b>STEP 2 · 출전 학과 픽 (일반 ${rStats.normalCount}/${s.slots} · 계약 ${rStats.contractCount}/${s.cslots})</b>
    <small>사용한 학과도 다음 판부터 영구 밴됩니다</small>
   </div>
   <div class="qc-quick-row">
    <button type="button" class="btn sm primary" data-action="qcAutoMinimal">최소 전력 추천</button>
    <button type="button" class="btn sm" data-action="qcAutoSynergy">시너지 추천</button>
    <button type="button" class="btn sm gold" data-action="qcAutoMax">최강 올인</button>
    <button type="button" class="btn sm ghost" data-action="qcAutoClear">초기화</button>
   </div>
   <div class="qc-preview-strip">
    <div><small>픽 공격력</small><b>⚔ ${short(rStats.atk)}</b></div>
    <div><small>픽 시너지</small><b>${rStats.alliance?esc(rStats.team.name.replace("대학교","대"))+" +"+rStats.alliance+"%":"없음"}</b></div>
    <div><small>예상 처치</small><b style="color:${estSec<=15?"#78e4a5":estSec<=60?"#ffda76":"#ff7b89"}">${rStats.atk?(estSec<=60?estSec+"초":"시간초과"):"-"}</b></div>
    <div><small>예상 피해</small><b>${rStats.atk?"-"+estLossPct+"%":"-"}</b></div>
   </div>
   ${tactCard?`<div class="qc-tact-bar"><span>🛡 전술 억제 밴: <b>${esc(school(tactCard)[0])} ${esc(tactCard[2])}</b> (보스 능력 50% 약화)</span><button type="button" class="btn sm ghost" data-action="qcTactBan" data-id="${d.tacticalBanId}">해제</button></div>`:""}
   <input id="qcSearch" class="qc-search" placeholder="보유 미밴 학과 검색 (대학명, 학과명, 등급)…" value="${esc(search)}" autocomplete="off" />
   <div class="qc-pick-grid">${shownPool.map(id=>{
    const c=MAP.get(id), o=s.cards[id], t=grade(c), picked=d.pickedIds.includes(id);
    return `<div class="qc-pick-item ${picked?"picked":""} ${t===9?"is-contract":""}" style="--tc:${COLORS[t]}">
     <button type="button" class="qc-pick-main" data-action="qcTogglePick" data-id="${id}">
      ${logo(c)}
      <div class="grow">
       <span class="tier">${TIERS[t]} Lv.${o.level}</span>
       <b>${esc(school(c)[0])}</b>
       <small>${esc(c[2])} · ⚔ ${short(cardAtk(c))}</small>
      </div>
      <span class="qc-pick-check">${picked?"출전 ✓":"선택"}</span>
     </button>
     ${!picked?`<button type="button" class="qc-tact-btn" data-action="qcTactBan" data-id="${id}" title="이 카드를 희생해 보스 고유 능력을 50% 약화">억제밴</button>`:""}
    </div>`;
   }).join("")||'<div class="empty-state">조건에 맞는 미밴 학과가 없습니다.</div>'}</div>
   ${sortedPool.length>40?`<small class="footnote">공격력 상위 40개 표시 중 (총 ${sortedPool.length}장 가능 · 검색으로 원하는 학과 찾기)</small>`:""}
  </div>

  <div class="qc-commit-bar">
   <button type="button" class="btn primary qc-fight-btn" data-action="qcStartFight" ${ready?"":"disabled"}>${ready?`밴픽 확정 · QC #${boss.rank} 전투 개시 ⚔ (${d.pickedIds.length}장 출전)`:"STEP 1 밴 & STEP 2 최소 1장 픽 필요"}</button>
  </div>
 </div>`;
}

export function raidCombatPanel(exp,helpers){
 const f=exp.fight;
 const b=f?f.boss:QC_BOSSES[exp.bossIndex];
 const {MAP,logo}=helpers;
 const hpPct=Math.max(0,Math.min(100,(100*exp.hp/exp.maxHp))).toFixed(1);
 const bossPct=f?Math.max(0,Math.min(100,(100*f.remaining/b.hp))).toFixed(1):"0.0";
 const squadLogos=f?f.pickedIds.map(id=>MAP.get(id)).filter(Boolean).map(c=>logo(c)).join(""):"";

 if(exp.phase==="victory"){
  return `<div class="panel legacy raid-fight qc-victory">
   <span class="pill">QC TOP 1 최종 정복!</span>
   <h2>🏆 100개 세계 대학 완전 제패!</h2>
   <p><b>QC #100 리즈대학교</b>부터 <b>QC #1 MIT</b>까지 단 한 번의 회복 없이 모든 대학을 피어리스 밴픽으로 격파했습니다!</p>
   <div class="qc-kpis">
    <div><small>최종 잔여 체력</small><b>${hpPct}%</b></div>
    <div><small>토벌 대학</small><b>100 / 100</b></div>
    <div><small>누적 밴 학과</small><b>${exp.bannedIds.size}장</b></div>
   </div>
   <button class="btn primary" data-action="raidList">원정 로비로 돌아가기</button>
  </div>`;
 }

 if(exp.phase==="defeat"){
  const reached=exp.cleared.length?QC_BOSS_MAP.get(exp.cleared[exp.cleared.length-1]).rank:0;
  return `<div class="panel legacy raid-fight">
   <span class="pill">QC 원정 종료</span>
   <h2>${reached?`QC #${reached}까지 돌파!`:"QC #100 도전 실패"}</h2>
   <p>${esc(exp.endReason||"원정이 종료되었습니다.")}</p>
   <div class="qc-kpis">
    <div><small>이번 원정 토벌</small><b>${exp.cleared.length}개 대학</b></div>
    <div><small>최고 돌파</small><b>${reached?"#"+reached:"-"}</b></div>
    <div><small>누적 밴</small><b>${exp.bannedIds.size}장</b></div>
   </div>
   ${f?`<p>마지막 보스 ${esc(b.name)} 남은 체력 ${fmt(f.remaining)} (${bossPct}%) · 누적 피해 ${fmt(f.damage)}</p>`:""}
   <div class="btn-row"><button class="btn primary" data-action="startQc">QC #100부터 재도전</button><button class="btn" data-action="raidList">로비로</button></div>
  </div>`;
 }

 const nextBoss=exp.bossIndex+1<QC_BOSSES.length?QC_BOSSES[exp.bossIndex+1]:null;
 const roundBanned=(f.bossBanId?1:0)+(f.tacticalBanId?1:0)+f.pickedIds.length;
 return `<div class="panel legacy raid-fight">
  <div class="qc-combat-top">
   <span class="pill">QC #${b.rank} / 100 · 토벌 ${exp.cleared.length}/100 · 남음 ${100-exp.cleared.length}</span>
   <span class="clock-pill">남은 시간 ${B.raidTime-f.elapsed}초</span>
   ${exp.phase==="combat"?`<button type="button" class="btn sm" data-action="qcToggleSpeed">${exp.speed===2?"2× 배속":"1× 배속"}</button>`:""}
  </div>
  <h2>${esc(b.name)}</h2>
  <p><b>고유 능력:</b> ${b.ability}${f.suppressed?" <span class='badge-ready'>50% 억제됨</span>":""}</p>
  <div class="qc-squad-logos">${squadLogos}</div>
  <p>보스 체력 <b>${short(f.remaining)} / ${short(b.hp)}</b> (${bossPct}%)</p>
  <progress max="${b.hp}" value="${f.remaining}"></progress>
  <p>원정대 체력 (유지) <b>${short(exp.hp)} / ${short(exp.maxHp)}</b> (${hpPct}%)</p>
  <progress max="${exp.maxHp}" value="${exp.hp}"></progress>
  <p>출전 공격력 ⚔ ${short(f.stats.atk)}${f.stats.alliance?" · 시너지 +"+f.stats.alliance+"%":""} · 누적 피해 ${short(f.damage)}</p>
  <div class="qc-job-hits ${f.stats.job||""}" aria-live="off">${(f.lastHits||[]).map((h,i)=>`<span class="qc-hit ${h.kind}" style="--hit-index:${i}">${({crit:"치명타",normal:"타격",follow:"연격",magic:"별빛 폭발",counter:"성역 반격"})[h.kind]} · ${short(h.damage)}</span>`).join("")}</div>
  <h3>${f.result||"전투 진행 중…"}</h3>
  ${exp.phase==="stageClear"
   ? `<p class="footnote">이번 판 밴+사용 학과 <b>${roundBanned}장</b>이 누적 밴 목록에 추가되었습니다. (총 ${exp.bannedIds.size}장 밴 · 잔여 체력 ${hpPct}% 유지)</p>
      <div class="btn-row"><button class="btn" data-action="qcAbandon">여기서 원정 종료</button><button class="btn primary" data-action="qcNextStage">다음 상대 QC #${nextBoss.rank} ${esc(nextBoss.name)} 밴픽 →</button></div>`
   : `<button class="btn" data-action="retreat">원정 포기</button>`}
 </div>`;
}

// Legacy single-boss helpers preserved for unit test compatibility
export function startRaid(s,id,stats,now){
 const boss=QC_BOSS_MAP.get(id);
 if(!boss||canStartExpedition(s))return null;
 return {boss,stats:{...stats},start:now,elapsed:0,remaining:boss.hp,hp:stats.hp,damage:0,previous:s.raids.best[id]||0,result:""};
}
export function advanceRaid(f,now,random=Math.random){
 const b=f.boss, a=f.stats;
 const seconds=Math.min(B.raidTime,Math.floor((now-f.start)/1000));
 while(f.elapsed<seconds&&!f.result){
  f.elapsed++;
  let hit=a.atk, received=b.atk;
  switch(b.abilityType){
   case "heavy": if(f.elapsed%5===0)received*=2;break;
   case "dr": hit*=.75;break;
   case "ramp": received*=1+.03*f.elapsed;break;
   case "flat": hit=Math.max(1,hit-b.flatCut);break;
   case "weaken": hit*=.7;break;
   case "antiContract": hit*=1-.6*a.contractShare;break;
   case "regen": if(f.elapsed>1)f.remaining=Math.min(b.hp,f.remaining+Math.round(.008*b.hp));break;
   case "enrage": if(f.remaining<=b.hp/2)received*=2;break;
  }
  const attack=landHits(attackSequence(a,f.remaining,hit,random),f.remaining);
  f.remaining=attack.remaining; f.damage+=attack.damage;
  if(f.remaining && received>0){
    f.hp=Math.max(0,f.hp-Math.round(received));
    if(f.hp>0 && a.job==="ward"){
      const c=landHits([{damage:counterDamage(a,hit),kind:"counter"}],f.remaining);
      f.remaining=c.remaining; f.damage+=c.damage;
    }
  }
  if(!f.remaining)f.result="토벌 성공";
  else{
    if(!f.hp)f.result="패배";
    else if(f.elapsed===B.raidTime)f.result="시간 초과";
  }
 }
}
export function settleRaid(s,f){
 if(!f.result||f.settled)return;
 f.settled=true;
 const {id}=f.boss;
 s.raids.best[id]=Math.max(s.raids.best[id]||0,f.damage);
 if(f.remaining){syncAchievements(s);return;}
 const gained=settleExpeditionClear(s,f.boss,f.damage);
 if(gained.length)f.result+=" · "+gained[0];
}

