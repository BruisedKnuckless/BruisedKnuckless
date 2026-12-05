// Minecraft-style GitHub panels: Statistics, Languages and Contribution Activity (an inventory).
// Reads what tools/fetch-data.sh saved in data/, writes SVGs to assets/.
// Run from the folder that holds README.md:
//   tools/fetch-data.sh && osascript -l JavaScript tools/make-panels.js
ObjC.import('Foundation');
const ROOT = ObjC.unwrap($.NSFileManager.defaultManager.currentDirectoryPath);
function read(p) {
  const s = $.NSString.stringWithContentsOfFileEncodingError($(ROOT + '/' + p), 4, null);
  return s.isNil() ? null : ObjC.unwrap(s);
}
function write(p, text) {
  if (!$(text).writeToFileAtomicallyEncodingError($(ROOT + '/' + p), true, 4, null)) throw new Error('Could not write ' + p);
}
const K = new Function(read('tools/make-banner.js') + '\nreturn { GLYPHS, textWidth };')();

// Item thresholds: contributions in a day -> item in the slot. Days with none stay empty.
const TIERS = [
  { item: 'coal',    from: 1,  label: '1' },
  { item: 'iron',    from: 2,  label: '2-3' },
  { item: 'gold',    from: 4,  label: '4-7' },
  { item: 'emerald', from: 8,  label: '8-11' },
  { item: 'diamond', from: 12, label: '12+' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Minecraft GUI colours
const GUI = 0xc6c6c6, HI = 0xffffff, LO = 0x555555, EDGE = 0x000000, SLOT = 0x8b8b8b, SLOT_D = 0x373737;
const TEXT = 0x404040, VALUE = 0x1c1c1c, XP = 0x80ff20, XP_HI = 0xb8ff70, XP_LO = 0x4c9a10;
const hex = c => '#' + c.toString(16).padStart(6, '0');
const r2 = v => Math.round(v * 100) / 100;

// ---------------------------------------------------------------- data
function loadData() {
  const html = read('data/contributions.html'), user = JSON.parse(read('data/user.json'));
  const repos = JSON.parse(read('data/repos.json')), langs = JSON.parse(read('data/languages.json'));
  if (!html) throw new Error('data/ is empty: run tools/fetch-data.sh first');
  const counts = {}, days = [];
  for (const m of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)/g)) {
    const n = /^\s*No contributions/.test(m[2]) ? 0 : parseInt((m[2].match(/(\d[\d,]*)\s+contributions?/) || [0, '0'])[1].replace(/,/g, ''), 10);
    counts[m[1]] = n;
  }
  for (const m of html.matchAll(/<td\b[^>]*ContributionCalendar-day[^>]*>/g)) {
    const date = (m[0].match(/data-date="([\d-]+)"/) || [])[1], id = (m[0].match(/\bid="([^"]+)"/) || [])[1];
    const pos = (id || '').match(/-(\d+)-(\d+)$/);
    if (date && pos) days.push({ date: date, row: +pos[1], col: +pos[2], n: counts[id] || 0 });
  }
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  const own = repos.filter(r => !r.fork);
  return { days: days, user: user, stars: own.reduce((s, r) => s + r.stargazers_count, 0), langs: langs };
}
function streaks(days) {
  let longest = 0, run = 0;
  for (const d of days) { run = d.n > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let i = days.length - 1, current = 0;
  if (i >= 0 && days[i].n === 0) i--;                // today doesn't break the streak until it's over
  while (i >= 0 && days[i].n > 0) { current++; i--; }
  return { current: current, longest: longest };
}

// ---------------------------------------------------------------- SVG pieces
function Svg(w, h, title) {
  this.w = w; this.h = h; this.title = String(title).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); this.parts = []; this.defs = [];
}
Svg.prototype.rect = function (x, y, w, h, c) { this.parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" fill="${hex(c)}"/>`); };
Svg.prototype.toString = function (pxWidth) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${pxWidth}" height="${Math.round(pxWidth * this.h / this.w)}" viewBox="0 0 ${this.w} ${this.h}" shape-rendering="crispEdges" role="img" aria-label="${this.title}">\n<title>${this.title}</title>\n<defs>\n${this.defs.join('\n')}\n</defs>\n${this.parts.join('\n')}\n</svg>\n`;
};
// Pixel lettering as one path; k = size of one font pixel
function textPath(t, x, y, k) {
  let d = '';
  for (const ch of t) {
    const g = K.GLYPHS[ch] || K.GLYPHS[' '];
    g.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== '#') continue;
        let n = 1; while (row[i + n] === '#') n++;
        d += `M${r2(x + i * k)} ${r2(y + j * k)}h${r2(n * k)}v${r2(k)}h${r2(-n * k)}z`;
        i += n - 1;
      }
    });
    x += (g[0].length + 1) * k;
  }
  return d;
}
const tw = (t, k) => K.textWidth(t) * k;
Svg.prototype.text = function (t, x, y, k, c, align) {
  if (align === 'right') x -= tw(t, k); else if (align === 'center') x -= tw(t, k) / 2;
  this.parts.push(`<path fill="${hex(c)}" d="${textPath(t, x, y, k)}"/>`);
};
// Minecraft's XP numbers: green with a black outline
Svg.prototype.xpText = function (t, x, y, k, align) {
  if (align === 'right') x -= tw(t, k); else if (align === 'center') x -= tw(t, k) / 2;
  const d = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(o => textPath(t, x + o[0] * k, y + o[1] * k, k)).join('');
  this.parts.push(`<path fill="#000000" d="${d}"/>`, `<path fill="${hex(XP)}" d="${textPath(t, x, y, k)}"/>`);
};
// A GUI window: black notched outline, light top-left bevel, dark bottom-right bevel
// A rectangle with pixel-stepped rounded corners of radius r
Svg.prototype.rrect = function (x, y, w, h, r, c) {
  r = Math.max(0, Math.min(r, Math.floor(Math.min(w, h) / 2)));
  for (let k = 0; k < r; k++) {
    const inset = r - Math.round(Math.sqrt(r * r - (r - k - 0.5) * (r - k - 0.5)));
    this.rect(x + inset, y + k, w - 2 * inset, 1, c); this.rect(x + inset, y + h - 1 - k, w - 2 * inset, 1, c);
  }
  this.rect(x, y + r, w, h - 2 * r, c);
};
// A GUI window with rounded corners: black outline, light top-left bevel, dark bottom-right bevel
Svg.prototype.windowBox = function (x, y, w, h, b) {
  const R = 6 * b;
  this.rrect(x, y, w, h, R, EDGE);
  this.rrect(x + b, y + b, w - 2 * b, h - 2 * b, R - b, LO);
  this.rrect(x + b, y + b, w - 4 * b, h - 4 * b, R - b, HI);
  this.rrect(x + 3 * b, y + 3 * b, w - 6 * b, h - 6 * b, R - 3 * b, GUI);
};
// An inventory slot is 18 units: dark top-left, white bottom-right, grey inside
Svg.prototype.slot = function (x, y, s) {
  s = s || 1;
  this.rect(x, y, 17 * s, 17 * s, SLOT_D); this.rect(x + s, y + s, 17 * s, 17 * s, HI);
  this.rect(x + s, y + s, 16 * s, 16 * s, SLOT);
};
Svg.prototype.xpBar = function (x, y, w, frac) {
  this.rect(x, y, w, 5, EDGE); this.rect(x + 1, y + 1, w - 2, 3, 0x2b2b2b);
  const f = Math.round((w - 2) * Math.max(0, Math.min(1, frac)));
  if (f > 0) { this.rect(x + 1, y + 1, f, 3, XP); this.rect(x + 1, y + 1, f, 1, XP_HI); this.rect(x + 1, y + 3, f, 1, XP_LO); }
  for (let s = x + 10; s < x + w - 2; s += 10) this.rect(s, y + 1, 1, 3, 0x000000);   // segment notches
};

