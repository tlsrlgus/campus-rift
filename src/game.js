import {
  playCardPop,
  playCombat,
  playCsatClimax,
  playCsatFlip,
  playCsatTension,
  playDrawStart,
  playPromote,
  playTap,
  playUpgrade,
  setSoundEnabled,
  unlockAudio,
} from "./sound.js";
import {banner,rotation,drawCost,drawTier,recruit,oddsHTML,countdown,collectionHTML,fields,fieldOf} from "./summons.js";
import {titles,estimate,reborn,rebirthPanel,rebirthConfirmModal,bestQcRank,syncAchievements,raidList,raidDraftPanel,raidCombatPanel,settleExpeditionClear,permanent,tierClear} from "./progress.js";
import {
  advanceExpedition,
  autoDraft,
  chooseBossBan,
  commitDraft,
  nextStage,
  startExpedition,
  togglePick,
  toggleTacticalBan,
} from "./qc.js";
import {
  bonuses,
  changeHero,
  heroPanel,
  jobs,
  relics,
  relicRank,
} from "./hero.js";
import {
  incomingDamage,
  resetEncounter,
  showHit,
  skillAttack,
  syncSkills,
} from "./combat.js";
import { setScene, scenePreview } from "./scenes.js";
import {
  CMAP,
  COLORS,
  COMPANIES,
  CONTRACT_PRICE,
  MMAP,
  MODES,
  BALANCE as B,
  RI,
  RN,
  TIERS,
  maxSafe,
} from "./config.js";
import { DB, LOGO, LOGO_COUNT, MAP, POOLS, getLogo, school } from "./data.js";
import {
  activeProgress,
  addResources,
  applyOfflineProgress,
  canPromote,
  cardAtk,
  cardHP,
  cardIncome,
  companyCard,
  companyCost,
  cslotPrice,
  extraCopies,
  upgradeShards,
  invalidateRoster,
  dungeon,
  dungeonCoin,
  eligibleContracts,
  equipSet,
  facilityCost,
  getAll,
  giveWin,
  grade,
  isEquipped,
  normalizeHP,
  owned,
  promotePrice,
  resetHP,
  stats,
  supportCard,
  synergy,
  upgradeCost,
} from "./rules.js";
import {
  S,
  dailyCheck,
  makeNew,
  replaceSave,
  validate,
  snapshot,writeSave,
} from "./save.js";
import { clamp, esc, fmt, m, short } from "./utils.js";

const $ = (id) => document.getElementById(id);
const tier = (card) => TIERS[grade(card)];
const rank = (tier) => (tier === 9 ? -0.1 : tier);
let expedition=null,qcSearch="",qcBand="all",channel="normal",cycleDay,clockSecond;
const draws={drawOne:1,drawTen:10,drawFifty:50};
const pageInfo = {
 raid:["QC 레이드","100개 세계 대학 · 피어리스 밴픽 연속 원정"],rebirth:["환생 · 업적","다음 회차와 영구 보너스"],
  hero: ["학생 육성", "대표 학생의 전투 직업과 특성을 선택하세요."],
  battle: ["전투", "일반 던전과 특수 던전을 공략하세요."],
  recruit: ["대학 뽑기", "실제 대학·학과 모집"],
  collection: ["학과 도감", "기본 티어와 성장 티어를 확인하세요."],
  campus: ["대학 강화", "강화 · 승급 · 연구 지원 · 장착"],
  industry: ["산학협력", "기업 육성 및 계약학과 전환"],
  missions: ["임무", "성장 목표와 매일 갱신되는 과제"],
  settings: ["설정", "저장 데이터와 게임 정보"],
};
let currentPage = "battle";
let heroTab = "stats";
let statStep = 1;
let campusTab = "deck";
let industryTab = "companies";
let rebirthTab = "rebirth";
let collectionMode = "owned";
let cpage = 1;
let currentModal = null;
let missionMode = "growth";
let tickTime = m();
let combatClock = 0;
let savedAt = m();

