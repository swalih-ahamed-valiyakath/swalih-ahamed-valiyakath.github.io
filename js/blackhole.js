/* Black hole with an orbiting accretion disk, gravitational lensing arcs,
   a photon ring and a background starfield. Plain canvas 2D, no libraries. */
(function () {
  const stars = document.getElementById('stars');
  const disk = document.getElementById('blackhole');
  if (!stars || !disk) return;

  const sctx = stars.getContext('2d');
  const ctx = disk.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W, H, DPR, cx, cy, R, tilt = 0.24, targetTilt = 0.24;
  let particles = [];
  const mouse = { x: 0, y: 0 };

  function rand(a, b) { return a + Math.random() * (b - a); }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = disk.clientWidth;
    H = disk.clientHeight;
    for (const c of [stars, disk]) {
      c.width = W * DPR;
      c.height = H * DPR;
    }
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cx = W / 2;
    cy = H * (W < 700 ? 0.27 : 0.42);
    R = Math.min(W, H) * (W < 700 ? 0.085 : 0.075);
    drawStars();
    initParticles();
  }

  function drawStars() {
    sctx.clearRect(0, 0, W, H);
    const n = Math.floor((W * H) / 2200);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      // stars near the hole are pushed outward (weak lensing look)
      const dx = x - cx, dy = y - cy;
      const d = Math.hypot(dx, dy) || 1;
      const push = (R * R * 2.2) / d;
      const sx = x + (dx / d) * push;
      const sy = y + (dy / d) * push;
      const s = Math.random() < 0.06 ? rand(1, 1.8) : rand(0.3, 0.9);
      const tint = Math.random();
      sctx.fillStyle = tint < 0.15 ? 'rgba(180,200,255,' : tint < 0.25 ? 'rgba(255,220,190,' : 'rgba(255,255,255,';
      sctx.fillStyle += rand(0.35, 0.95).toFixed(2) + ')';
      sctx.beginPath();
      sctx.arc(sx, sy, s, 0, Math.PI * 2);
      sctx.fill();
    }
  }

  function makeParticle(outer) {
    const rMin = R * 1.55, rMax = R * 5.2;
    // bias toward the inner disk
    const t = Math.pow(Math.random(), 2.0);
    const r = outer ? rand(rMax * 0.85, rMax) : rMin + t * (rMax - rMin);
    return {
      r,
      a: Math.random() * Math.PI * 2,
      size: rand(0.5, 1.6),
      drift: rand(0.0008, 0.004),     // slow spiral inward
      jitter: rand(-1, 1) * R * 0.03, // disk thickness
    };
  }

  function initParticles() {
    const count = W < 700 ? 1400 : 2600;
    particles = [];
    for (let i = 0; i < count; i++) particles.push(makeParticle(false));
  }

  // temperature-like colour: inner = white/blue-white, outer = deep orange/red
  function color(r, boost) {
    const k = Math.min(1, Math.max(0, (r / R - 1.55) / 3.6));
    const rC = 255;
    const gC = Math.round(240 - k * 150);
    const bC = Math.round(215 - k * 200);
    const alpha = Math.min(1, (0.95 - k * 0.55) * boost);
    return `rgba(${rC},${gC},${bC},${alpha.toFixed(3)})`;
  }

  function project(p) {
    const cos = Math.cos(p.a), sin = Math.sin(p.a);
    return {
      x: cx + p.r * cos,
      y: cy + p.r * sin * tilt + p.jitter,
      cos, sin,
    };
  }

  function drawParticle(x, y, s, col) {
    ctx.fillStyle = col;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }

  function step(dt) {
    const speed = reduceMotion ? 0.15 : 1;
    for (const p of particles) {
      // Keplerian angular velocity  ω ∝ r^-3/2
      const w = 2.4 * Math.pow(R / p.r, 1.5);
      p.a += w * dt * speed;
      p.r -= p.drift * R * dt * speed * (R * 2 / p.r);
      if (p.r < R * 1.5) Object.assign(p, makeParticle(true));
    }
  }

  function render() {
    // fade previous frame for short motion trails
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    // soft glow behind everything
    const glow = ctx.createRadialGradient(cx, cy, R, cx, cy, R * 6);
    glow.addColorStop(0, 'rgba(255,140,60,0.05)');
    glow.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - R * 6, cy - R * 6, R * 12, R * 12);

    const front = [];
    for (const p of particles) {
      const q = project(p);
      // Doppler beaming: the side moving toward us (left, cos<0 going down) is brighter
      const beam = 0.55 + 0.6 * Math.max(0, -q.cos);
      if (q.sin < 0) {
        // far side of the disk
        drawParticle(q.x, q.y, p.size, color(p.r, beam * 0.8));
        // lensed image of the far side, bent over the top of the shadow
        const rl = R * 1.12 + (p.r - R * 1.55) * 0.26;
        const lx = cx + rl * q.cos;
        const ly = cy - rl * Math.sqrt(Math.max(0, 1 - q.cos * q.cos)) * 0.98;
        drawParticle(lx, ly, p.size * 0.9, color(p.r, beam * 0.75));
      } else {
        front.push(p, q, beam);
        // fainter secondary image under the shadow
        const rl = R * 1.12 + (p.r - R * 1.55) * 0.18;
        const lx = cx + rl * q.cos;
        const ly = cy + rl * Math.sqrt(Math.max(0, 1 - q.cos * q.cos)) * 0.98;
        drawParticle(lx, ly, p.size * 0.7, color(p.r, beam * 0.18));
      }
    }

    // event horizon shadow + photon ring
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    const ring = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.22);
    ring.addColorStop(0, 'rgba(255,235,200,0.85)');
    ring.addColorStop(0.18, 'rgba(255,170,90,0.35)');
    ring.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.22, 0, Math.PI * 2);
    ctx.arc(cx, cy, R * 0.98, 0, Math.PI * 2, true);
    ctx.fill();

    // near side of the disk passes in front of the shadow
    for (let i = 0; i < front.length; i += 3) {
      const p = front[i], q = front[i + 1], beam = front[i + 2];
      drawParticle(q.x, q.y, p.size * 1.1, color(p.r, beam));
    }
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tilt += (targetTilt - tilt) * 0.04;
    step(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener('mousemove', (e) => {
    mouse.y = e.clientY / window.innerHeight;
    targetTilt = 0.16 + mouse.y * 0.16;
  });

  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(resize, 150);
  });

  resize();
  requestAnimationFrame(loop);
})();
