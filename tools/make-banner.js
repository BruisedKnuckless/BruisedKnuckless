// Minecraft-style cave banner generator. All art is drawn here in code.
//
// macOS, nothing to install. From the folder that holds README.md:
//   osascript -l JavaScript tools/make-banner.js                        -> assets/minecraft-banner.gif
//   osascript -l JavaScript tools/make-banner.js sheet out.gif 0,60,120 -> still frames, for checking

// ---------------------------------------------------------------- settings
const W = 320, H = 128, B = 16;      // drawing size in pixels, block size
const SCALE = 4;                     // enlargement in the final GIF
const FPS = 20;

const TITLE = [
  { text: 'Welcome to',      size: 2, color: 0xffffff, shadow: 0x3f3f3f },
  { text: "Viraj Wanjari's", size: 3, color: 0x55ffff, shadow: 0x153f3f },
  { text: 'Github profile',  size: 2, color: 0xffffff, shadow: 0x3f3f3f },
];

// Timeline, in frames (20 per second)
const SWING = 10;                    // frames per pickaxe swing
const ORE_BREAK = 66;                // the ore breaks on the 7th hit
const PICKED_UP = 88;                // the diamond reaches Steve
const CREEPER_IN = 22;
const HISS = 95;                     // creeper stops and starts to swell
const TURN = 106;                    // Steve looks behind him
const BOOM = 122;
const WHITE_IN = 134, WHITE_FULL = 141, WHITE_OUT = 151, TITLE_CLEAR = 169;
const TITLE_END = 256, BLACK = 264, TOTAL = 272;

// ---------------------------------------------------------------- helpers
function rng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const RAD = Math.PI / 180;

function mix(c1, c2, t) {
  const r = lerp(c1 >> 16, c2 >> 16, t), g = lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t), b = lerp(c1 & 255, c2 & 255, t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
function sprite(w, h) { return { w: w, h: h, px: new Int32Array(w * h).fill(-1) }; }
function fromRows(rows, colors) {
  const s = sprite(rows[0].length, rows.length);
  rows.forEach((row, y) => { for (let x = 0; x < s.w; x++) if (row[x] in colors) s.px[y * s.w + x] = colors[row[x]]; });
  return s;
}

// ---------------------------------------------------------------- block textures
function speckle(seed, shades, run) {
  const r = rng(seed), s = sprite(B, B);
  for (let y = 0; y < B; y++) {
    let x = 0;
    while (x < B) {
      const c = shades[Math.floor(r() * shades.length)];
      let n = 1 + Math.floor(r() * run);
      while (n-- > 0 && x < B) s.px[y * B + x++] = c;
    }
  }
  return s;
}
function cobble(seed, light, mid, dark, gap) {
  const r = rng(seed), s = sprite(B, B), pts = [];
  for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++)
    pts.push([gx * 5.33 + 1 + r() * 3.6, gy * 5.33 + 1 + r() * 3.6, r()]);
  for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
    let d1 = 1e9, d2 = 1e9, best = null;
    for (const p of pts) {
      let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]);
      dx = Math.min(dx, B - dx); dy = Math.min(dy, B - dy);
      const d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; best = p; } else if (d < d2) d2 = d;
    }
    let c = d2 - d1 < 1.1 ? gap : (y < best[1] - 0.8 ? light : best[2] > 0.5 ? mid : dark);
    s.px[y * B + x] = c;
  }
  return s;
}
const ORE_MASK = [
  '................',
  '.....21.........',
  '....2331....21..',
  '....1321...2331.',
  '.....11....1321.',
  '..21........11..',
  '.2331....21.....',
  '.1321...2332....',
  '..11....1321..2.',
  '.........11..231',
  '....21.......121',
  '...2332.......1.',
  '...1321...21....',
  '....11...2331...',
  '.........1321...',
  '..........11....'];
function ore(base, light, mid, dark, flipX, flipY) {
  const s = sprite(B, B); s.px.set(base.px);
  for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
    const m = ORE_MASK[flipY ? B - 1 - y : y][flipX ? B - 1 - x : x];
    if (m !== '.') s.px[y * B + x] = m === '3' ? light : m === '2' ? mid : dark;
  }
  return s;
}
// Textures supplied as images live in tools/textures.json (key = letter used in the cave map).
// Any block missing from that file falls back to the version drawn below.
const REAL = (() => {
  ObjC.import('Foundation');
  const dir = ObjC.unwrap($.NSFileManager.defaultManager.currentDirectoryPath);
  const txt = ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError($(dir + '/tools/textures.json'), 4, null));
  const data = txt ? JSON.parse(txt) : {}, set = {};
  for (const k in data) {
    const s = sprite(data[k].size, data[k].size);
    for (let i = 0; i < s.px.length; i++) s.px[i] = parseInt(data[k].px.substr(i * 6, 6), 16);
    set[k] = s;
  }
  return set;
})();
function mirror(s) { const o = sprite(s.w, s.h); for (let i = 0; i < o.px.length; i++) o.px[i] = s.px[i - i % s.w + s.w - 1 - i % s.w]; return o; }
const STONE = REAL.s || speckle(11, [0x747474, 0x7f7f7f, 0x7f7f7f, 0x888888, 0x686868], 5);
const STONE2 = REAL.s ? mirror(REAL.s) : speckle(57, [0x747474, 0x7f7f7f, 0x7f7f7f, 0x888888, 0x6c6c6c], 5);
const DEEP = speckle(23, [0x48484e, 0x525258, 0x3c3c42, 0x5c5c62], 7);
const TEX = Object.assign({
  s: STONE, t: STONE2, d: DEEP,
  a: speckle(31, [0x8a8c8a, 0x969896, 0x7c7e7c, 0xa4a6a4], 2),
  n: speckle(37, [0x9a6b58, 0xa87763, 0x84584a, 0xb98a76], 2),
  r: speckle(41, [0x866043, 0x79553a, 0x593d29, 0x966c4a], 2),
  g: speckle(43, [0x857f7e, 0x6a6260, 0x9c9492, 0x544e4d], 2),
  c: cobble(47, 0xa2a2a2, 0x848484, 0x747474, 0x4c4c4c),
  C: ore(STONE, 0x4a4a4a, 0x2c2c2c, 0x1a1a1a, false, false),
  I: ore(STONE, 0xf2d6c0, 0xd8af93, 0xa98268, true, false),
  G: ore(STONE, 0xfff6a0, 0xfcdc3e, 0xc88a14, false, true),
  R: ore(STONE, 0xff6a5a, 0xee1010, 0x900404, true, true),
  L: ore(STONE, 0x6f96f0, 0x2a56c8, 0x143088, false, false),
  E: ore(STONE, 0xa4ffc4, 0x1fdc63, 0x08823a, true, false),
  D: ore(STONE, 0xd8fffb, 0x52ece2, 0x1ca8a4, false, false),
}, REAL, { s: STONE });
const texel = (t, x, y) => t.px[(y % t.h) * t.w + x % t.w];   // 32px textures span 2x2 blocks

