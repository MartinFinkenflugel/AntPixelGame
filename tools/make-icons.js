// Draws the app icons (a chunky strawberry being eaten by an ant) with headless Chrome.
// usage: NODE_PATH=$(npm root -g) node tools/make-icons.js   (needs playwright + Chrome)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const root = path.join(__dirname, '..');
const draw = (size) => {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), u = size / 16;
  const mix = (hex, to, k) => { const n = parseInt(hex.slice(1), 16), a = [n >> 16 & 255, n >> 8 & 255, n & 255], b = to ? [255, 255, 255] : [0, 0, 0]; return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * k)) + ')'; };
  const cube = (x, y, s, hex) => { const b = s * 0.17; g.fillStyle = mix(hex, 0, .38); g.fillRect(x, y, s, s);
    g.fillStyle = mix(hex, 1, .42); g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y); g.lineTo(x + s - b, y + b); g.lineTo(x + b, y + s - b); g.lineTo(x, y + s); g.fill();
    g.fillStyle = hex; g.fillRect(x + b, y + b, s - 2 * b, s - 2 * b); };
  g.fillStyle = '#f4ead8'; g.fillRect(0, 0, size, size);
  const pic = ['....gg....', '...gggg...', '.rrrrrrrr.', 'rrwrrrrwrr', 'rrrrrwrrrr', 'rwrrrrrr..', '.rrrrwr...', '..rrrr....', '...rr.....'];
  const pal = { r: '#e53935', w: '#ffe082', g: '#43a047' };
  pic.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') cube((3 + x) * u, (3.5 + y) * u, u, pal[ch]); }));
  // ant carrying a red block, walking away from the bite
  g.save(); g.translate(12.4 * u, 10.6 * u); g.rotate(-0.5); const s = 3.2 * u, body = '#3b2a20';
  g.strokeStyle = body; g.lineWidth = s * 0.08; g.lineCap = 'round';
  for (let k = -1; k <= 1; k++) for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(k * s * .12, 0); g.lineTo(k * s * .2 + sd * k * s * .05, sd * s * .3); g.lineTo(k * s * .32, sd * s * .44); g.stroke(); }
  g.beginPath(); g.moveTo(s * .55, -s * .08); g.quadraticCurveTo(s * .78, -s * .3, s * .9, -s * .18); g.moveTo(s * .55, s * .08); g.quadraticCurveTo(s * .78, s * .3, s * .9, s * .18); g.stroke();
  g.fillStyle = body; g.beginPath(); g.ellipse(-s * .42, 0, s * .3, s * .24, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, 0, s * .16, s * .13, 0, 0, 7); g.fill(); g.beginPath(); g.arc(s * .4, 0, s * .23, 0, 7); g.fill();
  for (const sd of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(s * .48, sd * s * .11, s * .1, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(s * .52, sd * s * .11, s * .05, 0, 7); g.fill(); }
  cube(s * .25 - s * .21, -s * .21, s * .42, '#e53935');
  g.restore();
  return c.toDataURL('image/png');
};
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }), p = await b.newPage();
  for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
    const url = await p.evaluate(draw, size);
    fs.writeFileSync(path.join(root, name), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', name);
  }
  await b.close();
})();
