// Halftone texture behind the whole page: a dot grid whose dot sizes follow a soft
// noise field, like printed concrete. The field moves slower than the page (parallax),
// so the background drifts behind the content as you scroll.
// Static under prefers-reduced-motion. Pauses when the tab is hidden.
// While the WE DON'T STOP preview plays, window.__beat.level (0..1, low-frequency energy)
// swells the dots, so the whole printed ground breathes with the kick.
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

  const beat = window.__beat = window.__beat || { level: 0 };
  let W = 0, H = 0, dpr = 1, lastY = -1, lastL = 0;
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lastY = -1;
  }
  function draw(scrollY, L = 0) {
    ctx.clearRect(0, 0, W, H);
    const off = scrollY * PARALLAX;
    const row0 = Math.floor(off / STEP);
    const shift = off - row0 * STEP;
    const cols = Math.ceil(W / STEP) + 1, rows = Math.ceil(H / STEP) + 2;
    for (let r = 0; r < rows; r++) {
      const gy = row0 + r, y = r * STEP - shift;
      for (let c = 0; c < cols; c++) {
        const v = field(c, gy);
        const th = .38 - L * .16, k = Math.max(0, (v - th) / (1 - th));   // only the darker half prints; a kick lets more of the field through
        if (k < .04) continue;
        const rad = Math.min(STEP * .62, k * STEP * .46 * (1 + L * (0.5 + k)));
        ctx.fillStyle = INK + Math.min(.6, 0.10 + k * 0.22 + L * k * .22).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(c * STEP + STEP / 2, y, rad, 0, 6.2832); ctx.fill();
      }
    }
  }
  function tick() {
    const y = reduced ? 0 : scrollY, L = reduced ? 0 : beat.level;
    if (Math.abs(y - lastY) > .5 || Math.abs(L - lastL) > .01) { lastY = y; lastL = L; draw(y, L); }
    if (!reduced) requestAnimationFrame(tick);
  }
  addEventListener('resize', () => { size(); if (reduced) draw(0); });
  size(); tick();
})();
