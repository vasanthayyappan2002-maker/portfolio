// Codemure Ink-Bleed WebGL2 Theme Transition (adapted from codemure-official/ink-bleed-theme-changer, MIT License)
(function () {
  var NOISE_SIZE = 256;
  var NOISE_CELLS = 32;
  var BG_COLORS = { light: '#fdf9fa', dark: '#0d0a14' };
  var RIM_COLORS = {
    dark: [0.05, 0.02, 0.08],
    light: [1.0, 0.96, 0.98]
  };

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function noiseChannel(rand) {
    var gx = new Float32Array(NOISE_CELLS * NOISE_CELLS);
    var gy = new Float32Array(NOISE_CELLS * NOISE_CELLS);
    for (var i = 0; i < gx.length; i++) {
      var a = rand() * Math.PI * 2;
      gx[i] = Math.cos(a);
      gy[i] = Math.sin(a);
    }
    var texelsPerCell = NOISE_SIZE / NOISE_CELLS;
    var out = new Float32Array(NOISE_SIZE * NOISE_SIZE);
    var fade = function (t) { return t * t * t * (t * (t * 6 - 15) + 10); };
    var at = function (cx, cy) {
      return ((cy + NOISE_CELLS) % NOISE_CELLS) * NOISE_CELLS + ((cx + NOISE_CELLS) % NOISE_CELLS);
    };

    for (var y = 0; y < NOISE_SIZE; y++) {
      var py = (y + 0.5) / texelsPerCell;
      var cy = Math.floor(py);
      var fy = py - cy;
      var v = fade(fy);
      for (var x = 0; x < NOISE_SIZE; x++) {
        var px = (x + 0.5) / texelsPerCell;
        var cx = Math.floor(px);
        var fx = px - cx;
        var u = fade(fx);
        var i00 = at(cx, cy);
        var i10 = at(cx + 1, cy);
        var i01 = at(cx, cy + 1);
        var i11 = at(cx + 1, cy + 1);
        var n00 = gx[i00] * fx + gy[i00] * fy;
        var n10 = gx[i10] * (fx - 1) + gy[i10] * fy;
        var n01 = gx[i01] * fx + gy[i01] * (fy - 1);
        var n11 = gx[i11] * (fx - 1) + gy[i11] * (fy - 1);
        var nx0 = n00 + (n10 - n00) * u;
        var nx1 = n01 + (n11 - n01) * u;
        out[y * NOISE_SIZE + x] = Math.max(-1, Math.min(1, (nx0 + (nx1 - nx0) * v) * 1.45));
      }
    }
    return out;
  }

  function createNoiseTexture(gl) {
    var rand = mulberry32(0x1b1eed);
    var channels = [noiseChannel(rand), noiseChannel(rand), noiseChannel(rand), noiseChannel(rand)];
    var data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
    for (var i = 0; i < NOISE_SIZE * NOISE_SIZE; i++) {
      for (var c = 0; c < 4; c++) {
        data[i * 4 + c] = Math.round((channels[c][i] * 0.5 + 0.5) * 255);
      }
    }
    var tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return tex;
  }

  var VERT_SRC = '#version 300 es\n' +
    'void main() {\n' +
    '  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));\n' +
    '  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);\n' +
    '}\n';

  var FRAG_SRC = '#version 300 es\n' +
    'precision highp float;\n' +
    'precision highp int;\n' +
    'uniform sampler2D uFrom;\n' +
    'uniform sampler2D uTo;\n' +
    'uniform vec2 uFromSize;\n' +
    'uniform vec2 uToSize;\n' +
    'uniform vec4 uFromMap;\n' +
    'uniform vec4 uToMap;\n' +
    'uniform float uCanvasScale;\n' +
    'uniform vec2 uRes;\n' +
    'uniform vec2 uCenter;\n' +
    'uniform float uRadius;\n' +
    'uniform float uCleanup;\n' +
    'uniform float uTime;\n' +
    'uniform float uRef;\n' +
    'uniform vec2 uSeed;\n' +
    'uniform mat2 uSeedRot;\n' +
    'uniform float uTendril;\n' +
    'uniform float uNoiseScale;\n' +
    'uniform float uSoftness;\n' +
    'uniform float uDrift;\n' +
    'uniform vec3 uRimColor;\n' +
    'uniform sampler2D uNoise;\n' +
    'out vec4 outColor;\n' +
    'const float A_LOBE = 0.22;\n' +
    'const float A_BLOB = 0.20;\n' +
    'const float A_SUM = A_LOBE + A_BLOB;\n' +
    'const float TENDRIL_REACH = 0.24;\n' +
    'const float FIBRE_PX = 1.8;\n' +
    'const float THIN_MAX_PX = 26.0;\n' +
    'const float SPECK_PX = 18.0;\n' +
    'const float HAZE_PX = 16.0;\n' +
    'const float INV_CELLS = 1.0 / ' + NOISE_CELLS.toFixed(1) + ';\n' +
    'float gnoise(vec2 p) { return textureLod(uNoise, p * INV_CELLS, 0.0).r * 2.0 - 1.0; }\n' +
    'float gnoise2(vec2 p) { return textureLod(uNoise, p * INV_CELLS, 0.0).g * 2.0 - 1.0; }\n' +
    'const mat2 OCT = mat2(0.8, 0.6, -0.6, 0.8) * 2.03;\n' +
    'float fbm3(vec2 p) { float s=0.0,a=0.5; for(int i=0;i<3;i++){s+=a*gnoise(p);p=OCT*p+17.13;a*=0.5;} return s/0.875; }\n' +
    'float fbm4(vec2 p) { float s=0.0,a=0.5; for(int i=0;i<4;i++){s+=a*gnoise(p);p=OCT*p+17.13;a*=0.5;} return s/0.9375; }\n' +
    'float fbm5(vec2 p) { float s=0.0,a=0.5; for(int i=0;i<5;i++){s+=a*gnoise(p);p=OCT*p+17.13;a*=0.5;} return s/0.96875; }\n' +
    'vec3 sampleDoc(sampler2D tex, vec2 size, vec4 map, vec2 devPx) {\n' +
    '  vec2 texPx = devPx * map.x + map.yz;\n' +
    '  if (map.w > 0.5) texPx.y = size.y - texPx.y;\n' +
    '  vec2 uv = clamp(texPx, vec2(0.5), size - 0.5) / size;\n' +
    '  return texture(tex, uv).rgb;\n' +
    '}\n' +
    'void main() {\n' +
    '  vec2 devPx = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);\n' +
    '  vec2 css = devPx / uCanvasScale;\n' +
    '  vec2 rel = css - uCenter;\n' +
    '  float d = length(rel);\n' +
    '  float R = uRadius;\n' +
    '  float cleanup = uCleanup;\n' +
    '  float inner = R * (1.0 - A_SUM) + cleanup - FIBRE_PX - THIN_MAX_PX - uSoftness * 2.0;\n' +
    '  float outer = R * (1.0 + A_SUM) * (1.0 + TENDRIL_REACH * uTendril) + cleanup + FIBRE_PX + SPECK_PX + uSoftness * 2.0;\n' +
    '  if (d < inner) { outColor = vec4(sampleDoc(uTo, uToSize, uToMap, devPx), 1.0); return; }\n' +
    '  if (d > outer) { outColor = vec4(sampleDoc(uFrom, uFromSize, uFromMap, devPx), 1.0); return; }\n' +
    '  float t = uTime * uDrift;\n' +
    '  vec2 p = rel / uRef;\n' +
    '  vec2 dir = uSeedRot * (rel / max(d, 1e-3));\n' +
    '  float ns = uNoiseScale;\n' +
    '  vec2 q = p * (2.4 * ns) + uSeed;\n' +
    '  vec2 w = vec2(fbm3(q + vec2(0.0, 0.31 * t)), fbm3(q + vec2(5.2, 1.3) - vec2(0.27 * t, 0.0)));\n' +
    '  float blob = fbm5(q + 2.3 * w + vec2(0.12 * t, -0.08 * t));\n' +
    '  vec2 lq = dir * 0.9 + uSeed.yx * 0.37 + vec2(0.06 * t);\n' +
    '  float lobes = gnoise(lq) * 0.75 + gnoise(lq * 2.1 + 9.1) * 0.25;\n' +
    '  float reach = clamp(1.0 + A_LOBE * 1.6 * lobes + A_BLOB * 1.5 * blob, 1.0 - A_SUM, 1.0 + A_SUM);\n' +
    '  float f = d - R * reach;\n' +
    '  float gate = smoothstep(-0.35, 0.4, fbm3(dir * 1.6 + uSeed * 0.61 + 3.7));\n' +
    '  vec2 tq = dir * (2.2 * ns) + (d / uRef) * vec2(2.6, -1.9) * ns + 1.2 * w + uSeed * 1.7 + vec2(0.0, 0.18 * t);\n' +
    '  float n = fbm4(tq);\n' +
    '  float ridgePx = abs(n) * max(d, 24.0) / (4.0 * ns);\n' +
    '  float lenN = gnoise(dir * 3.1 + uSeed * 0.43 + vec2(0.1 * t)) * 0.5 + 0.5;\n' +
    '  float L = uTendril * TENDRIL_REACH * R * gate * (0.35 + 0.65 * lenN);\n' +
    '  float along = clamp(f / max(L, 1.0), 0.0, 1.0);\n' +
    '  float width = clamp(R * 0.022, 1.5, 9.0) * (1.0 - along * along) * gate;\n' +
    '  float ft = max(f - L, ridgePx - width);\n' +
    '  float k = 6.0;\n' +
    '  float hh = clamp(0.5 + 0.5 * (ft - f) / k, 0.0, 1.0);\n' +
    '  f = mix(ft, f, hh) - k * hh * (1.0 - hh);\n' +
    '  vec2 fq = css * 0.34 + uSeed * 13.0;\n' +
    '  float fibre = gnoise2(fq) * 0.65 + gnoise2(OCT * fq + 5.3) * 0.35;\n' +
    '  f += fibre * FIBRE_PX;\n' +
    '  f -= cleanup;\n' +
    '  float soft = max(uSoftness, 0.6);\n' +
    '  float inked = 1.0 - smoothstep(-soft, soft, f);\n' +
    '  float thinW = mix(3.0, THIN_MAX_PX, clamp(blob * 0.8 + 0.3, 0.0, 1.0));\n' +
    '  float density = mix(0.6, 1.0, smoothstep(0.0, thinW, -f));\n' +
    '  float cov = inked * density;\n' +
    '  float hazeW = mix(4.0, HAZE_PX, clamp(0.5 + 0.5 * blob, 0.0, 1.0));\n' +
    '  float haze = (1.0 - smoothstep(0.0, hazeW, f)) * smoothstep(-0.3, 0.6, 0.35 * fibre + w.x);\n' +
    '  cov = max(cov, haze * 0.24 * step(0.0, f));\n' +
    '  float ahead = clamp(f / SPECK_PX, 0.0, 1.0);\n' +
    '  if (f > 0.0 && ahead < 1.0) {\n' +
    '    float sn = gnoise2(css * 0.55 + uSeed * 7.0 + 41.0) * 0.5 + 0.5;\n' +
    '    float th = mix(0.80, 0.96, ahead);\n' +
    '    cov = max(cov, smoothstep(th, th + 0.04, sn) * 0.75 * (1.0 - ahead));\n' +
    '  }\n' +
    '  vec3 from = sampleDoc(uFrom, uFromSize, uFromMap, devPx);\n' +
    '  vec3 to = sampleDoc(uTo, uToSize, uToMap, devPx);\n' +
    '  vec3 col = mix(from, to, cov);\n' +
    '  float rimX = (f + soft * 1.1) / (soft * 1.4 + 1.2);\n' +
    '  float rim = exp(-rimX * rimX) * inked;\n' +
    '  col = mix(col, uRimColor, rim * 0.45);\n' +
    '  outColor = vec4(col, 1.0);\n' +
    '}\n';

  function compileShader(gl, type, src) {
    var s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  function createGLState(canvas) {
    var gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: 'high-performance'
    });
    if (!gl) return null;
    var vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    var noiseTex = createNoiseTexture(gl);
    if (!noiseTex) return null;
    var vao = gl.createVertexArray();
    var maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;

    var loc = {};
    ['uFrom', 'uTo', 'uFromSize', 'uToSize', 'uFromMap', 'uToMap', 'uCanvasScale', 'uRes',
      'uCenter', 'uRadius', 'uCleanup', 'uTime', 'uRef', 'uSeed', 'uSeedRot',
      'uTendril', 'uNoiseScale', 'uSoftness', 'uDrift', 'uRimColor', 'uNoise'].forEach(function (n) {
      loc[n] = gl.getUniformLocation(prog, n);
    });

    return {
      gl: gl,
      prog: prog,
      noiseTex: noiseTex,
      vao: vao,
      maxTex: maxTex,
      loc: loc,
      textures: { light: null, dark: null }
    };
  }

  function uploadSnapshot(state, theme, snapCanvas, scale, key) {
    var gl = state.gl;
    var entry = state.textures[theme];
    if (!entry) {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      entry = { texture: tex, width: 0, height: 0, scale: 0, key: '' };
      state.textures[theme] = entry;
    }
    gl.bindTexture(gl.TEXTURE_2D, entry.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, snapCanvas);
    entry.width = snapCanvas.width;
    entry.height = snapCanvas.height;
    entry.scale = scale;
    entry.key = key;
  }

  var state = null;
  var capturing = false;
  var captureGen = 0;
  var activeRaf = null;
  var resizeTimer = null;

  function renderScale() {
    var isCoarse = window.matchMedia('(pointer: coarse)').matches;
    return Math.min(window.devicePixelRatio || 1, isCoarse ? 1.5 : 2);
  }

  function docSize() {
    var el = document.documentElement;
    return { width: el.clientWidth, height: Math.max(el.scrollHeight, el.clientHeight) };
  }

  function layoutKey(scale) {
    var s = docSize();
    return s.width + 'x' + s.height + '@' + scale;
  }

  function captureTheme(theme, scale, maxTex) {
    var s = docSize();
    var safeScale = Math.min(scale, maxTex / s.width, maxTex / s.height);
    return window.html2canvas(document.body, {
      scale: safeScale,
      backgroundColor: BG_COLORS[theme],
      x: 0,
      y: 0,
      width: s.width,
      height: s.height,
      scrollX: 0,
      scrollY: 0,
      windowWidth: s.width,
      windowHeight: document.documentElement.clientHeight,
      logging: false,
      useCORS: true,
      ignoreElements: function (el) {
        if (!el) return false;
        if (el.id === 'symbiote-canvas' || el.id === 'page-loader' || el.id === 'sakuga-toast') return true;
        if (el.tagName === 'CANVAS') return true;
        return false;
      },
      onclone: function (doc) {
        doc.documentElement.classList.toggle('dark', theme === 'dark');
        // Ensure gradient-clip text renders crisply inside html2canvas
        var accents = doc.querySelectorAll('.hero-display-accent');
        for (var i = 0; i < accents.length; i++) {
          accents[i].style.background = 'none';
          accents[i].style.webkitBackgroundClip = 'border-box';
          accents[i].style.color = theme === 'dark' ? '#fb7185' : '#e11d48';
        }
        // Make sure scroll-revealed cards are visible in the snapshot
        var hiddenReveals = doc.querySelectorAll('.js-reveal');
        for (var j = 0; j < hiddenReveals.length; j++) {
          hiddenReveals[j].style.opacity = '1';
          hiddenReveals[j].style.transform = 'none';
        }
      }
    }).then(function (canvas) {
      return { theme: theme, canvas: canvas, scale: safeScale };
    });
  }

  function schedulePreCapture(delayMs) {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (typeof window.html2canvas !== 'function') return;
      var canvas = document.getElementById('symbiote-canvas');
      if (!canvas) return;
      if (!state) state = createGLState(canvas);
      if (!state || capturing) return;

      var scale = renderScale();
      var key = layoutKey(scale);
      if (state.textures.light && state.textures.light.key === key &&
          state.textures.dark && state.textures.dark.key === key) {
        return;
      }

      capturing = true;
      var gen = ++captureGen;
      captureTheme('light', scale, state.maxTex)
        .then(function (snapL) {
          if (gen !== captureGen) return;
          uploadSnapshot(state, 'light', snapL.canvas, snapL.scale, key);
          return captureTheme('dark', scale, state.maxTex);
        })
        .then(function (snapD) {
          if (!snapD || gen !== captureGen) return;
          uploadSnapshot(state, 'dark', snapD.canvas, snapD.scale, key);
        })
        .catch(function () {})
        .finally(function () {
          capturing = false;
        });
    }, delayMs);
  }

  window.addEventListener('load', function () {
    schedulePreCapture(900);
  });
  window.addEventListener('resize', function () {
    schedulePreCapture(350);
  });

  window.playInkBleedThemeTransition = function (originX, originY, toDark, applyThemeFn) {
    var canvas = document.getElementById('symbiote-canvas');
    if (!canvas) return false;
    if (!state) state = createGLState(canvas);
    if (!state) return false;

    var scale = renderScale();
    var key = layoutKey(scale);
    var fromTheme = toDark ? 'light' : 'dark';
    var toTheme = toDark ? 'dark' : 'light';
    var fromTex = state.textures[fromTheme];
    var toTex = state.textures[toTheme];

    // If snapshots aren't ready yet, trigger capture for next click & return false to use fallback
    if (!fromTex || !toTex || fromTex.key !== key || toTex.key !== key) {
      schedulePreCapture(50);
      return false;
    }

    if (activeRaf) {
      cancelAnimationFrame(activeRaf);
      activeRaf = null;
    }

    var w = window.innerWidth;
    var h = window.innerHeight;
    var dpr = scale;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.style.opacity = '1';
    canvas.classList.remove('hidden');

    var gl = state.gl;
    var canvasScale = w > 0 ? canvas.width / w : dpr;
    var maxDist = Math.hypot(Math.max(originX, w - originX), Math.max(originY, h - originY));
    var ref = Math.max(canvas.width, canvas.height) / canvasScale;
    var seedX = Math.random() * 10 - 5;
    var seedY = Math.random() * 10 - 5;
    var angle = Math.random() * Math.PI * 2;
    var cosA = Math.cos(angle);
    var sinA = Math.sin(angle);
    var rim = RIM_COLORS[toTheme];

    var fromRatio = fromTex.scale / canvasScale;
    var fromOffX = Math.floor(window.scrollX * fromTex.scale + 0.5);
    var fromOffY = Math.floor(window.scrollY * fromTex.scale + 0.5);
    var toRatio = toTex.scale / canvasScale;
    var toOffX = Math.floor(window.scrollX * toTex.scale + 0.5);
    var toOffY = Math.floor(window.scrollY * toTex.scale + 0.5);

    // Draw progress=0 (fromTheme) first, then flip live DOM underneath with zero flicker
    function drawInk(progress, timeSec) {
      var eased = 1 - Math.pow(1 - progress, 3);
      var radius = maxDist * 0.7 * eased;
      var cleanup = 0;
      if (progress > 0.45) {
        var ct = (progress - 0.45) / 0.55;
        cleanup = maxDist * 0.4 * ct * ct;
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(state.prog);
      gl.bindVertexArray(state.vao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fromTex.texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, toTex.texture);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, state.noiseTex);

      gl.uniform1i(state.loc.uFrom, 0);
      gl.uniform1i(state.loc.uTo, 1);
      gl.uniform1i(state.loc.uNoise, 2);
      gl.uniform2f(state.loc.uFromSize, fromTex.width, fromTex.height);
      gl.uniform2f(state.loc.uToSize, toTex.width, toTex.height);
      gl.uniform4f(state.loc.uFromMap, fromRatio, fromOffX, fromOffY, 0);
      gl.uniform4f(state.loc.uToMap, toRatio, toOffX, toOffY, 0);
      gl.uniform1f(state.loc.uCanvasScale, canvasScale);
      gl.uniform2f(state.loc.uRes, canvas.width, canvas.height);
      gl.uniform2f(state.loc.uCenter, originX, originY);
      gl.uniform1f(state.loc.uRadius, radius);
      gl.uniform1f(state.loc.uCleanup, cleanup);
      gl.uniform1f(state.loc.uTime, timeSec);
      gl.uniform1f(state.loc.uRef, ref);
      gl.uniform2f(state.loc.uSeed, seedX, seedY);
      gl.uniformMatrix2fv(state.loc.uSeedRot, false, [cosA, sinA, -sinA, cosA]);
      gl.uniform1f(state.loc.uTendril, 1.0);
      gl.uniform1f(state.loc.uNoiseScale, 1.0);
      gl.uniform1f(state.loc.uSoftness, 1.4);
      gl.uniform1f(state.loc.uDrift, 1.0);
      gl.uniform3f(state.loc.uRimColor, rim[0], rim[1], rim[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    drawInk(0, 0);
    if (typeof applyThemeFn === 'function') applyThemeFn();

    var durationMs = 1200;
    var fadeMs = 160;
    var start = performance.now();

    function tick(now) {
      var elapsed = now - start;
      var p = Math.min(1, elapsed / durationMs);
      drawInk(p, elapsed * 0.001);

      if (p < 1) {
        activeRaf = requestAnimationFrame(tick);
      } else {
        var fadeElapsed = elapsed - durationMs;
        var ft = Math.min(1, fadeElapsed / fadeMs);
        canvas.style.opacity = String(1 - ft);
        if (ft < 1) {
          activeRaf = requestAnimationFrame(tick);
        } else {
          canvas.classList.add('hidden');
          canvas.style.opacity = '1';
          activeRaf = null;
        }
      }
    }

    activeRaf = requestAnimationFrame(tick);
    return true;
  };
})();