// Cave layout: the solid blocks in front, and the darker back wall behind them.
const FRONT = [
  'stCCrrstaaIIstggsLds',
  'sCs..rt.....Istg...d',
  'tn...........sEs...s',
  '.............tsDsGLd',
  '.............DDsGGts',
  'cac..........tDstsRd',
  'ssaasGstrrgstRRstCds',
  'dRddstLLddstIsdDdtEd'];
const BACK = [
  'stsstssttsstsstsstss',
  'tssaastsccstsstsstst',
  'staaasIsccstnnsstLss',
  'dstaasstsCCtnnnsstst',
  'ddstsLstCCsttnsRstss',
  'dddstsstssaastssRsts',
  'sddddstsaaaatssddsst',
  'dddddddddstddddddddt'];
const TARGET = { x: 13, y: 4 };                  // the diamond ore Steve mines
const TORCHES = [[62, 52], [128, 50], [174, 46], [279, 28]];
const WEBS = [[3, 1, 0], [12, 2, 1], [7, 1, 0], [1, 3, 2], [18, 1, 1]];
const FLOOR = 96;
const STEVE_X = 192, CREEPER_STOP = 161;
const EX = 168, EY = 84;                         // explosion centre

// ---------------------------------------------------------------- characters and items
const SKIN = 0xc1906f, SKIN_D = 0xa87858, HAIR = 0x332011, HAIR2 = 0x45301b;
const SHIRT = 0x12a6c4, SHIRT_D = 0x0c86a2, SHIRT_L = 0x2bbcd8;
const PANTS = 0x4a41b0, PANTS_D = 0x383090, SHOE = 0xa2a2a8, SHOE_D = 0x7c7c84;
const EYE = 0x4a36b4;
const HEAD = fromRows([
  'HhHHhHHH',
  'HHHhHHhH',
  'HhHHHSSS',
  'HHHSSSSS',
  'HhSSSWBS',
  'HsSSSSSN',
  'sSSSSMMM',
  'ssSSSMMS'], { H: HAIR, h: HAIR2, S: SKIN, s: SKIN_D, W: 0xffffff, B: EYE, N: 0x9a6448, M: 0x6a4028 });
const BODY = fromRows([
  'dbbbsS', 'dbbbbs', 'dbbblb', 'dblbbb', 'dbbbbb', 'dbbblb', 'dbbbbb', 'dblbbb', 'dbbbbb', 'dbbbbd', 'ddbbbd', 'qqpppp'],
  { b: SHIRT, d: SHIRT_D, l: SHIRT_L, S: SKIN, s: SKIN_D, p: PANTS, q: PANTS_D });
const ARM_ROWS = ['dbbl', 'dbbl', 'dbbb', 'dbbb', 'dddd', 'sSSS', 'sSSS', 'sSSS', 'sSSS', 'sSSS', 'sSSS', 'ssSS'];
const LEG_ROWS = ['qppp', 'qppp', 'qppp', 'qppp', 'qppp', 'qppp', 'qppp', 'qppp', 'qqpp', 'kKKK', 'kKKK', 'kkKK'];
const LIMB = { b: SHIRT, d: SHIRT_D, l: SHIRT_L, S: SKIN, s: SKIN_D, p: PANTS, q: PANTS_D, K: SHOE, k: SHOE_D };
const ARM = fromRows(ARM_ROWS, LIMB), LEG = fromRows(LEG_ROWS, LIMB);
const shade = (s, t) => { const o = sprite(s.w, s.h); s.px.forEach((c, i) => { o.px[i] = c < 0 ? -1 : mix(c, 0x000000, t); }); return o; };
const ARM_BACK = shade(ARM, 0.3), LEG_BACK = shade(LEG, 0.3);
const PICK = fromRows([
  '....ooooo.......',
  '...ollllmoo.bb..',
  '....ooommlmhhb..',
  '.......oomhhbo..',
  '.........hhbmlo.',
  '........hhb.olo.',
  '.......hhb..omlo',
  '......hhb....olo',
  '.....hhb.....olo',
  '....hhb......omo',
  '...hhb.......omo',
  '..hhb.........o.',
  '.hhb............',
  '.bb.............'], { o: 0x0e5f5c, m: 0x33cfc4, l: 0xa6fff6, h: 0x8a6230, b: 0x4c3316 });
const GEM = fromRows([
  '..ooooo..',
  '.owllmmo.',
  'owllmmmdo',
  'ollmmmddo',
  '.olmmddo.',
  '..olmdo..',
  '...omo...',
  '....o....'], { o: 0x0e5f66, w: 0xffffff, l: 0xb4fff8, m: 0x4fe6dc, d: 0x27b0ac });
