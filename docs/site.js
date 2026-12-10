// Scroll reveals + the live theme switcher. Everything degrades to a static page without JavaScript.
(function () {
  var els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); }
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.15 });
    els.forEach(function (e) { io.observe(e); });
  }
  var show = document.querySelector('.showcase');
  document.querySelectorAll('.themebar button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!show) return;
      show.style.setProperty('--acc', b.dataset.acc);
      show.style.setProperty('--on', b.dataset.on);
      document.querySelectorAll('.themebar button').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
    });
  });
})();

// Showcase carousel: drifts sideways on its own and pauses while you touch, hover or focus it.
(function () {
  var track = document.querySelector('.showcase .track');
  if (!track || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var SPEED = 38; // px per second
  var pos = 0, last = 0, raf = 0, holdUntil = 0, inView = false, returning = false;

  function hold(ms) { holdUntil = Date.now() + ms; pos = track.scrollLeft; }
  ['mouseenter', 'mousedown', 'touchstart', 'wheel', 'focusin', 'keydown'].forEach(function (ev) {
    track.addEventListener(ev, function () { hold(4000); }, { passive: true });
  });
  ['mouseleave', 'touchend'].forEach(function (ev) {
    track.addEventListener(ev, function () { hold(1800); }, { passive: true });
  });
  track.addEventListener('scroll', function () { if (!returning && Date.now() < holdUntil) pos = track.scrollLeft; }, { passive: true });

  function tick(t) {
    raf = requestAnimationFrame(tick);
    var dt = last ? Math.min(t - last, 64) : 0;
    last = t;
    if (!inView || returning || Date.now() < holdUntil || document.hidden) return;
    var max = track.scrollWidth - track.clientWidth;
    if (pos >= max - 1) {
      returning = true;
      setTimeout(function () {
        track.classList.remove('auto');
        track.scrollTo({ left: 0, behavior: 'smooth' });
        setTimeout(function () { pos = 0; returning = false; last = 0; }, 1400);
      }, 1200);
      return;
    }
    track.classList.add('auto');
    pos = Math.min(max, pos + (SPEED * dt) / 1000);
    track.scrollLeft = pos;
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      inView = es[0].isIntersecting;
      if (inView) { pos = track.scrollLeft; last = 0; }
    }, { threshold: 0.3 }).observe(track);
  } else { inView = true; }
  raf = requestAnimationFrame(tick);
})();
