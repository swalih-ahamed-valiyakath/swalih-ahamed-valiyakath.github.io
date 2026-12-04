// Nav background on scroll, mobile menu, reveal-on-scroll, footer year
(function () {
  const nav = document.getElementById('nav');
  const toggle = document.getElementById('navToggle');
  const links = document.getElementById('navLinks');

  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 40);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  toggle.addEventListener('click', () => {
    const open = links.classList.toggle('open');
    toggle.classList.toggle('open', open);
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  links.querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => {
      links.classList.remove('open');
      toggle.classList.remove('open');
    })
  );

  // Reveal anything that has entered the viewport or been scrolled past
  // (jump links skip over sections, so those must show too).
  let pending = Array.from(document.querySelectorAll('.reveal'));
  let ticking = false;
  const reveal = () => {
    ticking = false;
    const limit = window.innerHeight * 0.92;
    pending = pending.filter((el) => {
      if (el.getBoundingClientRect().top < limit) {
        el.classList.add('visible');
        return false;
      }
      return true;
    });
    if (!pending.length) window.removeEventListener('scroll', onReveal);
  };
  const onReveal = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(reveal); }
  };
  window.addEventListener('scroll', onReveal, { passive: true });
  window.addEventListener('resize', onReveal);
  reveal();

  document.getElementById('year').textContent = new Date().getFullYear();
})();