const CREEPER_FACE = ['........', '........', '.XX..XX.', '.XX..XX.', '...XX...', '..XXXX..', '..XXXX..', '..X..X..'];
const CREEPER_TEX = speckle(77, [0x52b54a, 0x64c95a, 0x45a040, 0x7fdc74, 0x9be892, 0x3c8f3a], 2);

function creeperSprite(step) {
  const s = sprite(16, 26), T = (x, y) => CREEPER_TEX.px[((y & 15) << 4) | (x & 15)];
  const lift = [[0, 0], [1, 0], [0, 0], [0, 1]][step & 3];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++)
    s.px[y * 16 + x + 4] = CREEPER_FACE[y][x] === 'X' ? 0x0c120c : T(x, y);
  for (let y = 8; y < 20; y++) for (let x = 5; x < 11; x++) s.px[y * 16 + x] = mix(T(x + 3, y), 0, x === 5 ? 0.3 : y === 8 ? 0.25 : 0.08);
  for (let y = 20; y < 26; y++) for (let x = 0; x < 4; x++) {
    const foot = y === 25 && x % 2 === 1 ? 0.55 : 0.18;
    if (y < 26 - lift[0]) s.px[y * 16 + x + 3] = mix(T(x, y + 3), 0, foot + 0.12);
    if (y < 26 - lift[1]) s.px[y * 16 + x + 9] = mix(T(x + 5, y + 1), 0, foot);
  }
  return s;
}

// ---------------------------------------------------------------- pixel letters (8 rows, last one is the descender)
const GLYPHS = {
  A: '.###./#...#/#####/#...#/#...#/#...#/#...#', B: '####./#...#/####./#...#/#...#/#...#/####.',
  C: '.###./#...#/#..../#..../#..../#...#/.###.', D: '####./#...#/#...#/#...#/#...#/#...#/####.',
  E: '#####/#..../###../#..../#..../#..../#####', F: '#####/#..../###../#..../#..../#..../#....',
  G: '.####/#..../#..##/#...#/#...#/#...#/.###.', H: '#...#/#...#/#####/#...#/#...#/#...#/#...#',
  I: '###/.#./.#./.#./.#./.#./###', J: '....#/....#/....#/....#/....#/#...#/.###.',
  K: '#...#/#..#./###../#..#./#...#/#...#/#...#', L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#...#/#...#/#...#/#...#', N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#',
  O: '.###./#...#/#...#/#...#/#...#/#...#/.###.', P: '####./#...#/#...#/####./#..../#..../#....',
  Q: '.###./#...#/#...#/#...#/#...#/#..#./.##.#', R: '####./#...#/####./#...#/#...#/#...#/#...#',
  S: '.####/#..../.###./....#/....#/#...#/.###.', T: '#####/..#../..#../..#../..#../..#../..#..',
  U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.', V: '#...#/#...#/#...#/#...#/.#.#./.#.#./..#..',
  W: '#...#/#...#/#...#/#...#/#.#.#/##.##/#...#', X: '#...#/.#.#./..#../.#.#./#...#/#...#/#...#',
  Y: '#...#/.#.#./..#../..#../..#../..#../..#..', Z: '#####/....#/...#./..#../.#.../#..../#####',
  a: '...../...../.###./....#/.####/#...#/.####', b: '#..../#..../#.##./##..#/#...#/#...#/####.',
  c: '...../...../.###./#...#/#..../#...#/.###.', d: '....#/....#/.##.#/#..##/#...#/#...#/.####',
  e: '...../...../.###./#...#/#####/#..../.####', f: '..##/.#../####/.#../.#../.#../.#..',
  g: '...../...../.####/#...#/#...#/.####/....#/####.', h: '#..../#..../#.##./##..#/#...#/#...#/#...#',
  i: '#/./#/#/#/#/#', j: '....#/...../....#/....#/....#/#...#/#...#/.###.',
  k: '#.../#.../#..#/#.#./##../#.#./#..#', l: '#./#./#./#./#./#./.#',
  m: '...../...../##.#./#.#.#/#.#.#/#...#/#...#', n: '...../...../####./#...#/#...#/#...#/#...#',
  o: '...../...../.###./#...#/#...#/#...#/.###.', p: '...../...../#.##./##..#/#...#/####./#..../#....',
  q: '...../...../.##.#/#..##/#...#/.####/....#/....#', r: '...../...../#.##./##..#/#..../#..../#....',
  s: '...../...../.####/#..../.###./....#/####.', t: '.#./.#./###/.#./.#./.#./..#',
  u: '...../...../#...#/#...#/#...#/#...#/.####', v: '...../...../#...#/#...#/#...#/.#.#./..#..',
  w: '...../...../#...#/#...#/#.#.#/#.#.#/.####', x: '...../...../#...#/.#.#./..#../.#.#./#...#',
  y: '...../...../#...#/#...#/#...#/.####/....#/####.', z: '...../...../#####/...#./..#../.#.../#####',
  "'": '#/#', '!': '#/#/#/#/#/./#', '.': '././././././#', '-': '...../...../...../#####', ' ': '...',
  0: '.###./#...#/#..##/#.#.#/##..#/#...#/.###.', 1: '..#../.##../..#../..#../..#../..#../#####',
  2: '.###./#...#/....#/..##./.#.../#..../#####', 3: '.###./#...#/....#/..##./....#/#...#/.###.',
  4: '...##/..#.#/.#..#/#...#/#####/....#/....#', 5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '..##./.#.../#..../####./#...#/#...#/.###.', 7: '#####/#...#/....#/...#./..#../..#../..#..',
  8: '.###./#...#/#...#/.###./#...#/#...#/.###.', 9: '.###./#...#/#...#/.####/....#/...#./.##..',
  '%': '#...#/....#/...#./..#../.#.../#..../#...#', ':': '././#/./././#', ',': '././././././#/#',
  '+': '...../...../..#../.###./..#../...../.....', '/': '....#/...#./...#./..#../.#.../.#.../#....',
  '(': '..#/.#./#../#../#../.#./..#', ')': '#../.#./..#/..#/..#/.#./#..', '@': '.####/#...#/#.###/#.#.#/#.###/#..../.####',
  '_': '...../...../...../...../...../...../...../#####', '&': '.##../#..#./.##../.#.#./#..##/#..#./.##.#',
};
for (const k in GLYPHS) GLYPHS[k] = GLYPHS[k].split('/');
const textWidth = t => [...t].reduce((n, ch) => n + GLYPHS[ch][0].length + 1, -1);

