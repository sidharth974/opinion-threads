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
