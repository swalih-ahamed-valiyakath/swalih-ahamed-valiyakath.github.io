/* ASCII black hole: an orbiting accretion disk, gravitational lensing arcs,
   a photon ring and a starfield, all rendered as monospace characters.
   Particles are simulated in pixel space, splatted into a character grid,
   and each cell's brightness picks a glyph from a density ramp. */
(function () {
  const stars = document.getElementById('stars');
  const canvas = document.getElementById('blackhole');
  if (!stars || !canvas) return;

  const sctx = stars.getContext('2d');
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const RAMP = ' .,:;-=+*#%@';
  const LEVELS = RAMP.length - 1;
  const FONT = '"JetBrains Mono", ui-monospace, monospace';

  let W, H, DPR, cx, cy, R, fs, cw, ch, cols, rows;
  let buf, shadowMask, photonRing;
  let tilt = 0.24, targetTilt = 0.24;
  let particles = [];

  const rand = (a, b) => a + Math.random() * (b - a);

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    for (const c of [stars, canvas]) {
      c.width = W * DPR;
      c.height = H * DPR;
    }
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const mobile = W < 700;
    fs = mobile ? 8 : 10;           // glyph size in px
    cw = fs * 0.62;                 // cell width
    ch = fs * 1.05;                 // cell height
    cols = Math.ceil(W / cw);
    rows = Math.ceil(H / ch);
    buf = new Float32Array(cols * rows);

    // Fit the hole into the space between the nav and the hero text:
    // the lensed arc reaches ~2R above centre; the faint outer disk may dip behind the name.
    const content = document.querySelector('.hero-content');
    const heroTop = canvas.getBoundingClientRect().top;
    const textTop = content ? content.getBoundingClientRect().top - heroTop : H * 0.6;
    const navH = mobile ? 64 : 72;
    R = Math.max(30, Math.min((textTop - navH + 4) / 3.4, W * (mobile ? 0.16 : 0.14)));
    cx = W / 2;
    cy = navH + 2.0 * R + Math.max(0, (textTop - navH + 4 - 3.4 * R) / 2);

    // cells covered by the event-horizon shadow, and the photon ring around it
    shadowMask = new Uint8Array(cols * rows);
    photonRing = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const d = Math.hypot(i * cw + cw / 2 - cx, j * ch + ch / 2 - cy);
        const k = j * cols + i;
        if (d < R) shadowMask[k] = 1;
        const t = (d - R * 1.04) / (R * 0.07);
        photonRing[k] = Math.exp(-t * t) * 0.9;
      }
    }

    drawStars();
    initParticles();
  }

  function drawStars() {
    sctx.clearRect(0, 0, W, H);
    sctx.font = `${fs}px ${FONT}`;
    sctx.textBaseline = 'top';
    const n = Math.floor((W * H) / 3200);
    const glyphs = ['.', '.', '.', '·', '+', '*'];
    for (let s = 0; s < n; s++) {
      let x = Math.random() * W, y = Math.random() * H;
      // push stars away from the hole (weak lensing)
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
      const push = (R * R * 2.2) / d;
      x += (dx / d) * push;
      y += (dy / d) * push;
      if (Math.hypot(x - cx, y - cy) < R * 1.3) continue;
      const g = glyphs[Math.floor(Math.random() * glyphs.length)];
      sctx.fillStyle = `rgba(255,255,255,${rand(0.15, g === '.' ? 0.5 : 0.8).toFixed(2)})`;
      // snap to the grid so stars line up with the disk characters
      sctx.fillText(g, Math.floor(x / cw) * cw, Math.floor(y / ch) * ch);
    }
  }

  function makeParticle(outer) {
    const rMin = R * 1.55, rMax = R * 5;
    const t = Math.pow(Math.random(), 2);
    return {
      r: outer ? rand(rMax * 0.85, rMax) : rMin + t * (rMax - rMin),
      a: Math.random() * Math.PI * 2,
      w: rand(0.6, 1.2),               // brightness weight
      drift: rand(0.0008, 0.004),      // slow spiral inward
      jitter: rand(-1, 1) * R * 0.035, // disk thickness
    };
  }

  function initParticles() {
    const count = W < 700 ? 1800 : 3600;
    particles = [];
    for (let i = 0; i < count; i++) particles.push(makeParticle(false));
  }

  function splat(x, y, v) {
    const i = Math.floor(x / cw), j = Math.floor(y / ch);
    if (i < 0 || j < 0 || i >= cols || j >= rows) return;
    buf[j * cols + i] += v;
  }

  function step(dt) {
    const speed = reduceMotion ? 0.15 : 1;
    for (const p of particles) {
      p.a += 2.4 * Math.pow(R / p.r, 1.5) * dt * speed;   // Kepler: ω ∝ r^-3/2
      p.r -= p.drift * R * dt * speed * (R * 2 / p.r);
      if (p.r < R * 1.5) Object.assign(p, makeParticle(true));
    }
  }

  function render() {
    // decay for short trails
    for (let k = 0; k < buf.length; k++) buf[k] *= 0.55;

    const front = [];
    for (const p of particles) {
      const cos = Math.cos(p.a), sin = Math.sin(p.a);
      const heat = 1 - Math.min(1, (p.r / R - 1.55) / 3.45) * 0.7;   // inner disk brighter
      const beam = 0.6 + 0.6 * Math.max(0, -cos);                    // Doppler beaming
      const v = 0.16 * p.w * heat * beam;
      const x = cx + p.r * cos;
      const y = cy + p.r * sin * tilt + p.jitter;
      const s = Math.sqrt(Math.max(0, 1 - cos * cos));
      if (sin < 0) {
        splat(x, y, v * 0.85);
        // far side of the disk, lensed over the top of the shadow
        const rl = R * 1.12 + (p.r - R * 1.55) * 0.26;
        splat(cx + rl * cos, cy - rl * s * 0.98, v * 0.8);
      } else {
        front.push(x, y, v);
        // faint secondary image under the shadow
        const rl = R * 1.1 + (p.r - R * 1.55) * 0.16;
        splat(cx + rl * cos, cy + rl * s * 0.98, v * 0.25);
      }
    }

    // black out the shadow, then lay the near side of the disk across it
    for (let k = 0; k < buf.length; k++) if (shadowMask[k]) buf[k] = 0;
    for (let i = 0; i < front.length; i += 3) splat(front[i], front[i + 1], front[i + 2]);

    // draw glyphs, batched by brightness level
    ctx.clearRect(0, 0, W, H);
    ctx.font = `${fs}px ${FONT}`;
    ctx.textBaseline = 'top';
    const buckets = Array.from({ length: LEVELS + 1 }, () => []);
    for (let k = 0; k < buf.length; k++) {
      const v = buf[k] + (shadowMask[k] ? 0 : photonRing[k]);
      if (v < 0.05) continue;
      const lvl = Math.min(LEVELS, 1 + Math.floor(Math.pow(Math.min(v, 1.6) / 1.6, 0.7) * LEVELS));
      buckets[lvl].push(k);
    }
    for (let l = 1; l <= LEVELS; l++) {
      const list = buckets[l];
      if (!list.length) continue;
      ctx.fillStyle = `rgba(255,255,255,${(0.28 + 0.72 * (l / LEVELS)).toFixed(3)})`;
      const glyph = RAMP[l];
      for (const k of list) ctx.fillText(glyph, (k % cols) * cw, Math.floor(k / cols) * ch);
    }
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tilt += (targetTilt - tilt) * 0.04;
    // only animate while the hero is on screen
    const r = canvas.getBoundingClientRect();
    if (r.bottom > 0 && r.top < window.innerHeight) {
      step(dt);
      render();
    }
    requestAnimationFrame(loop);
  }

  window.addEventListener('mousemove', (e) => {
    targetTilt = 0.16 + (e.clientY / window.innerHeight) * 0.16;
  });

  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(resize, 150);
  });

  // wait for the monospace font so glyph widths match the grid
  const fontReady = document.fonts ? document.fonts.load(`10px ${FONT}`).catch(() => {}) : Promise.resolve();
  fontReady.then(() => {
    resize();
    requestAnimationFrame((t) => { last = t; loop(t); });
  });
})();
