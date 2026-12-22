import { jobs } from "./hero.js";
import { short } from "./utils.js";

// Manual actions share one moving target. CSS and hit testing sample the same clock.
const meter = document.querySelector("#timing");
const marker = document.querySelector("#marker");
const strike = document.querySelector("#strike");
const special = document.querySelector("#special");
const combo = document.querySelector("#combo");
const arena = document.querySelector("#arena");
const hint = document.querySelector("#skillHint");
const sweepMs = 1050;
const maxCharge = 6;
const targetRadius = 0.14;

let charge = 0;
let chain = 0;
let turns = 0;
let shield = 0;
let elapsed = 0;
let started = 0;
let usedSweep = -1;
let frame;
let active = false;
let boss = false;
let effects = true;
let feedback = "";
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

meter.style.setProperty("--target", targetRadius * 100 + "%");

function timing() {
  const time = elapsed + (active ? performance.now() - started : 0);
  const sweep = Math.floor(time / sweepMs);
  const phase = (time % sweepMs) / sweepMs;
  const position = sweep % 2 ? 1 - phase : phase;
  return { sweep, position, perfect: Math.abs(position - 0.5) <= targetRadius };
}

function animateMeter() {
  const { sweep, position, perfect } = timing();
  const spent = sweep === usedSweep;
  marker.style.left = position * 100 + "%";
  meter.classList.toggle("spent", spent);
  meter.classList.toggle("on-target", perfect && !spent);
  if (strike.disabled !== spent) strike.disabled = spent;
  const message = spent ? feedback : "중앙에 맞춰 타격";
  if (hint.textContent !== message) hint.textContent = message;
  frame = requestAnimationFrame(animateMeter);
}

function updateSkills() {
  special.disabled = !active || charge < maxCharge;
  document.querySelector("#charge").textContent =
    charge === maxCharge ? "준비 완료" : charge + " / " + maxCharge;
  special.style.setProperty("--charge", (charge / maxCharge) * 100 + "%");
  combo.textContent = chain ? chain + " COMBO" : "타이밍 공격";
  const warning = boss && turns % 5 === 4;
  arena.classList.toggle("warning", warning && !shield);
  document.querySelector("#battleCue").textContent = shield
    ? "방어 " + shield + "회"
    : warning
      ? "강타! 중앙 타격으로 반격"
      : "";
}

export function syncSkills(running, isBoss, showEffects) {
  boss = isBoss;
  effects = showEffects;
  arena.classList.toggle("still", !effects || !running);
  if (running !== active) {
    if (running) {
      active = true;
      started = performance.now();
      animateMeter();
    } else {
      elapsed += performance.now() - started;
      active = false;
      cancelAnimationFrame(frame);
      strike.disabled = true;
      hint.textContent = "전투 정지";
    }
  }
  updateSkills();
}

export function resetEncounter(keepCharge = false) {
  turns = 0;
  shield = 0;
  if (!keepCharge) {
    chain = 0;
    charge = 0;
    usedSweep = -1;
    elapsed = 0;
    started = performance.now();
  }
}

export function skillAttack(kind, job, bonus = {}) {
  if (!active) return;
  const timingMult = bonus.timingMult || 1;
  const ultimateMult = bonus.ultimateMult || 1;
  if (kind === "special") {
    if (charge !== maxCharge) return;
    charge = 0;
    shield = job === "ward" ? 2 : 1;
    const factor = Number(
      ((job === "arcane" ? 3.0 : 2.0) * ultimateMult).toFixed(2),
    );
    return {
      factor,
      label: jobs[job].skill + " ×" + factor.toFixed(1),
      ultimate: true,
      burst: true,
    };
  }
  const { sweep, perfect } = timing();
  if (sweep === usedSweep) return;
  usedSweep = sweep;
  chain = perfect ? chain + 1 : 0;
  charge = Math.min(maxCharge, charge + (perfect ? 2 : 1));
  const counter = perfect && boss && turns % 5 === 4 && !shield;
  if (counter) shield = 1;
  const base = perfect ? 0.8 + Math.min(3, chain - 1) * 0.15 : 0.3;
  const factor = Number((base * timingMult).toFixed(2));
  feedback = counter
    ? "반격 성공! ×" + factor.toFixed(2)
    : perfect
      ? "완벽! ×" + factor.toFixed(2)
      : "보조 타격 ×" + factor.toFixed(2);
  strike.disabled = true;
  return {
    factor,
    label: counter ? "반격" : perfect ? "PERFECT" : "",
    burst: perfect,
  };
}

// A boss banks its fourth hit for the fifth, keeping idle damage over five turns equal.
export function incomingDamage(enemy, dr = 0) {
  turns++;
  if (enemy.boss && turns % 5 === 4) return 0;
  const heavy = enemy.boss && turns % 5 === 0;
  const raw = shield ? 0 : enemy.atk * (heavy ? 2 : 1);
  const damage = raw ? Math.max(1, Math.round(raw * (1 - dr))) : 0;
  if (shield) shield--;
  if (active && (heavy || !damage)) {
    const notice = document.createElement("span");
    notice.className = "damage incoming";
    notice.textContent = damage ? "강타 −" + short(damage) : "방어!";
    arena.append(notice);
    setTimeout(() => notice.remove(), 640);
  }
  return damage;
}