// ---------------------------------------------------------------- drawing surface
// `col` is unlit colour; `glow` marks pixels that ignore cave lighting.
const col = new Int32Array(W * H), glow = new Uint8Array(W * H), out = new Uint8Array(W * H * 3);
function put(x, y, c, g) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  col[y * W + x] = c; glow[y * W + x] = g ? 1 : 0;
}
function rect(x, y, w, h, c, g) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c, g); }
// Rotates around (px,py) in the sprite. Positive angles swing a hanging limb forwards.
function draw(s, px, py, x, y, o) {
  o = o || {};
  const a = (o.angle || 0) * RAD, ca = Math.cos(a), sa = Math.sin(a), k = o.scale || 1;
  const R = Math.ceil((Math.hypot(s.w, s.h) + 1) * k);
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const rx = (o.flip ? -(i + 0.5) : i + 0.5) / k, ry = (j + 0.5) / k;
    const sx = Math.floor(rx * ca - ry * sa + px), sy = Math.floor(rx * sa + ry * ca + py);
    if (sx < 0 || sy < 0 || sx >= s.w || sy >= s.h) continue;
    const c = s.px[sy * s.w + sx];
    if (c >= 0) put(Math.round(x) + i, Math.round(y) + j, o.tint ? mix(c, o.tint[0], o.tint[1]) : c, o.glow || c === EYE);
  }
}

// ---------------------------------------------------------------- cave
const inBlast = (bx, by) => by < 7 && Math.hypot(bx * B + 8 - EX, (by * B + 8 - EY) * 1.05) < 50;
function buildCave(state) {   // 0 = intact, 1 = ore mined, 2 = blown up
  const c = new Int32Array(W * H);
  const solid = (bx, by) => {
    if (bx < 0 || by < 0 || bx > 19 || by > 7) return true;
    if (FRONT[by][bx] === '.') return false;
    if (state >= 1 && bx === TARGET.x && by === TARGET.y) return false;
    return !(state === 2 && inBlast(bx, by));
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const bx = x >> 4, by = y >> 4, u = x & 15, v = y & 15;
    let p;
    if (solid(bx, by)) {
      p = texel(TEX[FRONT[by][bx]], x, y);
      // a lit lip on top and dark edges where rock meets open air
      if (v === 0 && !solid(bx, by - 1)) p = mix(p, 0xffffff, 0.22);
      else if ((v === 15 && !solid(bx, by + 1)) || (u === 0 && !solid(bx - 1, by)) || (u === 15 && !solid(bx + 1, by))) p = mix(p, 0, 0.45);
    } else {
      p = mix(texel(TEX[BACK[by][bx]], x, y), 0x0a0a12, 0.56);
      if ((v < 3 && solid(bx, by - 1)) || (u < 2 && solid(bx - 1, by)) || (u > 13 && solid(bx + 1, by))) p = mix(p, 0, 0.4);
      if (state === 2) {
        const d = Math.hypot(x - EX, y - EY) + ((x >> 2) * 7 + (y >> 2) * 13) % 9;
        if (d < 34) p = mix(p, 0x050508, 0.75); else if (d < 48) p = mix(p, 0x050508, 0.4);
      }
    }
    c[y * W + x] = p;
  }
  return c;
}
const CAVE = [0, 1, 2].map(buildCave);

function drawWeb(bx, by, kind) {
  const x0 = bx * B, y0 = by * B, c = 0xd8dce0;
  const P = (x, y) => { const X = x0 + (kind === 1 ? 15 - x : x), Y = y0 + y; if (X >= 0 && X < W) put(X, Y, mix(col[Y * W + X], c, 0.72)); };
  for (let i = 0; i < 15; i++) {                  // threads fanning out of the corner
    P(i, i); if (i < 14) { P(i, i >> 2); P(i >> 2, i); }
    if (i < 13) { P(i, Math.round(i * 0.6)); P(Math.round(i * 0.6), i); }
  }
  for (const r of [5, 9, 13]) for (let a = 0; a <= 90; a += 4) {   // sagging cross threads
    const q = r - 1.6 * Math.abs(Math.sin(a * 4 * RAD));
    P(Math.round(q * Math.cos(a * RAD)), Math.round(q * Math.sin(a * RAD)));
  }
}
function drawTorch(x, y, f) {
  rect(x, y + 4, 2, 9, 0x8a6230); rect(x, y + 4, 1, 9, 0x6a4824);
  rect(x - 1, y + 9, 4, 1, 0x4a4a4a);
  const k = (f >> 2) % 3;
  rect(x - 1, y + 1, 4, 3, 0xff9a1e, true);
  rect(x, y, 2, 4, 0xffd84a, true); rect(x, y + 2, 2, 2, 0xfffbd0, true);
  if (k === 0) put(x, y - 1, 0xffb030, true); else if (k === 1) { put(x + 1, y - 1, 0xffb030, true); put(x + 1, y - 2, 0xff7a10, true); }
  else { put(x, y - 1, 0xffb030, true); put(x + 1, y - 1, 0xff9a1e, true); }
}
const CRACKS = (() => {
  const r = rng(5), list = [];
  for (let arm = 0; arm < 7; arm++) {
    let x = 8, y = 8, a = arm * 0.9 + r() * 0.5;
    for (let i = 0; i < 10; i++) {
      x += Math.cos(a); y += Math.sin(a); a += (r() - 0.5) * 1.1;
      if (x >= 0 && y >= 0 && x < 16 && y < 16) list.push([x | 0, y | 0, i + r() * 2]);
    }
  }
  return list;
})();

