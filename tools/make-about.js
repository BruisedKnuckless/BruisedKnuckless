// "About Me" Book and Quill, tall pages like Minecraft's book screen, with a pixel portrait from the
// GitHub profile picture (tools/avatar.json). Uses the lettering and GIF writer from make-banner.js.
// Run from the folder that holds README.md:
//   osascript -l JavaScript tools/make-about.js     -> assets/about-book.gif
ObjC.import('Foundation');
const ROOT = ObjC.unwrap($.NSFileManager.defaultManager.currentDirectoryPath);
const readText = p => ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError($(ROOT + '/' + p), 4, null));
const K = new Function(readText('tools/make-banner.js') + '\nreturn { GLYPHS, textWidth, fromRows, rng, gifStart, gifFrame, save };')();
const AVATAR = JSON.parse(readText('tools/avatar.json'));

// ---------------------------------------------------------------- text
const HEADING = 'About Me';
const AUTHOR = 'by Viraj Wanjari';
const HANDLE = '@BruisedKnuckless';
const LINES = ['A hobbyist', 'in tech and', 'explorer in', 'the world', 'of tech'];

// ---------------------------------------------------------------- drawing
const W = 320, H = 204, SCALE = 4;
const px = new Int32Array(W * H).fill(-1);       // -1 = transparent
const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c; };
const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c); };
// A rectangle with pixel-stepped rounded corners of radius r
function rrect(x, y, w, h, r, c) {
  for (let j = 0; j < h; j++) {
    const k = j < r ? r - 1 - j : j >= h - r ? j - (h - r) : -1;
    const inset = k < 0 ? 0 : r - Math.round(Math.sqrt(r * r - (k + 0.5) * (k + 0.5)));
    rect(x + inset, y + j, w - 2 * inset, 1, c);
  }
}
function stamp(s, x, y, k) { s.px.forEach((c, i) => { if (c >= 0) rect(x + (i % s.w) * k, y + Math.floor(i / s.w) * k, k, k, c); }); }
function write(t, x, y, k, c) {
  for (const ch of t) {
    const g = K.GLYPHS[ch];
    g.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(x + i * k, y + j * k, k, k, c); });
    x += (g[0].length + 1) * k;
  }
  return x;
}
const centred = (t, cx, y, k, c) => write(t, Math.round(cx - K.textWidth(t) * k / 2), y, k, c);
const rightAligned = (t, rx, y, k, c) => write(t, rx - K.textWidth(t) * k, y, k, c);

const QUILL = K.fromRows([
  '.........ooo', '.......oowwo', '......owwwwo', '.....owwwgo.', '....owwwgwo.', '....owwgwo..',
  '...owwgwwo..', '...owgwoo...', '...ogoo.....', '..ko........', '.k..........', 'k...........'],
  { o: 0x77777f, w: 0xffffff, g: 0xb9b9c4, k: 0x2a2a30 });

const PAPER = 0xf7edd3, PAPER2 = 0xf1e5c6, EDGE = 0xd9c79c, EDGE2 = 0xbda877, INK = 0x2b2118, FADED = 0x8a775a;
// The photo in 16 tones running from the book's ink to its paper, so it looks printed on the page
function portrait(x, y) {
  const n = AVATAR.size, lo = [0x2b, 0x21, 0x18], hi = [0xfb, 0xf4, 0xe2];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const t = Math.round(AVATAR.grey[j * n + i] / 255 * 15) / 15;
    const c = lo.map((v, q) => Math.round(v + (hi[q] - v) * t));
    put(x + i, y + j, (c[0] << 16) | (c[1] << 8) | c[2]);
  }
}
function drawBook(quillLift) {
  px.fill(-1);
  const X = 4, Y = 3, w = W - 8, h = H - 8, mid = W / 2;
  rrect(X, Y, w, h, 7, 0x2e1808);                                                   // leather cover
  rrect(X + 1, Y + 1, w - 2, h - 2, 6, 0x8d5730);
  rrect(X + 3, Y + 3, w - 4, h - 4, 5, 0x4e2a12);
  rrect(X + 3, Y + 3, w - 6, h - 6, 5, 0x6b3d1c);
  const px0 = X + 9, py0 = Y + 8, pw = w - 18, ph = h - 18;
  rrect(px0 - 2, py0 + 2, pw + 4, ph + 2, 3, EDGE2);                                // stacked page edges
  rrect(px0, py0 + 1, pw, ph, 3, EDGE);
  rrect(px0, py0, pw, ph - 2, 3, PAPER);
  const r = K.rng(12);
  for (let i = 0; i < 110; i++) rect(px0 + 4 + Math.floor(r() * (pw - 12) / 2) * 2, py0 + 2 + Math.floor(r() * (ph - 8) / 2) * 2, 2 + 2 * Math.floor(r() * 3), 2, PAPER2);
  [[8, 0xeee1c0], [6, 0xe4d4ae], [4, 0xd2bf93], [2, 0xa8925f]].forEach(s => rect(mid - s[0], py0, s[0] * 2, ph - 2, s[1]));  // fold

  const lx = Math.round((px0 + mid - 8) / 2);                                     // left page
  rightAligned('Page 1 of 2', mid - 14, py0 + 7, 1, FADED);
  centred(HEADING, lx, py0 + 22, 2, INK);
  const n = AVATAR.size, fx = lx - n / 2 - 4, fy = py0 + 46;
  rect(fx, fy, n + 8, n + 8, 0x4e2a12); rect(fx + 1, fy + 1, n + 6, n + 6, 0x9a6a3a); rect(fx + 3, fy + 3, n + 2, n + 2, 0x4e2a12);
  portrait(fx + 4, fy + 4);
  centred(AUTHOR, lx, fy + n + 18, 1, INK);
  centred(HANDLE, lx, fy + n + 30, 1, FADED);

  rightAligned('Page 2 of 2', px0 + pw - 10, py0 + 7, 1, FADED);                  // right page
  const tx = mid + 16; let y = py0 + 24, end = 0;
  for (const l of LINES) { end = write(l, tx, y, 2, INK); y += 22; }
  stamp(QUILL, end + 14, y - 22 + 14 - 24 - quillLift, 2);
}

function run(argv) {
  const shots = [0, 2].map(l => { drawBook(l); return px.slice(); });
  const colors = [...new Set([].concat(...shots.map(s => [...new Set(s)])))].filter(c => c >= 0);
  if (colors.length > 255) throw new Error('too many colours: ' + colors.length);
  const pal = colors.map(c => [c >> 16, (c >> 8) & 255, c & 255]); while (pal.length < 256) pal.push([0, 0, 0]);
  const index = new Map(colors.map((c, i) => [c, i]));
  const idx = s => Uint8Array.from(s, c => (c < 0 ? 255 : index.get(c)));
  const a = idx(shots[0]), b = idx(shots[1]), o = K.gifStart(W * SCALE, H * SCALE, pal, true);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  a.forEach((v, i) => { if (v !== b[i]) { const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } });
  K.gifFrame(o, a, W, 0, 0, W, H, SCALE, 60);
  K.gifFrame(o, b, W, x0, y0, x1, y1, SCALE, 60);                                // the quill bobs, nothing else moves
  o.b(0x3b);
  const path = argv[0] || 'assets/about-book.gif'; K.save(path, o);
  return path + ': ' + (o.n / 1024).toFixed(0) + ' KB, ' + W * SCALE + 'x' + H * SCALE + ', ' + colors.length + ' colours';
}
