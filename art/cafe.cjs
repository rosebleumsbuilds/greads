// Draws the cafe pieces used on the home and sign-in pages, each with a clear background.
// CUTOUTS is a folder of transparent character and object pictures with a sizes.json. Needs Playwright and Pillow.
//   CUTOUTS=/path/to/pictures node art/cafe.cjs
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), D = path.resolve(process.env.CUTOUTS) + '/', Z = JSON.parse(fs.readFileSync(D + 'sizes.json'));
const R = (x, y, w, h, r, c, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" ${o}/>`;
const O = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`, E = (x, y, a, b, c) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${c}"/>`;
const P = (d, c, o = '') => `<path d="${d}" fill="${c}" ${o}/>`, S = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
// picture standing on y (its bottom), centred on x
const I = (n, x, y, h, flip = 0) => { const [a, b] = Z[n], w = h * a / b; return `<image href="file://${D}${n}.png" x="${x - w / 2}" y="${y - h}" width="${w}" height="${h}" ${flip ? `transform="translate(${2 * x} 0) scale(-1 1)"` : ''}/>`; };
const C = (n, x, y, h) => I('bare_' + n, x, y, h);
const heart = (x, y, r, c) => P(`M${x} ${y + r}C${x - r * 1.7} ${y - r * .1} ${x - r * .9} ${y - r * 1.15} ${x} ${y - r * .35}C${x + r * .9} ${y - r * 1.15} ${x + r * 1.7} ${y - r * .1} ${x} ${y + r}Z`, c);
const bubble = (x, y, c, inside, dir = -1) => P(`M${x + dir * 6} ${y + 34}L${x + dir * 40} ${y + 78}L${x + dir * 44} ${y + 26}Z`, c) + R(x - 68, y - 46, 136, 92, 40, c) + ({ dots: [-34, 0, 34].map(i => O(x + i, y, 10, '#fff8e8')).join(''), heart: heart(x, y, 26, '#fff8e8'), book: P(`M${x} ${y - 14}Q${x - 22} ${y - 30} ${x - 44} ${y - 20}V${y + 20}Q${x - 22} ${y + 10} ${x} ${y + 24}Q${x + 22} ${y + 10} ${x + 44} ${y + 20}V${y - 20}Q${x + 22} ${y - 30} ${x} ${y - 14}Z`, '#fff8e8') + S(`M${x} ${y - 12}V${y + 20}`, c, 5), bang: R(x - 8, y - 30, 16, 36, 8, '#fff8e8') + O(x, y + 22, 9, '#fff8e8') })[inside];
const books = (x, y, cs, w = 110) => cs.map((c, i) => R(x - w / 2 + (i % 2) * 8, y - 24 * (i + 1), w - (i % 3) * 10, 23, 5, c) + R(x - w / 2 + (i % 2) * 8 + 12, y - 24 * (i + 1), 7, 23, 0, 'rgba(255,255,255,.5)')).join('');
const plant = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">` + [[-50, -150, -28], [50, -150, 28], [0, -180, 0], [-78, -96, -58], [78, -96, 58]].map(([a, b, r]) => `<ellipse cx="${a}" cy="${b}" rx="26" ry="72" fill="#5f9a6b" transform="rotate(${r} ${a} ${b})"/>`).join('') + P('M-56 -70H56L42 20H-42Z', '#e07a5a') + R(-64, -84, 128, 26, 10, '#c9593c') + '</g>';
const chair = (x, y) => R(x - 82, y - 176, 164, 190, 46, '#b9794a') + R(x - 58, y - 150, 116, 150, 32, '#d29a68');
const table = (x, y, w) => E(x, y + 236, w * .24, 22, 'rgba(90,58,36,.18)') + R(x - 16, y + 30, 32, 196, 8, '#6d3a22') + E(x, y + 226, w * .17, 18, '#6d3a22') + R(x - w / 2, y + 8, w, 40, 20, '#8a5228') + R(x - w / 2, y - 14, w, 46, 23, '#b0723a');
const mug = (x, y, h, k = 0) => (h = k == 1 ? h * .72 : h, I)(['club_mug', 'literary_obj1', 'classics_obj2'][k], x, y, h);
const tall = { fantasy_guy: 1.24 };
const seats = (cx, y, h, names, gap = 212) => names.map((n, i) => chair(cx + (i - 1) * gap, y)).join('') + names.map((n, i) => C(n, cx + (i - 1) * gap, y + 26, h * (tall[n] || 1))).join('');
let counter = '', sofa = '';
// bookshelf on the left, window on the right
counter += R(50, 640, 380, 340, 18, '#a9713f') + R(68, 658, 344, 140, 6, '#7a4a2a') + R(68, 816, 344, 146, 6, '#7a4a2a');
const col = ['#782c39', '#e07a5a', '#296c97', '#f0b93a', '#3f6b4a', '#5c3b70', '#c2566a', '#2f7f86', '#fff1dd'];
for (const [y, h0] of [[798, 118], [962, 122]]) for (let i = 0, x = 76; x < 392; i++) { const w = 24 + (i * 7) % 14, h = h0 - (i * 13) % 34; counter += R(x, y - h, w, h, 4, col[(i * 4 + (y > 900 ? 2 : 0)) % 9]) + R(x, y - h + 14, w, 6, 0, 'rgba(255,255,255,.4)'); x += w + 3; }
counter += R(1010, 640, 380, 340, 24, '#fff8e8') + R(1032, 662, 158, 296, 8, '#a9d8f0') + R(1210, 662, 158, 296, 8, '#a9d8f0') + E(1090, 740, 44, 18, '#fff') + E(1122, 726, 34, 20, '#fff') + E(1290, 800, 50, 18, '#fff') + O(1320, 716, 26, '#ffd97a') + R(990, 966, 420, 26, 10, '#a9713f');
// counter
counter += C('literary_guy', 720, 1030, 320) + C('nonfiction_owl', 1010, 1030, 260);
counter += R(440, 830, 170, 190, 22, '#c94f3d') + R(458, 850, 134, 44, 10, '#fff1dd') + O(480, 872, 10, '#296c97') + O(512, 872, 10, '#f0b93a') + R(480, 912, 90, 18, 6, '#5a1f2b') + R(516, 930, 18, 22, 4, '#5a1f2b') + R(470, 996, 110, 16, 6, '#5a1f2b') + mug(524, 1000, 60, 1);
counter += C('memoir_typewriter', 1230, 1016, 220);
counter += R(60, 1010, 1320, 52, 20, '#b0723a') + R(90, 1056, 1260, 200, 14, '#2f7f86') + [0, 1, 2, 3, 4].map(i => R(116 + i * 244, 1082, 228, 148, 12, '#3c949b')).join('') + E(720, 1258, 660, 12, 'rgba(90,58,36,.18)');
counter += mug(880, 1016, 92) + mug(300, 1016, 84, 2) + books(180, 1014, ['#782c39', '#f0b93a', '#296c97']) + bubble(870, 716, '#83ced1', 'book', -1);
sofa += E(720, 2290, 660, 112, '#e9b8a0') + E(720, 2290, 610, 92, '#f3d0bc') + R(110, 1900, 1220, 330, 90, '#1f5876') + R(150, 1930, 1140, 200, 60, '#296c97');
['horror_ghost', 'literary_cat', 'mystery_hound', 'classics_rabbit', 'ya_werewolf'].forEach((n, i) => sofa += C(n, 268 + i * 226, 2140, 270));
sofa += R(140, 2110, 1160, 100, 40, '#357fae') + R(60, 2010, 130, 230, 56, '#1f5876') + R(1250, 2010, 130, 230, 56, '#1f5876') + R(180, 2226, 40, 34, 8, '#6d3a22') + R(1220, 2226, 40, 34, 8, '#6d3a22');
sofa += R(470, 2290, 26, 70, 8, '#6d3a22') + R(944, 2290, 26, 70, 8, '#6d3a22') + R(400, 2264, 640, 40, 20, '#8a5228') + R(400, 2246, 640, 44, 22, '#b0723a') + mug(480, 2262, 90) + mug(600, 2262, 84, 1) + I('club_book', 750, 2274, 88) + books(930, 2262, ['#c2566a', '#3f6b4a', '#f0b93a'], 120);
sofa += bubble(400, 1826, '#f0a13c', 'bang', -1) + bubble(840, 1826, '#bb5c40', 'dots', 1);
// name: [left, top, width, height, drawing]
const pieces = {
  counter: [30, 630, 1380, 644, counter],
  logo: [30, 1240, 680, 620, seats(370, 1590, 246, ['mystery_girl', 'fantasy_guy', 'scifi_alien']) + table(370, 1596, 660) + mug(200, 1600, 82) + I('club_book', 372, 1622, 66) + mug(540, 1600, 82, 1) + bubble(150, 1300, '#bb5c40', 'heart', -1) + bubble(560, 1300, '#83ced1', 'dots', -1)],
  romance: [730, 1240, 680, 620, seats(1070, 1590, 246, ['romance_girl', 'romance_guy', 'poetry_girl']) + table(1070, 1596, 660) + mug(900, 1600, 86, 2) + mug(1040, 1600, 82) + I('club_book', 1200, 1620, 66) + heart(964, 1310, 34, '#e8506a') + bubble(1290, 1310, '#5c3b70', 'book', -1)],
  sofa: [50, 1770, 1340, 640, sofa],
  heroes: [20, 2330, 700, 630, seats(370, 2690, 262, ['fantasy_dragon', 'scifi_girl', 'comic_girl'], 216) + table(370, 2696, 670) + mug(190, 2700, 88, 1) + I('club_book', 366, 2722, 72) + mug(520, 2700, 88) + bubble(480, 2394, '#83ced1', 'heart', -1)],
  villains: [720, 2330, 700, 630, seats(1070, 2690, 262, ['thriller_shark', 'horror_guy', 'historical_horse'], 216) + table(1070, 2696, 670) + mug(900, 2700, 88) + books(1070, 2698, ['#296c97', '#e07a5a'], 120) + mug(1230, 2700, 92, 2) + bubble(1190, 2394, '#bb5c40', 'book', -1)],
  lamp: [26, 0, 208, 480, S('M130 0V360', '#6d3a22', 8) + P('M46 460Q54 356 130 352Q206 356 214 460Z', '#e07a5a') + E(130, 462, 84, 14, '#ffe08a')],
};
(async () => {
  const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright'), b = await chromium.launch(), p = await b.newPage(), tmp = fs.mkdtempSync('/tmp/cafe-');
  for (const [name, [x, y, w, h, art]] of Object.entries(pieces)) {
    fs.writeFileSync(`${tmp}/p.html`, `<style>body{margin:0}svg{display:block}</style><svg width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${art}</svg>`);
    await p.setViewportSize({ width: w, height: h }); await p.goto(`file://${tmp}/p.html`); await p.screenshot({ path: `${tmp}/p.png`, omitBackground: true });
    execFileSync('python3', ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], quality=84, method=6)', `${tmp}/p.png`, path.join(__dirname, `../src/assets/cafe/${name}.webp`)]);
  }
  await b.close();
})();
