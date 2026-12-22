import { short } from "./utils.js";

const arena = document.querySelector("#arena");
const cue = document.querySelector("#battleCue");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let turns = 0;
let active = false;
let effects = true;

export function syncCombat(running, isBoss, showEffects) {
  active = running;
  effects = showEffects;
  arena.classList.toggle("still", !effects || !running);
  const warning = running && isBoss && turns % 5 === 4;
  arena.classList.toggle("warning", warning);
  cue.textContent = warning ? "강타 준비" : "";
}

export function resetEncounter() {
  turns = 0;
}

// Retain automatic boss heavy hits and their existing average damage.
export function incomingDamage(enemy, dr = 0) {
  turns++;
  if (enemy.boss && turns % 5 === 4) return 0;
  const heavy = enemy.boss && turns % 5 === 0;
  const damage = Math.max(1, Math.round(enemy.atk * (heavy ? 2 : 1) * (1 - dr)));
  if (active && effects && heavy) {
    const notice = document.createElement("span");
    notice.className = "damage incoming";
    notice.textContent = "강타 −" + short(damage);
    arena.append(notice);
    setTimeout(() => notice.remove(), 640);
  }
  return damage;
}

export function showHit(damage, killed, critical, job) {
  if (!active || !effects) return;
  const number = document.createElement("span");
  number.className = "damage" + (critical ? " critical" : "");
  number.textContent = killed ? "격파!" : (critical ? "치명타 " : "") + "−" + short(damage);
  number.classList.toggle("victory", killed);
  arena.querySelector(".damage:not(.incoming)")?.remove();
  arena.append(number);
  setTimeout(() => number.remove(), 640);
  if (reduced.matches || document.hidden) return;
  playAttack(job, critical, killed);
}

function playAttack(job, strong, killed) {
  const student = document.querySelector("#heroLogo");
  const mob = document.querySelector("#enemyMob");
  const source = student.getBoundingClientRect();
  const target = mob.getBoundingClientRect();
  const bounds = arena.getBoundingClientRect();
  const reach = target.left + target.width / 2 - source.left - source.width / 2;
  const size = target.width;
  const duration = strong ? 400 : 300;
  const layer = document.createElement("div");
  layer.className = "attack-fx " + job;
  layer.setAttribute("aria-hidden", "true");
  layer.style.left = source.left + source.width / 2 - bounds.left + "px";
  layer.style.top = target.top + target.height / 2 - bounds.top + "px";
  layer.style.width = reach + "px";
  layer.style.fontSize = size * (strong ? 1 : 0.76) + "px";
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
        : reach * 0.16 + "px 0";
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
    const count = strong ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const spread = i - (count - 1) / 2;
      particle(
        "comet",
        [
          {
            left: "0%",
            top: "0em",
            transform: "rotate(0) scale(.3)",
          },
          {
            left: "55%",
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
    for (let i = 0; i < 1; i++)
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
    for (let i = 0; i < 6; i++) {
      const angle = i * 60;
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
