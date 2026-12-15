// Index menu, reveal-on-scroll, corner caption, footer year
(function () {
  const btn = document.getElementById('menuBtn');
  const menu = document.getElementById('menu');
  const setMenu = (open) => {
    menu.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Close' : 'Index';
  };
  btn.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  // Reveal anything that has entered the viewport or been scrolled past
  // (jump links skip over sections, so those must show too).
  let pending = Array.from(document.querySelectorAll('.reveal'));
  const caption = document.getElementById('caption');
  const hint = document.getElementById('scrollHint');
  const captioned = Array.from(document.querySelectorAll('[data-caption]'));
  let ticking = false;

  const update = () => {
    ticking = false;
    const h = window.innerHeight;
    const limit = h * 0.92;
    pending = pending.filter((el) => {
      if (el.getBoundingClientRect().top < limit) {
        el.classList.add('visible');
        return false;
      }
      return true;
    });

    // caption = the section covering the middle of the screen
    if (captioned.length) {
      let current = captioned[0];
      for (const el of captioned) {
        if (el.getBoundingClientRect().top <= h * 0.5) current = el;
      }
      const text = current.dataset.caption;
      if (caption.textContent !== text) caption.textContent = text;
    }

    if (hint) hint.style.opacity = window.scrollY > h * 0.5 ? '0' : '1';
  };
  const onScroll = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();

  document.getElementById('year').textContent = new Date().getFullYear();
})();