// ---------------------------------------------------------------- actors
function armPose(f) {          // returns arm angle while mining
  const p = f % SWING;         // the hit lands on phase 6
  return [98, 106, 112, 112, 98, 78, 56, 60, 72, 86][p];
}
function drawSteve(x, y, o) {
  const F = o.face, at = (dx) => x + dx * F, fl = F < 0;
  draw(ARM_BACK, 2, 1, at(1), y - 23, { angle: o.backArm, flip: fl });
  draw(LEG_BACK, 2, 0, at(1), y - 12, { angle: -o.legs, flip: fl });
  draw(LEG, 2, 0, at(-1), y - 12, { angle: o.legs, flip: fl });
  draw(BODY, 3, 0, x, y - 24, { flip: fl });
  draw(HEAD, 4, 8, at(0), y - 24, { flip: fl, angle: o.head || 0 });
  const a = o.arm * RAD, sx = at(-1), sy = y - 22;
  const hx = sx + Math.sin(a) * 9 * F, hy = sy + Math.cos(a) * 9;
  draw(PICK, 3.5, 10.5, hx, hy, { angle: o.arm + 62 - 135, flip: fl });
  draw(ARM, 2, 1, sx, sy, { angle: o.arm, flip: fl });
}
function creeperAt(f) {        // walks in along the ledge, drops down, keeps walking
  const t = f - CREEPER_IN, speed = (CREEPER_STOP + 10) / (HISS - CREEPER_IN);
  const x = Math.min(-10 + t * speed, CREEPER_STOP);
  const fall = x > 50 ? (x - 50) / speed : 0;
  return { x: x, y: Math.min(FLOOR, FLOOR - 16 + 1.1 * fall * fall), walking: f < HISS };
}

// ---------------------------------------------------------------- particles (pure functions of the frame number)
function drawChips(f) {
  for (let hit = 6; hit <= ORE_BREAK; hit += SWING) {
    const t = f - hit; if (t < 0 || t > 14) continue;
    const r = rng(hit * 31), last = hit === ORE_BREAK, n = last ? 26 : 8;
    for (let i = 0; i < n; i++) {
      const vx = last ? (r() - 0.6) * 3.4 : -0.5 - r() * 2, vy = -0.6 - r() * 2.2;
      const x0 = last ? 208 + r() * 15 : 208, y0 = last ? 65 + r() * 14 : 70 + r() * 5;
      const c = [0x8a8a8a, 0x6a6a6a, 0x52ece2, 0xb8fff8][Math.floor(r() * 4)];
      const x = x0 + vx * t, y = Math.min(FLOOR - 2, y0 + vy * t + 0.16 * t * t);
      if (t < 8 + r() * 7) rect(x, y, 2, 2, c);
    }
  }
}
function drawGem(f) {
  if (f < ORE_BREAK + 1 || f >= PICKED_UP) return;
  const t = f - ORE_BREAK, pull = clamp((f - (PICKED_UP - 8)) / 8, 0, 1);
  const x = lerp(215 - Math.min(t, 8) * 0.9, STEVE_X + 2, pull * pull);
  const y = lerp(72 - 5 * Math.sin(Math.min(t, 10) / 10 * Math.PI) + Math.round(Math.sin(t / 3)), FLOOR - 18, pull * pull);
  draw(GEM, 4.5, 4, x, y, { glow: true, scale: 1 - pull * 0.45 });
}
const GLINTS = [[14, 4, 5, 5], [15, 3, 10, 5], [14, 5, 8, 8], [13, 4, 10, 6], [15, 7, 9, 12]];
function drawGlints(f) {
  GLINTS.forEach((g, i) => {
    const p = (f + i * 13) % 52; if (p > 7 || (f >= ORE_BREAK && i === 3)) return;
    const x = g[0] * B + g[2], y = g[1] * B + g[3], n = p < 2 || p > 5 ? 0 : 1;
    put(x, y, 0xffffff, true);
    if (n) { put(x - 1, y, 0xc8fffa, true); put(x + 1, y, 0xc8fffa, true); put(x, y - 1, 0xc8fffa, true); put(x, y + 1, 0xc8fffa, true); }
  });
}
function disc(x, y, r, c, puff) {
  const q = 2;                                   // chunky 2px smoke
  for (let j = -r; j <= r; j += q) for (let i = -r; i <= r; i += q)
  {
    const X = Math.round((x + i) / q) * q, Y = Math.round((y + j) / q) * q, d = Math.hypot(i, j) / r;
    const n = (Math.imul(X + 7, 73856093) ^ Math.imul(Y + 3, 19349663)) >>> 4 & 7;      // fixed noise for ragged edges
    if (d > 1 || (puff && d > 0.7 && n < 3)) continue;
    const s = puff ? (i + j) / r : 0;
    rect(X, Y, q, q, s > 0.55 ? mix(c, 0x3a3434, 0.32) : s < -0.6 ? mix(c, 0xffffff, 0.5) : n === 7 && puff ? mix(c, 0x3a3434, 0.16) : c, true);
  }
}
function drawExplosion(f) {
  const t = f - BOOM; if (t < 0) return;
  const r = rng(909);
  for (let i = 0; i < 24; i++) {                 // chunks of rock thrown out
    const a = -Math.PI * (0.04 + 0.92 * r()), v = 3 + r() * 6, size = r() < 0.4 ? 0.5 : 0.34;
    const tex = TEX['sctgDsrsC'[Math.floor(r() * 9)]], spin = (r() - 0.5) * 50;
    draw(tex, 8, 8, EX + Math.cos(a) * v * t, EY + 6 + Math.sin(a) * v * t + 0.3 * t * t, { angle: spin * t, scale: size, tint: [0xffd9a0, clamp(0.5 - t * 0.05, 0, 0.5)] });
  }
  if (t < 5) { disc(EX, EY, 12 + t * 9, 0xff8a1e); disc(EX, EY, 8 + t * 8, 0xffd84a); }
  for (let i = 0; i < 80; i++) {                 // smoke puffs
    const a = r() * Math.PI * 2, d = Math.sqrt(r()), born = Math.floor(r() * 7), max = 5 + r() * 8, g = r();
    const k = t - born; if (k < 0 || k > 16) continue;
    const reach = d * Math.min(72, 22 + t * 5.5);
    const size = max * Math.min(1, (k + 2) / 5) * (k > 10 ? 1 - (k - 10) / 8 : 1);
    const hot = clamp(1 - k / 5, 0, 1), grey = mix(0xf4f4f4, 0x8c8c8c, clamp(k / 14 + g * 0.35, 0, 1));
    disc(EX + Math.cos(a) * reach * 1.25, EY + Math.sin(a) * reach * 0.85 - k * 0.6, size, mix(grey, g < 0.5 ? 0xffe07a : 0xff9a30, hot * 0.85), true);
  }
}
function drawAftermath(f) {                      // Steve's drops, and smoke drifting up
  const bob = Math.round(Math.sin(f / 5));
  draw(GEM, 4.5, 4, 150, 104 + bob, { glow: true });
  draw(PICK, 8, 7, 182, 104 - bob, { glow: true });
}

