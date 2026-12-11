(function () {
  // 0. Preloader / Sakuga Loading Screen
  const pageLoader = document.getElementById('page-loader');
  const sakugaProgress = document.getElementById('sakuga-loader-progress');
  if (pageLoader) {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function dismissLoader() {
      if (pageLoader.classList.contains('is-loaded')) return;
      if (sakugaProgress && sakugaProgress.parentNode) {
        sakugaProgress.remove();
      }
      pageLoader.classList.add('is-loaded');
      setTimeout(function () {
        if (pageLoader.parentNode) {
          pageLoader.remove();
        }
      }, 450);
    }

    if (reduceMotion || !sakugaProgress || !window.customElements) {
      setTimeout(dismissLoader, 150);
    } else {
      let completed = false;
      sakugaProgress.addEventListener('sakuga:done', function () {
        if (completed) return;
        completed = true;
        setTimeout(dismissLoader, 450);
      });

      window.customElements.whenDefined('sakuga-progress').then(function () {
        if (typeof sakugaProgress.set === 'function') {
          sakugaProgress.set(0.35);
          const finishProgress = function () {
            setTimeout(function () {
              sakugaProgress.set(1);
            }, 140);
          };
          if (document.readyState === 'complete') {
            finishProgress();
          } else {
            window.addEventListener('load', finishProgress, { once: true });
          }
        }
      });

      // Safety fallback so the loader never gets stuck
      setTimeout(dismissLoader, 3400);
    }
  }

  // 1. Copyright year
  const yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // 2. Dark / Light theme toggle with Ink-Bleed / Symbiote screen animation
  function applyThemeChange() {
    const isDark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('portfolio-theme', isDark ? 'dark' : 'light');
    } catch (e) {}
    return isDark;
  }

  function toggleTheme(event) {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      applyThemeChange();
      return;
    }

    const btn = event && event.currentTarget ? event.currentTarget : null;
    const rect = btn ? btn.getBoundingClientRect() : null;
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const y = rect ? rect.top + rect.height / 2 : 0;
    const willBeDark = !document.documentElement.classList.contains('dark');

    // Primary: Codemure WebGL2 Ink-Bleed shader transition
    if (typeof window.playInkBleedThemeTransition === 'function') {
      const started = window.playInkBleedThemeTransition(x, y, willBeDark, applyThemeChange);
      if (started) return;
    }

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    // Fallback: View Transitions API circular reveal
    if (typeof document.startViewTransition === 'function') {
      const transition = document.startViewTransition(applyThemeChange);
      transition.ready.then(function () {
        document.documentElement.animate(
          {
            clipPath: [
              'circle(0px at ' + x + 'px ' + y + 'px)',
              'circle(' + endRadius + 'px at ' + x + 'px ' + y + 'px)'
            ]
          },
          {
            duration: 580,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)'
          }
        );
      });
      return;
    }

    // Fallback: smooth CSS transition across elements
    document.documentElement.classList.add('theme-transitioning');
    applyThemeChange();
    setTimeout(function () {
      document.documentElement.classList.remove('theme-transitioning');
    }, 450);
  }

  const themeBtn = document.getElementById('theme-toggle');
  const themeBtnMobile = document.getElementById('theme-toggle-mobile');
  if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
  if (themeBtnMobile) themeBtnMobile.addEventListener('click', toggleTheme);

  // 3. Mobile navigation toggle
  const menuBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  const iconOpen = document.getElementById('icon-open');
  const iconClose = document.getElementById('icon-close');
  const mobileLinks = document.querySelectorAll('.mobile-link');

  function toggleMenu(forceClose) {
    if (!mobileMenu || !menuBtn) return;
    const isHidden = mobileMenu.classList.contains('hidden');
    const shouldOpen = forceClose === true ? false : isHidden;

    mobileMenu.classList.toggle('hidden', !shouldOpen);
    if (iconOpen) iconOpen.classList.toggle('hidden', shouldOpen);
    if (iconClose) iconClose.classList.toggle('hidden', !shouldOpen);
    menuBtn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  }

  if (menuBtn) {
    menuBtn.addEventListener('click', function () {
      toggleMenu();
    });
    mobileLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        toggleMenu(true);
      });
    });
  }

  // 4. Scroll progress bar, active nav link & chapter rail
  const scrollProgress = document.getElementById('scroll-progress');
  const navLinks = document.querySelectorAll('.nav-link');
  const chapterDots = document.querySelectorAll('.chapter-dot');
  const sections = document.querySelectorAll('main > section[id]');
  const heroLeft = document.querySelector('#about .lg\\:col-span-7');
  const heroRight = document.querySelector('#about .lg\\:col-span-5');

  function updateScrollUI() {
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    if (scrollProgress && docHeight > 0) {
      const pct = Math.min(100, Math.max(0, (scrollTop / docHeight) * 100));
      scrollProgress.style.width = pct.toFixed(1) + '%';
    }

    let currentId = 'about';
    sections.forEach(function (sec) {
      if (scrollTop >= sec.offsetTop - 160) {
        currentId = sec.getAttribute('id');
      }
    });

    navLinks.forEach(function (link) {
      const href = link.getAttribute('href');
      link.classList.toggle('is-active', href === '#' + currentId);
    });

    chapterDots.forEach(function (dot) {
      dot.classList.toggle('is-active', dot.getAttribute('data-section') === currentId);
    });

    // Subtle cinematic hero depth parallax on desktop (only while hero is near viewport)
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && window.innerWidth >= 1024) {
      if (scrollTop < 750) {
        const heroProgress = Math.min(1, Math.max(0, scrollTop / 600));
        if (heroLeft) {
          heroLeft.style.transform = 'translate3d(0, ' + (heroProgress * 24).toFixed(1) + 'px, 0)';
          heroLeft.style.opacity = (1 - heroProgress * 0.22).toFixed(3);
        }
        if (heroRight) {
          heroRight.style.transform = 'translate3d(0, ' + (heroProgress * -18).toFixed(1) + 'px, 0)';
        }
      }
    } else {
      if (heroLeft) {
        heroLeft.style.transform = '';
        heroLeft.style.opacity = '';
      }
      if (heroRight) {
        heroRight.style.transform = '';
      }
    }
  }

  // 4b. Cinematic Inertia Scroller (Lenis) synced with rAF
  const reduceMotionPref = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lenis = null;
  if (!reduceMotionPref && typeof window.Lenis === 'function') {
    lenis = new window.Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 1.0,
      touchMultiplier: 1.4
    });

    lenis.on('scroll', updateScrollUI);

    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    // Smooth cinematic anchor jumps
    document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
      anchor.addEventListener('click', function (e) {
        const targetId = anchor.getAttribute('href');
        if (!targetId || targetId === '#') return;
        const targetEl = document.querySelector(targetId);
        if (targetEl) {
          e.preventDefault();
          lenis.scrollTo(targetEl, { offset: -68, duration: 1.1 });
        }
      });
    });
  } else {
    let scrollTicking = false;
    window.addEventListener('scroll', function () {
      if (!scrollTicking) {
        window.requestAnimationFrame(function () {
          updateScrollUI();
          scrollTicking = false;
        });
        scrollTicking = true;
      }
    }, { passive: true });
  }
  updateScrollUI();

  // 5. Hero code window tabs
  const codeTabs = document.querySelectorAll('.code-tab');
  const codePanels = document.querySelectorAll('.code-panel');

  codeTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      const target = tab.getAttribute('data-tab');
      codeTabs.forEach(function (t) {
        t.classList.toggle('is-active', t === tab);
      });
      codePanels.forEach(function (panel) {
        panel.classList.toggle('hidden', panel.id !== 'code-panel-' + target);
      });
    });
  });

  // 6. Project category filter
  const filterBtns = document.querySelectorAll('.filter-btn');
  const projectCards = document.querySelectorAll('#projects-grid .project-card');

  filterBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const filter = btn.getAttribute('data-filter');
      filterBtns.forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });

      projectCards.forEach(function (card) {
        const category = card.getAttribute('data-category');
        const show = filter === 'all' || category === filter;
        card.classList.toggle('hidden', !show);
      });
    });
  });

  // 7. Project detail modal
  const projectDetails = {
    'ops-dashboard': {
      category: 'Professional Work',
      title: 'Operations Management Dashboard',
      description: 'A dashboard with summary cards for recent operational counts and server-side filtering when a card is selected.',
      highlights: [
        'Summary cards displaying recent operational counts at a glance',
        'Interactive card selection triggering server-side filtering',
        'Asynchronous data updates via AJAX without full page reloads'
      ],
      stack: ['ASP.NET MVC', 'SQL Server', 'AJAX']
    },
    'vendor-onboarding': {
      category: 'Professional Work',
      title: 'Vendor Onboarding and Invite',
      description: 'An invite-by-email workflow using signed links, duplicate-invite prevention, and vendor-specific authentication.',
      highlights: [
        'Email invitation delivery integrated with SendGrid',
        'Signed invite links with duplicate-invite prevention checks',
        'Dedicated vendor-specific authentication flow'
      ],
      stack: ['Node / Express', '.NET', 'SQL Server', 'SendGrid']
    },
    'movie-booking': {
      category: 'Personal / Learning',
      title: 'Movie Ticket Booking System',
      description: 'A web application with database design, stored procedures, and a report dashboard using dependent dropdowns.',
      highlights: [
        'Normalized SQL Server schema with stored procedures for booking & reporting',
        'Data access layer built with ADO.NET in ASP.NET MVC 5',
        'Interactive report dashboard powered by jQuery / AJAX dependent dropdowns'
      ],
      stack: ['ASP.NET MVC 5', 'SQL Server', 'ADO.NET', 'jQuery / AJAX']
    },
    'daily-log': {
      category: 'Personal / Learning',
      title: 'Internship Daily Log Automation',
      description: 'An automation that adds the next working day\'s row to a spreadsheet while skipping Sundays and the 2nd and 4th Saturdays.',
      highlights: [
        'Automated working-day calculation in Google Apps Script',
        'Custom calendar rule skipping Sundays and 2nd/4th Saturdays',
        'Appends structured daily log rows directly into Google Sheets'
      ],
      stack: ['Google Sheets', 'Apps Script']
    },
    'blouse-prompts': {
      category: 'Personal / Learning',
      title: 'Blouse Neckline AI Image Prompts',
      description: 'Structured prompt templates generated from a fixed logic table covering front or back view, neckline style, depth, and width.',
      highlights: [
        'Deterministic prompt assembly from a structured attribute table',
        'Covers front/back view, neckline style, depth, and width parameters',
        'Designed for consistent visual outputs with Gemini'
      ],
      stack: ['Gemini', 'Prompt Engineering']
    },
    'vendor-stock': {
      category: 'In Progress',
      title: 'Vendor Stock Mobile App',
      description: 'A mobile application for vendors to enter and manage stock information, currently in active development.',
      highlights: [
        'Cross-platform mobile UI built with Expo and React Native',
        'Type-safe application structure using TypeScript',
        'Focused on streamlined vendor stock entry and management'
      ],
      stack: ['Expo', 'React Native', 'TypeScript']
    }
  };

  const modal = document.getElementById('project-modal');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalCategory = document.getElementById('modal-category');
  const modalTitle = document.getElementById('modal-title');
  const modalDescription = document.getElementById('modal-description');
  const modalHighlights = document.getElementById('modal-highlights');
  const modalStack = document.getElementById('modal-stack');

  function closeModal() {
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = '';
    if (lenis) lenis.start();
  }

  function openModal(projectId) {
    const data = projectDetails[projectId];
    if (!modal || !data) return;
    if (lenis) lenis.stop();

    modalCategory.textContent = data.category;
    modalTitle.textContent = data.title;
    modalDescription.textContent = data.description;

    modalHighlights.innerHTML = '';
    data.highlights.forEach(function (item) {
      const li = document.createElement('li');
      li.textContent = item;
      modalHighlights.appendChild(li);
    });

    modalStack.innerHTML = '';
    data.stack.forEach(function (tech) {
      const span = document.createElement('span');
      span.className = 'px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-mono text-xs font-medium';
      span.textContent = tech;
      modalStack.appendChild(span);
    });

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';
  }

  document.querySelectorAll('.open-project-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const card = btn.closest('.project-card');
      if (card) {
        openModal(card.getAttribute('data-project-id'));
      }
    });
  });

  if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeModal);
  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
  });

  // 8. Sakuga VFX Hero CTA, Copy Pill & Toast
  const emailAddress = 'Vasasnthayyappan2002@gmail.com';
  const heroExploreBtn = document.getElementById('hero-explore-btn');
  if (heroExploreBtn) {
    heroExploreBtn.addEventListener('click', function () {
      const projectsEl = document.getElementById('projects');
      if (!projectsEl) return;
      setTimeout(function () {
        if (lenis) {
          lenis.scrollTo(projectsEl, { offset: -68, duration: 1.1 });
        } else {
          projectsEl.scrollIntoView({ behavior: 'smooth' });
        }
      }, 220);
    });
  }

  const sakugaCopyEl = document.getElementById('sakuga-copy-email');
  const sakugaToastEl = document.getElementById('sakuga-toast');
  if (sakugaCopyEl && sakugaToastEl) {
    sakugaCopyEl.addEventListener('copy', function () {
      if (typeof sakugaToastEl.show === 'function') {
        sakugaToastEl.show('Email copied to clipboard!');
      }
    });
  }

  // 9. Quick contact mailto composer
  const contactForm = document.getElementById('quick-contact-form');
  const contactSubmitBtn = document.getElementById('contact-submit-btn');
  if (contactForm) {
    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const subject = document.getElementById('contact-subject').value.trim();
      const message = document.getElementById('contact-message').value.trim();
      if (contactSubmitBtn && typeof contactSubmitBtn.done === 'function') {
        contactSubmitBtn.done();
      }
      const mailtoUrl =
        'mailto:' +
        emailAddress +
        '?subject=' +
        encodeURIComponent(subject) +
        '&body=' +
        encodeURIComponent(message);
      setTimeout(function () {
        window.location.href = mailtoUrl;
      }, 320);
    });
  }

  // 10. Reveal animations & ambient pointer parallax
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !('IntersectionObserver' in window)) {
    return;
  }

  const revealItems = document.querySelectorAll(
    '#skills .glass-card, #projects .project-card, #learning .glass-card'
  );

  const revealObserver = new IntersectionObserver(function (entries, observer) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.1,
    rootMargin: '0px 0px -30px 0px'
  });

  revealItems.forEach(function (item, index) {
    item.classList.add('js-reveal');
    item.style.setProperty('--reveal-delay', (index % 3) * 65 + 'ms');
    revealObserver.observe(item);
  });

  // 11. Interactive Card Spotlight Glow, Magnetic CTAs & Blueprint Telemetry
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (finePointer) {
    document.querySelectorAll('.glass-card, .project-card').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        const rect = card.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        card.style.setProperty('--spot-x', x.toFixed(1) + '%');
        card.style.setProperty('--spot-y', y.toFixed(1) + '%');
      }, { passive: true });
    });

    document.querySelectorAll('.magnetic-btn').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        const rect = btn.getBoundingClientRect();
        const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.22;
        const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.22;
        btn.style.transform = 'translate3d(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px, 0)';
      });
      btn.addEventListener('pointerleave', function () {
        btn.style.transform = '';
      });
    });

    const heroSection = document.getElementById('about');
    const coordsEl = document.getElementById('blueprint-coords');
    if (heroSection && coordsEl) {
      heroSection.addEventListener('pointermove', function (e) {
        const rect = heroSection.getBoundingClientRect();
        const x = String(Math.max(0, Math.round(e.clientX - rect.left))).padStart(3, '0');
        const y = String(Math.max(0, Math.round(e.clientY - rect.top))).padStart(3, '0');
        coordsEl.textContent = 'XY: ' + x + ', ' + y;
      }, { passive: true });
    }
  }

  // 12. Sakura Rain (neetikapaliwal98/sakura-rain)
  if (typeof window.SakuraRain === 'function') {
    new window.SakuraRain({
      count: 45,
      speed: 0.75,
      wind: 0.25,
      size: [12, 22],
      opacity: [0.45, 0.85],
      zIndex: 35,
      interactive: true,
      respectReducedMotion: true
    });
  }
})();
