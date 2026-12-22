// Halftone texture behind the whole page: a dot grid whose dot sizes follow a soft
// noise field, like printed concrete. The field moves slower than the page (parallax),
// so the background drifts behind the content as you scroll.
// Static under prefers-reduced-motion. Pauses when the tab is hidden.
(function () {
  const cvs = document.getElementById('bg');
  if (!cvs || !cvs.getContext) return;
  const ctx = cvs.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STEP = 12, PARALLAX = 0.35, INK = 'rgba(40,0,6,';

  const NS = 64, nz = new Float32Array(NS * NS);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < nz.length; i++) nz[i] = rnd();
  function noise(x, y) {
    let xi = Math.floor(x), yi = Math.floor(y); const xf = x - xi, yf = y - yi;
    xi = ((xi % NS) + NS) % NS; yi = ((yi % NS) + NS) % NS;
    const x1 = (xi + 1) % NS, y1 = (yi + 1) % NS;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = nz[yi * NS + xi], b = nz[yi * NS + x1], c = nz[y1 * NS + xi], d = nz[y1 * NS + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const field = (x, y) => noise(x * .055, y * .055) * .65 + noise(x * .17 + 40, y * .17) * .35;

  let W = 0, H = 0, dpr = 1, lastY = -1;
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lastY = -1;
  }
  function draw(scrollY) {
    ctx.clearRect(0, 0, W, H);
    const off = scrollY * PARALLAX;
    const row0 = Math.floor(off / STEP);
    const shift = off - row0 * STEP;
    const cols = Math.ceil(W / STEP) + 1, rows = Math.ceil(H / STEP) + 2;
    for (let r = 0; r < rows; r++) {
      const gy = row0 + r, y = r * STEP - shift;
      for (let c = 0; c < cols; c++) {
        const v = field(c, gy);
        const k = Math.max(0, (v - .38) / .62);           // only the darker half of the field prints
        if (k < .04) continue;
        const rad = k * STEP * .46;
        ctx.fillStyle = INK + (0.10 + k * 0.22).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(c * STEP + STEP / 2, y, rad, 0, 6.2832); ctx.fill();
      }
    }
  }
  function tick() {
    const y = reduced ? 0 : scrollY;
    if (Math.abs(y - lastY) > .5) { lastY = y; draw(y); }
    if (!reduced) requestAnimationFrame(tick);
  }
  addEventListener('resize', () => { size(); if (reduced) draw(0); });
  size(); tick();
})();
