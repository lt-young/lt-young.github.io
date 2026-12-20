/* The light on the koi, shared by the pond, the Works pond and the contact card.
   Her painting stays the skin. Each koi also has a round body modeled from her outline and rendered in Blender, lit by a sun
   from nine sides (three pictures, three sides in each: koi-*-pad-d0..2.jpg), and the shape itself as a normal map with the
   fins marked in blue (koi-*-pad-na.jpg). The shader picks the renders that match how each part of the body is turned on
   screen, so the light stays in the upper left while the koi swim and bend. */
window.KoiLit = (() => {
  const LS = [-0.55, -0.83], EL = 0.9;      // toward the light on screen (y down), and its height in radians
  const FIN = 0.6;                          // how sheer the fins are toward their tips

  // sunlight through ripples: a slow net of light, bent a little so it never reads as a grid. w is in pond px.
  const CAUSTIC = `float caustic(vec2 w, float t){
      w += vec2(38.0 * sin(w.y / 170.0) + 22.0 * sin((w.x + w.y) / 260.0), 38.0 * cos(w.x / 190.0) + 22.0 * sin((w.x - w.y) / 230.0));
      vec2 p = mod(w / 760.0 * 6.2831, 6.2831) - 250.0, i = p; float c = 1.0, inten = 0.005; t += 23.0;
      for (int n = 0; n < 5; n++) { float tt = t * (1.0 - (3.5 / float(n + 1)));
        i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
        c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten))); }
      c /= 5.0; c = 1.17 - pow(c, 1.4); return pow(abs(c), 8.0); }`;

  // goes into a fragment shader after its own "uniform sampler2D t" (the koi's paint)
  const FRAG = `uniform sampler2D kna; uniform sampler2D kd0; uniform sampler2D kd1; uniform sampler2D kd2;
    uniform vec2 kls; uniform float kel; uniform float kfin; uniform float klit;
    float kwt(float az, float a){ float d = abs(mod(az - a + 540.0, 360.0) - 180.0); return max(0.0, 1.0 - d / 40.0); }
    // c: her paint, premultiplied. v: where in the painting. r: how this band of the body is turned from the way she painted it (cos, sin).
    // cau: the caustic light falling here. klit fades the light in once its pictures have arrived (0 = plain paint).
    vec4 koiLit(vec4 c, vec2 v, vec2 r, float cau){
      if (klit <= 0.0 || c.a < 0.004) return c;
      vec2 rr = normalize(r);
      vec4 nt = texture2D(kna, v); float fin = nt.b;      // 0 on the body, 1 out at the fin tips
      vec2 l2 = vec2(rr.x * kls.x + rr.y * kls.y, -rr.y * kls.x + rr.x * kls.y);
      float az = mod(degrees(-atan(l2.y, l2.x)) + 360.0, 360.0);
      vec3 w0 = vec3(kwt(az, 0.0), kwt(az, 40.0), kwt(az, 80.0)), w1 = vec3(kwt(az, 120.0), kwt(az, 160.0), kwt(az, 200.0)), w2 = vec3(kwt(az, 240.0), kwt(az, 280.0), kwt(az, 320.0));
      float D = 2.0 * (dot(texture2D(kd0, v).rgb, w0) + dot(texture2D(kd1, v).rgb, w1) + dot(texture2D(kd2, v).rgb, w2));
      D = mix(D, 0.5 * D + 0.52, min(fin * 3.0, 1.0));        // fins are thin skin with light in them, never a dark ledge
      // wet sheen, worked out live from the modeled shape so it glides along the back as the koi turns
      vec3 n = vec3(nt.rg * 2.0 - 1.0, 0.0); n.z = sqrt(max(1.0 - dot(n.xy, n.xy), 0.02)); n.xy = vec2(rr.x * n.x - rr.y * n.y, rr.y * n.x + rr.x * n.y); n = normalize(n);
      vec3 l3 = normalize(vec3(kls * cos(kel), sin(kel))), h = normalize(l3 + vec3(0.0, 0.0, 1.0));
      float ndh = max(dot(n, h), 0.0), sp = (pow(ndh, 22.0) * 0.13 + pow(ndh, 90.0) * 0.09) * (1.0 - 0.8 * min(fin * 3.0, 1.0)) * clamp(D, 0.0, 1.0);
      vec3 col = c.rgb * (0.2 + 0.8 * D) + vec3(0.92, 1.0, 1.0) * sp * c.a;
      col += vec3(0.75, 1.0, 0.95) * min(cau, 1.0) * c.a;
      // see-through fins, like a real koi's: solid where they join the body, sheer toward the tips, her painted rays staying a little stronger
      vec3 un = c.rgb / max(c.a, 0.01); float mx = max(un.r, max(un.g, un.b)), mn = min(un.r, min(un.g, un.b));
      float ray = smoothstep(0.12, 0.45, (mx - mn) / max(mx, 0.01));
      float sheer = kfin * fin * (1.0 - 0.55 * ray) * 0.9;
      return mix(c, vec4(col, c.a) * (1.0 - sheer), klit);
    }
    // the koi's soft shadow on the pond floor (the paint's own alpha, blurred); sheer fins cast less
    vec4 koiShadow(vec2 v, float op){
      float a = texture2D(t, v, 3.4).a * op; if (klit > 0.0) a *= 1.0 - 0.75 * kfin * texture2D(kna, v).b * klit;
      return vec4(vec3(0.0, 0.05, 0.07) * a, a); }`;

  const NAMES = ['kna', 'kd0', 'kd1', 'kd2'];
  function locs(gl, prog) { const u = {}; NAMES.concat(['kls', 'kel', 'kfin', 'klit']).forEach(n => { u[n] = gl.getUniformLocation(prog, n); }); return u; }
  // fetch a koi's light pictures (base: path without the ending, e.g. "koi-orange-pad"); k.lit is set once all four are in
  function load(gl, k, base, v, done) {
    const srcs = ['-na.jpg', '-d0.jpg', '-d1.jpg', '-d2.jpg'].map(s => base + s + '?v=' + v), imgs = []; let left = srcs.length, bad = false;
    srcs.forEach((s, i) => { const im = new Image(); im.onerror = () => { bad = true; };
      im.onload = () => { imgs[i] = im; if (--left || bad) return;
        // light maps go on a power-of-two canvas with mipmaps, so they stay smooth (no shimmer or pixel stepping) when the koi are drawn small
        k.lit = imgs.map(m => { const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, c.width, c.height);
          const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
          [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(w => gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE));
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return tx; });
        k.litAt = null; if (done) done(k); };
      im.src = s; });
  }
  // call with the koi's program in use, before drawing it. unit: the first of four free texture units. now: seconds, for the fade-in.
  function use(gl, U, k, unit, now) {
    let m = 0;
    if (k.lit) { if (k.litAt == null) k.litAt = now; m = Math.min(1, (now - k.litAt) / 0.6); m = m * m * (3 - 2 * m);
      k.lit.forEach((tx, i) => { gl.activeTexture(gl.TEXTURE0 + unit + i); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1i(U[NAMES[i]], unit + i); });
      gl.activeTexture(gl.TEXTURE0); }
    gl.uniform1f(U.klit, m); gl.uniform2f(U.kls, LS[0], LS[1]); gl.uniform1f(U.kel, EL); gl.uniform1f(U.kfin, FIN);
    return m;
  }
  // how each band of the body is turned from the way she painted it. k.pos: the mesh on screen, k.rest: her traced spine. Fills k.rot.
  function turn(k, N, M) {
    if (!k.rot) k.rot = new Float32Array(N * M * 2);
    const c = (M - 1) >> 1;
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2);
      const sx = k.pos[(b * M + c) * 2] - k.pos[(a * M + c) * 2], sy = k.pos[(b * M + c) * 2 + 1] - k.pos[(a * M + c) * 2 + 1];
      const rx = k.rest[b][0] - k.rest[a][0], ry = k.rest[b][1] - k.rest[a][1];
      const ang = Math.atan2(sy, sx) - Math.atan2(ry, rx), cs = Math.cos(ang), sn = Math.sin(ang);
      for (let j = 0; j < M; j++) { k.rot[(i * M + j) * 2] = cs; k.rot[(i * M + j) * 2 + 1] = sn; }
    }
    return k.rot;
  }
  // her crisp, double-size painting into a mipmapped texture (WebGL 1 only mipmaps power-of-two sizes; uv are 0..1 so stretching is harmless)
  function paintTex(gl, img, big) {
    const wide = big && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 && Math.max(screen.width, screen.height) * (devicePixelRatio || 1) >= 1600;
    const c = document.createElement('canvas'); c.width = wide ? 4096 : 2048; c.height = 2048;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const ani = wide && gl.getExtension('EXT_texture_filter_anisotropic'); if (ani) gl.texParameterf(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return tx;
  }
  // The caustic light for a page whose water is not drawn in this WebGL canvas (the Works pond, the contact card): worked out
  // once per frame at quarter size, laid over the water below as added light, and left on a texture unit for the koi's backs.
  function caustics(gl) {
    const HP = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
    const sh = (ty, src) => { const o = gl.createShader(ty); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const mk = (v, f) => { const q = gl.createProgram(); gl.attachShader(q, sh(gl.VERTEX_SHADER, v)); gl.attachShader(q, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(q); return q; };
    const gen = mk(`attribute vec2 p; varying vec2 wp; uniform vec4 view; void main(){ wp = view.xy + vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5) * view.zw; gl_Position = vec4(p, 0.0, 1.0); }`,
      HP + `varying vec2 wp; uniform float time; ${CAUSTIC} void main(){ gl_FragColor = vec4(vec3(min(caustic(wp, time * 0.22), 1.0)), 1.0); }`);
    const blit = mk(`attribute vec2 p; varying vec2 u; void main(){ u = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`,
      HP + `varying vec2 u; uniform sampler2D t; uniform float k; void main(){ gl_FragColor = vec4(vec3(0.78, 1.0, 0.96) * texture2D(t, u).r * k, 0.0); }`);   // alpha 0 with premultiplied blending: the light is added
    const C = { tex: gl.createTexture(), fb: gl.createFramebuffer(), w: 0, h: 0, ok: false, quad: gl.createBuffer() };
    const U = { view: gl.getUniformLocation(gen, 'view'), time: gl.getUniformLocation(gen, 'time'), t: gl.getUniformLocation(blit, 't'), k: gl.getUniformLocation(blit, 'k') };
    gl.bindBuffer(gl.ARRAY_BUFFER, C.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const quad = prog => { const ap = gl.getAttribLocation(prog, 'p'); gl.bindBuffer(gl.ARRAY_BUFFER, C.quad); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    // view: the stretch of pond the canvas shows, [x, y, w, h]. Leaves the light bound on texture unit `unit`, and the viewport
    // at quarter size (set yours again). False where it cannot be drawn.
    C.pass = (view, time, unit) => {
      const w = Math.max(1, Math.ceil(gl.canvas.width / 4)), h = Math.max(1, Math.ceil(gl.canvas.height / 4));
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, C.tex);
      if (w !== C.w || h !== C.h) { C.w = w; C.h = h;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(q => gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.bindFramebuffer(gl.FRAMEBUFFER, C.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, C.tex, 0);
        C.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
      gl.activeTexture(gl.TEXTURE0);
      if (!C.ok) return false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, C.fb); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(gen);
      gl.uniform4f(U.view, view[0], view[1], view[2], view[3]); gl.uniform1f(U.time, time); quad(gen);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.BLEND); return true;
    };
    C.light = (k, unit) => { gl.useProgram(blit); gl.uniform1i(U.t, unit); gl.uniform1f(U.k, k); quad(blit); };   // over the whole canvas, before the koi
    return C;
  }
  return { LS, EL, FIN, CAUSTIC, FRAG, locs, load, use, turn, paintTex, caustics };
})();
