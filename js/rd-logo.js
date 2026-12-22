// Cursor-driven reaction-diffusion on the Elon Bass chrome logo.
// The logo sits still. Where the cursor (or a finger) passes, a Gray-Scott pattern
// grows for a moment and warps the chrome like liquid metal, then heals back.
// WebGL2 + half-float render targets. Without them the plain <img> stays visible.
(function () {
  const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;

  // One simulation step. x = A, y = B (the pattern), z = life (where the cursor has been).
  // Coral-type growth where life is high; outside it the kill rate rises, so the pattern
  // dies back and the logo heals within a few seconds.
  const SIM = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D s; uniform vec2 px; uniform vec4 brush; // xy pos, z radius (cells), w strength
vec3 T(vec2 q){ return texture(s, q).xyz; }
void main(){
  vec3 c = T(uv);
  vec3 lap = -c
    + .2*(T(uv+vec2(px.x,0)) + T(uv-vec2(px.x,0)) + T(uv+vec2(0,px.y)) + T(uv-vec2(0,px.y)))
    + .05*(T(uv+px) + T(uv-px) + T(uv+vec2(px.x,-px.y)) + T(uv+vec2(-px.x,px.y)));
  float life = clamp(c.z*2., 0., 1.);
  const float f = .0545;
  float k = .0595 + (1. - life)*.025;
  float r = c.x*c.y*c.y;
  float a = c.x + (lap.x - r + f*(1.-c.x));
  float b = c.y + (.5*lap.y + r - (k+f)*c.y);
  float l = (c.z + .25*lap.z) * .9994;
  vec2 d = (uv - brush.xy) / px;
  float h = brush.w * (1. - smoothstep(0., brush.z, length(d)));
  if (h > .01) {
    b = max(b, h*.5) + (fract(sin(dot(uv, vec2(12.9898,78.233)))*43758.5453) - .5) * .2 * h;
    l = max(l, h);
  }
  o = vec4(clamp(a,0.,1.), clamp(b,0.,1.), clamp(l,0.,1.), 1);
}`;

  const DRAW = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D s, logo; uniform vec2 px;
float B(vec2 q){ return texture(s, q).y; }
void main(){
  float b = B(uv);
  vec2 g = vec2(B(uv+vec2(px.x*2.,0)) - B(uv-vec2(px.x*2.,0)), B(uv+vec2(0,px.y*2.)) - B(uv-vec2(0,px.y*2.)));
  vec2 off = g * .15;                                  // the warp
  vec2 t = vec2(uv.x, 1.-uv.y);
  vec2 tw = t + vec2(off.x, -off.y);
  vec4 L  = texture(logo, tw);
  float rr = texture(logo, tw + vec2(off.x, -off.y)*.12).r;  // a faint chromatic split
  float bb = texture(logo, tw - vec2(off.x, -off.y)*.12).b;
  vec3 col = vec3(rr, L.g, bb);
  vec3 n = normalize(vec3(-g*6., .4));
  float spec = pow(max(dot(n, normalize(vec3(-.4,.6,.7))), 0.), 18.);
  col += spec * smoothstep(.05, .25, b) * L.a * .8;    // liquid highlights only on the metal
  o = vec4(col * L.a, L.a);
}`;

  window.RDLogo = function (host, src, opts = {}) {
    if (opts.reduced) return null;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;

    const W = 512, H = Math.round(512 * 724 / 2172);
    const sh = (type, code) => { const x = gl.createShader(type); gl.shaderSource(x, code); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(x); return x; };
    const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); return p; };
    let simP, drawP;
    try { simP = prog(SIM); drawP = prog(DRAW); } catch (e) { console.warn('RD shader', e); return null; }
    const U = (p, n) => gl.getUniformLocation(p, n);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const tex = (data, f16) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      if (f16) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.FLOAT, data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const init = new Float32Array(W * H * 4);
    for (let i = 0; i < W * H; i++) { init[i * 4] = 1; init[i * 4 + 3] = 1; }
    const state = [tex(init, true), tex(init, true)];
    const fbs = state.map(t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; });
    let cur = 0, logoT = null, brush = [0, 0, 14, 0], quiet = 0, raf = 0;

    const img = new Image();
    img.src = src;
    img.onload = () => { logoT = tex(img, false); host.appendChild(canvas); host.classList.add('gl'); draw(); };

    function step() {
      gl.useProgram(simP); gl.viewport(0, 0, W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[1 - cur]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, state[cur]); gl.uniform1i(U(simP, 's'), 0);
      gl.uniform2f(U(simP, 'px'), 1 / W, 1 / H); gl.uniform4f(U(simP, 'brush'), brush[0], brush[1], brush[2], brush[3]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      cur = 1 - cur;
    }
    function draw() {
      const r = host.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      const w = Math.min(2048, Math.round(r.width * dpr)), h = Math.round(w * r.height / Math.max(1, r.width));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.useProgram(drawP); gl.viewport(0, 0, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, state[cur]); gl.uniform1i(U(drawP, 's'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, logoT); gl.uniform1i(U(drawP, 'logo'), 1);
      gl.uniform2f(U(drawP, 'px'), 1 / W, 1 / H);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // Runs only while something is happening; sleeps about 10 s after the last touch, once the logo has healed.
    function frame() {
      for (let i = 0; i < 8; i++) step();
      brush[3] = 0;
      if (logoT) draw();
      raf = ++quiet < 600 ? requestAnimationFrame(frame) : 0;
    }
    function wake() { quiet = 0; if (!raf) raf = requestAnimationFrame(frame); }

    let last = null;
    host.addEventListener('pointermove', (e) => {
      const r = host.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = 1 - (e.clientY - r.top) / r.height;
      const v = last ? Math.hypot(x - last[0], y - last[1]) : 0; last = [x, y];
      brush = [x, y, 12 + Math.min(10, v * 300), 1];
      wake();
    });
    host.addEventListener('pointerleave', () => { last = null; });
    return { poke(x, y, r = 18) { brush = [x, y, r, 1]; wake(); } };
  };
})();