// Minecraft health hearts: a row of 10, each worth 10%, with half hearts. Each heart bounces a pixel or two
// in turn, so a wave runs along the row (switched off for people who ask their system for reduced motion).
const HEART = ['.###.###.', '#rrr#rrr#', '#rwprrrr#', '#rprrrrd#', '.#rrrrd#.', '..#rrd#..', '...#d#...', '....#....'];
const HEART_COLOURS = { '#': 0x1a0606, r: 0xe8211f, d: 0xa30d0d, w: 0xffffff, p: 0xff8a8a };
function heartSymbols(svg) {
  if (svg.hasHearts) return; svg.hasHearts = true;
  const sym = (id, fill) => {
    let d = {};
    HEART.forEach((row, y) => { for (let x = 0; x < 9; x++) {
      const ch = row[x]; if (ch === '.') continue;
      const c = ch === '#' ? HEART_COLOURS['#'] : fill(x) ? HEART_COLOURS[ch] : 0x3a2626;
      (d[c] = d[c] || []).push(`M${x} ${y}h1v1h-1z`);
    } });
    svg.defs.push(`<symbol id="${id}" viewBox="0 0 9 8">` + Object.keys(d).map(c => `<path fill="${hex(+c)}" d="${d[c].join('')}"/>`).join('') + '</symbol>');
  };
  sym('heart-full', () => true); sym('heart-half', x => x <= 4); sym('heart-empty', () => false);
  svg.defs.push(`<style>
@keyframes heartbeat { 0% { transform: translateY(0) } 4% { transform: translateY(-2px) } 8% { transform: translateY(-4px) } 12% { transform: translateY(-2px) } 16%, 100% { transform: translateY(0) } }
.heart { animation: heartbeat 2.4s step-end infinite; }
@media (prefers-reduced-motion: reduce) { .heart { animation: none; } }
</style>`);
}
Svg.prototype.hearts = function (x, y, pct, row) {
  heartSymbols(this);
  let halves = Math.round(pct / 5); if (pct > 0 && halves === 0) halves = 1;   // anything used gets at least half a heart
  for (let i = 0; i < 10; i++) {
    const kind = halves >= 2 * (i + 1) ? 'full' : halves === 2 * i + 1 ? 'half' : 'empty';
    const delay = (i * 0.08 + row * 0.16 - 2.4).toFixed(2);
    this.parts.push(`<g class="heart" style="animation-delay:${delay}s"><use href="#heart-${kind}" x="${x + i * 16}" y="${y}" width="18" height="16"/></g>`);
  }
};