// ---------------------------------------------------------------- lighting
const light = new Float32Array(W * H);
function computeLight(f) {
  const L = [];
  TORCHES.forEach((t, i) => {
    if (f >= BOOM + 8 && i === 2) return;
    const flick = [0, 2, 0, -2][(Math.floor(f / 8) + i) % 4];
    L.push([t[0] + 1, t[1] + 2, (i === 3 ? 84 : 112) + flick, i === 3 ? 0.9 : 1]);
  });
  if (f >= BOOM && f < TITLE_CLEAR) L.push([EX, EY, 260, 1.5]);
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    let v = 0;
    for (const l of L) {
      const d = Math.hypot(x - l[0], y - l[1]), q = l[3] * (1 - d / l[2]);
      if (q > 0) v = Math.max(v, q) + Math.min(v, q) * 0.25;
    }
    v = Math.round(clamp(v * 1.15, 0, 1.25) * 12) / 12;
    const i = y * W + x; light[i] = light[i + 1] = light[i + W] = light[i + W + 1] = v;
  }
}

// ---------------------------------------------------------------- one frame
function drawTitle() {
  const gap = 9, heights = TITLE.map(l => 7 * l.size);
  let y = Math.round((H - heights.reduce((a, b) => a + b, 0) - gap * (TITLE.length - 1)) / 2) - 1;
  TITLE.forEach((line, n) => {
    const x0 = Math.round((W - textWidth(line.text) * line.size) / 2), k = line.size;
    for (const pass of [1, 0]) {
      let x = x0;
      for (const ch of line.text) {
        const g = GLYPHS[ch];
        g.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rgbRect(x + (i + pass) * k, y + (j + pass) * k, k, pass ? line.shadow : line.color); });
        x += (g[0].length + 1) * k;
      }
    }
    y += heights[n] + gap;
  });
}
function rgbRect(x, y, k, c) {
  for (let j = y; j < y + k; j++) for (let i = x; i < x + k; i++) {
    if (i < 0 || j < 0 || i >= W || j >= H) continue;
    const o = (j * W + i) * 3; out[o] = c >> 16; out[o + 1] = (c >> 8) & 255; out[o + 2] = c & 255;
  }
}
function fade(target, t) {
  if (t <= 0) return;
  for (let i = 0; i < out.length; i++) out[i] = out[i] + (target - out[i]) * t;
}
function renderFrame(frame) {
  // The last few frames fade the opening shot back in, so the loop is seamless and
  // frame 0 (what people see if animation is off) is the full cave.
  const f = frame >= BLACK ? 0 : frame;
  const after = f >= WHITE_FULL;
  col.set(CAVE[after ? 2 : f >= ORE_BREAK ? 1 : 0]); glow.fill(0);

  WEBS.forEach((w, i) => { if (!(after && i === 1)) drawWeb(w[0], w[1], w[2]); });
  TORCHES.forEach((t, i) => { if (!(f >= BOOM + 4 && i === 2)) drawTorch(t[0], t[1], f); });

  if (!after) {
    if (f < ORE_BREAK) {
      const hits = Math.floor((f + SWING - 6) / SWING);
      for (const c of CRACKS) if (c[2] < hits * 1.9) put(TARGET.x * B + c[0], TARGET.y * B + c[1], 0x1c1c1c);
    }
    drawGlints(f);
    if (f < BOOM + 2) {
      if (f >= CREEPER_IN) {
        const c = creeperAt(f), swell = clamp((f - HISS) / (BOOM - HISS), 0, 1);
        const flash = f >= HISS && Math.floor((f - HISS) / 4) % 2 === 1;
        draw(creeperSprite(c.walking ? f >> 2 : 0), 8, 26, c.x, c.y, { scale: 1 + swell * swell * 0.38, tint: flash ? [0xffffff, 0.75] : null, glow: flash });
      }
      let pose;
      if (f < ORE_BREAK + 4) pose = { face: 1, arm: armPose(f), backArm: 18, legs: 11, head: 0 };
      else if (f < TURN) pose = { face: 1, arm: Math.max(28, 84 - (f - ORE_BREAK) * 5), backArm: 8, legs: 5, head: 0 };
      else pose = { face: -1, arm: 34, backArm: 72, legs: 16, head: 0 };
      const hop = f >= TURN && f < TURN + 8 ? Math.round(5 * Math.sin((f - TURN) / 8 * Math.PI)) : 0;
      drawSteve(STEVE_X, FLOOR - hop, pose);
    }
    drawChips(f); drawGem(f);
  } else drawAftermath(f);
  drawExplosion(after ? -1 : f);

  computeLight(f);
  const dim = f >= WHITE_OUT ? 0.5 : 1;
  let shx = 0, shy = 0;
  if (f >= BOOM && f < WHITE_FULL) { const s = rng(f >> 1); shx = Math.round((s() - 0.5) * 8); shy = Math.round((s() - 0.5) * 6); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = clamp(y + shy, 0, H - 1) * W + clamp(x + shx, 0, W - 1), c = col[i], o = (y * W + x) * 3, v = light[i];
    let r = c >> 16, g = (c >> 8) & 255, b = c & 255;
    if (!glow[i]) { r *= 0.2 + 0.92 * v; g *= 0.21 + 0.83 * v; b *= 0.22 + 0.72 * v; }
    out[o] = Math.min(255, r * dim); out[o + 1] = Math.min(255, g * dim); out[o + 2] = Math.min(255, b * dim);
  }
  if (after && f >= WHITE_OUT) drawTitle();
  if (f >= WHITE_IN && f < WHITE_OUT) fade(255, clamp(((f - WHITE_IN) - (f - WHITE_IN) % 2 + 2) / (WHITE_FULL - WHITE_IN), 0, 1));
  else if (f >= WHITE_OUT && f < TITLE_CLEAR) fade(255, 1 - ((f - WHITE_OUT) - (f - WHITE_OUT) % 3 + 3) / (TITLE_CLEAR - WHITE_OUT + 3));
  if (frame >= TITLE_END && frame < BLACK) fade(0, ((frame - TITLE_END) - (frame - TITLE_END) % 2 + 2) / (BLACK - TITLE_END));
  else if (frame >= BLACK) fade(0, 1 - ((frame - BLACK) - (frame - BLACK) % 2 + 1) / (TOTAL - BLACK));
  return out;
}

