// Bounds in the 700 × 700 design grid of the transparent enemy atlas.
const enemies = {
  main: [
    ["과제의 서", 7, 18, 144, 141],
    ["잉크 슬라임", 146, 17, 272, 140],
    ["논문 사서", 282, 23, 410, 139],
    ["지각 알람", 417, 25, 540, 140],
    ["마법 학장", 541, 3, 700, 145],
  ],
  research: [
    ["황금 슬라임", 6, 169, 125, 274],
    ["광부 두더지", 145, 171, 256, 279],
    ["보석 박쥐", 264, 167, 410, 272],
    ["탐욕의 상자", 417, 170, 535, 276],
    ["황금 거신", 542, 147, 700, 281],
  ],
  promotion: [
    ["저주받은 시험지", 2, 298, 129, 412],
    ["감시의 눈", 131, 292, 273, 414],
    ["벚꽃 여우", 274, 286, 408, 413],
    ["환영 가면", 410, 288, 531, 418],
    ["시험장 무신", 531, 282, 700, 414],
  ],
  industry: [
    ["정찰 드론", 4, 435, 140, 541],
    ["방전 코일", 147, 425, 267, 546],
    ["폭주 기어", 271, 438, 394, 538],
    ["기계 사냥개", 400, 434, 531, 542],
    ["철갑 중장기", 539, 419, 700, 545],
  ],
  contract: [
    ["심연의 불씨", 6, 560, 124, 682],
    ["망각의 눈", 128, 561, 257, 685],
    ["그림자 집행자", 260, 565, 386, 685],
    ["봉인의 가고일", 386, 564, 524, 684],
    ["계약의 흑룡", 524, 547, 700, 691],
  ],
};

const locations = {
  main: ["캠퍼스 광장", "마법 도서관"],
  research: ["황금 갱도", "용암 동굴"],
  promotion: ["구름 신전", "벚꽃 궁전"],
  industry: ["에너지 코어", "용광로"],
  contract: ["망각의 문", "붉은 왕좌"],
};

const tiles = {
  main: [-1, 8],
  research: [0, 1],
  promotion: [2, 3],
  industry: [4, 5],
  contract: [6, 7],
};
const light = [
  "none",
  "none",
  "sepia(.35) saturate(1.45) hue-rotate(-24deg)",
  "hue-rotate(32deg) brightness(.82)",
  "saturate(1.45) brightness(.83)",
];
const variants = ["", "정예 ", "고대 ", "환영 "];

export function encounter(mode, stage) {
  const group = Math.floor((stage - 1) / 5);
  const floor = (stage - 1) % 5;
  const boss = floor === 4;
  const index = boss ? 4 : (floor + group) % 4;
  const variant = group % variants.length;
  const room = (floor + group) % 2;
  const [name, left, top, right, bottom] = enemies[mode][index];
  return {
    boss,
    floor,
    variant,
    room,
    name: variants[variant] + name,
    place: locations[mode][room],
    left,
    top,
    width: right - left,
    height: bottom - top,
  };
}

function backdrop(tile) {
  if (tile < 0)
    return "background-image:url(./assets/campus.png);background-size:cover;background-position:center";
  const x = (tile % 3) * 49 + 1;
  const y = Math.floor(tile / 3) * 49 + 1;
  return `background-image:url(./assets/lands.png);background-size:312% 312%;background-position:${x}% ${y}%`;
}

export function scenePreview(mode) {
  return backdrop(tiles[mode][0]);
}

let lastScene;
export function setScene(mode, stage, enemy) {
  const key = mode + stage;
  if (lastScene === key) return;
  lastScene = key;
  const arena = document.querySelector("#arena");
  const landscape = arena.querySelector(".landscape");
  const mob = arena.querySelector("#enemyMob");
  const { left, top, width, height, variant, room, floor } = enemy;
  arena.classList.toggle("boss", enemy.boss);
  landscape.style.cssText = backdrop(tiles[mode][room]);
  landscape.style.filter = light[floor];
  mob.style.setProperty("--variant", `hue-rotate(${variant * 55}deg)`);
  mob.style.setProperty("--size", `${70000 / width}% ${70000 / height}%`);
  mob.style.setProperty(
    "--pos",
    `${(100 * left) / (700 - width)}% ${(100 * top) / (700 - height)}%`,
  );
  mob.style.setProperty("--w", (width / Math.max(width, height)) * 100 + "%");
  mob.style.setProperty("--h", (height / Math.max(width, height)) * 100 + "%");
  document.querySelector("#floorTrack").innerHTML = Array.from(
    { length: 5 },
    (_, i) =>
      `<i class="${i === floor ? "current" : i < floor ? "cleared" : ""}"></i>`,
  ).join("");
}
