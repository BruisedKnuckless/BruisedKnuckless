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
Svg.prototype.windowBox = function (x, y, w, h, b) {
  this.rect(x + b, y, w - 2 * b, h, EDGE); this.rect(x, y + b, w, h - 2 * b, EDGE);
  this.rect(x + b, y + b, w - 3 * b, h - 3 * b, HI);
  this.rect(x + 3 * b, y + 3 * b, w - 4 * b, h - 4 * b, LO);
  this.rect(x + b, y + h - 3 * b, b, b, GUI); this.rect(x + w - 3 * b, y + b, b, b, GUI);
  this.rect(x + 3 * b, y + 3 * b, w - 6 * b, h - 6 * b, GUI);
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

function statsPanel(d) {
  const W = 480, H = 132, svg = new Svg(W, H, `Statistics for ${d.user.name || d.user.login}`);
  const total = d.days.reduce((s, x) => s + x.n, 0), active = d.days.filter(x => x.n > 0).length;
  const best = d.days.reduce((b, x) => (x.n > b.n ? x : b), { n: 0 }), st = streaks(d.days);
  svg.windowBox(0, 0, W, H, 1);
  svg.text('Statistics', 8, 7, 1, TEXT);

  svg.slot(8, 20, 2); steveFace(svg, 10, 22, 4);
  svg.text(d.user.name || d.user.login, 48, 26, 2, VALUE);
  svg.text('@' + d.user.login, 48, 46, 1, TEXT);

  svg.xpText(String(total), 384, 21, 2, 'center');
  svg.xpBar(300, 41, 168, active / d.days.length);
  svg.text(`${active} of ${d.days.length} days active`, 384, 50, 1, TEXT, 'center');

  const joined = new Date(d.user.created_at), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const rows = [
    ['Contributions (year)', String(total), 'Public repos', String(d.user.public_repos)],
    ['Active days', String(active), 'Stars earned', String(d.stars)],
    ['Current streak', plural(st.current, 'day'), 'Followers', String(d.user.followers)],
    ['Longest streak', plural(st.longest, 'day'), 'Joined', `${MONTHS[joined.getUTCMonth()]} ${joined.getUTCFullYear()}`],
  ];
  rows.forEach((r, i) => {
    const y = 66 + i * 14;
    svg.rect(8, y - 3, W - 16, 13, i % 2 ? 0xbdbdbd : 0xb3b3b3);
    svg.text(r[0], 14, y, 1, TEXT); svg.text(r[1], W / 2 - 10, y, 1, VALUE, 'right');
    svg.rect(W / 2 - 1, y - 3, 2, 13, GUI);
    svg.text(r[2], W / 2 + 10, y, 1, TEXT); svg.text(r[3], W - 14, y, 1, VALUE, 'right');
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

// Languages & Tools as a chest: each category is a labelled row of big inventory slots holding the logos
function toolboxPanel() {
  const box = JSON.parse(read('tools/toolbox.json')), s = 1.5, slotW = 18 * s, colW = 226, rowH = 52;
  const W = 480, H = 22 + Math.ceil(box.length / 2) * rowH + 4;
  const svg = new Svg(W, H, 'Languages and tools: ' + box.map(c => `${c.category}: ${c.items.map(i => i[0]).join(', ')}`).join('; '));
  svg.windowBox(0, 0, W, H, 1);
  svg.text('Languages & Tools', 8, 7, 1, TEXT);
  box.forEach((cat, n) => {
    const x0 = 9 + (n % 2) * (colW + 12), y0 = 22 + Math.floor(n / 2) * rowH;
    svg.text(cat.category, x0, y0, 1, VALUE);
    cat.items.forEach((it, i) => {
      const x = x0 + i * slotW, y = y0 + 12;
      svg.slot(x, y, s);
      const logo = read(`tools/logos/toolbox/${it[1]}.svg`);
      if (logo) svg.parts.push(embedLogo(logo, x + s + 2, y + s + 2, 16 * s - 4, `t${n}-${i}`));
      else svg.text(it[0][0], x + slotW / 2, y + 9, 1, 0xffffff, 'center');
    });
  });
  return svg.toString(850);
}

// A Minecraft menu button with a label
function button(label) {
  const W = 200, H = 20, svg = new Svg(W, H, label);
  svg.rect(0, 0, W, H, EDGE);
  svg.rect(1, 1, W - 2, H - 2, 0x6f6f6f);
  svg.rect(1, 1, W - 2, 1, 0xa8a8a8); svg.rect(1, 1, 1, H - 3, 0xa8a8a8);
  svg.rect(1, H - 3, W - 2, 2, 0x4c4c4c); svg.rect(W - 2, 2, 1, H - 4, 0x575757);
  for (let i = 0; i < 60; i++) { const px = 3 + (i * 37) % (W - 6), py = 3 + (i * 5) % (H - 7); svg.rect(px, py, 2, 1, i % 3 ? 0x777777 : 0x666666); }
  svg.text(label, W / 2 + 1, 7, 1, 0x3e3e3e, 'center');
  svg.text(label, W / 2, 6, 1, 0xffffff, 'center');
  return svg.toString(300);
}

function run() {

  const d = loadData();
  write('assets/stats.svg', statsPanel(d));
  write('assets/languages.svg', languagesPanel(d));
  write('assets/contributions.svg', contributionsPanel(d));
  write('assets/toolbox.svg', toolboxPanel());
  write('assets/button-linkedin.svg', button('Connect on LinkedIn'));
  write('assets/button-email.svg', button('Send me an Email'));
  const st = streaks(d.days);
  return `wrote assets/stats.svg, languages.svg, contributions.svg (${d.days.length} days, ${d.days.reduce((s, x) => s + x.n, 0)} contributions, streak ${st.current}/${st.longest})`;
}