// ---------------------------------------------------------------- palette (median cut over the whole animation)
const key = (r, g, b) => ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
function buildPalette(hist) {
  const fixed = [0xffffff, 0x000000, EYE]; TITLE.forEach(l => fixed.push(l.color, l.shadow));
  const keep = [...new Set(fixed)], items = [];
  for (let k = 0; k < hist.length; k++) if (hist[k]) items.push([(k >> 12) * 4 + 2, ((k >> 6) & 63) * 4 + 2, (k & 63) * 4 + 2, Math.sqrt(hist[k])]);
  const measure = list => {
    const lo = [255, 255, 255], hi = [0, 0, 0]; let n = 0;
    for (const p of list) { n += p[3]; for (let c = 0; c < 3; c++) { if (p[c] < lo[c]) lo[c] = p[c]; if (p[c] > hi[c]) hi[c] = p[c]; } }
    const span = [(hi[0] - lo[0]) * 0.9, (hi[1] - lo[1]) * 1.1, (hi[2] - lo[2]) * 0.8], axis = span.indexOf(Math.max(...span));
    return { list: list, n: n, axis: axis, score: list.length > 1 ? span[axis] * Math.pow(n, 0.35) : 0 };
  };
  const boxes = [measure(items)];
  while (boxes.length < 255 - keep.length) {
    let bi = 0; boxes.forEach((b, i) => { if (b.score > boxes[bi].score) bi = i; });
    const b = boxes[bi]; if (!b.score) break;
    b.list.sort((p, q) => p[b.axis] - q[b.axis]);
    let sum = 0, cut = 0; while (cut < b.list.length - 1 && sum < b.n / 2) sum += b.list[cut++][3];
    cut = clamp(cut, 1, b.list.length - 1);
    boxes.splice(bi, 1, measure(b.list.slice(0, cut)), measure(b.list.slice(cut)));
  }
  const pal = keep.map(c => [c >> 16, (c >> 8) & 255, c & 255]);
  for (const b of boxes) { const m = [0, 0, 0]; for (const p of b.list) for (let c = 0; c < 3; c++) m[c] += p[c] * p[3] / b.n; pal.push(m.map(Math.round)); }
  while (pal.length < 256) pal.push([0, 0, 0]);
  return pal;                                    // index 255 is reserved for "unchanged"
}
function makeMapper(pal) {
  const lut = new Int16Array(1 << 18).fill(-1);
  return rgb => {
    const idx = new Uint8Array(W * H);
    for (let i = 0, o = 0; i < idx.length; i++, o += 3) {
      const k = key(rgb[o], rgb[o + 1], rgb[o + 2]);
      let p = lut[k];
      if (p < 0) {
        let best = 1e9; const r = rgb[o], g = rgb[o + 1], b = rgb[o + 2];
        for (let j = 0; j < 255; j++) { const q = pal[j], d = 3 * (r - q[0]) * (r - q[0]) + 5 * (g - q[1]) * (g - q[1]) + 2 * (b - q[2]) * (b - q[2]); if (d < best) { best = d; p = j; } }
        lut[k] = p;
      }
      idx[i] = p;
    }
    return idx;
  };
}

// ---------------------------------------------------------------- GIF writer
function Bytes() { this.a = new Uint8Array(1 << 20); this.n = 0; }
Bytes.prototype.b = function (v) { if (this.n === this.a.length) { const t = new Uint8Array(this.n * 2); t.set(this.a); this.a = t; } this.a[this.n++] = v; };
Bytes.prototype.w = function (v) { this.b(v & 255); this.b(v >> 8); };
Bytes.prototype.s = function (t) { for (const c of t) this.b(c.charCodeAt(0)); };