export function showHit(damage, attack, killed, critical, job) {
  if (!active || (!effects && !attack)) return;
  const number = document.createElement("span");
  number.className = "damage" + (critical || attack?.burst ? " critical" : "");
  number.textContent = killed
    ? (attack?.label ? attack.label + " · " : "") + "격파!"
    : [
        attack?.ultimate ? attack.label : critical ? "치명타" : attack?.label,
        "−" + short(damage),
      ]
        .filter(Boolean)
        .join(" ");
  number.classList.toggle("manual", !!attack);
  number.classList.toggle("victory", killed);
  // Preserve the skill readout if an automatic hit lands in the same instant.
  const previous = arena.querySelector(".damage:not(.incoming)");
  if (attack || killed || !previous?.classList.contains("manual")) {
    previous?.remove();
    arena.append(number);
    setTimeout(() => number.remove(), 640);
  }
  if (!effects || reduced.matches || document.hidden) return;
  playAttack(job, attack, killed);
}

function playAttack(job, attack, killed) {
  const student = document.querySelector("#heroLogo");
  const mob = document.querySelector("#enemyMob");
  const source = student.getBoundingClientRect();
  const target = mob.getBoundingClientRect();
  const bounds = arena.getBoundingClientRect();
  const reach = target.left + target.width / 2 - source.left - source.width / 2;
  const size = target.width;
  const ultimate = attack?.ultimate;
  const strong = attack?.burst;
  const duration = ultimate ? 660 : strong ? 400 : 300;
  const layer = document.createElement("div");
  layer.className = "attack-fx " + job + (ultimate ? " ultimate" : "");
  layer.setAttribute("aria-hidden", "true");
  layer.style.left = source.left + source.width / 2 - bounds.left + "px";
  layer.style.top = target.top + target.height / 2 - bounds.top + "px";
  layer.style.width = reach + "px";
  layer.style.fontSize = size * (ultimate ? 1.28 : strong ? 1 : 0.76) + "px";
  arena.append(layer);

  function particle(name, frames, delay = 0, length = 1) {
    const part = document.createElement("i");
    part.className = name;
    layer.append(part);
    part.animate(frames, {
      duration: duration * length,
      delay: duration * delay,
      easing: "ease-out",
      fill: "both",
    });
  }

  const lunge =
    job === "arcane"
      ? "0 -10px"
      : job === "ward"
        ? "8px 0"
        : reach * (ultimate ? 0.45 : 0.16) + "px 0";
  student.animate(
    [
      { translate: "0" },
      { translate: lunge, offset: 0.32 },
      { translate: "0" },
    ],
    duration,
  );
  if (job === "blade") {
    particle("edge", [
      { left: "10%", transform: "rotate(38deg) scale(.25)", opacity: 0 },
      {
        left: "88%",
        transform: "rotate(15deg) scale(1)",
        opacity: 1,
        offset: 0.42,
      },
      { left: "113%", transform: "rotate(-28deg) scale(1.2)", opacity: 0 },
    ]);
    if (strong)
      particle(
        "edge cross",
        [
          { transform: "rotate(-60deg) scale(.2)", opacity: 0 },
          { transform: "rotate(-105deg) scale(1.25)", opacity: 1 },
          { transform: "rotate(-150deg) scale(1.55)", opacity: 0 },
        ],
        0.18,
        0.8,
      );
  } else if (job === "arcane") {
    const count = ultimate ? 7 : strong ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const spread = i - (count - 1) / 2;
      particle(
        "comet",
        [
          {
            left: ultimate ? 65 + spread * 12 + "%" : "0%",
            top: ultimate ? "-1.3em" : "0em",
            transform: "rotate(0) scale(.3)",
          },
          {
            left: ultimate ? 80 + spread * 10 + "%" : "55%",
            top: spread * 0.24 - 0.3 + "em",
            transform: "rotate(110deg) scale(1.1)",
            opacity: 1,
          },
          {
            left: 100 + spread * 5 + "%",
            top: ".15em",
            transform: "rotate(220deg) scale(.5)",
            opacity: 0,
          },
        ],
        i * 0.06,
        0.64,
      );
    }
  } else {
    particle("aegis", [
      { transform: "scale(.35)", opacity: 0 },
      { transform: "scale(1.1)", opacity: 0.94, offset: 0.25 },
      { transform: "scale(1.22)", opacity: 0 },
    ]);
    for (let i = 0; i < (ultimate ? 3 : 1); i++)
      particle(
        "wave",
        [
          { left: "12%", transform: "scale(.25)", opacity: 0 },
          { left: "65%", transform: "scale(.92)", opacity: 1, offset: 0.5 },
          { left: "104%", transform: "scale(1.25)", opacity: 0 },
        ],
        i * 0.16,
        0.7,
      );
  }
  particle(
    "impact",
    [
      { transform: "scale(.05)", opacity: 1 },
      { transform: "scale(1)", opacity: 0 },
    ],
    0.32,
    0.68,
  );
  if (strong) {
    for (let i = 0; i < (ultimate ? 12 : 6); i++) {
      const angle = i * (ultimate ? 30 : 60);
      particle(
        "spark",
        [
          { transform: `rotate(${angle}deg) translateX(.12em)`, opacity: 1 },
          {
            transform: `rotate(${angle}deg) translateX(.85em) scale(.25)`,
            opacity: 0,
          },
        ],
        0.32,
        0.68,
      );
    }
  }
  if (!killed)
    mob.animate(
      [
        { transform: "none" },
        {
          transform: `translateX(${strong ? 16 : 6}px) rotate(6deg)`,
          filter: "brightness(1.65)",
          offset: 0.25,
        },
        { transform: "none" },
      ],
      { duration: 220, delay: duration * 0.25 },
    );
  setTimeout(() => layer.remove(), duration * 1.12);
}
