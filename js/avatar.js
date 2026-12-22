// ELON BASS game-style avatar: a blocky, toon-shaded figure that turns 360° on a small stage,
// with two speaker stacks behind it. Curls, black tank top, cross chain, tattoos on the right
// forearm, wide black pants, black chunky track sneakers with orange laces.
// Built from primitives with three.js (vendored in js/three/). No external assets.
import * as THREE from './three/three.module.min.js';

export function mountAvatar(host, { reduced = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (e) { canvas.remove(); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.set(0, 2.2, 11);
  camera.lookAt(0, 1.55, 0);

  // toon ramp: 3 hard steps
  const ramp = new THREE.DataTexture(new Uint8Array([80, 80, 80, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  const toon = c => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp });
  const ink = new THREE.MeshBasicMaterial({ color: 0x0c0306, side: THREE.BackSide });

  const M = {
    skin: toon(0xf0c3a0), hair: toon(0x3a2418), tank: toon(0x302e36), pants: toon(0x141216),
    shoe: toon(0x232226), sole: toon(0x34333a), soleDark: toon(0x141316), lace: toon(0xff7a1a),
    silver: toon(0xdedfe6), tat: new THREE.MeshBasicMaterial({ color: 0x1f1a24 }),
    eye: new THREE.MeshBasicMaterial({ color: 0x120a08 }), shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    mouth: new THREE.MeshBasicMaterial({ color: 0x7a2c25 }), red: toon(0xdc1f2c), stage: toon(0x1a0a0d),
    box: toon(0x1c1a1f), cone: toon(0x0e0d10), coneRing: toon(0x3b3940), grille: toon(0x2c2a30)
  };

  // every solid part gets an inverted-hull outline
  const part = (geo, mat, parent, line = 0.035) => {
    const m = new THREE.Mesh(geo, mat);
    if (line) { const o = new THREE.Mesh(geo, ink); o.scale.setScalar(1 + line); m.add(o); }
    parent.add(m); return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // stage + floor shadow
  const stage = new THREE.Group(); scene.add(stage);
  part(new THREE.CylinderGeometry(1.25, 1.32, 0.18, 8), M.stage, stage, 0.02).position.y = -0.09;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.29, 0.035, 4, 8), M.red); rim.rotation.x = Math.PI / 2; rim.rotation.z = Math.PI / 8; stage.add(rim);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; stage.add(shadow);

  // two speaker stacks behind, same blocky style; the woofers pump on the beat
  const woofers = [];
  for (const s of [-1, 1]) {
    const sp = new THREE.Group(); sp.position.set(s * 1.95, 0, -1.4); sp.rotation.y = -s * 0.28; scene.add(sp);
    part(box(1.0, 2.3, 0.8), M.box, sp, 0.025).position.y = 1.15;
    const trim = new THREE.Mesh(box(1.02, 0.06, 0.82), M.red); trim.position.y = 2.28; sp.add(trim);
    const grill = new THREE.Mesh(box(0.86, 2.12, 0.02), M.grille); grill.position.set(0, 1.15, 0.405); sp.add(grill);
    for (const y of [0.62, 1.42]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 8), M.coneRing); ring.rotation.x = Math.PI / 2; ring.position.set(0, y, 0.42); sp.add(ring);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.12, 0.12, 8), M.cone); cone.rotation.x = -Math.PI / 2; cone.position.set(0, y, 0.44); sp.add(cone);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 8), M.coneRing); cap.rotation.x = Math.PI / 2; cap.position.set(0, y, 0.5); sp.add(cap);
      woofers.push(cone, cap);
    }
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 6), M.coneRing); tw.rotation.x = Math.PI / 2; tw.position.set(0, 2.0, 0.42); sp.add(tw);
  }

  const root = new THREE.Group(); scene.add(root);      // turns
  const body = new THREE.Group(); root.add(body);       // bounces

  // black chunky track sneakers: stacked soles, layered upper, orange laces
  const shoe = side => {
    const g = new THREE.Group(); g.position.set(side * 0.27, 0, 0.06); g.rotation.y = side * 0.08; g.scale.set(1.18, 1.35, 1.2);
    const layer = (w, h, d, y, z, mat) => { const m = part(box(w, h, d), mat, g, 0.03); m.position.set(0, y, z); return m; };
    layer(0.42, 0.09, 0.78, 0.045, 0.02, M.soleDark);
    layer(0.40, 0.07, 0.72, 0.125, 0.04, M.sole);
    layer(0.39, 0.06, 0.70, 0.19, 0.03, M.soleDark);
    layer(0.34, 0.16, 0.30, 0.25, 0.2, M.shoe);       // toe box
    layer(0.36, 0.24, 0.44, 0.32, -0.12, M.shoe);     // upper
    layer(0.37, 0.07, 0.36, 0.28, 0.0, M.sole);
    layer(0.12, 0.2, 0.07, 0.4, -0.34, M.sole);       // heel tab
    for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(box(0.26, 0.03, 0.035), M.lace); l.position.set(0, 0.35 + i * 0.012, 0.16 - i * 0.065); l.rotation.x = -0.35; g.add(l); }
    const tag = new THREE.Mesh(box(0.012, 0.05, 0.42), M.lace); tag.position.set(side * 0.19, 0.24, 0.02); g.add(tag);
    return g;
  };
  body.add(shoe(-1), shoe(1));

  // wide black pants (hexagonal = angular)
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(s * 0.24, 0, 0); body.add(g);
    part(new THREE.CylinderGeometry(0.21, 0.28, 0.86, 6), M.pants, g).position.y = 0.92;
    part(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 6), M.pants, g, 0.02).position.y = 0.52;
  }
  part(box(0.9, 0.32, 0.56), M.pants, body).position.y = 1.36;

  // blocky torso in a black tank top
  part(box(0.98, 0.8, 0.56), M.tank, body).position.y = 1.85;
  part(box(0.84, 0.2, 0.5), M.tank, body).position.y = 1.5;   // tapered waist
  part(box(1.04, 0.12, 0.6), M.tank, body, 0.03).position.y = 2.2;
  for (const s of [-1, 1]) part(box(0.26, 0.24, 0.32), M.skin, body).position.set(s * 0.62, 2.18, 0);
  part(box(0.36, 0.1, 0.4), M.skin, body, 0.02).position.set(0, 2.27, 0.04);
  part(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 6), M.skin, body).position.y = 2.36;

  // cross chain: links around the neck + a cross pendant on the chest
  const chain = new THREE.Group(); chain.position.set(0, 2.27, 0.04); body.add(chain);
  for (let i = 0; i < 14; i++) {
    const a = (i / 13) * Math.PI;
    const l = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.008, 4, 6), M.silver);
    l.position.set(Math.cos(a) * 0.2, -Math.sin(a) * 0.2, 0.22 + Math.sin(a) * 0.06); l.rotation.y = a; chain.add(l);
  }
  const cross = new THREE.Group(); cross.position.set(0, -0.28, 0.29); chain.add(cross);
  cross.add(new THREE.Mesh(box(0.035, 0.15, 0.025), M.silver));
  const bar = new THREE.Mesh(box(0.1, 0.035, 0.025), M.silver); bar.position.y = 0.03; cross.add(bar);

  // blocky arms on shoulder pivots; tattoos on the right forearm (character's right = -x)
  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.66, 2.16, 0); body.add(pivot);
    part(box(0.22, 0.44, 0.24), M.skin, pivot).position.y = -0.26;
    const fore = part(box(0.2, 0.4, 0.22), M.skin, pivot); fore.position.set(0, -0.68, 0.03);
    part(box(0.2, 0.2, 0.2), M.skin, pivot).position.set(0, -0.96, 0.05);
    if (s < 0) {
      const tg = new THREE.Group(); tg.position.copy(fore.position); pivot.add(tg);
      const t = (w, h, x, y, z, ry = 0, rz = 0) => { const m = new THREE.Mesh(box(w, h, 0.006), M.tat); m.position.set(x, y, z); m.rotation.set(0, ry, rz); tg.add(m); };
      t(0.1, 0.02, 0, 0.12, 0.114, 0, 0.3); t(0.02, 0.12, -0.02, 0.02, 0.114, 0, -0.2);
      t(0.08, 0.02, 0.01, -0.07, 0.114, 0, -0.4); t(0.03, 0.03, 0.04, 0.05, 0.114, 0, 0.78);
      t(0.12, 0.02, -0.103, 0.08, 0, Math.PI / 2, 0.5); t(0.1, 0.02, -0.103, -0.04, 0, Math.PI / 2, -0.35);
      t(0.02, 0.1, -0.103, -0.12, 0.02, Math.PI / 2, 0);
    }
    pivot.rotation.z = s * 0.14; arms.push([pivot, s]);
  }

  // head: low-poly, with a full mop of curls (no gaps at the temples)
  const head = new THREE.Group(); head.position.y = 2.95; body.add(head);
  part(new THREE.IcosahedronGeometry(0.64, 1), M.skin, head);
  for (const s of [-1, 1]) {
    part(box(0.08, 0.18, 0.13), M.skin, head, 0.03).position.set(s * 0.62, -0.06, 0);
    const eye = new THREE.Mesh(box(0.1, 0.16, 0.04), M.eye); eye.position.set(s * 0.21, -0.04, 0.58); head.add(eye);
    const hi = new THREE.Mesh(box(0.035, 0.035, 0.02), M.shine); hi.position.set(s * 0.21 + 0.025, 0.01, 0.605); head.add(hi);
    const brow = new THREE.Mesh(box(0.17, 0.04, 0.03), M.hair); brow.position.set(s * 0.21, 0.12, 0.6); brow.rotation.z = -s * 0.12; head.add(brow);
  }
  part(box(0.08, 0.1, 0.06), M.skin, head, 0.02).position.set(0, -0.12, 0.62);
  const mouth = new THREE.Mesh(box(0.13, 0.025, 0.02), M.mouth); mouth.position.set(0, -0.27, 0.58); head.add(mouth);

  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const curlGeo = new THREE.IcosahedronGeometry(1, 0);
  const curl = (v, r) => { const c = part(curlGeo, M.hair, head, 0.07); c.scale.setScalar(r); c.position.copy(v); c.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); };
  for (let i = 0; i < 175; i++) {
    const y = 1 - rnd() * 1.5;
    const th = rnd() * Math.PI * 2, rr = Math.sqrt(Math.max(0, 1 - y * y));
    const d = new THREE.Vector3(rr * Math.cos(th), y, rr * Math.sin(th));
    if (d.z > 0.35 && d.y < 0.5) continue;                                   // face stays clear
    if (d.y < -0.25 && d.z > -0.3) continue;                                // low curls only at the back of the head
    if (d.y < 0 && Math.abs(d.x) > 0.8 && Math.abs(d.z) < 0.25) continue;    // ears stay visible
    curl(d.multiplyScalar(0.63 + rnd() * 0.05), 0.13 + rnd() * 0.06);
  }
  // closed ring of curls at the back and sides of the head (no skin showing from behind)
  for (const y of [0.05, -0.2, -0.4]) for (let k = 0; k <= 10; k++) {
    const th = Math.PI * (1.05 + k * 0.09), rr = Math.sqrt(1 - y * y);
    curl(new THREE.Vector3(rr * Math.cos(th) * 0.64, y * 0.64, rr * Math.sin(th) * 0.64), 0.14 + rnd() * 0.04);
  }
  // temples + a full fringe down to the brows
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) curl(new THREE.Vector3(s * (0.5 - i * 0.03), 0.28 - i * 0.12, 0.36 - i * 0.04), 0.13 + rnd() * 0.03);
  for (let i = 0; i < 11; i++) {
    const x = -0.5 + i * 0.1 + (rnd() - 0.5) * 0.03;
    curl(new THREE.Vector3(x, 0.3 + rnd() * 0.06 - Math.abs(x) * 0.12, 0.5 - Math.abs(x) * 0.3), 0.12 + rnd() * 0.04);
  }

  scene.add(new THREE.HemisphereLight(0xffffff, 0x401018, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(3, 5, 4); scene.add(key);
  const back = new THREE.DirectionalLight(0xff3445, 1.8); back.position.set(-4, 3, -3); scene.add(back);

  const size = () => {
    const w = host.clientWidth || 300, h = host.clientHeight || 400;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.position.z = w / h < 0.85 ? 13.5 : 11;   // portrait boxes: step back so the speakers fit
    camera.updateProjectionMatrix();
  };
  size(); new ResizeObserver(size).observe(host);

  let visible = false, raf = 0, last = 0, t = 0;
  const pose = time => {
    root.rotation.y = time * 0.9;
    const beat = Math.abs(Math.sin(time * 3.6));
    body.position.y = beat * 0.07;
    head.rotation.z = Math.sin(time * 3.6) * 0.05;
    head.rotation.x = -beat * 0.04;
    arms.forEach(([p, s]) => { p.rotation.x = Math.sin(time * 3.6 + (s > 0 ? Math.PI : 0)) * 0.25; });
    shadow.scale.setScalar(1 - beat * 0.08);
    const pump = 1 + Math.pow(beat, 6) * 0.9;
    woofers.forEach(w => { w.scale.y = pump; });
  };
  const frame = now => {
    raf = 0; if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; t += dt;
    pose(t); renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  if (reduced) { pose(0.75); renderer.render(scene, camera); }
  else {
    new IntersectionObserver(es => es.forEach(e => {
      visible = e.isIntersecting;
      if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    })).observe(host);
  }
  return { render: time => { pose(time); renderer.render(scene, camera); } };
}
