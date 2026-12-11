(() => {
  const nav = document.getElementById('section-nav');
  const links = Array.from(nav.querySelectorAll('a'));
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));

  let frame = 0;
  let current;
  function updateCurrent() {
    frame = 0;
    if (!nav.getClientRects().length) return;
    const threshold = Math.min(window.innerHeight / 4, 160);
    let index = -1;
    for (let i = 0; i < sections.length; i++) {
      if (sections[i].getBoundingClientRect().top > threshold) break;
      index = i;
    }
    // The last section can be shorter than the viewport.
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
      index = sections.length - 1;
    }
    if (index === current) return;
    if (links[current]) links[current].removeAttribute('aria-current');
    if (links[index]) links[index].setAttribute('aria-current', 'location');
    current = index;
  }
  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(updateCurrent);
  }
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('pageshow', scheduleUpdate);
  updateCurrent();
})();
