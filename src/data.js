import { ODDS } from "./config.js";

async function loadJson(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok)
    throw new Error(`데이터를 불러올 수 없습니다 (${response.status})`);
  return response.json();
}

export const [DB, LOGO] = await Promise.all([
  loadJson("../data/universities.json"),
  loadJson("../data/logos.json"),
]);

export const MAP = new Map(DB.cards.map((c) => [c[0], c])),
  POOLS = ODDS.map((_, t) => DB.cards.filter((c) => c[3] === t)),
  LOGO_COUNT = Object.keys(LOGO.map).length;
export const school = (card) => DB.schools[card[1]];

export function getLogo(card) {
  const imageId = LOGO.map[school(card)[0]];
  const filename = LOGO.images[imageId];
  return filename
    ? new URL(`../assets/logos/${filename}`, import.meta.url).href
    : null;
}