// Item sprites from tools/items.json -> <symbol>s; one path per colour
function itemSymbols(svg) {
  const items = JSON.parse(read('tools/items.json'));
  for (const name in items) {
    const byColour = {};
    items[name].forEach((row, y) => {
      const px = row.match(/.{6}/g);
      for (let x = 0; x < 16; x++) {
        if (px[x] === '------') continue;
        let n = 1; while (x + n < 16 && px[x + n] === px[x]) n++;
        (byColour[px[x]] = byColour[px[x]] || []).push(`M${x} ${y}h${n}v1h-${n}z`);
        x += n - 1;
      }
    });
    svg.defs.push(`<symbol id="${name}" viewBox="0 0 16 16">` + Object.keys(byColour).map(c => `<path fill="#${c}" d="${byColour[c].join('')}"/>`).join('') + '</symbol>');
  }
}
Svg.prototype.item = function (name, x, y, s) { this.parts.push(`<use href="#${name}" x="${r2(x)}" y="${r2(y)}" width="${r2(16 * s)}" height="${r2(16 * s)}"/>`); };

function steveFace(svg, x, y, s) {
  const rows = ['HhHHHHhH', 'HHHhHHHH', 'HSSSSSSH', 'SSSSSSSS', 'SWBSSBWS', 'SSSNNSSS', 'SSMSSMSS', 'SSMMMMSS'];
  const c = { H: 0x332011, h: 0x45301b, S: 0xc1906f, W: 0xffffff, B: 0x4a36b4, N: 0x9a6448, M: 0x6a4028 };
  rows.forEach((r, j) => { for (let i = 0; i < 8; i++) svg.rect(x + i * s, y + j * s, s, s, c[r[i]]); });
}