function persist() {
  try {
    stats();syncAchievements(S);writeSave();
    const time = new Date().toLocaleTimeString("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    $("saveStatus").textContent = "자동 저장 · " + time;
  } catch {
    $("saveStatus").textContent = "저장소 제한 · 설정에서 내보내기";return false;
  }
  savedAt = m();return true;
}

const offline = applyOfflineProgress();
S.running = true;
setSoundEnabled(S.sound !== false);
function syncSoundUI() {
  const on = S.sound !== false;
  setSoundEnabled(on);
  const btn = $("soundToggle");
  if (btn) {
    btn.textContent = on ? "🔊" : "🔇";
    btn.classList.toggle("muted", !on);
    btn.setAttribute("aria-pressed", String(on));
  }
  const chk = $("soundOpt");
  if (chk) chk.checked = on;
}

function logo(c, cls = "") {
  let src = getLogo(c);
  return src
    ? '<img class="logoimg ' +
        cls +
        '" loading="lazy" alt="' +
        esc(school(c)[0]) +
        ' 로고" src="' +
        src +
        '" onerror="this.style.display=\'none\'">'
    : '<span class="logoempty ' +
        cls +
        '" title="로고 미확인">' +
        esc(school(c)[0].replace("대학교", "대").slice(0, 12)) +
        "</span>";
}
function logoInfo(c) {
  let a = LOGO.audit?.[school(c)[0]];
  return !getLogo(c) ? "로고 미확인" : a?.method || "학교별 공개 자료";
}
function rewardText(x) {
  return Object.keys(RN)
    .filter((k) => x[k] > 0)
    .map((k) => RI[k] + " " + fmt(x[k]) + (k === "coins" ? "" : " " + RN[k]))
    .join(" · ");
}
function costChips(cost) {
  const chips = Object.keys(RN)
    .filter((k) => cost[k] > 0)
    .map((k) => {
      const need = cost[k];
      const ok = (S[k] || 0) >= need;
      const val = k === "coins" && need >= 100000 ? short(need) : fmt(need);
      const label = k === "coins" ? "연구비" : RN[k];
      return (
        '<span class="cost-chip ' +
        (ok ? "ok" : "lack") +
        '" title="보유 ' +
        fmt(S[k] || 0) +
        " / 필요 " +
        fmt(need) +
        '">' +
        RI[k] +
        " " +
        label +
        " <b>" +
        val +
        "</b></span>"
      );
    })
    .join("");
  return '<div class="cost-chips">' + chips + "</div>";
}
function btn(action, label, disabled = false, id = "", extra = "", cls = "") {
  return (
    '<button class="btn ' +
    cls +
    '" data-action="' +
    action +
    '" data-id="' +
    esc(id) +
    '" ' +
    extra +
    " " +
    (disabled ? "disabled" : "") +
    ">" +
    label +
    "</button>"
  );
}
function toast(msg, err = false) {
  const e = document.createElement("div");
  e.className = "toast" + (err ? " err" : "");
  e.textContent = msg;
  $("toastWrap").replaceChildren(e);
  setTimeout(() => e.remove(), 2600);
}
let modalTrigger;
let revealTimers = [];
function clearRevealTimers() {
  for (const t of revealTimers) clearTimeout(t);
  revealTimers = [];
}
function showModal(html, narrow = false) {
  clearRevealTimers();
  const opening = !$("modalBack").classList.contains("open");
  if (opening) modalTrigger = document.activeElement;
  const previousScroll =
    opening || currentModal?.type !== "detail" ? 0 : $("modal").scrollTop;
  const previousAction = document.activeElement?.dataset.action;
  document.querySelector(".app").inert = true;
  $("modal").className = "modal" + (narrow ? " narrow" : "");
  $("modal").innerHTML = html;
  $("modalBack").classList.add("open");
  document.body.style.overflow = "hidden";
  const close = $("modal").querySelector(".close");
  close?.setAttribute("aria-label", "닫기");
  const previous =
    !opening &&
    $("modal").querySelector(`[data-action="${previousAction}"]:enabled`);
  (previous || close)?.focus({ preventScroll: true });
  $("modal").scrollTop = previousScroll;
}
function closeModal() {
  clearRevealTimers();
  $("modalBack").classList.remove("open");
  document.querySelector(".app").inert = false;
  modalTrigger?.focus({ preventScroll: true });
  modalTrigger = null;
  document.body.style.overflow = "";
  currentModal = null;
}
function setPage(p) {
  if (!pageInfo[p]) return;
  if(p!=="raid"){expedition=null;document.body.classList.remove("raiding");}currentPage = p;
  document
    .querySelectorAll(".page")
    .forEach((x) => x.classList.toggle("active", x.id === "page-" + p));

  $("pageTitle").textContent = pageInfo[p][0];
  for (const button of document.querySelectorAll("[data-page]")) {
    button.classList.toggle("active", button.dataset.page === p);
    if (button.dataset.page === p) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  $("pageSubtitle").textContent = pageInfo[p][1];
  document
    .querySelector(".dock [data-action=menu]")
    .classList.toggle("active", !["battle", "hero", "campus", "recruit"].includes(p));
  syncSoundUI();
render();
  window.scrollTo({ top: 0, behavior: "instant" });
}
function header() {
  let a = stats();
  $("coins").textContent = short(S.coins);
  $("coins").title = fmt(S.coins);
  $("income").textContent = "+" + short(a.inc) + "/s";
  $("headerPower").textContent = short(a.power);
  $("headerPower").title = fmt(a.power);
  $("power").textContent = short(a.power);
  $("highest").textContent = fmt(S.maxStage);
  $("owned").textContent = fmt(stats().ownedCount);
  $("wins").textContent = fmt(S.wins);
  for (let k of ["stones", "materials", "seals","shards"])
    $(k).textContent = short(S[k]);
  if (currentPage === "hero") {
    for (const button of document.querySelectorAll("#heroPanel button[data-cost]")) {
      button.disabled = S.coins < Number(button.dataset.cost);
    }
  }
 if(currentPage==="recruit"){
 const now=m();
 if(cycleDay!==rotation(now).day)renderRecruit();
 if(clockSecond!==Math.floor(now/1000)){clockSecond=Math.floor(now/1000);$("countdown").textContent=countdown(now)}
 for(const [id,n] of Object.entries(draws))$(id).disabled=S.coins<drawCost(channel,n,S.draws);
 }
}
function cardTile(c, opts = {}) {
  let o = owned(c),
    eq = equipSet().has(c[0]),
    t = opts.baseDraw ? c[3] : grade(c),
    lv = opts.baseDraw ? 1 : o?.level || 1,
    contractReady = !opts.baseDraw && o && !o.contract && t === 1 && o.level === 30;
  const statusPill = opts.isTarget
    ? '<span class="badge-pickup">PICKUP</span>'
    : contractReady
      ? '<span class="badge-ready">계약</span>'
      : eq && !opts.baseDraw
        ? '<span class="badge-equipped">장착</span>'
        : "";
  return (
    '<button type="button" class="card-item ' +
    (!o ? "unowned" : "") +
    " " +
    (t === 9 ? "contract-card" : "") +
    (opts.reveal ? " reveal-card" + (t <= 2 ? " reveal-high" : "") : "") +
    '" style="--tc:' +
    COLORS[t] +
    ";--i:" +
    (opts.i || 0) +
    '" data-card="' +
    esc(c[0]) +
    '"><div class="card-top"><span class="tier">' +
    TIERS[t] +
    "</span>" +
    statusPill +
    "</div>" +
    logo(c) +
    '<div><div class="schoolname">' +
    esc(school(c)[0]) +
    '</div><div class="majorname">' +
    esc(c[2]) +
    '</div></div><div class="cardfoot"><span>' +
    (opts.baseDraw
      ? opts.dupe
        ? "+" + (opts.gained || 1) + "장"
        : "신규"
      : o
        ? "Lv." + o.level
        : "미보유") +
    "</span><span>⚔ <b>" +
    short(cardAtk(c, t, lv)) +
    "</b></span></div></button>"
  );
}
function equipHtml(contract = false) {
  let out = "",
    list = contract ? S.contractEquip : S.equip,
    slots = contract ? S.cslots : S.slots;
  if (contract && !slots)
    return (
      '<div class="empty-state wide">기업 육성 + 미스틱 Lv.30으로 첫 계약 슬롯이 열립니다. ' +
      btn("goIndustry", "산학협력으로", false, "", "", "primary sm") +
      "</div>"
    );
  for (let i = 0; i < slots; i++) {
    let c = MAP.get(list[i]);
    if (!c) {
      out +=
        '<div class="equip-slot empty"><b>＋</b>' +
        btn(
          contract ? "goIndustry" : "goCollection",
          "학과 장착",
          false,
          "",
          "",
          "ghost sm",
        ) +
        "</div>";
      continue;
    }
    let o = owned(c),
      t = grade(c);
    out +=
      '<div class="equip-slot occupied ' +
      (contract ? "contract-card" : "") +
      '" style="--tc:' +
      COLORS[t] +
      '"><button type="button" class="equip-body" data-card="' +
      esc(c[0]) +
      '">' +
      logo(c) +
      '<div class="info"><div class="tier">' +
      tier(c) +
      ' <span class="level">Lv.' +
      o.level +
      '</span></div><div class="name">' +
      esc(school(c)[0]) +
      '</div><div class="major" title="' +
      esc(c[2]) +
      '">' +
      esc(c[2]) +
      '</div><div class="cardstats">⚔ ' +
      short(cardAtk(c)) +
      "</div></div></button>" +
      btn("unequip", "해제", false, c[0], "", "sm ghost equip-unequip") +
      "</div>";
  }
  return out;
}
function renderDeck() {
  $("campusEquip").innerHTML = equipHtml();
  $("campusContract").innerHTML = equipHtml(true);
  $("contractEquip").innerHTML = equipHtml(true);
  for (let id of ["campusCCount", "contractCount"])
    $(id).textContent = S.contractEquip.length + "/" + S.cslots + " (최대 8)";
}

function teamBanner() {
  const deck = [...S.equip, ...S.contractEquip]
    .map((id) => MAP.get(id))
    .sort((a, b) => cardAtk(b) - cardAtk(a));
  const captain = deck[0];
  $("crest").innerHTML = captain ? logo(captain) : "";
  $("heroLogo").className = "avatar " + S.hero.job;
  $("ultimate").textContent = jobs[S.hero.job].skill;
  if (!captain) return "<b>메뉴 → 학과 도감에서 학과를 장착하세요.</b>";
  const supporting = new Map(deck.map((card) => [school(card)[0], card]));
  supporting.delete(school(captain)[0]);
  const others = Array.from(supporting.values());
  const schools =
    others
      .slice(0, 4)
      .map((card) => logo(card))
      .join("") +
    (others.length > 4 ? `<span class="team-extra">+${others.length - 4}</span>` : "");
  const { name, count, percent } = stats().team;
  const pill = percent
    ? `${esc(name)} ${count}학과 +${percent}%`
    : titles(S).at(-1) || "시너지 안내";
  return `<div class="campus-lead">${logo(captain)}<div><b>${esc(school(captain)[0])}</b><small>${esc(captain[2])}</small></div></div>
    ${schools ? `<div class="team-logos" aria-label="출전 대학">${schools}</div>` : ""}
    <div class="team-power"><span class="team-syn-pill">${pill} <button type="button" class="info-btn" data-info="synergy" aria-label="시너지 설명">i</button></span></div>`;
}

function openInfoModal(topic) {
  const { name, count, percent } = stats().team;
  const guides = {
    synergy: {
      title: "동일 대학 시너지 · 연구 지원",
      body: `<div class="help-card">
        <h3>현재 적용 중인 시너지</h3>
        <p>${name ? `<b>${esc(name)}</b> 서로 다른 학과 <b>${count}개</b> 장착 중 → 공격력·체력 <b>+${percent}%</b>` : "일반 덱에 장착된 학과가 없거나 동일 대학 2학과 미만입니다."}</p>
      </div>
      <div class="help-card">
        <h3>단계별 보너스 (공격력·체력)</h3>
        <table class="help-table">
          <thead><tr><th>동일 대학 서로 다른 학과 수</th><th>보너스</th></tr></thead>
          <tbody>
            <tr><td>2개 장착</td><td><b>+10%</b></td></tr>
            <tr><td>4개 장착</td><td><b>+25%</b></td></tr>
            <tr><td>6개 장착</td><td><b>+50%</b></td></tr>
            <tr><td>8개 장착 (풀 시너지)</td><td><b>+100%</b></td></tr>
          </tbody>
        </table>
      </div>
      <div class="help-card">
        <h3>적용 규칙</h3>
        <ul class="help-list">
          <li><b>비누적 적용</b>: 8개 장착 시 +185%가 아니라 <b>+100%</b>만 적용됩니다.</li>
          <li>여러 대학이 동시에 조건을 만족하면 <b>가장 높은 1개 대학</b>의 시너지만 적용됩니다.</li>
          <li><b>일반 장착 슬롯(최대 8칸)</b>만 계산되며 미장착 학과·계약학과 슬롯은 제외됩니다.</li>
          <li><b>동일 학과 중복 불가</b>: 반드시 같은 대학의 <b>서로 다른 학과</b>여야 합니다.</li>
          <li>시너지는 <b>공격력·체력에만</b> 적용되며 연구비 생산량에는 적용되지 않습니다.</li>
        </ul>
      </div>
      <div class="help-card">
        <h3>미장착 대학 연구 지원</h3>
        <p>장착하지 않은 모든 보유 학과도 <b>공격력 12% · 체력 12% · 연구비 생산량 5%</b>를 팀 전체에 지원합니다.</p>
      </div>`,
    },
    upgrade: {
      title: "대학 강화 · 승급 가이드",
      body: `<div class="help-card">
        <h3>구간별 강화 필요 재화 (목표 레벨 기준)</h3>
        <p>일반 학과는 레벨당 공격력 <b>+21%</b> · 체력 <b>+19%</b> 성장. 승급한 학과는 이전 최대 능력치를 계승하고, 다음 티어 최대치까지 <b>연구비·강화석 75% 할인</b>으로 강화합니다.</p>
        <table class="help-table">
          <thead><tr><th>강화 목표</th><th>연구비</th><th>강화석</th><th>중복 카드</th></tr></thead>
          <tbody>
            <tr><td>Lv.2 ~ 10</td><td>필요</td><td>불필요</td><td>선택 (연구비 면제)</td></tr>
            <tr><td>Lv.11 ~ 20</td><td>필요</td><td><b>필요</b></td><td>선택 (연구비 면제)</td></tr>
            <tr><td>Lv.21 ~ 30</td><td>필요</td><td><b>증가 필요</b></td><td>선택 (연구비 면제)</td></tr>
          </tbody>
        </table>
      </div>
      <div class="help-card">
        <h3>중복 카드 활용 (선택)</h3>
        <ul class="help-list">
          <li>일반 강화는 <b>연구비 + 강화석(Lv.11+)</b>만으로 진행되며 학과 카드가 필수로 소모되지 않습니다.</li>
          <li>중복 카드 보유 시 <b>중복 강화</b>를 눌러 <b>연구비를 면제</b>할 수 있습니다. (단, Lv.11+ 강화석은 정상 소모)</li>
          <li>뽑기 중복 획득: 일반/프리미엄 <b>+1장</b>, 픽업 대상 <b>+2장</b></li>
        </ul>
      </div>
      <div class="help-card">
        <h3>티어 승급 (노멀 → 미스틱)</h3>
        <p><b>노멀 → 커먼 → 언커먼 → 레어 → 에픽 → 유니크 → 레전더리 → 미스틱</b></p>
        <ul class="help-list">
          <li>해당 학과 <b>Lv.30</b> 달성 후 연구비 + 승급석으로 다음 등급 Lv.1 승급</li>
          <li>승급 직후 공격력·체력은 <b>약 10% 상승</b>하고 연구비 생산량은 유지됩니다. 이후 강화하면 새 티어의 최대 능력치에 도달합니다.</li>
          <li><b>메디컬·계약학과</b>는 일반 승급으로 도달할 수 없습니다.</li>
        </ul>
      </div>`,
    },
    recruit: {
      title: "대학 모집 · 픽업 · 천장 안내",
      body: `<div class="help-card">
        <h3>4종 모집 비교</h3>
        <table class="help-table">
          <thead><tr><th>종류</th><th>비용 배율</th><th>특징</th></tr></thead>
          <tbody>
            <tr><td>일반 모집</td><td>1.0×</td><td>전국 15,291학과 · 도감·중복 수급 유리</td></tr>
            <tr><td>프리미엄</td><td>3.5×</td><td>메디컬 ${B.summons.premium.odds[0]}% · 미스틱 ${B.summons.premium.odds[1]}% · 레전더리 ${B.summons.premium.odds[2]}%</td></tr>
            <tr><td>대학 픽업</td><td>1.2×</td><td><b>메디컬 보유 58개 대학</b> 순환 · 가중치 ×6 · 중복 +2장</td></tr>
            <tr><td>계열 픽업</td><td>1.2×</td><td>11개 학문 계열 순환 · 메디컬 특별 시 ${B.medical[0]}% 확률표</td></tr>
          </tbody>
        </table>
      </div>
      <div class="help-card">
        <h3>초회 할인 · 누진 가격 (환생 시 초기화)</h3>
        <ul class="help-list">
          <li><b>1~300회</b>: 초회 <b>50% 할인</b> / <b>301~1,000회</b>: 기본 <b>1.0×</b></li>
          <li><b>1,001~2,500회</b>: 2.5× / <b>2,501~5,000회</b>: 6× / <b>5,001~10,000회</b>: 12× / <b>10,001회~</b>: 25×</li>
        </ul>
      </div>
      <div class="help-card">
        <h3>픽업 확률 & 천장 규칙</h3>
        <ul class="help-list">
          <li>등급을 먼저 추첨한 뒤, 해당 등급 내에서 픽업 대상 가중치를 <b>×6</b>으로 높입니다. (기본 등급 확률 유지)</li>
          <li>매일 <b>한국 시간 00:00</b>에 자동 갱신되며 천장 진행도는 날짜가 바뀌어도 유지됩니다.</li>
          <li>천장은 4종 모집마다 <b>독립 관리</b>되며 ${B.pity}회마다 레전더리↑ 확정, 10회마다 레어↑ 확정입니다.</li>
          <li><b>계약학과</b>는 어떤 모집에서도 등장하지 않습니다.</li>
        </ul>
      </div>`,
    },
    contract: {
      title: "기업 육성 · 계약학과 안내",
      body: `<div class="help-card">
        <h3>계약학과 설립 조건 (모두 충족)</h3>
        <ul class="help-list">
          <li>메인 던전 <b>30층</b> 개방</li>
          <li>기업 <b>Lv.20</b> 달성 (메인 15층 해금 · 산업 연구단지 소재 사용)</li>
          <li>현재 등급이 <b>미스틱 Lv.30</b>인 학과 (<b>원본 미스틱·직접 승급 미스틱 완전 동일 자격</b>)</li>
          <li>연구비 500만 + 계약 인장 3,600개 (계약의 심연 파밍)</li>
        </ul>
      </div>
      <div class="help-card">
        <h3>계약학과 핵심 가치</h3>
        <ul class="help-list">
          <li><b>메디컬급 전투 성능</b>을 가지며 일반 슬롯과 별도의 <b>전용 슬롯(최대 8칸)</b>에 장착됩니다.</li>
          <li>일반 8칸 + 계약 8칸 = <b>총 16개 동시 장착</b> 가능!</li>
          <li>메디컬 학과는 계약 전환 불가 · 기업 1곳당 계약학과 1개만 연결 가능합니다.</li>
        </ul>
      </div>`,
    },
    qc: {
      title: "QC 세계 대학 레이드 (100연전 · 피어리스 밴픽)",
      body: `<div class="help-card">
        <h3>연속 서바이벌 & 체력 유지</h3>
        <ul class="help-list">
          <li>계약학과 1개 이상 설립 후 <b>QC #100 리즈대 → QC #1 MIT</b>까지 100개 대학에 연속 도전합니다.</li>
          <li>원정 시작 시 확정된 원정대 체력이 <b>회복 없이 다음 판으로 그대로 유지</b>됩니다.</li>
          <li>레이드 중 일반 던전은 일시 정지되며 자동 반복·오프라인 토벌은 지원하지 않습니다.</li>
        </ul>
      </div>
      <div class="help-card">
        <h3>피어리스 누적 밴픽 전략</h3>
        <ul class="help-list">
          <li><b>STEP 1 (보스 견제 밴)</b>: 보스가 2장을 예고 → 1장 밴 확정, 나머지 1장 보호</li>
          <li><b>STEP 2 (출전 픽 + 전술 억제 밴)</b>: 남은 학과 중 1~N장 출전. 추가로 1장을 <b>억제 밴</b>하면 해당 보스 고유 능력을 <b>50% 약화</b>시킵니다.</li>
          <li><b>누적 영구 밴</b>: 이전 판에서 <b>밴된 학과 + 사용한 학과 전부</b> 다음 판부터 재사용 불가!</li>
          <li>초반 #100~#40은 최소 전력(1~2장)으로 체력과 에이스를 아끼고, TOP 20~MIT에서 시너지·계약 풀덱을 투입하세요.</li>
        </ul>
      </div>
      <div class="help-card">
        <h3>6대 구간 정복 보상 (100개 대학 전원 토벌)</h3>
        <table class="help-table">
          <thead><tr><th>구간 (필요 토벌 수)</th><th>영구 칭호</th><th>회차 환생점</th></tr></thead>
          <tbody>
            <tr><td>TOP 100 (#100~#51 · 50개)</td><td>세계 무대의 신입생</td><td><b>+10</b></td></tr>
            <tr><td>TOP 50 (#50~#21 · 30개)</td><td>세계의 도전자</td><td><b>+20</b></td></tr>
            <tr><td>TOP 20 (#20~#11 · 10개)</td><td>학문의 지배자</td><td><b>+40</b></td></tr>
            <tr><td>TOP 10 (#10~#6 · 5개)</td><td>절대적 엘리트</td><td><b>+80</b></td></tr>
            <tr><td>TOP 5 (#5~#2 · 4개)</td><td>학계의 정점</td><td><b>+150</b></td></tr>
            <tr><td>TOP 1 (#100~#1 · 100개 + MIT)</td><td>세계 대학의 정복자</td><td><b>+300</b></td></tr>
          </tbody>
        </table>
      </div>`,
    },
    rebirth: {
      title: "환생 · 영구 보너스 안내",
      body: `<div class="help-card">
        <h3>환생 점수 산정 (현재 회차 기준)</h3>
        <table class="help-table">
          <thead><tr><th>달성 항목</th><th>점수</th></tr></thead>
          <tbody>
            <tr><td>메인 던전 최고 층수 10층당</td><td><b>+1점</b></td></tr>
            <tr><td>미스틱 Lv.30 대학 1개당 (계약 제외)</td><td><b>+2점</b></td></tr>
            <tr><td>계약학과 1개당</td><td><b>+10점</b></td></tr>
            <tr><td>회차 QC TOP 100 / 50 / 20 / 10 / 5 / 1</td><td><b>+10~300점</b></td></tr>
          </tbody>
        </table>
      </div>
      <div class="help-card">
        <h3>누적 점수 영구 보너스 (제곱근 성장)</h3>
        <ul class="help-list">
          <li><b>공격력·체력</b>: 누적 점수에 따라 지속적으로 완만 상승</li>
          <li><b>연구비 생산량</b>: 최대 <b>+20%</b>까지 상승</li>
          <li><b>강화 연구비 할인</b>: 최대 <b>-25%</b>까지 할인</li>
          <li>역대 도감·칭호·최고 기록·장기 업적·역대 QC 토벌 기록은 환생 후에도 영구 유지됩니다.</li>
        </ul>
      </div>`,
    },
  };
  const g = guides[topic];
  if (!g) return;
  currentModal = { type: "info", topic };
  showModal(
    `<div class="modal-head"><h2>${g.title}</h2><button class="close" data-action="close">×</button></div>` +
      `<div class="help-body">${g.body}</div>` +
      `<div class="btn-row result-actions"><button class="btn primary" data-action="close">확인</button></div>`,
    true,
  );
}

function openMenu() {
  const icons = {
    collection: "book-open",
    missions: "list-checks",
    industry: "building-2",
    raid: "trophy",
    rebirth: "sparkles",
    settings: "settings",
  };
  const entries = Object.entries(icons)
    .map(
      ([id, icon]) =>
        `<button data-page="${id}"><i class="icon icon-${icon}"></i>${pageInfo[id][0]}</button>`,
    )
    .join("");
  showModal(
    `<div class="modal-head"><h2>그 외</h2><button class="close" data-action="close">×</button></div>
    <div class="menu-grid">${entries}</div>`,
    true,
  );
}

function openStatSheet() {
  const a = stats();
  const b = bonuses(S);
  const rb = permanent(S.rebirth.totalPoints);
  const { name, count, percent: synPct } = a.team;
  const relicId = S.hero.relic;
  const relicLabel = relicId ? `${relics[relicId].name} Lv.${relicRank(S, relicId)}` : "미장착";
  const ultMult = Number(((S.hero.job === "arcane" ? 3 : 2) * a.ultimateMult).toFixed(2));
  const row = (label, value) => `<div class="ss-row"><span>${label}</span><b>${value}</b></div>`;
  currentModal = { type: "statSheet" };
  showModal(
    `<div class="modal-head"><h2>내 전체 능력치</h2><button class="close" data-action="close">×</button></div>
    <div class="help-body">
      <div class="help-card">
        <h3>전투 핵심</h3>
        <div class="stat-sheet-grid">
          ${row("전투력", short(a.power))}
          ${row("공격력", fmt(a.atk))}
          ${row("체력", fmt(a.hp))}
          ${row("자동 공격 속도", `${a.attackSpeed.toFixed(2)}회/초`)}
          ${row("초당 연구비 수급", `+${short(a.inc)}/s`)}
          ${row("직업", jobs[S.hero.job].name)}
        </div>
      </div>
      <div class="help-card">
        <h3>치명 · 스킬 배율</h3>
        <div class="stat-sheet-grid">
          ${row("치명 지수", b.critRating.toFixed(1))}
          ${row("치명타 확률", `${a.critical.toFixed(2)}%`)}
          ${row("치명타 피해", `×${a.multiplier.toFixed(2)}`)}
          ${row("타이밍 공격 배율", `×${a.timingMult.toFixed(2)}`)}
          ${row("필살기 배율", `×${ultMult.toFixed(2)}`)}
          ${row("직업 필살기", jobs[S.hero.job].skill)}
        </div>
        <p class="footnote" style="margin-top:6px">치명타 확률 = 치명 지수 ÷ (치명 지수 + 100)</p>
      </div>
      <div class="help-card">
        <h3>방어 · 파밍</h3>
        <div class="stat-sheet-grid">
          ${row("방어력", b.armor.toFixed(1))}
          ${row("받는 피해 감소", `-${(a.damageReduction * 100).toFixed(2)}%`)}
          ${row("던전 연구비 보너스", `+${Math.round((a.dungeonCoinMult - 1) * 100)}%`)}
          ${row("장착 유물", relicLabel)}
        </div>
        <p class="footnote" style="margin-top:6px">피해 감소 = 방어력 ÷ (방어력 + 100)</p>
      </div>
      <div class="help-card">
        <h3>시너지 · 영구 보너스</h3>
        <div class="stat-sheet-grid">
          ${row("동일 대학 시너지", name ? `${esc(name)} ${count}학과 (+${synPct}%)` : "미발동")}
          ${row("지원 공격 / 체력", `+${short(a.support.atk)} / +${short(a.support.hp)}`)}
          ${row("지원 연구비", `+${short(a.support.inc)}/s`)}
          ${row("환생 공·체", `+${((rb.combat - 1) * 100).toFixed(1)}%`)}
          ${row("환생 수급 보너스", `+${(rb.income * 100).toFixed(1)}%`)}
          ${row("환생 강화 할인", `-${(rb.discount * 100).toFixed(1)}%`)}
        </div>
      </div>
    </div>
    <div class="btn-row result-actions"><button class="btn primary" data-action="close">닫기</button></div>`,
    true,
  );
}

function openDungeons() {
  const modes = MODES.map((z) => {
    const progress = z.id === "main" ? S : S.side[z.id];
    const locked = S.maxStage < z.unlock;
    const label = locked
      ? "메인 " + z.unlock + "층 개방"
      : "최고 " + progress.maxStage + "층";
    return `<button class="dungeon-mode" data-action="mode" data-id="${z.id}" aria-pressed="${z.id === S.mode}" ${locked ? "disabled" : ""}>
      <span class="mode-art" style="${scenePreview(z.id)}"></span><b>${z.name}</b><small>${label} · ${z.desc}</small></button>`;
  }).join("");
  showModal(
    `<div class="modal-head"><h2>던전 선택</h2><button class="close" data-action="close">×</button></div>
    <div class="world-map">${modes}</div>`,
    true,
  );
}
function syncBattle(full = false) {
  let a = stats(),
    d = dungeon(),
    p = activeProgress(),
    z = MMAP.get(S.mode);
  $("dungeonName").title = z.name;
  $("dungeonName").textContent = z.name + " · " + d.place;
  $("stageLabel").textContent =
    "STAGE " + String(p.stage).padStart(2, "0") + (d.boss ? " · BOSS" : "");
  $("enemyName").textContent = d.name;
  setScene(S.mode, p.stage, d);
  syncSkills(
    S.running &&
      currentPage === "battle" &&
      !!(S.equip.length + S.contractEquip.length),
    d.boss,
    S.effects,
  );
  $("dungeonDesc").textContent =
    "◈ " +
    short(dungeonCoin(d)) +
    (d.resource ? " · " + RN[d.resource] + " " + d.quantity : "");
  $("playerHpBar").style.width = clamp((S.playerHP / a.hp) * 100, 0, 100) + "%";
  $("enemyHpBar").style.width = clamp((S.enemyHP / d.hp) * 100, 0, 100) + "%";
  $("playerHp").textContent = short(S.playerHP) + " / " + short(a.hp);
  $("enemyHp").textContent = short(S.enemyHP) + " / " + short(d.hp);
  $("playerName").textContent =
    jobs[S.hero.job].name + " · " + a.attackSpeed.toFixed(2) + "/s";
 if (full) {
    const qc=bestQcRank(S);
    const frameClass="team-strip"+(qc?" qc-frame-"+qc.rank:"");
    $("battleTeam").className=frameClass;
    $("battleTeam").innerHTML = teamBanner();
  }
}
function selectMode(id) {
  let z = MMAP.get(id);
  if (!z || z.unlock > S.maxStage) return;
  resetEncounter();
  $("battleLog").textContent = z.desc;
  S.mode = id;
  S.running = true;
  S.recovery = 0;
  resetHP();
  persist();
  syncSoundUI();
render();
}
function combat(kind) {
  if (!S.equip.length && !S.contractEquip.length) return;
  const a = stats(),
    d = dungeon(),
    p = activeProgress();
  const attack = kind ? skillAttack(kind, S.hero.job, a) : null;
  if (kind && !attack) return;
  if (attack) playCombat(kind, attack.burst);
  const critical = Math.random() * 100 < a.critical;
  const damage = Math.round(
    a.atk * (attack?.factor ?? 1) * (critical ? a.multiplier : 1),
  );
  S.enemyHP = Math.max(0, S.enemyHP - damage);
  showHit(damage, attack, S.enemyHP <= 0, critical, S.hero.job);
  const won = S.enemyHP <= 0;
  if (won) {
    let cleared = p.stage,
      oldMax = p.maxStage;
    giveWin(d);
    const previousRank = relicRank(S, S.mode);
    p.maxStage = Math.max(p.maxStage, Math.min(1000, cleared + 1));
    if (cleared === 1000) p.finalCleared = true;
    const rank = relicRank(S, S.mode);
    const grew = rank > previousRank;
    if (S.recovery > 0) S.recovery--;
    if (!S.recovery) p.stage = Math.min(p.maxStage, cleared + 1);
    resetEncounter(true);
    resetHP();
    $("battleLog").textContent =
      MMAP.get(S.mode).name +
      " " +
      cleared +
      "층 토벌 · " +
      rewardText({
        coins: dungeonCoin(d),
        ...(d.resource ? { [d.resource]: d.quantity } : {}),
      });
    if (grew)
      $("battleLog").textContent += " · " + relics[S.mode].name + " Lv." + rank;
    if (grew && rank === 1)
      toast("유물 획득 · " + relics[S.mode].name + " Lv.1");
    else if (d.boss && p.maxStage !== oldMax)
      toast("보스 토벌 성공! " + cleared + "층");
    if (p.maxStage !== oldMax && S.mode === "main") {
      const unlocked = MODES.find((mode) => mode.unlock === p.maxStage);
      if (unlocked) toast(unlocked.name + " 개방! · " + unlocked.desc);
    }
    if (currentPage === "missions") missionRender();
    if (currentPage === "hero" && grew)
      renderStudent();
    if (currentPage === "industry") renderIndustry();
    if (currentPage === "campus") renderFacilities();
  } else if (!attack) {
    S.playerHP = Math.max(0, S.playerHP - incomingDamage(d, a.damageReduction));
    if (S.playerHP <= 0) {
      resetEncounter();
      if (p.stage > 1) {
        p.stage--;
        S.recovery = 3;
        $("battleLog").textContent =
          "한 층 후퇴 · 세 번 승리하면 다시 도전합니다.";
      } else {
        $("battleLog").textContent = "자동 재도전 중 · 대학을 강화해 보세요.";
      }
      resetHP();
    }
  }
  syncBattle();
  header();
}
function upgrade(id, count = 1, dup = false) {
  let c = MAP.get(id),
    o = c && owned(c);
  if (!o || o.contract || o.level >= 30) return;
  dailyCheck();
  let done = 0;
  while (done < count && o.level < 30) {
    const needShards = upgradeShards(c);
    if (S.shards < needShards) break;
    if (dup) {
      if (o.copies < 2) break;
      o.copies--;
    } else {
      const cost = upgradeCost(c);
      if (S.coins < cost) break;
      S.coins -= cost;
    }
    S.shards -= needShards;
    o.level++;
    done++;
  }
  if (!done) {
    const needShards = upgradeShards(c);
    toast(
      S.shards < needShards
        ? "강화석이 부족합니다."
        : dup
          ? "중복 카드가 부족합니다."
          : "연구비가 부족합니다.",
      true,
    );
    return;
  }
  S.upgrades += done;
  S.daily.upgrades += done;
  playUpgrade();
  normalizeHP();
  persist();
  syncSoundUI();
render();
  refreshModal();
  toast(school(c)[0] + " Lv." + o.level + " 강화 완료");
}
function promote(id) {
  let c = MAP.get(id);
  if (!c || !canPromote(c)) {
    toast("미스틱 미만 학과 Lv.30에서 승급 가능합니다.", true);
    return;
  }
  let p = promotePrice(c);
  if (S.coins < p.coins || S.stones < p.stones) {
    toast("승급 비용이 부족합니다.", true);
    return;
  }
  S.coins -= p.coins;
  S.stones -= p.stones;
  let o = owned(c);
  o.promotions++;
  o.level = 1;
  S.promotions++;
  dailyCheck();
  S.daily.promotions++;
  playPromote();
  normalizeHP();
  persist();
  syncSoundUI();
render();
  refreshModal();
  toast(school(c)[0] + " " + tier(c) + " 승급!");
}
function autoEquip() {
  let all = getAll(),
    sort = (a, b) => cardAtk(b) - cardAtk(a) || rank(grade(a)) - rank(grade(b));
  S.equip = all
    .filter((c) => grade(c) !== 9)
    .sort(sort)
    .slice(0, S.slots)
    .map((c) => c[0]);
  S.contractEquip = all
    .filter((c) => grade(c) === 9)
    .sort(sort)
    .slice(0, S.cslots)
    .map((c) => c[0]);
  normalizeHP();
  persist();
  syncSoundUI();
render();
  refreshModal();
  toast("공격력 순으로 장착했습니다.");
}
function equipCard(id) {
  let c = MAP.get(id),
    o = c && owned(c);
  if (!o || isEquipped(id)) return;
  let contract = grade(c) === 9,
    list = contract ? S.contractEquip : S.equip,
    slots = contract ? S.cslots : S.slots;
  if (!slots) {
    toast("계약학과 슬롯이 잠겨 있습니다.", true);
    return;
  }
  if (list.length >= slots) {
    let w = list.reduce((a, b) =>
      cardAtk(MAP.get(a)) <= cardAtk(MAP.get(b)) ? a : b,
    );
    list.splice(list.indexOf(w), 1);
  }
  list.push(id);
  normalizeHP();
  persist();
  syncSoundUI();
render();
  refreshModal();
  toast("장착 완료");
}
function unequip(id) {
  S.equip = S.equip.filter((x) => x !== id);
  S.contractEquip = S.contractEquip.filter((x) => x !== id);
  normalizeHP();
  persist();
  syncSoundUI();
render();
  refreshModal();
  toast("장착 해제 · 연구 지원으로 전환됩니다.");
}
function facility(k) {
  let max = k === "slots" ? 8 : 25;
  if (
    !["slots", "lab", "library", "archive"].includes(k) ||
    S[k] >= max ||
    S.coins < facilityCost(k)
  )
    return;
  S.coins -= facilityCost(k);
  S[k]++;
  normalizeHP();
  persist();
  syncSoundUI();
render();
  toast("시설 강화 완료");
}
function renderFacilities() {
  let p = stats().support;
  $("supportStats").innerHTML =
    '<div class="support-stat"><small>보유 학과 지원 공격력</small><b>+' +
    short(p.atk) +
    '</b></div><div class="support-stat"><small>지원 체력</small><b>+' +
    short(p.hp) +
    '</b></div><div class="support-stat"><small>지원 연구비 / 초</small><b>+' +
    short(p.inc) +
    "</b></div>";
  let f = [
    [
      "slots",
      "캠퍼스 확장",
      "▣",
      "장착 슬롯을 하나 추가",
      "현재 " + S.slots + "/8 슬롯",
    ],
    [
      "lab",
      "연구소",
      "⚗",
      "전체 공격력과 체력을 강화",
      "공격력 +" + S.lab * 16 + "% · 체력 +" + S.lab * 8 + "%",
    ],
    [
      "library",
      "중앙도서관",
      "▤",
      "초당 연구비 생산 증가",
      "수급량 +" + S.library * 4 + "%",
    ],
    [
      "archive",
      "학과 연구지원센터",
      "◆",
      "미장착 학과의 지원 연구비 증가",
      "지원 생산 +" + S.archive * 2 + "%",
    ],
  ];
  $("facilities").innerHTML = f
    .map(([k, n, ico, desc, r]) => {
      let max = S[k] >= (k === "slots" ? 8 : 25);
      return (
        '<div class="panel facility"><div class="ico">' +
        ico +
        "</div><h3>" +
        n +
        " <small>Lv." +
        (k === "slots" ? S.slots - 2 : S[k] + 1) +
        "</small></h3><p>" +
        desc +
        '</p><div class="boost">' +
        r +
        "</div>" +
        btn(
          "facility",
          max ? "최대 레벨" : "강화 · ◈ " + fmt(facilityCost(k)),
          max || S.coins < facilityCost(k),
          k,
          "",
          "primary",
        ) +
        "</div>"
      );
    })
    .join("");
}
function renderCampus() {
 const {name,count,percent}=stats().team;
 const nextTier=[...B.synergy].reverse().find(([minimum])=>count<minimum);
 const nextText=nextTier?" · 다음 "+nextTier[0]+"학과 +"+nextTier[1]+"%":" · MAX";
 $("synergyStatus").textContent=(name||"미발동")+" "+count+"학과 +"+percent+"%"+(name?nextText:"");
 document.querySelectorAll("[data-campus-tab]").forEach(x=>x.classList.toggle("active",x.dataset.campusTab===campusTab));
 document.querySelectorAll("[data-campus-pane]").forEach(x=>x.classList.toggle("active",x.dataset.campusPane===campusTab));
 renderFacilities();
 if(campusTab==="upgrade"){
  $("upgradeCards").innerHTML = getAll()
    .sort((a, b) => cardAtk(b) - cardAtk(a))
    .slice(0, 24)
    .map((c) => cardTile(c))
    .join("");
 }
}
function investCompany(id, n = 1) {
  if (!CMAP.has(id) || S.maxStage < 15) return;
  dailyCheck();
  let done = 0;
  while (done < n && S.companies[id] < 20) {
    let p = companyCost(id);
    if (S.coins < p.coins || S.materials < p.materials) break;
    S.coins -= p.coins;
    S.materials -= p.materials;
    S.companies[id]++;
    done++;
  }
  if (!done) {
    toast("기업 강화 재료 또는 연구비가 부족합니다.", true);
    return;
  }
  S.companyUp += done;
  S.daily.company += done;
  normalizeHP();
  persist();
  syncSoundUI();
render();
  toast(CMAP.get(id).name + " Lv." + S.companies[id]);
}
function openContract(id) {
  if (
    !CMAP.has(id) ||
    S.companies[id] < 20 ||
    companyCard(id) ||
    S.maxStage < 30
  ) {
    toast("메인 30층 · 기업 Lv.20 · 미계약 기업 필요", true);
    return;
  }
  let list = eligibleContracts();
  currentModal = { type: "contract", company: id };
  showModal(
    '<div class="modal-head"><div><h2>' +
      CMAP.get(id).name +
      ' · 계약학과 설립</h2><small>기본 또는 직접 승급한 미스틱 Lv.30만 가능</small></div><button class="close" data-action="close">×</button></div><p class="footnote">설립 시 해당 학과는 메디컬급 계약학과가 됩니다. Lv.30 유지, 일반 슬롯에서 분리. 기업당 1개 계약. 실제 산학협력이 아닌 게임 설정입니다.</p><div class="contract-price">' +
      costChips(CONTRACT_PRICE) +
      "</div>" +
      (list.length
        ? '<div class="contract-pick">' +
          list
            .map(
              (c) =>
                '<div class="equip-slot occupied" style="--tc:' +
                COLORS[1] +
                '">' +
                logo(c) +
                '<div class="info"><div class="tier">미스틱 Lv.30</div><div class="name">' +
                esc(school(c)[0]) +
                '</div><div class="major">' +
                esc(c[2]) +
                "</div>" +
                btn(
                  "convertContract",
                  "계약 체결",
                  S.coins < CONTRACT_PRICE.coins ||
                    S.seals < CONTRACT_PRICE.seals,
                  c[0],
                  'data-company="' + id + '"',
                  "primary sm",
                ) +
                "</div></div>",
            )
            .join("") +
          "</div>"
        : '<div class="empty-state">미스틱 Lv.30 학과가 없습니다. 낮은 티어 학과를 반복 승급해도 됩니다.</div>'),
    false,
  );
}
function convertContract(company, id) {
  let c = MAP.get(id),
    o = c && owned(c);
  if (
    !CMAP.has(company) ||
    !o ||
    o.contract ||
    grade(c) !== 1 ||
    o.level !== 30 ||
    S.companies[company] !== 20 ||
    companyCard(company) ||
    S.maxStage < 30 ||
    S.coins < CONTRACT_PRICE.coins ||
    S.seals < CONTRACT_PRICE.seals
  ) {
    toast("계약학과 조건을 충족하지 않습니다.", true);
    return false;
  }
  S.coins -= CONTRACT_PRICE.coins;
  S.seals -= CONTRACT_PRICE.seals;
  o.contract = company;
  S.equip = S.equip.filter((x) => x !== id);
  S.cslots = Math.max(1, S.cslots);
  if (S.contractEquip.length < S.cslots) S.contractEquip.push(id);
  S.contracts++;invalidateRoster();
  resetHP();
  persist();
  closeModal();
  syncSoundUI();
render();
  toast("계약학과 설립! " + school(c)[0] + " × " + CMAP.get(company).name);
  return true;
}
function expandContract() {
  let p = cslotPrice();
  if (!S.cslots || S.cslots >= 8 || S.coins < p.coins || S.seals < p.seals)
    return;
  S.coins -= p.coins;
  S.seals -= p.seals;
  S.cslots++;
  persist();
  syncSoundUI();
render();
  toast("계약학과 슬롯 확장 " + S.cslots + "/8");
}
function renderIndustry() {
  let cp = stats().companyLevels,
    locked = S.maxStage < 15;
  document.querySelectorAll("[data-industry-tab]").forEach(x=>x.classList.toggle("active",x.dataset.industryTab===industryTab));
  document.querySelectorAll("[data-industry-pane]").forEach(x=>x.classList.toggle("active",x.dataset.industryPane===industryTab));
  $("industrySummary").innerHTML =
    '<div class="support-stat"><small>기업 총 레벨</small><b>' +
    cp +
    ' / 160</b></div><div class="support-stat"><small>계약학과 설립</small><b>' +
    S.contracts +
    ' / 8</b></div><div class="support-stat"><small>기업 연구 보너스</small><b>공격력 +' +
    (cp * B.companies.attack*100).toFixed(1) +
    "%</b></div>";
  $("industryGate").textContent = locked
    ? "메인 15층을 개방하면 기업 육성을 시작할 수 있습니다."
    : "산업 연구단지에서 기업 소재, 계약의 심연에서 계약 인장을 수급하세요.";
  $("companyGrid").innerHTML = COMPANIES.map((x) => {
    let lv = S.companies[x.id],
      p = companyCost(x.id),
      c = companyCard(x.id),
      able =
        !locked && lv < 20 && S.coins >= p.coins && S.materials >= p.materials;
    return (
      '<div class="panel company"><div class="company-top"><div class="company-icon" style="--accent:' +
      x.color +
      '">' +
      x.icon +
      "</div><div><h3>" +
      x.name +
      "</h3><small>" +
      x.area +
      '</small></div><b class="company-level">Lv.' +
      lv +
      '/20</b></div><div class="progress"><div style="width:' +
      (lv / 20) * 100 +
      "%;background:" +
      x.color +
      '"></div></div><div class="company-links">' +
      (lv === 20 ? '<div class="cost-chips"><span class="cost-chip max">최대 Lv.20</span></div>' : costChips(p)) +
      '<div class="btn-row">' +
      btn("invest", "+1", !able, x.id, "", "sm") +
      btn("investMax", "최대 강화", !able, x.id, "", "primary sm") +
      "</div></div>" +
      (c
        ? '<div class="company-contract">' +
          logo(c) +
          '<div><span class="tier" style="--tc:#076565">계약학과</span><b>' +
          esc(school(c)[0]) +
          "</b><small>" +
          esc(c[2]) +
          '</small></div><button class="btn sm" data-card="' +
          c[0] +
          '">상세</button></div>'
        : btn(
            "openContract",
            "계약학과 설립",
            lv < 20 || S.maxStage < 30,
            x.id,
            "",
            "block contract-btn",
          )) +
      "</div>"
    );
  }).join("");
  let p = cslotPrice();
  $("slotExpand").innerHTML =
    S.cslots === 0
      ? "첫 계약학과 설립 시 1칸 개방"
      : S.cslots === 8
        ? "계약학과 슬롯 최대 개방"
        : btn(
            "expandContract",
            "슬롯 확장 · ◈ " + short(p.coins) + " · ✧ " + fmt(p.seals),
            S.coins < p.coins || S.seals < p.seals,
            "",
            "",
            "sm contract-btn",
          );
}
const missions = [];
function ladder(id, title, targets, stat, award, desc) {
  for (let [i, goal] of targets.entries())
    missions.push({
      id: id + goal,
      title: targets.length > 1 ? title + " " + (i + 1) : title,
      goal,
      get: stat,
      reward: {...award(goal,i),coins:Math.min(award(goal,i).coins||0,2000+i*900),shards:3+i*2},
      desc: (desc || title) + " " + fmt(goal),
    });
}
ladder(
  "recruit",
  "대학 모집",
  [1, 10, 30, 100, 250, 500, 1000, 2500, 5000, 10000],
  () => S.draws,
  (v, i) => ({ coins: 350 + v * 130, stones: i >= 3 ? i * 3 : 0 }),
  "누적 뽑기",
);
ladder(
  "collect",
  "전국 대학 도감",
  [5, 10, 25, 50, 100, 200, 500, 1000, 2500, 5000, 10000, 15291],
  () => Object.keys(S.cards).length,
  (v, i) => ({ coins: 1000 + v * 160, stones: i * 2 }),
  "서로 다른 학과 보유",
);
ladder(
  "stage",
  "균열 탐사",
  [3, 5, 8, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 500, 750, 999],
  () => S.maxStage - 1,
  (v, i) => ({
    coins: 800 + v * v * 55,
    stones: i >= 2 ? 4 + i : 0,
    materials: i >= 5 ? 3 * i : 0,
    seals: i >= 7 ? 2 * i : 0,
  }),
  "메인 던전 토벌",
);
ladder(
  "win",
  "던전 토벌",
  [10, 30, 100, 250, 500, 1000, 3000, 10000, 30000, 100000],
  () => S.wins,
  (v, i) => ({ coins: 1000 + v * 80, stones: i * 2 }),
  "누적 승리",
);
ladder(
  "up",
  "학과 연구",
  [1, 5, 15, 30, 60, 100, 200, 400, 800, 1500, 3000],
  () => S.upgrades,
  (v, i) => ({ coins: 500 + v * 250, stones: Math.max(0, i - 1) * 3 }),
  "강화 횟수",
);
ladder(
  "promo",
  "한계를 넘어서",
  [1, 2, 3, 5, 7, 10, 15, 25, 50, 100],
  () => S.promotions,
  (v, i) => ({ coins: 6000 + v * 4500, stones: 5 + i * 3 }),
  "학과 승급 횟수",
);
ladder(
  "mystic",
  "미스틱 수집",
  [1, 2, 4, 8, 12, 20, 40],
  () => getAll().filter((c) => grade(c) === 1 || grade(c) === 9).length,
  (v, i) => ({
    coins: 8000 + v * 9500,
    stones: 8 + i * 2,
    seals: i > 3 ? 2 : 0,
  }),
  "미스틱 및 계약학과 수",
);
ladder(
  "side",
  "특수 던전 탐사",
  [5, 20, 50, 100, 250, 500, 1000, 3000, 10000],
  () => S.sideWins,
  (v, i) => ({ coins: 2000 + v * 180, stones: i * 2, materials: i * 2 }),
  "특수 던전 토벌",
);
ladder(
  "corp",
  "산업의 성장",
  [1, 5, 10, 20, 30, 40, 60, 80, 100, 120, 160],
  () => S.companyUp,
  (v, i) => ({
    coins: 4000 + v * 1100,
    materials: 6 + i * 3,
    seals: i >= 5 ? i : 0,
  }),
  "기업 강화 횟수",
);
ladder(
  "contract",
  "산학 연합",
  [1, 2, 3, 4, 5, 6, 7, 8],
  () => S.contracts,
  (v, i) => ({ coins: 100000 + v * 75000, seals: 10 + i * 3 }),
  "계약학과 설립",
);
ladder(
  "deck",
  "캠퍼스 확장",
  [4, 5, 6, 7, 8],
  () => S.slots,
  (v, i) => ({ coins: 1500 + v * 1200, stones: i * 2 }),
  "일반 장착 슬롯",
);
ladder(
  "power",
  "연구팀 전투력",
  [100, 500, 1000, 3000, 10000, 30000, 100000, 250000, 1000000, 5000000],
  () => stats().power,
  (v, i) => ({ coins: 1000 + v * 3, stones: i * 2 }),
  "전투력 달성",
);
for(const [key,name,goal] of [["mystic","첫 미스틱 획득",1],["medical","첫 메디컬 획득",1],["maxLevel","첫 Lv.30 대학 달성",1],["promoted","승급으로 미스틱 달성",1],["mysticFull","미스틱 Lv.30 대학 5개",5],["syn","동일 대학 시너지 2학과",2],["syn","동일 대학 시너지 8학과",8],["company","첫 기업 최대 레벨 달성",20]]){
 ladder("v3"+key,name,[goal],()=>S.milestones[key],()=>({coins:1800,shards:10}));
}
ladder("rebirth","첫 환생",[1],()=>S.rebirth.count,()=>({coins:2000}));
for(const [rank] of B.ranks)ladder("qc"+rank,"QC TOP "+rank+" 정복",[1],()=>Number(tierClear(S.raids.run,rank)),()=>({coins:2000}));
const dailyDefs = [
["dEarn","연구비 획득",20000,"earned",{coins:1000,shards:10}],
["dGather","강화석·기업 소재 획득",50,"gathered",{coins:1200,shards:8}],
  ["dDraw", "오늘의 입학원서", 10, "draws", { coins: 4500, stones: 1 }],
  ["dWin", "오늘의 전투", 30, "wins", { coins: 4000, stones: 2 }],
  ["dUp", "오늘의 학과 연구", 10, "upgrades", { coins: 3000, stones: 2 }],
  ["dSide", "오늘의 특수 탐사", 10, "side", { coins: 3500, materials: 5 }],
  ["dCompany", "오늘의 기업 연구", 3, "company", { coins: 5000, materials: 6 }],
  ["dPromo", "오늘의 승급", 1, "promotions", { coins: 8000, stones: 4 }],
];
const repeatDefs = [
  ["wins", "토벌 의뢰", 30, { coins: 180 }],
  ["draws", "모집 의뢰", 20, { coins: 350, stones: 1 }],
  ["upgrades", "강화 의뢰", 15, { coins: 300, stones: 1 }],
  ["sideWins", "탐사 의뢰", 20, { coins: 300, materials: 2 }],
];
function missionEntries(mode) {
  dailyCheck();
  if (mode === "daily")
    return dailyDefs.filter(([id,,goal,k])=>S.daily[k]>=goal||!(id==="dSide"&&S.maxStage<3||id==="dCompany"&&(S.maxStage<15||160-stats().companyLevels+S.daily.company<3)||id==="dPromo"&&(S.maxStage<8||!S.milestones.maxLevel))).map(([id, title, goal, k, reward]) => ({
      id,
      title,
      goal,
      desc: "오늘 " + fmt(goal) + (k==="earned"?" 연구비":k==="gathered"?"개":"회"),
      get: () => S.daily[k],
      reward,
      done: S.daily.claimed.includes(id),
      mode,
    }));
  if (mode === "repeat")
    return repeatDefs.map(([id, title, goal, reward]) => ({
      id,
      title,
      goal,
      desc:
        "누적 " +
        fmt(goal) +
        "회마다 반복 수령 · " +
        fmt(S.repeat[id] || 0) +
        "회 수령",
      get: () => Math.max(0, S[id] - (S.repeat[id] || 0) * goal),
      reward,
      done: false,
      mode,
    }));
  return missions.map((x) => ({
    ...x,
    mode: "growth",
    done: S.claimed.includes(x.id),
  }));
}
function missionCard(x) {
  let v = x.get(),
    ready = !x.done && v >= x.goal;
  return (
    '<div class="panel mission ' +
    (ready ? "ready" : "") +
    '"><div class="mission-top"><h3>' +
    x.title +
    '</h3><span class="reward">' +
    rewardText(x.reward) +
    "</span></div><p>" +
    x.desc +
    '</p><div class="progress"><div style="width:' +
    clamp(v / x.goal, 0, 1) * 100 +
    '%"></div></div><div class="mission-foot"><small>' +
    fmt(Math.min(v, x.goal)) +
    " / " +
    fmt(x.goal) +
    "</small>" +
    btn(
      "claimMission",
      x.done ? "완료" : "받기",
      !ready,
      x.id,
      'data-mission="' + x.mode + '"',
      "sm " + (ready ? "primary" : ""),
    ) +
    "</div></div>"
  );
}
function missionRender() {
  if (currentPage !== "missions") return;
  let all = ["growth", "daily", "repeat"].flatMap((mode) =>
      missionEntries(mode),
    ),
    ready = all.filter((x) => !x.done && x.get() >= x.goal);
  let e = missionEntries(missionMode),
    sorted = e
      .filter((x) => !x.done)
      .sort(
        (a, b) =>
          (b.get() >= b.goal) - (a.get() >= a.goal) ||
          b.get() / b.goal - a.get() / a.goal,
      );
  $("missionSummary").textContent =
    "성장 " +
    S.claimed.length +
    "/" +
    missions.length +
    " · 일일 " +
    S.daily.claimed.length +
    "/" +
    missionEntries("daily").length +
    " · 수령 가능 " +
    ready.length +
    "건";
  $("missionGrid").innerHTML =
    sorted.map(missionCard).join("") ||
    '<div class="empty-state">모든 임무를 완료했습니다.</div>';
  $("claimAll").disabled = !ready.length;
  document
    .querySelectorAll("[data-mission-tab]")
    .forEach((x) =>
      x.classList.toggle("active", x.dataset.missionTab === missionMode),
    );
}
function claimMission(mode, id, quiet = false) {
  let x = missionEntries(mode).find((a) => a.id === id);
  if (!x || x.done || x.get() < x.goal) return false;
  let n = 1;
  if (mode === "growth") S.claimed.push(id);
  else if (mode === "daily") S.daily.claimed.push(id);
  else {
    n = Math.floor(x.get() / x.goal);
    S.repeat[id] = (S.repeat[id] || 0) + n;
  }
  let reward = Object.fromEntries(
    Object.entries(x.reward).map(([k, v]) => [k, v * n]),
  );
  addResources(reward,false);
  if (!quiet) {
    persist();
    syncSoundUI();
render();
    toast("임무 보상 " + rewardText(reward));
  }
  return true;
}
function claimAll() {
  let n = 0;
  for (let mode of ["growth", "daily", "repeat"])
    for (let x of missionEntries(mode)) if (claimMission(mode, x.id, true)) n++;
  persist();
  syncSoundUI();
render();
  if (n) toast(n + "종 임무 보상 수령");
}
function draw(n){
 dailyCheck();
 const results=recruit(S,channel,n);
 if(!results.length)return toast("연구비가 부족합니다.",true);
 normalizeHP();persist();syncSoundUI();
render();showResults(results);
}
const CSAT_SUBJECTS = ["국어", "수학", "영어", "탐구 1", "탐구 2"];
const CSAT_PROFILES = [
  { grades: [1, 1, 1, 1, 1], pcts: ["백분위 100", "백분위 100", "절대 1등급", "백분위 99", "백분위 100"], stamp: "ALL 1등급 · 메디컬", headline: "전국 최상위 0.1% · 의치한약수 합격!" },
  { grades: [1, 1, 1, 1, 2], pcts: ["백분위 99", "백분위 99", "절대 1등급", "백분위 98", "백분위 95"], stamp: "미스틱 · 초최상위", headline: "눈부신 최상위권 성적통지표 달성!" },
  { grades: [1, 1, 2, 1, 2], pcts: ["백분위 97", "백분위 96", "절대 2등급", "백분위 96", "백분위 93"], stamp: "레전더리 · 최상위", headline: "화려한 상위 1.5% 성적 달성!" },
  { grades: [1, 2, 2, 2, 2], pcts: ["백분위 96", "백분위 92", "절대 2등급", "백분위 91", "백분위 90"], stamp: "유니크 · 상위권", headline: "우수한 성적으로 합격 통지!" },
  { grades: [2, 2, 2, 3, 2], pcts: ["백분위 89", "백분위 87", "절대 2등급", "백분위 83", "백분위 86"], stamp: "에픽", headline: "탄탄한 실력이 성적표에 기록되었습니다." },
  { grades: [3, 3, 2, 3, 3], pcts: ["백분위 78", "백분위 76", "절대 2등급", "백분위 74", "백분위 73"], stamp: "레어", headline: "성적통지표가 발행되었습니다." },
  { grades: [4, 4, 3, 4, 4], pcts: ["백분위 63", "백분위 61", "절대 3등급", "백분위 59", "백분위 58"], stamp: "언커먼", headline: "성적통지표가 발행되었습니다." },
  { grades: [5, 5, 5, 6, 5], pcts: ["백분위 45", "백분위 43", "절대 5등급", "백분위 38", "백분위 42"], stamp: "커먼", headline: "성적통지표가 발행되었습니다." },
  { grades: [6, 7, 6, 7, 7], pcts: ["백분위 25", "백분위 19", "절대 6등급", "백분위 21", "백분위 17"], stamp: "노멀", headline: "성적통지표가 발행되었습니다." },
];

function renderResultCards(results, instant = false) {
  currentModal = { type: "results", results, phase: "cards" };
  const counts = TIERS.map((_, i) => results.filter((x) => x.t === i).length);
  const sort = [...results].sort((a, b) => a.t - b.t);
  const best = sort[0];
  const prof = CSAT_PROFILES[best.t] || CSAT_PROFILES[8];
  const miniGrades = prof.grades
    .map((g) => `<span class="${g === 1 ? "g1" : ""}">${g}</span>`)
    .join("");
  showModal(
    '<div class="modal-head"><div><h2>' +
      results.length +
      '개 대학 학과 모집 결과</h2><small>최고 등급: <b style="color:' +
      COLORS[best.t] +
      '">' +
      TIERS[best.t] +
      '</b> · 계약학과는 모집되지 않습니다.</small></div><button class="close" data-action="close">×</button></div>' +
      '<div class="csat-mini-bar" style="--tc:' +
      COLORS[best.t] +
      '"><div class="csat-mini-grades"><small style="color:#d6def7;margin-right:4px">수능 성적표</small>' +
      miniGrades +
      '</div><b style="color:#fff">' +
      esc(prof.stamp) +
      " · " +
      esc(school(best.c)[0]) +
      " " +
      esc(best.c[2]) +
      "</b></div>" +
      '<div class="result-counts">' +
      counts
        .map((n, t) =>
          n
            ? '<span style="--tc:' +
              COLORS[t] +
              '" class="tier">' +
              TIERS[t] +
              " " +
              n +
              "</span>"
            : "",
        )
        .join("") +
      '</div><div class="modal-result-grid ' +
      (results.length === 1 ? "single " : "") +
      (instant ? "reveal-skip-mode" : "") +
      '">' +
      sort
        .slice(0, 20)
        .map((r, i) =>
          cardTile(r.c, {
            baseDraw: true,
            i,
            dupe: r.dupe,
            gained: r.gained,
            isTarget: r.isTarget,
            reveal: true,
          }),
        )
        .join("") +
      "</div>" +
      (results.length > 20
        ? '<p class="footnote">상위 20개 표시 · 50개 모두 보유 및 최근 모집 기록에 반영</p>'
        : "") +
      '<div class="btn-row result-actions">' +
      btn("equipResults", "자동 장착", false, "", "", "primary") +
      btn("close", "확인") +
      btn(
        "draw" + results.length,
        "다시 모집 (" + fmt(drawCost(channel, results.length, S.draws)) + ")",
        S.coins < drawCost(channel, results.length, S.draws),
        "",
        "",
        "gold",
      ) +
      "</div>",
  );
  if (!instant) {
    const shown = sort.slice(0, 20);
    shown.forEach((r, i) => {
      revealTimers.push(
        setTimeout(() => {
          playCardPop(r.t);
        }, i * 105 + 40),
      );
    });
  }
}

function showResults(results) {
  const sort = [...results].sort((a, b) => a.t - b.t);
  const best = sort[0];
  const prof = CSAT_PROFILES[best.t] || CSAT_PROFILES[8];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!S.effects || reduced) {
    playCsatClimax(best.t);
    renderResultCards(results, true);
    return;
  }
  currentModal = { type: "results", results, phase: "csat" };
  const examNo =
    "27" +
    String(Math.floor(100000 + (S.draws * 7919 + best.c[1] * 31) % 900000));
  const particleCount = best.t === 0 ? 28 : best.t <= 2 ? 20 : 12;
  const particles = Array.from({ length: particleCount }, (_, idx) => {
    const angle = (idx / particleCount) * Math.PI * 2;
    const dist = (best.t <= 1 ? 165 : 120) + (idx % 3) * 30;
    const px = Math.round(Math.cos(angle) * dist);
    const py = Math.round(Math.sin(angle) * dist);
    return `<i style="--px:${px}px;--py:${py}px;animation-delay:${(idx % 6) * 40}ms"></i>`;
  }).join("");
  const cells = CSAT_SUBJECTS.map(
    (subj, idx) =>
      `<div class="csat-cell" data-csat-idx="${idx}"><span class="subj">${subj}</span><span class="grade-val">?</span><span class="pct-val">&nbsp;</span></div>`,
  ).join("");
  showModal(
    `<div class="modal-head"><div><h2>대학수학능력시험 성적 발표</h2><small>${results.length}회 모집 · 최고 등급 성적통지표 개봉 중…</small></div><button class="close" data-action="close">×</button></div>` +
      `<div class="csat-stage csat-tier-${best.t}" id="csatStage" style="--tc:${COLORS[best.t]}">` +
      `<div class="csat-rays" aria-hidden="true"></div>` +
      `<div class="csat-particles" aria-hidden="true">${particles}</div>` +
      `<div class="csat-card" id="csatCard">` +
      `<div class="csat-header"><div class="csat-kicker">KOREA INSTITUTE FOR CURRICULUM & EVALUATION</div><div class="csat-title">2027학년도 대학수학능력시험 성적통지표</div><div class="csat-meta"><span>수험번호 ${examNo}</span><span>응시 ${results.length}회 모집</span><span>최고 성적 기준</span></div></div>` +
      `<div class="csat-grid">${cells}</div>` +
      `<div class="csat-footer"><div class="csat-best-school">${logo(best.c)}<div style="min-width:0"><b>${esc(school(best.c)[0])}</b><small>${esc(best.c[2])} · ${TIERS[best.t]}</small></div></div><span class="csat-stamp">${esc(prof.stamp)}</span></div>` +
      `</div>` +
      `<div class="csat-headline" id="csatHeadline">${esc(prof.headline)}</div>` +
      `<div class="btn-row result-actions">` +
      `<button class="btn" data-action="skipReveal">건너뛰기</button>` +
      `<button class="btn primary" data-action="showCards" id="openCardsBtn" disabled>성적 확인 중…</button>` +
      `</div></div>`,
  );
  playDrawStart();
  const isHigh = best.t <= 2;
  const times = isHigh
    ? [520, 1040, 1560, 2120, 3140]
    : [440, 880, 1320, 1780, 2260];
  let onesSoFar = 0;
  prof.grades.forEach((g, idx) => {
    if (g === 1) onesSoFar++;
    const onesAtStep = onesSoFar;
    revealTimers.push(
      setTimeout(() => {
        const cell = $("modal").querySelector(`[data-csat-idx="${idx}"]`);
        if (!cell) return;
        cell.classList.remove("charging");
        cell.querySelector(".grade-val").textContent = g + "등급";
        cell.querySelector(".pct-val").textContent = prof.pcts[idx];
        cell.classList.add("flipped", "grade-" + g);
        if (onesAtStep >= 2) $("csatStage")?.classList.add("warming");
        playCsatFlip(g, idx, onesAtStep);
      }, times[idx]),
    );
  });
  if (isHigh) {
    revealTimers.push(
      setTimeout(() => {
        const lastCell = $("modal").querySelector('[data-csat-idx="4"]');
        if (lastCell) lastCell.classList.add("charging");
        playCsatTension(best.t);
      }, 2320),
    );
  }
  const climaxDelay = times[4] + (isHigh ? 440 : 340);
  revealTimers.push(
    setTimeout(() => {
      const stage = $("csatStage");
      const card = $("csatCard");
      const btnOpen = $("openCardsBtn");
      if (!stage || !card) return;
      stage.classList.remove("warming");
      stage.classList.add("climax");
      card.classList.add("revealed");
      playCsatClimax(best.t);
      if (btnOpen) {
        btnOpen.disabled = false;
        btnOpen.textContent = "합격 카드 확인하기 →";
        btnOpen.classList.add("csat-cta-ready");
      }
    }, climaxDelay),
  );
  if (!isHigh) {
    revealTimers.push(
      setTimeout(() => {
        if (currentModal?.type === "results" && currentModal.phase === "csat") {
          renderResultCards(results, false);
        }
      }, climaxDelay + 2400),
    );
  }
}

function renderRecruit() {
  $("totalDraws").textContent = fmt(S.draws) + "회 모집";
  const now = m(),
    cycle = rotation(now),
    b = banner(channel, now),
    odds = oddsHTML(b),
    pity = S.summons[channel];
  cycleDay = cycle.day;
  $("countdown").textContent = countdown(now);
  const hero = $("recruitHero");
  const themeKey = b.odds === B.medical ? "medical" : channel;
  hero.dataset.channel = themeKey;
  const eyebrows = {
    normal: "상시 모집",
    premium: "상시 프리미엄",
    university: "메디컬 대학 픽업",
    field: "계열 픽업",
    medical: "메디컬 특별 픽업",
  };
  const dt = drawTier(S.draws);
  $("bannerEyebrow").textContent = eyebrows[themeKey] || "대학 모집";
  $("bannerCostBadge").textContent =
    dt.remaining !== null
      ? dt.label + " (잔여 " + fmt(dt.remaining) + "회)"
      : dt.label + " · 배너 " + B.summons[channel].cost + "×";
  $("bannerTitle").textContent =
    b.target
      ? b.target.title + " 픽업"
      : b.name + " 모집";
  $("target").innerHTML =
    odds.summary ||
    (channel === "premium"
      ? `<p>메디컬 <b>${B.summons.premium.odds[0]}%</b> · 미스틱 <b>${B.summons.premium.odds[1]}%</b> · 레전더리 <b>${B.summons.premium.odds[2]}%</b></p>`
      : `<p>전국 15,291개 학과 · 10회 레어↑ · ${B.pity}회 레전더리↑</p>`);
  $("oddsList").innerHTML = odds.rows;
  const tabSubs = {
    normal: "상시",
    premium: "상위↑",
    university: cycle.university.title.replace("대학교", "대"),
    field: cycle.field.title,
  };
  $("bannerTabs").innerHTML = Object.entries(B.summons)
    .map(
      ([key, v]) =>
        `<button type="button" data-banner="${key}" class="banner-tab ${key === channel ? "active" : ""} ${key === "university" || key === "field" ? "has-dot" : ""}"><b>${v.name}</b><small>${esc(tabSubs[key])}</small></button>`,
    )
    .join("");
  $("drawOne").innerHTML = `<b>1회 모집</b><span>◈ ${fmt(drawCost(channel, 1, S.draws))}</span>`;
  $("drawTen").innerHTML = `<em>레어↑ 확정</em><b>10회 모집</b><span>◈ ${fmt(drawCost(channel, 10, S.draws))}</span>`;
  $("drawFifty").innerHTML = `<b>50회 모집</b><span>◈ ${fmt(drawCost(channel, 50, S.draws))}</span>`;
  for (const [id, n] of Object.entries(draws)) {
    $(id).disabled = S.coins < drawCost(channel, n, S.draws);
  }
  $("pityBar").style.width = (pity / B.pity) * 100 + "%";
  $("pityText").textContent =
    b.name + " 천장 · 레전더리↑ 확정까지 " + (B.pity - pity) + "회 (" + pity + "/" + B.pity + ")";
  // Always display today's featured pickup university logo floating alongside the banner!
  const pickupCard = cycle.university.sampleCard;
  const emblem = $("pickupEmblem");
  if (emblem) {
    emblem.classList.toggle("is-active", channel === "university");
    $("packLogo").innerHTML = pickupCard ? logo(pickupCard) : "◆";
    $("emblemTag").textContent = channel === "university" ? "PICKUP 중" : "오늘의 대학";
    $("emblemName").textContent = cycle.university.title.replace("대학교", "대");
  }
  let list = S.recent.map((id) => MAP.get(id)).filter(Boolean);
  $("recentList").innerHTML = list.length
    ? list
        .map(
          (c) =>
            '<button class="last-item" data-card="' +
            c[0] +
            '">' +
            logo(c) +
            '<div class="grow"><small>' +
            esc(school(c)[0]) +
            "</small><b>" +
            esc(c[2]) +
            '</b></div><span class="tier" style="--tc:' +
            COLORS[c[3]] +
            '">' +
            TIERS[c[3]] +
            "</span></button>",
        )
        .join("")
    : '<div class="empty-state">아직 뽑기 기록이 없습니다.</div>';
}
function renderCollection() {
  let search = $("search").value.trim().toLowerCase(),
    filter = $("tierFilter").value,
    sort = $("sort").value,
    arr = collectionMode === "owned" ? getAll() : DB.cards.slice();
  if(collectionMode==="known"||collectionMode==="unknown")arr=arr.filter(c=>S.discovered.has(c[0])===(collectionMode==="known"));
 if($("fieldFilter").value)arr=arr.filter(c=>fieldOf(c)===$("fieldFilter").value);
 if (filter !== "all") arr = arr.filter((c) => grade(c) === Number(filter));
  if (search)
    arr = arr.filter((c) =>
      [
        school(c)[0],
        c[2],
        school(c)[1],
        c[4],
        owned(c)?.contract ? CMAP.get(owned(c).contract)?.name : "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(search),
    );
  if (sort === "tier")
    arr.sort(
      (a, b) =>
        rank(grade(a)) - rank(grade(b)) ||
        school(a)[0].localeCompare(school(b)[0], "ko") ||
        a[2].localeCompare(b[2], "ko"),
    );
  else if (sort === "power") arr.sort((a, b) => cardAtk(b) - cardAtk(a));
  else if (sort === "name")
    arr.sort((a, b) => school(a)[0].localeCompare(school(b)[0], "ko"));
  else
    arr.sort(
      (a, b) =>
        (owned(b)?.level || 0) - (owned(a)?.level || 0) ||
        rank(grade(a)) - rank(grade(b)),
    );
  let per = 28,
    pages = Math.max(1, Math.ceil(arr.length / per));
  cpage = clamp(cpage, 1, pages);
  $("collectionSub").textContent =
    fmt(stats().ownedCount) +
    "종 수집 · " +
    fmt(arr.length) +
    "개 검색 결과";
  $("cardGrid").innerHTML = arr.length
    ? arr
        .slice((cpage - 1) * per, cpage * per)
        .map((c) => cardTile(c))
        .join("")
    : '<div class="empty-state wide">조건에 맞는 대학·학과가 없습니다.</div>';
  $("pagination").innerHTML =
    btn("prevPage", "이전", cpage <= 1, "", "", "sm") +
    "<span>" +
    cpage +
    " / " +
    fmt(pages) +
    "</span>" +
    btn("nextPage", "다음", cpage >= pages, "", "", "sm");
  document
    .querySelectorAll("[data-mode]")
    .forEach((x) =>
      x.classList.toggle("active", x.dataset.mode === collectionMode),
    );
}
function detail(c) {
  currentModal = { type: "detail", id: c[0] };
  let o = owned(c),
    eq = isEquipped(c[0]),
    t = grade(c),
    s = school(c),
    p = supportCard(c),
    score =
      c[6] != null
        ? c[6] + " (검토된 실제 기록)"
        : c[7] != null
          ? c[7] + " (대표값 추정)"
          : "수치 없음 · 학교군 추정";
  let note =
    "기본 " +
    TIERS[c[3]] +
    " · " +
    DB.methods[c[5]] +
    " · " +
    (c[8] || "자료 없음") +
    " · " +
    (c[10] || "게임용 분류이며 공식 대학 순위가 아닙니다.") +
    " · " +
    logoInfo(c);
  let actions = "";
  if (o) {
    actions =
      '<div class="btn-row">' +
      btn(
        eq ? "unequip" : "equip",
        eq ? "장착 해제" : t === 9 ? "계약 슬롯 장착" : "일반 슬롯 장착",
        false,
        c[0],
        "",
        "primary",
      ) +
      (o.contract
        ? ""
        : (() => {
            const haveC = extraCopies(c);
            const needS = upgradeShards(c);
            const cant =
              o.level === 30 ||
              S.shards < needS ||
              S.coins < upgradeCost(c);
            const cantDup = o.level === 30 || S.shards < needS || haveC < 1;
            return (
              btn(
                "upgrade",
                "+1 · ◈ " +
                  fmt(upgradeCost(c)) +
                  (needS ? " · ✦ " + fmt(needS) : ""),
                cant,
                c[0],
                "",
                "gold",
              ) +
              btn("upgrade5", "+5", cant, c[0]) +
              btn("upgradeMax", "가능한 만큼 강화", cant, c[0]) +
              btn("duplicate", "중복 강화 (연구비 면제)", cantDup, c[0])
            );
          })()) +
      "</div>";
    if(!o.contract&&o.level<30)actions+='<div class="upgrade-req-strip"><span>강화석 <b>'+fmt(S.shards)+'/'+fmt(upgradeShards(c))+'</b></span><span>중복 카드 <b>'+fmt(extraCopies(c))+'장</b></span><small>중복=연구비 면제(선택)</small><span>다음 강화: ⚔ +<b>'+fmt(cardAtk(c,t,o.level+1)-cardAtk(c,t,o.level))+'</b> · ♥ +<b>'+fmt(cardHP(c,t,o.level+1)-cardHP(c,t,o.level))+'</b></span></div>';
    if (t > 1 && t < 9) {
      let r = promotePrice(c);
      actions +=
        '<div class="promotion-box"><h3>승급 · ' +
        TIERS[t] +
        " → " +
        TIERS[t - 1] +
        "</h3><p>Lv.30 → 다음 티어 Lv.1 (공격·체력 약 +10%, 강화 비용 75% 할인)</p>" +
        btn(
          "promote",
          "승급 · " + rewardText(r),
          !canPromote(c) || S.coins < r.coins || S.stones < r.stones,
          c[0],
          "",
          "primary block",
        ) +
        "</div>";
    }
    if (t === 1)
      actions +=
        '<div class="promotion-box"><h3>계약학과 전환 가능</h3><p>미스틱 Lv.30 + 기업 Lv.20 + 메인 30층</p>' +
        btn(
          "goIndustry",
          "산학협력으로",
          false,
          "",
          "",
          "contract-btn block",
        ) +
        "</div>";
  } else
    actions = btn("goRecruit", "대학 뽑기", false, "", "", "primary block");
  showModal(
    '<div class="modal-head"><h2 class="title-with-info">학과 상세 <button type="button" class="info-btn" data-info="upgrade" aria-label="강화·승급 설명">i</button></h2><button class="close" data-action="close" aria-label="닫기">×</button></div><div class="detail-hero ' +
      (t === 9 ? "contract-card" : "") +
      '" style="--tc:' +
      COLORS[t] +
      '">' +
      logo(c) +
      '<div style="min-width:0"><span class="tier">' +
      tier(c) +
      "</span><h3>" +
      esc(s[0]) +
      " · " +
      esc(s[1]) +
      "</h3><h2>" +
      esc(c[2]) +
      "</h2><small>" +
      esc(c[4]) +
      " · " +
      esc(s[2]) +
      (t === 9 ? " · " + esc(CMAP.get(o.contract).name) + " 계약" : "") +
      '</small></div></div><div class="detail-meta"><div><small>원본 등급 / 현재 등급</small><b>' +
      TIERS[c[3]] + " → " + tier(c) + (o?.promotions ? " (+" + o.promotions + "승급)" : "") +
      "</b></div><div><small>레벨 / 중복 보유</small><b>" +
      (o ? "Lv." + o.level + " / " + o.copies + "장" : "미보유") +
      "</b></div><div><small>공격력</small><b>" +
      short(cardAtk(c)) +
      "</b></div><div><small>체력</small><b>" +
      short(cardHP(c)) +
      "</b></div><div><small>초당 연구비</small><b>" +
      short(cardIncome(c)) +
      "</b></div><div><small>계약학과 제작</small><b>" +
      (t === 9 ? "계약학과 전환 완료" : t === 0 ? "불가 (메디컬)" : t === 1 && o?.level === 30 ? "제작 가능 (미스틱 Lv.30)" : "미스틱 Lv.30 필요") +
      '</b></div><div style="grid-column:1/-1"><small>입결 참고값</small><b>' +
      esc(score) +
      "</b></div>" +
      (eq?"<small>장착 중 · 능력치 100% 적용</small>":o
        ? '<div style="grid-column:1/-1"><small>미장착 연구 지원</small><b>⚔ +' +
          short(p.atk) +
          " · HP +" +
          short(p.hp) +
          " · ◈ +" +
          short(p.inc) +
          "/초</b></div>"
        : "") +
      '</div><details class="compact-help"><summary>입결·로고 출처</summary><div class="detail-note">' +
      esc(note) +
      "</div></details>" +
      actions,
    true,
  );
}
function refreshModal() {
  if (currentModal?.type === "detail") {
    let c = MAP.get(currentModal.id);
    if (c) detail(c);
  }
}
function renderStudent() {
  $("heroPanel").innerHTML = heroPanel(S, stats(), heroTab, statStep);
}
function render() {
  if (currentPage === "hero") renderStudent();
  header();
  syncBattle(true);
  if(["campus","industry"].includes(currentPage))renderDeck();
  missionRender();
  if (currentPage === "recruit") renderRecruit();
  if(currentPage==="collection"){$("collectionInfo").innerHTML=collectionHTML(S);renderCollection()}
 if(currentPage==="rebirth")$("page-rebirth").innerHTML=rebirthPanel(S,stats().eligible,rebirthTab);
 if(currentPage==="raid")showRaid();
  if (currentPage === "campus") renderCampus();
  if (currentPage === "industry") renderIndustry();
  if (currentPage === "settings") {
    $("effects").checked = S.effects;
    syncSoundUI();
    $("logoCoverage").textContent =
      fmt(DB.cards.length) +
      "개 학과 · " +
      LOGO_COUNT +
      "개 대학명 로고. " +
      DB.tierAudit.changed +
      "개 기본 등급 보정. " +
      DB.tierAudit.rule;
  }
}
function exportSave() {
  persist();
  const blob = new Blob([JSON.stringify(snapshot(), null, 2)], {
      type: "application/json",
    }),
    a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "대학키우기_저장데이터.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("저장 데이터를 내보냈습니다.");
}
async function importSave(f) {
  try {
    replaceSave(validate(JSON.parse(await f.text())));
    S.running = true;
    resetEncounter();
    normalizeHP();
    persist();
    syncSoundUI();
render();
    toast("저장 데이터를 불러왔습니다.");
  } catch (e) {
    toast("저장 파일 오류: " + e.message, true);
  }
}
for(const field of fields.keys())$("fieldFilter").add(new Option(field,field));
$("tierFilter").innerHTML += TIERS.map(
  (t, i) => '<option value="' + i + '">' + t + "</option>",
).join("");
document.addEventListener("click", (e) => {
  unlockAudio();
  let b = e.target.closest("button");
  if (!b || b.disabled) return;
  if(expedition&&expedition.phase==="combat"&&!["retreat","qcToggleSpeed","toggleSound"].includes(b.dataset.action))return;
  if(b.dataset.info){e.preventDefault();playTap();openInfoModal(b.dataset.info);return}
 if(b.dataset.banner){playTap();channel=b.dataset.banner;renderRecruit();return}
 if (b.dataset.page) {
    playTap();
    closeModal();
    setPage(b.dataset.page);
    return;
  }
  if (b.dataset.qcBand) {
    playTap();
    qcBand = b.dataset.qcBand;
    showRaid();
    return;
  }
  if (b.dataset.heroTab) {
    playTap();
    heroTab = b.dataset.heroTab;
    renderStudent();
    return;
  }
  if (b.dataset.statStep) {
    playTap();
    statStep = Number(b.dataset.statStep) === 5 ? 5 : 1;
    renderStudent();
    return;
  }
  if (b.dataset.campusTab) {
    playTap();
    campusTab = b.dataset.campusTab;
    renderCampus();
    return;
  }
  if (b.dataset.industryTab) {
    playTap();
    industryTab = b.dataset.industryTab;
    renderIndustry();
    return;
  }
  if (b.dataset.rebirthTab) {
    playTap();
    rebirthTab = b.dataset.rebirthTab;
    $("page-rebirth").innerHTML = rebirthPanel(S, stats().eligible, rebirthTab);
    return;
  }
  if (b.dataset.mode) {
    collectionMode = b.dataset.mode;
    cpage = 1;
    renderCollection();
    return;
  }
  if (b.dataset.missionTab) {
    missionMode = b.dataset.missionTab;
    missionRender();
    return;
  }
  if (b.dataset.card) {
    let c = MAP.get(b.dataset.card);
    if (c) detail(c);
    return;
  }
  let id = b.dataset.id;
  switch (b.dataset.action) {
    case "startQc": {
      const exp = startExpedition(S, stats(), qcHelpers);
      if (!exp) return toast("계약학과 1개 이상 설립 후 QC 원정을 시작할 수 있습니다.", true);
      expedition = exp;
      qcSearch = "";
      playTap();
      showRaid();
      window.scrollTo(0, 0);
      break;
    }
    case "qcBossBan":
      if (chooseBossBan(expedition, id)) {
        playTap();
        showRaid();
      }
      break;
    case "qcTactBan":
      if (toggleTacticalBan(S, expedition, id)) {
        playTap();
        showRaid();
      } else {
        toast("최소 1장의 출전 가능 학과는 남겨야 합니다.", true);
      }
      break;
    case "qcTogglePick":
      if (togglePick(S, expedition, id)) {
        playTap();
        showRaid();
      } else {
        toast("장착 슬롯 한도에 도달했거나 밴된 학과입니다.", true);
      }
      break;
    case "qcAutoMinimal":
      autoDraft(S, expedition, "minimal", qcHelpers);
      playTap();
      showRaid();
      break;
    case "qcAutoSynergy":
      autoDraft(S, expedition, "synergy", qcHelpers);
      playTap();
      showRaid();
      break;
    case "qcAutoMax":
      autoDraft(S, expedition, "max", qcHelpers);
      playTap();
      showRaid();
      break;
    case "qcAutoClear":
      autoDraft(S, expedition, "clear", qcHelpers);
      playTap();
      showRaid();
      break;
    case "qcStartFight":
      if (!commitDraft(S, expedition, qcHelpers, m())) {
        toast("보스 밴 선택과 최소 1장 이상 학과 픽을 완료하세요.", true);
        break;
      }
      playCombat("special", true);
      showRaid();
      window.scrollTo(0, 0);
      break;
    case "qcNextStage":
      nextStage(S, expedition, qcHelpers);
      qcSearch = "";
      playTap();
      showRaid();
      window.scrollTo(0, 0);
      break;
    case "qcToggleSpeed":
      if (expedition?.phase === "combat" && expedition.fight) {
        const now = m();
        expedition.speed = expedition.speed === 2 ? 1 : 2;
        expedition.fight.start = now - (expedition.fight.elapsed * 1000) / expedition.speed;
        playTap();
        showRaid();
      }
      break;
    case "qcAbandon":
      if (expedition) {
        expedition.phase = "defeat";
        expedition.endReason = "원정을 직접 종료했습니다.";
        persist();
        showRaid();
      }
      break;
    case "raidList":
      expedition = null;
      showRaid();
      break;
    case "retreat":
      endRaid("원정 포기");
      break;
 case "rebirth":{
 if(!S.contracts)return;
 currentModal={type:"rebirth"};
 showModal(rebirthConfirmModal(S,stats().eligible),true);
 break;
 }
 case "confirmRebirth":{
 if(!S.contracts)return;
 const old=S,eligible=stats().eligible;
 replaceSave(reborn(S,makeNew(),eligible));resetHP();
 if(!persist()){replaceSave(old);return toast("저장 실패 · 환생 취소",true)}
 closeModal();resetEncounter();combatClock=0;tickTime=m();setPage("battle");toast("환생 완료 · 누적 "+S.rebirth.totalPoints+"점");break;
 }
    case "strike":
    case "special":
      combat(b.dataset.action);
      break;
    case "statSheet":
      playTap();
      openStatSheet();
      break;
    case "menu":
      openMenu();
      break;
    case "dungeons":
      openDungeons();
      break;
    case "mode":
      closeModal();
      if (id !== S.mode) selectMode(id);
      break;
    case "job":
    case "talent":
    case "talent5":
    case "relic": {
      const oldHealth = stats().hp;
      if (!changeHero(S, b.dataset.action, id)) break;
      if (b.dataset.action === "talent" || b.dataset.action === "talent5") playUpgrade();
      const health = S.playerHP;
      normalizeHP();
      S.playerHP = Math.max(1, Math.round((health / oldHealth) * stats().hp));
      persist();
      syncSoundUI();
render();
      break;
    }
    case "toggleSound":
      S.sound = S.sound === false;
      syncSoundUI();
      if (S.sound) playTap();
      persist();
      toast(S.sound ? "효과음 켜짐" : "효과음 꺼짐");
      break;
    case "skipReveal":
      playTap();
      if (currentModal?.type === "results") renderResultCards(currentModal.results, true);
      break;
    case "showCards":
      playTap();
      if (currentModal?.type === "results") renderResultCards(currentModal.results, false);
      break;
    case "draw1":
      draw(1);
      break;
    case "draw10":
      draw(10);
      break;
    case "draw50":
      draw(50);
      break;
    case "goRecruit":
      closeModal();
      setPage("recruit");
      break;
    case "goCollection":
      closeModal();
      setPage("collection");
      break;
    case "goCampus":
      closeModal();
      setPage("campus");
      break;
    case "goIndustry":
      closeModal();
      setPage("industry");
      break;
    case "goMissions":
      closeModal();
      setPage("missions");
      break;
    case "autoEquip":
      autoEquip();
      break;
    case "equipResults":
      autoEquip();
      closeModal();
      break;
    case "equip":
      equipCard(id);
      break;
    case "unequip":
      unequip(id);
      break;
    case "upgrade":
      upgrade(id, 1);
      break;
    case "upgrade5":
      upgrade(id, 5);
      break;
    case "upgradeMax":
      upgrade(id, 30);
      break;
    case "duplicate":
      upgrade(id, 1, true);
      break;
    case "promote":
      promote(id);
      break;
    case "facility":
      facility(id);
      break;
    case "invest":
      investCompany(id, 1);
      break;
    case "investMax":
      investCompany(id, 20);
      break;
    case "openContract":
      openContract(id);
      break;
    case "convertContract":
      if (confirm("선택한 미스틱 학과를 계약학과로 전환할까요?"))
        convertContract(b.dataset.company, id);
      break;
    case "expandContract":
      expandContract();
      break;
    case "claimMission":
      claimMission(b.dataset.mission, id);
      break;
    case "claimAll":
      claimAll();
      break;
    case "prevPage":
      cpage--;
      renderCollection();
      break;
    case "nextPage":
      cpage++;
      renderCollection();
      break;
    case "close":
      closeModal();
      break;
    case "exportSave":
      exportSave();
      break;
    case "importSave":
      $("saveFile").click();
      break;
    case "reset":
      if (confirm("전체 진행 상황을 초기화할까요?")) {
        replaceSave(makeNew());
        resetEncounter();
        resetHP();
        persist();
        setPage("battle");
        toast("게임 초기화");
      }
      break;
  }
});
$("modalBack").addEventListener("click", (e) => {
  if (e.target === $("modalBack")) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
  if (
    currentPage !== "battle" ||
    $("modalBack").classList.contains("open") ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.target.closest("input,select,textarea,[contenteditable]")
  )
    return;
  if (
    e.code === "Space" &&
    e.target.matches("button:focus-visible") &&
    e.target.id !== "strike"
  )
    return;
  if (e.code === "Space" || e.code === "KeyQ") {
    e.preventDefault();
    if (!e.repeat) combat(e.code === "Space" ? "strike" : "special");
  }
});
for (let id of ["search", "tierFilter","fieldFilter", "sort"])
  $(id).addEventListener(id === "search" ? "input" : "change", () => {
    cpage = 1;
    renderCollection();
  });
$("effects").addEventListener("change", (e) => {
  S.effects = e.target.checked;
  persist();
});
$("soundOpt").addEventListener("change", (e) => {
  S.sound = e.target.checked;
  syncSoundUI();
  if (S.sound) playTap();
  persist();
});
$("saveFile").addEventListener("change", (e) => {
  if (e.target.files[0]) importSave(e.target.files[0]);
  e.target.value = "";
});
const qcHelpers = {
  MAP,
  school,
  owned,
  cardAtk,
  grade,
  synergy,
  permanent,
  bonuses,
  companiesCfg: B.companies,
  logo,
};
$("page-raid").addEventListener("input", (e) => {
  if (e.target.id === "qcSearch" && expedition?.phase === "draft") {
    qcSearch = e.target.value;
    const pos = e.target.selectionStart;
    showRaid();
    const inp = $("qcSearch");
    if (inp) {
      inp.focus({ preventScroll: true });
      if (pos != null) inp.setSelectionRange(pos, pos);
    }
  }
});
function showRaid(){
 const live=!!expedition&&expedition.phase==="combat";
 document.body.classList.toggle("raiding",live);
 if(!expedition){$("page-raid").innerHTML=raidList(S,qcBand);return;}
 if(expedition.phase==="draft"){$("page-raid").innerHTML=raidDraftPanel(S,expedition,qcHelpers,qcSearch);return;}
 $("page-raid").innerHTML=raidCombatPanel(expedition,qcHelpers);
}
function endRaid(reason){
 if(!expedition||expedition.phase!=="combat")return;
 const f=expedition.fight;
 if(f){
  f.result=reason||"원정 종료";
  S.raids.best[f.boss.id]=Math.max(S.raids.best[f.boss.id]||0,f.damage||0);
 }
 expedition.phase="defeat";
 expedition.endReason=reason||"원정이 종료되었습니다.";
 persist();showRaid();
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)endRaid("이탈 종료")});
let lastRefresh = m();
setInterval(() => {
  let now = m(),
    dt = clamp((now - tickTime) / 1000, 0, 28800);
  tickTime = now;
  addResources({coins:stats().inc*dt});
 if(expedition&&expedition.phase==="combat"){
  const before=expedition.fight.elapsed;
  advanceExpedition(expedition,now,B.raidTime);
  if(expedition.phase==="stageClear"||expedition.phase==="victory"){
   const f=expedition.fight;
   const gained=settleExpeditionClear(S,f.boss,f.damage);
   if(expedition.phase==="victory"||gained.length)playPromote();
   else playUpgrade();
   if(gained.length)toast(gained[0]);
   persist();showRaid();
  } else if(expedition.phase==="defeat"){
   const f=expedition.fight;
   if(f)S.raids.best[f.boss.id]=Math.max(S.raids.best[f.boss.id]||0,f.damage||0);
   persist();showRaid();
  } else if(before!==expedition.fight.elapsed){
   showRaid();
  }
  header();if(now-savedAt>=3000)persist();return;
 }

  if (S.equip.length || S.contractEquip.length) {
    combatClock += dt * stats().attackSpeed;
    let n = 0;
    while (combatClock >= 1 && n++ < 20) {
      combatClock--;
      combat();
    }
    if (combatClock > 20) combatClock = 0;
  } else combatClock = 0;
  header();
  if (now - lastRefresh > 2000) {
    dailyCheck();
    if (currentPage === "industry") renderIndustry();
    if (currentPage === "campus") renderFacilities();
    if (currentPage === "missions") missionRender();
    if(currentPage==="rebirth")$("page-rebirth").innerHTML=rebirthPanel(S,stats().eligible,rebirthTab);
    lastRefresh = now;
  }
  if (now - savedAt >= 3000) persist();
}, 100);
window.addEventListener("pagehide", persist);
window.addEventListener("beforeunload", persist);
syncSoundUI();
render();
persist();
if (offline)
  showModal(
    '<div class="modal-head"><h2>미접속 보상</h2><button class="close" data-action="close">×</button></div><div class="detail-meta"><div><small>미접속 시간</small><b>' +
      Math.floor(offline.elapsed / 60) +
      "분</b></div><div><small>획득 연구비</small><b>◈ " +
      fmt(offline.income + offline.bonus) +
      "</b></div><div><small>자동 토벌</small><b>" +
      fmt(offline.won) +
      "회</b></div>" +
      (offline.resource
        ? "<div><small>" +
          RN[offline.resource] +
          "</small><b>" +
          fmt(offline.quantity) +
          "</b></div>"
        : "") +
      "</div>" +
      btn("close", "확인", false, "", "", "primary block"),
    true,
  );
