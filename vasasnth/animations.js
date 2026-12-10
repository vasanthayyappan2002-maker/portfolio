(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reduceMotion || !('IntersectionObserver' in window)) {
    return;
  }

  const revealItems = document.querySelectorAll(
    '#skills .grid > div, #projects .project-card, #learning .grid > div'
  );

  const revealObserver = new IntersectionObserver(function (entries, observer) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -36px 0px'
  });

  revealItems.forEach(function (item, index) {
    item.classList.add('js-reveal');
    item.style.setProperty('--reveal-delay', (index % 4) * 70 + 'ms');
    revealObserver.observe(item);
  });

  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (!finePointer) {
    return;
  }

  let animationFrame = null;
  let pointerX = 0;
  let pointerY = 0;

  document.addEventListener('pointermove', function (event) {
    pointerX = (event.clientX / window.innerWidth - 0.5) * 18;
    pointerY = (event.clientY / window.innerHeight - 0.5) * 18;

    if (animationFrame !== null) {
      return;
    }

    animationFrame = window.requestAnimationFrame(function () {
      document.body.style.setProperty('--ambient-x', pointerX.toFixed(1) + 'px');
      document.body.style.setProperty('--ambient-y', pointerY.toFixed(1) + 'px');
      animationFrame = null;
    });
  }, { passive: true });
})();