// Puts a downloaded logo SVG inside a panel at (x, y), size x size. Each logo's ids and CSS classes get
// their own prefix so logos can't restyle each other, and colours set on the outer <svg> tag are kept.
function embedLogo(text, x, y, size, prefix) {
  text = text.replace(/<\?xml[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/g, '')                              // editor leftovers (Inkscape etc.)
    .replace(/<(sodipodi|inkscape):[\w-]+\b[^>]*?\/>/g, '')
    .replace(/<(sodipodi|inkscape):([\w-]+)\b[\s\S]*?<\/\1:\2>/g, '')
    .replace(/\s(?:sodipodi|inkscape):[\w-]+="[^"]*"/g, '');

  const root = (text.match(/<svg\b([^>]*)>/) || [0, ''])[1];
  const attr = n => (root.match(new RegExp('(?:^|\\s)' + n + '="([^"]*)"')) || [])[1];
  const num = v => parseFloat(String(v || '').replace(/px$/, ''));
  const vb = attr('viewBox') || `0 0 ${num(attr('width')) || 128} ${num(attr('height')) || 128}`;
  const keep = ['fill', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity']
    .filter(n => attr(n) !== undefined).map(n => ` ${n}="${attr(n)}"`).join('');
  let inner = text.replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  inner = inner
    .replace(/\bid="([^"]+)"/g, `id="${prefix}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${prefix}-$1)`)
    .replace(/((?:xlink:)?href)="#([^"]+)"/g, `$1="#${prefix}-$2"`)
    .replace(/\bclass="([^"]+)"/g, (m, c) => `class="${c.trim().split(/\s+/).map(k => prefix + '-' + k).join(' ')}"`)
    .replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, a, css, b) => a + css.replace(/\.(-?[A-Za-z_][\w-]*)/g, `.${prefix}-$1`) + b);
  return `<svg x="${r2(x)}" y="${r2(y)}" width="${r2(size)}" height="${r2(size)}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" shape-rendering="geometricPrecision"${keep}>${inner}</svg>`;
}

// ---------------------------------------------------------------- panels

// Small 16x16 sprites drawn from rows of letters
function spriteSymbol(svg, id, rows, colours) {
  const d = {};
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const c = colours[row[x]]; if (c === undefined) continue; (d[c] = d[c] || []).push(`M${x} ${y}h1v1h-1z`); } });
  svg.defs.push(`<symbol id="${id}" viewBox="0 0 ${rows[0].length} ${rows.length}">` + Object.keys(d).map(c => `<path fill="${hex(+c)}" d="${d[c].join('')}"/>`).join('') + '</symbol>');
}
const ICONS = {
  chest: [['................', '................', '.oooooooooooooo.', '.oCCCCCCCCCCCCo.', '.oCccccccccccCo.', '.oCCCCCCCCCCCCo.', '.ooooooLLoooooo.', '.oCCCCCLLCCCCCo.',
    '.oCCCCCCCCCCCCo.', '.oCccccccccccCo.', '.oCCCCCCCCCCCCo.', '.occcccccccccco.', '.oooooooooooooo.', '................', '................', '................'],
    { o: 0x2a1806, C: 0xb07a3a, c: 0x8a5a24, L: 0xd8d8d8 }],
  star: [['................', '.......oo.......', '.......ww.......', '......owwo......', '......wwww......', '..oowwwwwwwwoo..', '...owwwwwwwwo...', '....owwwwwwo....',
    '.....wwwwww.....', '....owwwwwwo....', '....wwwoowww....', '...owwo..owwo...', '...wwo....oww...', '..oo........oo..', '................', '................'],
    { w: 0xf4ffff, o: 0x8fb8cc }],
  book: [['................', '..oooooooooo....', '..oBBBBBBBBoo...', '..oBbbbbbbBopo..', '..oBBBBBBBBopo..', '..oBBBBBBBBopo..', '..oBBByyBBBopo..', '..oBBByyBBBopo..',
    '..oBBBBBBBBopo..', '..oBBBBBBBBopo..', '..oBBBBBBBBopo..', '..oBBBBBBBBopo..', '..ooooooooooppo.', '...oppppppppppo.', '....oooooooooo..', '................'],
    { o: 0x2a1406, B: 0x7a3b1a, b: 0x9a5428, y: 0xe0b030, p: 0xf1e5c6 }],
  clock: [(() => {                                          // gold clock: day sky on top, night below
    const rows = [];
    for (let y = 0; y < 16; y++) { let r = ''; for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      r += d > 7 ? '.' : d > 6 ? 'o' : d > 5 ? 'Y' : (x === 7 || x === 8) && y >= 3 && y <= 8 ? 'h' : y < 8 ? 's' : 'n';
    } rows.push(r); }
    return rows;
  })(), { o: 0x4a3600, Y: 0xf2c830, s: 0x7cc8ff, n: 0x23306a, h: 0x3a2a00 }],
};
// Empty armour and off-hand slot icons, traced from the game's inventory
const ARMOUR = {
  helmet: ['................', '................', '................', '....oooooooo....', '...o........o...', '..o..........o..', '..o..........o..', '..o..........o..',
    '..o..oo..oo..o..', '..o..........o..', '..o..........o..', '...o........o...', '....o......o....', '.....oooooo.....', '................', '................'],
  chest: ['................', '................', '...oooooooooo...', '..o..........o..', '.o............o.', '.o............o.', '.oo..........oo.', '..o..........o..',
    '..o..........o..', '..o..........o..', '..o..........o..', '...o........o...', '...o........o...', '....oooooooo....', '................', '................'],
  legs: ['................', '................', '...oooooooooo...', '...o........o...', '...o........o...', '...o...oo...o...', '...o..o..o..o...', '...o..o..o..o...',
    '...o..o..o..o...', '...o..o..o..o...', '...o..o..o..o...', '...o..o..o..o...', '...o..o..o..o...', '...oooo..oooo...', '................', '................'],
  boots: ['................', '................', '................', '...ooo....ooo...', '...o.o....o.o...', '...o.o....o.o...', '...o.o....o.o...', '...o.o....o.o...',
    '...o.o....o.o...', '..oo.o....o.oo..', '.o...o....o...o.', '.o...o....o...o.', '.ooooo....ooooo.', '................', '................', '................'],
  shield: ['................', '................', '.......oo.......', '.....oo..oo.....', '..ooo......ooo..', '..o..........o..', '..o..........o..', '..o..........o..',
    '...o........o...', '...o........o...', '....o......o....', '.....o....o.....', '......o..o......', '.......oo.......', '................', '................'],
};
// Steve from the front, 16 x 32
const STEVE_FRONT = [
  '....HhHHHHhH....', '....HHHhHHHH....', '....HSSSSSSH....', '....SSSSSSSS....', '....SWBSSBWS....', '....SSSNNSSS....', '....SSMSSMSS....', '....SSMMMMSS....',
  'dbblbbbSSbbbdbbl', 'dbblbbbbSbbbdbbl', 'dbbbbbbbbbbbdbbb', 'ddddbblbbbbbdddd', 'sSSSbbbbbbbbsSSS', 'sSSSbbbbblbbsSSS', 'sSSSbbbbbbbbsSSS', 'sSSSblbbbbbbsSSS',
  'sSSSbbbbbbbbsSSS', 'sSSSbbbbbbbbsSSS', 'sSSSbbbbbbbbsSSS', 'ssSSddddddddssSS', '....qpppqppp....', '....qpppqppp....', '....qpppqppp....', '....qpppqppp....',
  '....qpppqppp....', '....qpppqppp....', '....qpppqppp....', '....qpppqppp....', '....qpppqppp....', '....kKKKkKKK....', '....kKKKkKKK....', '....kkKKkkKK....'];
const STEVE_COLOURS = { H: 0x2f200d, h: 0x3f2a14, S: 0xb4846d, s: 0x9c6e57, W: 0xffffff, B: 0x523d89, N: 0x6a4030, M: 0x5c3a28,
  b: 0x00a8a8, d: 0x008c8c, l: 0x1cb8b8, p: 0x463aa5, q: 0x3a3089, K: 0x6b6b6b, k: 0x575757 };

// One window like Minecraft's inventory: stats where Crafting is, armour slots and Steve on the right,
// and Languages & Tools in the inventory rows below (the last category goes in the hotbar)
function inventoryPanel(d) {
  const W = 480, s = 1.5, SL = 18 * s, box = JSON.parse(read('tools/toolbox.json'));
  const total = d.days.reduce((n, x) => n + x.n, 0), active = d.days.filter(x => x.n > 0).length, st = streaks(d.days);
  const joined = new Date(d.user.created_at), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const top = 22, invTop = top + 4 * SL + 22, rowsMain = box.length - 1, hotbarTop = invTop + 12 + rowsMain * SL + 7;
  const H = hotbarTop + SL + 10;
  const svg = new Svg(W, H, `Inventory of ${d.user.name || d.user.login}: ${total} contributions in the last year, ${active} active days, ` +
    `streak ${st.current} (longest ${st.longest}), ${d.user.public_repos} public repos, ${d.stars} stars, ${d.user.followers} followers. Languages and tools: ` +
    box.map(c => `${c.category}: ${c.items.map(i => i[0]).join(', ')}`).join('; '));
  itemSymbols(svg);
  for (const k in ICONS) spriteSymbol(svg, 'icon-' + k, ICONS[k][0], ICONS[k][1]);
  for (const k in ARMOUR) spriteSymbol(svg, 'armour-' + k, ARMOUR[k], { o: 0x2a2a2a });
  // Steve in separate parts so he can breathe: head, body, both arms and legs
  const part = (r0, r1, c0, c1) => STEVE_FRONT.slice(r0, r1).map(r => r.slice(c0, c1));
  spriteSymbol(svg, 'steve-head', part(0, 8, 4, 12), STEVE_COLOURS);
  spriteSymbol(svg, 'steve-body', part(8, 20, 4, 12).concat(part(19, 20, 4, 12)), STEVE_COLOURS);   // one extra row hides behind the legs
  spriteSymbol(svg, 'steve-arm-l', part(8, 20, 0, 4), STEVE_COLOURS);
  spriteSymbol(svg, 'steve-arm-r', part(8, 20, 12, 16), STEVE_COLOURS);
  spriteSymbol(svg, 'steve-legs', part(20, 32, 4, 12), STEVE_COLOURS);
  svg.defs.push(`<style>
@keyframes breathe { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-2px) } }
@keyframes sway-l { 0%, 100% { transform: rotate(0deg) } 50% { transform: rotate(4deg) } }
@keyframes sway-r { 0%, 100% { transform: rotate(0deg) } 50% { transform: rotate(-4deg) } }
.breathe { animation: breathe 3.2s ease-in-out infinite; }
.sway-l { animation: sway-l 3.2s ease-in-out infinite; }
.sway-r { animation: sway-r 3.2s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .breathe, .sway-l, .sway-r { animation: none; } }
</style>`);

  svg.windowBox(0, 0, W, H, 1);

  // Statistics, where Crafting sits in the real inventory
  const ax = 10, px = ax + SL + 2, sx = px + 72 + 2 + SL + 14;   // armour column, player box, statistics
  svg.text('Statistics', sx, 8, 1, TEXT);
  const stats = [
    ['diamond', 'Contributions', String(total)], ['icon-clock', 'Active days', `${active} of ${d.days.length}`],
    ['emerald', 'Current streak', plural(st.current, 'day')], ['gold', 'Longest streak', plural(st.longest, 'day')],
    ['icon-chest', 'Public repos', String(d.user.public_repos)], ['icon-star', 'Stars earned', String(d.stars)],
    ['head', 'Followers', String(d.user.followers)], ['icon-book', 'Joined', `${MONTHS[joined.getUTCMonth()]} ${joined.getUTCFullYear()}`],
  ];
  stats.forEach((t, i) => {
    const x = sx + Math.floor(i / 4) * Math.floor((W - 10 - sx) / 2), y = top + (i % 4) * SL;
    svg.slot(x, y, s);
    if (t[0] === 'head') steveFace(svg, x + s + 2, y + s + 2, 2.5);
    else svg.item(t[0], x + s, y + s, s);
    svg.text(t[1], x + SL + 6, y + 6, 1, TEXT);
    svg.text(t[2], x + SL + 6, y + 16, 1, VALUE);
  });

  // Armour slots, the player preview with Steve facing straight out, and the off-hand slot, as in the game
  ['helmet', 'chest', 'legs', 'boots'].forEach((a, i) => { svg.slot(ax, top + i * SL, s); svg.item('armour-' + a, ax + s, top + i * SL + s, s); });
  svg.rect(px, top, 72, 4 * SL - 1, SLOT_D); svg.rect(px + 1, top + 1, 72, 4 * SL - 1, HI); svg.rect(px + 1, top + 1, 71, 4 * SL - 2, 0x000000);
  const ox = px + 36 - 24, oy = top + 6, u = 3;          // Steve's top-left corner; one skin pixel = 3 units
  const use = (id, x, y, w, h) => `<use href="#${id}" x="${r2(x)}" y="${r2(y)}" width="${w}" height="${h}"/>`;
  svg.parts.push(
    '<g class="breathe">',
    `<g class="sway-l" style="transform-origin:${r2(ox + 3 * u)}px ${r2(oy + 9 * u)}px">${use('steve-arm-l', ox, oy + 8 * u, 4 * u, 12 * u)}</g>`,
    `<g class="sway-r" style="transform-origin:${r2(ox + 13 * u)}px ${r2(oy + 9 * u)}px">${use('steve-arm-r', ox + 12 * u, oy + 8 * u, 4 * u, 12 * u)}</g>`,
    use('steve-body', ox + 4 * u, oy + 8 * u, 8 * u, 13 * u),
    use('steve-head', ox + 4 * u, oy, 8 * u, 8 * u),
    '</g>',
    use('steve-legs', ox + 4 * u, oy + 20 * u, 8 * u, 12 * u));        // legs stay planted, drawn over the body's extra row

  svg.slot(px + 74, top + 3 * SL, s); svg.item('armour-shield', px + 74 + s, top + 3 * SL + s, s);

  // Languages & Tools in the inventory: one labelled row per category, the last one in the hotbar
  svg.text('Languages & Tools', 10, invTop, 1, TEXT);
  const cols = Math.floor((W - 10 - 138) / SL);
  box.forEach((cat, n) => {
    const hot = n === box.length - 1, y = hot ? hotbarTop : invTop + 12 + n * SL;
    svg.text(cat.category, 12, y + 10, 1, VALUE);
    for (let c = 0; c < cols; c++) {
      const x = W - 10 - cols * SL + c * SL;
      svg.slot(x, y, s);
      const it = cat.items[c]; if (!it) continue;
      const logo = read(`tools/logos/toolbox/${it[1]}.svg`);
      if (logo) svg.parts.push(embedLogo(logo, x + s + 2, y + s + 2, 16 * s - 4, `t${n}-${c}`));
      else svg.text(it[0][0], x + SL / 2, y + 9, 1, 0xffffff, 'center');
    }
  });
  return svg.toString(850);
}

function languagesPanel(d) {
  const names = JSON.parse(read('tools/logo-names.json'));
  const all = Object.keys(d.langs).map(k => [k, d.langs[k]]).sort((a, b) => b[1] - a[1]);
  const sum = all.reduce((s, l) => s + l[1], 0), top = all.slice(0, 5);
  const W = 480, H = 26 + top.length * 22 + 6, svg = new Svg(W, H, 'Top languages: ' + top.map(l => `${l[0]} ${(100 * l[1] / sum).toFixed(1)}%`).join(', '));
  svg.windowBox(0, 0, W, H, 1);
  svg.text('Languages', 8, 7, 1, TEXT);
  top.forEach((l, i) => {
    const y = 22 + i * 22, pct = 100 * l[1] / sum;
    svg.slot(8, y);
    const slug = names[l[0]] || l[0].toLowerCase().replace(/[^a-z0-9]/g, ''), logo = read(`tools/logos/${slug}-original.svg`);
    if (logo) svg.parts.push(embedLogo(logo, 10, y + 2, 14, 'lang' + i));
    else svg.text(l[0][0], 17, y + 5, 1, 0xffffff, 'center');      // no logo found: first letter
    svg.text(l[0], 32, y + 5, 1, VALUE);
    svg.hearts(150, y + 1, pct, i);
    svg.text(pct.toFixed(1) + '%', W - 12, y + 5, 1, TEXT, 'right');
  });
  return svg.toString(850);
}

function contributionsPanel(d) {
  // The year is split into two stacked halves so each slot is about twice the size of a single-row grid.
  const cols = Math.max(...d.days.map(x => x.col)) + 1, half = Math.ceil(cols / 2);
  const gx = 30, W = gx + half * 18 + 10, secH = 12 + 7 * 18, top = [24, 24 + secH + 14];
  const ly = top[1] + secH + 14, H = ly + 22;
  const total = d.days.reduce((s, x) => s + x.n, 0);
  const svg = new Svg(W, H, `Contribution activity: ${total} contributions in the last year, shown as Minecraft items in an inventory`);
  itemSymbols(svg);
  svg.windowBox(0, 0, W, H, 1);
  svg.text('Contribution Activity', 9, 9, 1, TEXT);
  svg.text(`${total} contributions in the last year`, W - 10, 9, 1, TEXT, 'right');

  const month = c => { const x = d.days.find(y => y.col === c); return x ? +x.date.slice(5, 7) : 0; };
  const byPos = {}; d.days.forEach(x => { byPos[x.col + ',' + x.row] = x; });
  [0, 1].forEach(s => {
    const c0 = s * half, y0 = top[s] + 12, starts = [];
    for (let c = c0; c < c0 + half && c < cols; c++) if (c === c0 || month(c) !== month(c - 1)) starts.push(c);
    starts.forEach((c, i) => {                              // month name over the week each month starts
      if (starts[i + 1] && starts[i + 1] - c < 3) return;
      svg.text(MONTHS[month(c) - 1], gx + (c - c0) * 18 + 1, top[s] + 1, 1, TEXT);
    });
    [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']].forEach(r => svg.text(r[1], gx - 5, y0 + r[0] * 18 + 5, 1, TEXT, 'right'));
    for (let c = c0; c < c0 + half; c++) for (let r = 0; r < 7; r++) {
      const x = gx + (c - c0) * 18, y = y0 + r * 18, day = byPos[c + ',' + r];
      svg.slot(x, y);                                       // slots after today stay empty
      if (day && day.n > 0) svg.item(TIERS.filter(t => day.n >= t.from).pop().item, x + 1, y + 1, 1);
    }
  });

  let x = W - 10;                                           // key along the bottom
  for (const t of TIERS.slice().reverse()) {
    x -= 18; svg.slot(x, ly - 5); svg.item(t.item, x + 1, ly - 4, 1);
    x -= 4 + tw(t.label, 1); svg.text(t.label, x, ly, 1, TEXT); x -= 12;
  }
  x -= 18; svg.slot(x, ly - 5); x -= 4 + tw('None', 1); svg.text('None', x, ly, 1, TEXT);
  svg.text('Contributions per day:', 9, ly, 1, TEXT);
  return svg.toString(850);
}


// A Minecraft menu button with a label
function button(label) {
  const W = 200, H = 20, svg = new Svg(W, H, label);
  svg.rrect(0, 0, W, H, 4, EDGE);
  svg.rrect(1, 1, W - 2, H - 2, 3, 0x4c4c4c);
  svg.rrect(1, 1, W - 3, H - 4, 3, 0xa8a8a8);
  svg.rrect(2, 2, W - 4, H - 6, 2, 0x6f6f6f);
  for (let i = 0; i < 60; i++) { const px = 4 + (i * 37) % (W - 10), py = 3 + (i * 5) % (H - 8); svg.rect(px, py, 2, 1, i % 3 ? 0x777777 : 0x666666); }
  svg.text(label, W / 2 + 1, 7, 1, 0x3e3e3e, 'center');
  svg.text(label, W / 2, 6, 1, 0xffffff, 'center');
  return svg.toString(300);
}

function run() {

  const d = loadData();
  write('assets/inventory.svg', inventoryPanel(d));
  write('assets/languages.svg', languagesPanel(d));
  write('assets/contributions.svg', contributionsPanel(d));
  write('assets/button-linkedin.svg', button('Connect on LinkedIn'));
  write('assets/button-email.svg', button('Send me an Email'));
  const st = streaks(d.days);
  return `wrote assets/inventory.svg, languages.svg, contributions.svg, buttons (${d.days.length} days, ${d.days.reduce((s, x) => s + x.n, 0)} contributions, streak ${st.current}/${st.longest})`;
}
