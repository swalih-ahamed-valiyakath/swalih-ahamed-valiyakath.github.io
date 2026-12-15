/* Scroll story: Newton under the apple tree → the apple and the Moon →
   collapse into a black hole. Each scene is a tall section with a sticky
   100vh stage; scroll position inside the section drives the animation.
   The apple, Moon and black hole are drawn in greyscale offscreen, then
   ordered-dithered (4×4 Bayer) into a few flat colours. No libraries. */
(function () {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const $ = (s) => document.querySelector(s);

  const scenes = Array.from(document.querySelectorAll('[data-scene]')).map((el) => ({
    el,
    name: el.dataset.scene,
    stage: el.querySelector('.stage'),
    texts: Array.from(el.querySelectorAll('[data-in]')),
  }));

  function progress(el) {
    const r = el.getBoundingClientRect();
    return clamp(-r.top / (r.height - window.innerHeight));
  }
  function inView(el) {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  }
  function toggleText(scene, p) {
    for (const s of scene.texts) s.classList.toggle('on', p >= +s.dataset.in && p < +s.dataset.out);
  }

  /* ---------------- Scene 1: Newton ---------------- */
  const art = $('#newtonArt');
  const fallApple = $('#fallApple');
  const head = $('#newtonHead');
  const impact = $('#impact');
  const equation = $('#equation');
  const A0 = { x: 425, y: 336 };   // hanging
  const HIT = { x: 424, y: 486 };  // top of the wig (figure is scaled 1.25×)
  const LAND = { x: 158, y: 678 }; // on the grass, past his feet

  // On tall screens the scene is cropped to the tree, so the moon and the
  // equation move up into the open sky above it.
  const moon = $('#moon');
  let portrait = null;
  function layoutPortrait(isPortrait) {
    if (isPortrait === portrait) return;
    portrait = isPortrait;
    moon.setAttribute('transform', isPortrait ? 'translate(560 -700)' : '');
    equation.setAttribute('x', isPortrait ? 440 : 535);
    equation.setAttribute('y', isPortrait ? -110 : 560);
    equation.setAttribute('text-anchor', isPortrait ? 'middle' : 'start');
  }

  function newton(p, time) {
    let x = A0.x, y = A0.y, rot = 0;
    if (p < 0.2) {
      rot = Math.sin(time * 1.8) * 7;                       // swaying on its stem
    } else if (p < 0.42) {
      const t = (p - 0.2) / 0.22;                           // free fall: y ∝ t²
      y = A0.y + (HIT.y - A0.y) * t * t;
      rot = t * 30;
    } else if (p < 0.62) {
      const u = (p - 0.42) / 0.2;                           // bounce off the head
      x = lerp(HIT.x, LAND.x, u);
      y = lerp(HIT.y, LAND.y, u) - 4 * 85 * u * (1 - u);
      rot = 30 - u * 320;
    } else {
      x = LAND.x; y = LAND.y; rot = -290;
    }
    fallApple.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`);

    const k = clamp((p - 0.42) / 0.1);
    const tilt = p > 0.42 && p < 0.52 ? Math.sin(k * Math.PI) * 9 : 0;
    head.setAttribute('transform', `rotate(${tilt.toFixed(2)} 432 600)`);
    impact.setAttribute('opacity', p > 0.42 && p < 0.5 ? (1 - (p - 0.42) / 0.08).toFixed(2) : 0);

    const eqIn = clamp((p - 0.5) / 0.06), eqOut = clamp((p - 0.76) / 0.05);
    equation.setAttribute('opacity', (eqIn * (1 - eqOut)).toFixed(2));

    // finally, zoom into the fallen apple until it fills the screen.
    // The viewBox always matches the screen's aspect ratio, so nothing jumps.
    const a = art.clientWidth / Math.max(1, art.clientHeight);
    layoutPortrait(a < 1);
    let w0, h0, x0, y0;
    if (a >= 1) { h0 = 800; w0 = 800 * a; x0 = 400 - w0 / 2; y0 = 0; }
    else { w0 = 660; h0 = w0 / a; x0 = 440 - w0 / 2; y0 = 800 - h0; }  // portrait: crop to the scene, ground at the bottom
    const h1 = a >= 1 ? 12 : 12 / a;
    const z = clamp((p - 0.8) / 0.2);
    const h = h0 * Math.pow(h1 / h0, ease(z));             // exponential zoom feels like a camera push
    const w = h * a;
    const e = ease(clamp(z * 1.8));                         // centre arrives first, then the push
    const cx = lerp(x0 + w0 / 2, LAND.x, e), cy = lerp(y0 + h0 / 2, LAND.y, e);
    art.setAttribute('viewBox', `${(cx - w / 2).toFixed(2)} ${(cy - h / 2).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);
  }

  /* ---------------- Dither machinery ---------------- */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const hex = (h) => h && [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  // materials are encoded in the G/B channels of the offscreen drawing; R = brightness
  const MAT = {
    apple: ['#121212', '#e23b1f', '#ff8f6e'].map(hex),
    leaf: ['#121212', '#2c6b3a', '#86b35e'].map(hex),
    moon: ['#121212', '#9a937f', '#fbf8f0'].map(hex),
    light: [null, '#8d8a80', '#f3eee2'].map(hex),
  };

  function makeDither(canvas) {
    const ctx = canvas.getContext('2d');
    const off = document.createElement('canvas');
    const octx = off.getContext('2d', { willReadFrequently: true });
    const d = { canvas, ctx, off, octx, W: 0, H: 0, px: 3, ow: 0, oh: 0, solid: hex('#121212') };
    d.resize = () => {
      const DPR = Math.min(window.devicePixelRatio || 1, 2);
      d.W = canvas.clientWidth; d.H = canvas.clientHeight;
      canvas.width = d.W * DPR; canvas.height = d.H * DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      d.px = Math.max(3, Math.round(Math.min(d.W, d.H) / 240));
      d.ow = Math.ceil(d.W / d.px); d.oh = Math.ceil(d.H / d.px);
      off.width = d.ow; off.height = d.oh;
    };
    d.flush = () => {
      const img = octx.getImageData(0, 0, d.ow, d.oh);
      const a = img.data;
      for (let y = 0; y < d.oh; y++) {
        for (let x = 0; x < d.ow; x++) {
          const i = (y * d.ow + x) * 4;
          if (a[i + 3] < 128) { a[i + 3] = 0; continue; }
          const g = a[i + 1], b = a[i + 2];
          let pal;
          if (b > 200 && g > 200) pal = MAT.light;
          else if (b > 200) pal = MAT.moon;
          else if (g > 200) pal = MAT.leaf;
          else if (g > 60) { a[i] = d.solid[0]; a[i + 1] = d.solid[1]; a[i + 2] = d.solid[2]; a[i + 3] = 255; continue; }
          else pal = MAT.apple;
          const level = (a[i] / 255) * (pal.length - 1);
          const base = Math.floor(level);
          const idx = Math.min(pal.length - 1, base + (level - base > BAYER[(x & 3) + (y & 3) * 4] ? 1 : 0));
          const c = pal[idx];
          if (!c) { a[i + 3] = 0; continue; }
          a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; a[i + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, d.ow * d.px, d.oh * d.px);
    };
    d.resize();
    return d;
  }

  function applePath(c, x, y, r, sx = 1, sy = 1) {
    const X = (u) => x + u * r * sx, Y = (v) => y + v * r * sy;
    c.beginPath();
    c.moveTo(X(0), Y(-0.62));
    c.bezierCurveTo(X(0.35), Y(-0.98), X(1.06), Y(-0.86), X(1.0), Y(-0.1));
    c.bezierCurveTo(X(0.98), Y(0.6), X(0.55), Y(1.02), X(0.25), Y(0.96));
    c.bezierCurveTo(X(0.1), Y(0.92), X(-0.1), Y(0.92), X(-0.25), Y(0.96));
    c.bezierCurveTo(X(-0.55), Y(1.02), X(-0.98), Y(0.6), X(-1.0), Y(-0.1));
    c.bezierCurveTo(X(-1.06), Y(-0.86), X(-0.35), Y(-0.98), X(0), Y(-0.62));
    c.closePath();
  }

  function drawApple(c, x, y, r, lightAngle, sx = 1, sy = 1) {
    const lx = x + Math.cos(lightAngle) * r * 0.45, ly = y + Math.sin(lightAngle) * r * 0.45;
    const g = c.createRadialGradient(lx, ly, r * 0.05, x, y, r * 1.15);
    g.addColorStop(0, 'rgb(255,0,0)');
    g.addColorStop(0.45, 'rgb(150,0,0)');
    g.addColorStop(1, 'rgb(10,0,0)');
    applePath(c, x, y, r, sx, sy);
    c.fillStyle = g;
    c.fill();
    // stem
    c.strokeStyle = 'rgb(0,128,0)';
    c.lineWidth = Math.max(1, r * 0.07);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y - r * 0.6 * sy);
    c.quadraticCurveTo(x + r * 0.02 * sx, y - r * 0.9 * sy, x + r * 0.14 * sx, y - r * 1.08 * sy);
    c.stroke();
    // leaf
    c.save();
    c.translate(x + r * 0.36 * sx, y - r * 0.92 * sy);
    c.rotate(-0.45);
    c.scale(sx, sy);
    const lg = c.createLinearGradient(-r * 0.3, 0, r * 0.3, 0);
    lg.addColorStop(0, 'rgb(220,255,0)');
    lg.addColorStop(1, 'rgb(40,255,0)');
    c.fillStyle = lg;
    c.beginPath();
    c.ellipse(0, 0, r * 0.32, r * 0.13, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawMoon(c, x, y, r, lightAngle) {
    const g = c.createRadialGradient(x + Math.cos(lightAngle) * r * 0.5, y + Math.sin(lightAngle) * r * 0.5, r * 0.05, x, y, r * 1.1);
    g.addColorStop(0, 'rgb(255,0,255)');
    g.addColorStop(0.6, 'rgb(150,0,255)');
    g.addColorStop(1, 'rgb(20,0,255)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  /* ---------------- Scene 2: the apple and the Moon ---------------- */
  const appleD = makeDither($('#appleCanvas'));

  function appleScene(p, time) {
    const d = appleD, c = d.octx;
    c.clearRect(0, 0, d.ow, d.oh);
    d.ctx.clearRect(0, 0, d.W, d.H);

    const base = Math.min(d.ow, d.oh) * 0.24;
    const grow = ease(clamp(p / 0.2));
    const r = lerp(base * 7, base, grow);            // arrives from the zoom, filling the screen
    const x = d.ow / 2, y = lerp(d.oh * 0.5, d.oh * 0.6, grow);
    const light = -2.3 + p * 1.4;

    // the Moon on a tilted orbit around the apple
    const orbitA = Math.min(r * 2.4, d.ow * 0.44), orbitB = orbitA * 0.22;
    const th = -Math.PI * 0.5 + (p - 0.15) * Math.PI * 2.4 + time * 0.05;
    const mx = x + Math.cos(th) * orbitA, my = y - r * 0.15 + Math.sin(th) * orbitB;
    const mr = r * 0.26;
    const moonOn = p > 0.15;

    // orbit line, drawn crisp on the main canvas behind the dithered layer
    if (moonOn) {
      const s = d.px;
      d.ctx.save();
      d.ctx.globalAlpha = clamp((p - 0.15) / 0.1) * 0.6;
      d.ctx.strokeStyle = '#121212';
      d.ctx.setLineDash([2, 7]);
      d.ctx.lineWidth = 1;
      d.ctx.beginPath();
      d.ctx.ellipse(x * s, (y - r * 0.15) * s, orbitA * s, orbitB * s, 0, 0, Math.PI * 2);
      d.ctx.stroke();
      d.ctx.restore();
    }

    if (moonOn && Math.sin(th) < 0) drawMoon(c, mx, my, mr, light);
    drawApple(c, x, y, r, light);
    if (moonOn && Math.sin(th) >= 0) drawMoon(c, mx, my, mr, light);
    d.solid = hex('#121212');
    d.flush();
  }

  /* ---------------- Scene 3: collapse into a black hole ---------------- */
  const colD = makeDither($('#collapseCanvas'));
  const colStage = document.querySelector('.scene-collapse .stage');
  const NIGHT = hex('#0c1438'), BLACK = [0, 0, 0];
  const mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
  const motes = Array.from({ length: 700 }, () => ({
    r: 1.35 + Math.pow(Math.random(), 1.6) * 2.4,
    a: Math.random() * Math.PI * 2,
    s: 0.6 + Math.random() * 0.8,
  }));

  function collapseScene(p, time) {
    const d = colD, c = d.octx;
    c.clearRect(0, 0, d.ow, d.oh);
    d.ctx.clearRect(0, 0, d.W, d.H);

    // background: a hard cut to night blue, then fading to black as the hole forms
    const bg = mix(NIGHT, BLACK, ease(clamp((p - 0.3) / 0.55)));
    colStage.style.background = `rgb(${bg.join(',')})`;

    const base = Math.min(d.ow, d.oh) * 0.24;
    const x = d.ow / 2, y = d.oh * 0.56;

    // the apple shrinks and is stretched by tides (spaghettification)
    const k = ease(clamp(p / 0.42));
    if (k < 1) {
      const r = base * (1 - k);
      drawApple(c, x, y, Math.max(r, 0.5), -2.3, 1 - 0.55 * k, 1 + 1.6 * k);
    }

    // the black hole appears where the apple vanished
    const b = ease(clamp((p - 0.32) / 0.5));
    if (b > 0) {
      const R = base * 0.42 * b;
      const glow = clamp((p - 0.32) / 0.3);
      // lensed far side of the disk, arching over the hole
      c.lineCap = 'round';
      for (let i = 0; i < 10; i++) {
        const rr = R * (1.12 + i * 0.12);
        c.strokeStyle = `rgb(${Math.round(255 * glow * (1 - i * 0.085))},255,255)`;
        c.lineWidth = Math.max(1, R * 0.15);
        c.beginPath();
        c.ellipse(x, y, rr, rr * 0.98, 0, Math.PI, Math.PI * 2);
        c.stroke();
      }
      // disk motes on tilted Keplerian orbits
      const front = [];
      for (const m of motes) {
        const ang = m.a + time * 0.9 * Math.pow(1.35 / m.r, 1.5);
        const mx = x + Math.cos(ang) * m.r * R * 1.2, my = y + Math.sin(ang) * m.r * R * 0.26;
        const lum = Math.round(255 * glow * (1.15 - m.r / 4.5) * m.s);
        if (Math.sin(ang) < 0) dot(c, mx, my, R * 0.045, lum);
        else front.push([mx, my, lum]);
      }
      // photon ring + shadow
      c.strokeStyle = `rgb(${Math.round(255 * glow)},255,255)`;
      c.lineWidth = Math.max(1, R * 0.12);
      c.beginPath(); c.arc(x, y, R * 1.06, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgb(0,128,0)';
      c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fill();
      for (const [mx, my, lum] of front) dot(c, mx, my, R * 0.05, lum);
    }
    d.solid = BLACK;
    d.flush();
  }
  function dot(c, x, y, r, lum) {
    c.fillStyle = `rgb(${clamp(lum, 0, 255) | 0},255,255)`;
    c.beginPath(); c.arc(x, y, Math.max(0.8, r), 0, Math.PI * 2); c.fill();
  }

  /* ---------------- Loop ---------------- */
  const handlers = { newton, apple: appleScene, collapse: collapseScene };
  function loop(now) {
    const time = now / 1000;
    for (const s of scenes) {
      if (!inView(s.el)) continue;
      const p = progress(s.el);
      toggleText(s, p);
      handlers[s.name](p, time);
    }
    requestAnimationFrame(loop);
  }

  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { appleD.resize(); colD.resize(); }, 150);
  });
  requestAnimationFrame(loop);
})();