const table = new Int16Array(4096 * 256);
function lzw(px, o) {
  o.b(8);
  let acc = 0, bits = 0, size = 9, next = 258, block = [];
  const flush = () => { if (block.length) { o.b(block.length); for (const v of block) o.b(v); block = []; } };
  const emit = c => { acc |= c << bits; bits += size; while (bits >= 8) { block.push(acc & 255); acc >>>= 8; bits -= 8; if (block.length === 255) flush(); } };
  table.fill(0); emit(256);
  let cur = px[0];
  for (let i = 1; i < px.length; i++) {
    const c = px[i], k = (cur << 8) | c, hit = table[k];
    if (hit) { cur = hit; continue; }
    emit(cur);
    if (next === 4096) { emit(256); table.fill(0); size = 9; next = 258; }
    else { if (next === 1 << size) size++; table[k] = next++; }
    cur = c;
  }
  emit(cur); emit(257);
  if (bits > 0) block.push(acc & 255);
  flush(); o.b(0);
}
function gifStart(w, h, pal, loop) {
  const o = new Bytes(); o.s('GIF89a'); o.w(w); o.w(h); o.b(0xf7); o.b(0); o.b(0);
  for (const p of pal) { o.b(p[0]); o.b(p[1]); o.b(p[2]); }
  if (loop) { o.b(0x21); o.b(0xff); o.b(11); o.s('NETSCAPE2.0'); o.b(3); o.b(1); o.w(0); o.b(0); }
  return o;
}
function gifFrame(o, idx, w, x0, y0, x1, y1, k, delay) {
  o.b(0x21); o.b(0xf9); o.b(4); o.b(0x05); o.w(delay); o.b(255); o.b(0);
  const fw = (x1 - x0) * k, fh = (y1 - y0) * k, px = new Uint8Array(fw * fh);
  o.b(0x2c); o.w(x0 * k); o.w(y0 * k); o.w(fw); o.w(fh); o.b(0);
  for (let y = y0, p = 0; y < y1; y++) {
    const row = p;
    for (let x = x0; x < x1; x++) { const c = idx[y * w + x]; for (let i = 0; i < k; i++) px[p++] = c; }
    for (let i = 1; i < k; i++) { px.copyWithin(p, row, row + fw); p += fw; }
  }
  lzw(px, o);
}
function save(path, o) {
  ObjC.import('Foundation');
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', parts = [];
  for (let i = 0; i < o.n; i += 3) {
    const v = (o.a[i] << 16) | ((i + 1 < o.n ? o.a[i + 1] : 0) << 8) | (i + 2 < o.n ? o.a[i + 2] : 0);
    parts.push(A[v >> 18] + A[(v >> 12) & 63] + (i + 1 < o.n ? A[(v >> 6) & 63] : '=') + (i + 2 < o.n ? A[v & 63] : '='));
  }
  const full = path[0] === '/' ? path : ObjC.unwrap($.NSFileManager.defaultManager.currentDirectoryPath) + '/' + path;
  $.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(full.replace(/\/[^/]*$/, '')), true, $(), null);
  if (!$.NSData.alloc.initWithBase64EncodedStringOptions($(parts.join('')), 0).writeToFileAtomically($(full), true)) throw new Error('Could not write ' + full);
}

function addHist(hist, rgb) { for (let o = 0; o < rgb.length; o += 3) hist[key(rgb[o], rgb[o + 1], rgb[o + 2])]++; }

function makeSheet(path, list, cols) {
  const hist = new Uint32Array(1 << 18), shots = list.map(f => { const r = renderFrame(f).slice(); addHist(hist, r); return r; });
  const pal = buildPalette(hist), map = makeMapper(pal), rows = Math.ceil(list.length / cols), w = W * cols, h = H * rows, all = new Uint8Array(w * h);
  shots.forEach((s, n) => { const idx = map(s), ox = (n % cols) * W, oy = Math.floor(n / cols) * H; for (let y = 0; y < H; y++) all.set(idx.subarray(y * W, (y + 1) * W), (oy + y) * w + ox); });
  const o = gifStart(w * 3, h * 3, pal, false); gifFrame(o, all, w, 0, 0, w, h, 3, 0); o.b(0x3b); save(path, o);
}
function makeGif(path) {
  const hist = new Uint32Array(1 << 18), shots = [];
  for (let f = 0; f < TOTAL; f++) { const r = renderFrame(f).slice(); shots.push(r); addHist(hist, r); }
  const pal = buildPalette(hist), map = makeMapper(pal), o = gifStart(W * SCALE, H * SCALE, pal, true), step = 100 / FPS;
  let prev = null, pending = null;
  const write = () => { if (pending) gifFrame(o, pending.idx, W, pending.x0, pending.y0, pending.x1, pending.y1, SCALE, pending.delay); };
  // Rounded corners: these pixels stay transparent (index 255) in every frame
  const R = 6, corners = [];
  for (let k = 0; k < R; k++) {
    const inset = R - Math.round(Math.sqrt(R * R - (R - k - 0.5) * (R - k - 0.5)));
    for (let i = 0; i < inset; i++) for (const y of [k, H - 1 - k]) for (const x of [i, W - 1 - i]) corners.push(y * W + x);
  }
  for (const s of shots) {
    const idx = map(s);
    for (const i of corners) idx[i] = 255;

    if (!prev) { pending = { idx: idx, x0: 0, y0: 0, x1: W, y1: H, delay: step }; prev = idx; continue; }
    let x0 = W, y0 = H, x1 = 0, y1 = 0; const d = new Uint8Array(W * H).fill(255);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (idx[i] !== prev[i]) { d[i] = idx[i]; if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; } }
    if (x1 === 0) { pending.delay += step; continue; }   // nothing moved: just hold the last frame longer
    write(); pending = { idx: d, x0: x0, y0: y0, x1: x1, y1: y1, delay: step }; prev = idx;
  }
  write(); o.b(0x3b); save(path, o);
  return path + ': ' + (o.n / 1048576).toFixed(2) + ' MB, ' + W * SCALE + 'x' + H * SCALE + ', ' + (TOTAL / FPS).toFixed(1) + ' s';
}

function run(argv) {
  if (argv[0] === 'sheet') { makeSheet(argv[1], argv[2].split(',').map(Number), Number(argv[3] || 2)); return 'wrote ' + argv[1]; }
  return makeGif(argv[0] || 'assets/minecraft-banner.gif');
}
