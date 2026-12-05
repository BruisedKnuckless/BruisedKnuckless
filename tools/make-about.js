// "About Me" Book and Quill. Uses the lettering and GIF writer from make-banner.js.
// Run from the folder that holds README.md:
//   osascript -l JavaScript tools/make-about.js     -> assets/about-book.gif
ObjC.import('Foundation');
const ROOT = ObjC.unwrap($.NSFileManager.defaultManager.currentDirectoryPath);
const SRC = ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError($(ROOT + '/tools/make-banner.js'), 4, null));
const K = new Function(SRC + '\nreturn { GLYPHS, textWidth, fromRows, rng, gifStart, gifFrame, save };')();

// ---------------------------------------------------------------- text
const HEADING = 'About Me';
const AUTHOR = 'by Viraj Wanjari';
const LINES = ['A hobbyist', 'in tech and', 'explorer in', 'the world', 'of tech'];

// ---------------------------------------------------------------- drawing
const W = 320, H = 136, SCALE = 4;
const px = new Int32Array(W * H).fill(-1);       // -1 = transparent
const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c; };
const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c); };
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

const FACE = K.fromRows([
  'HhHHHHhH', 'HHHhHHHH', 'HSSSSSSH', 'SSSSSSSS', 'SWBSSBWS', 'SSSNNSSS', 'SSMSSMSS', 'SSMMMMSS'],
  { H: 0x332011, h: 0x45301b, S: 0xc1906f, W: 0xffffff, B: 0x4a36b4, N: 0x9a6448, M: 0x6a4028 });
const QUILL = K.fromRows([
  '.........ooo', '.......oowwo', '......owwwwo', '.....owwwgo.', '....owwwgwo.', '....owwgwo..',
  '...owwgwwo..', '...owgwoo...', '...ogoo.....', '..ko........', '.k..........', 'k...........'],
  { o: 0x77777f, w: 0xffffff, g: 0xb9b9c4, k: 0x2a2a30 });

const PAPER = 0xf7edd3, PAPER2 = 0xf1e5c6, EDGE = 0xd9c79c, EDGE2 = 0xbda877, INK = 0x2b2118, FADED = 0x8a775a;
function drawBook(quillLift) {
  px.fill(-1);
  const X = 6, Y = 4, w = W - 12, h = H - 10, mid = W / 2;
  rect(X + 2, Y, w - 4, h, 0x2e1808); rect(X, Y + 2, w, h - 4, 0x2e1808);        // leather cover
  rect(X + 2, Y + 2, w - 4, h - 4, 0x6b3d1c);
  rect(X + 2, Y + 2, w - 4, 2, 0x8d5730); rect(X + 2, Y + 2, 2, h - 4, 0x8d5730);
  rect(X + 2, Y + h - 4, w - 4, 2, 0x4e2a12);
  const px0 = X + 8, py0 = Y + 6, pw = w - 16, ph = h - 14;
  rect(px0 - 2, py0 + 2, pw + 4, ph, EDGE2); rect(px0, py0 + ph, pw, 4, EDGE2);  // stacked page edges
  rect(px0, py0 + 2, pw, ph, EDGE);
  rect(px0 + 2, py0, pw - 4, ph, PAPER); rect(px0, py0 + 2, pw, ph - 4, PAPER);
  const r = K.rng(12);
  for (let i = 0; i < 70; i++) rect(px0 + 4 + Math.floor(r() * (pw - 12) / 2) * 2, py0 + 2 + Math.floor(r() * (ph - 6) / 2) * 2, 2 + 2 * Math.floor(r() * 3), 2, PAPER2);
  [[8, 0xeee1c0], [6, 0xe4d4ae], [4, 0xd2bf93], [2, 0xa8925f]].forEach(s => rect(mid - s[0], py0, s[0] * 2, ph, s[1]));  // fold

  const lx = (px0 + mid - 8) / 2;                                                // left page
  centred(HEADING, lx, 22, 2, INK);
  rect(lx - 21, 46, 42, 42, 0x4e2a12); rect(lx - 20, 47, 40, 40, 0x9a6a3a); rect(lx - 18, 49, 36, 36, 0x4e2a12);
  stamp(FACE, lx - 16, 51, 4);
  centred(AUTHOR, lx, 98, 1, FADED);

  const tx = mid + 16; let y = 21, end = 0;                                      // right page
  for (const l of LINES) { end = write(l, tx, y, 2, INK); y += 19; }
  stamp(QUILL, end + 14, y - 19 + 14 - 24 - quillLift, 2);
}

function run(argv) {
  const shots = [0, 2].map(l => { drawBook(l); return px.slice(); });
  const colors = [...new Set([].concat(...shots.map(s => [...new Set(s)])))].filter(c => c >= 0);
  const pal = colors.map(c => [c >> 16, (c >> 8) & 255, c & 255]); while (pal.length < 256) pal.push([0, 0, 0]);
  const idx = s => Uint8Array.from(s, c => (c < 0 ? 255 : colors.indexOf(c)));
  const a = idx(shots[0]), b = idx(shots[1]), o = K.gifStart(W * SCALE, H * SCALE, pal, true);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  a.forEach((v, i) => { if (v !== b[i]) { const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } });
  K.gifFrame(o, a, W, 0, 0, W, H, SCALE, 60);
  K.gifFrame(o, b, W, x0, y0, x1, y1, SCALE, 60);                                // the quill bobs, nothing else moves
  o.b(0x3b);
  const path = argv[0] || 'assets/about-book.gif'; K.save(path, o);
  return path + ': ' + (o.n / 1024).toFixed(0) + ' KB, ' + W * SCALE + 'x' + H * SCALE;
}
