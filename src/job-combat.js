// Shared passive job mechanics. No DOM or save dependencies.
export function attackSequence(stats, enemyHP, base = stats.atk, random = Math.random) {
  const critical = random() * 100 < stats.critical;
  const hits = [{damage: Math.round(base * (critical ? stats.multiplier : 1)), kind: critical ? "crit" : "normal"}];
  if (stats.job === "blade" && critical) {
    hits.push({damage: Math.round(base), kind:"follow"}, {damage: Math.round(base), kind:"follow"});
  } else if (stats.job === "arcane") {
    hits.push({damage: Math.max(1, Math.round(Math.min(enemyHP * .03, base * 3))), kind:"magic"});
  }
  return hits;
}
export function counterDamage(stats, base = stats.atk) {
  return stats.job === "ward" ? Math.round(base * 1.5) : 0;
}
export function landHits(hits, remaining) {
  const landed = [];
  for (const h of hits) {
    if (remaining <= 0) break;
    const damage = Math.min(remaining, Math.max(0, h.damage));
    if (!damage) continue;
    landed.push({...h, damage});
    remaining -= damage;
  }
  return {remaining, hits:landed, damage:landed.reduce((n,h)=>n+h.damage,0)};
}
// Expected damage is an approximation for offline farming and draft previews.
export function expectedAttack(stats, enemyHP, base = stats.atk) {
  const p = (stats.critical || 0) / 100;
  return base * (1 + p * ((stats.multiplier || 1) - 1 + (stats.job === "blade" ? 2 : 0))) +
    (stats.job === "arcane" ? Math.min(enemyHP * .03, base * 3) : 0);
}
export function expectedTurns(stats, enemyHP) {
  const base = expectedAttack(stats, enemyHP * .5);
  const counter = counterDamage(stats);
  return Math.max(1, Math.ceil((enemyHP + counter) / Math.max(1, base + counter)));
}
