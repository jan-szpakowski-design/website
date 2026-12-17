document.addEventListener('DOMContentLoaded', () => {
  const root = document.documentElement;

  // iOS Safari only applies :active styles on pages that listen for
  // touches, so this empty listener switches on the tap feedback.
  document.addEventListener('touchstart', () => {}, { passive: true });

  /* ---------- Theme toggle ---------- */
  const themeButton = document.querySelector('.theme-toggle');
  if (themeButton) {
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

    // An explicit choice wins; otherwise we're following the OS.
    const activeTheme = () =>
      root.getAttribute('data-theme') || (systemDark.matches ? 'dark' : 'light');

    const syncThemeButton = () => {
      const isDark = activeTheme() === 'dark';
      const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
      themeButton.setAttribute('aria-pressed', String(isDark));
      themeButton.setAttribute('aria-label', label);
      themeButton.setAttribute('title', label);
    };

    const applyTheme = (next) => {
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('theme', next);
      } catch (error) {
        /* private browsing or blocked storage — the choice just won't persist */
      }
      syncThemeButton();
    };

    themeButton.addEventListener('click', () => {
      const next = activeTheme() === 'dark' ? 'light' : 'dark';
      // A View Transition crossfades a snapshot of the whole page in one
      // step, so nothing changes element by element and nothing can
      // flicker. Browsers without it switch instantly.
      if (document.startViewTransition) document.startViewTransition(() => applyTheme(next));
      else applyTheme(next);
    });

    // Keep the label honest while we're still following the OS.
    systemDark.addEventListener('change', syncThemeButton);

    syncThemeButton();
  }

  /* ---------- Mobile navigation ---------- */
  const navButton = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');

  if (navButton && nav) {
    // Same breakpoint as style.css (700px at the default 16px text size).
    const mobile = window.matchMedia('(max-width: 43.75em)');

    const setNavOpen = (open) => {
      // Measured while still closed (no padding yet), so the menu grows to
      // exactly its own height rather than an over-generous guess.
      if (open) nav.style.setProperty('--nav-height', `${nav.scrollHeight}px`);
      nav.dataset.open = String(open);
      navButton.setAttribute('aria-expanded', String(open));
      navButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };

    setNavOpen(false);

    navButton.addEventListener('click', () => {
      setNavOpen(nav.dataset.open !== 'true');
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.dataset.open === 'true') {
        setNavOpen(false);
        navButton.focus();
      }
    });

    // Leaving the mobile range must never strand the nav in a hidden state.
    mobile.addEventListener('change', () => setNavOpen(false));
  }

  /* ---------- Screenshots: a placeholder until each one arrives ---------- */
  document.querySelectorAll('.figure img').forEach((img) => {
    if (img.complete) return;
    img.classList.add('is-loading');
    const done = () => img.classList.remove('is-loading');
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  });

  /* ---------- Screenshots: click to see larger ---------- */
  // Drawn illustrations are sharp at any size, so only screenshots enlarge.
  const shots = document.querySelectorAll('.figure img:not(.figure-illustration)');

  if (shots.length && typeof HTMLDialogElement === 'function') {
    const wide = window.matchMedia('(min-width: 43.8125em)');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const MARGIN = 48;

    const viewer = document.createElement('dialog');
    viewer.className = 'viewer';
    viewer.setAttribute('aria-label', 'Enlarged screenshot');
    const big = document.createElement('img');
    big.className = 'viewer-image';
    viewer.append(big);
    document.body.append(viewer);

    let source = null;
    let state = 'closed'; // closed | open | closing
    let closeTimer;

    // Largest size the screenshot fits at, never beyond its real pixels.
    const fitFor = (img) => {
      const scale = Math.min(
        (window.innerWidth - MARGIN * 2) / img.naturalWidth,
        (window.innerHeight - MARGIN * 2) / img.naturalHeight,
        1,
      );
      const width = img.naturalWidth * scale;
      const height = img.naturalHeight * scale;
      return {
        left: (window.innerWidth - width) / 2,
        top: (window.innerHeight - height) / 2,
        width,
        height,
      };
    };

    // Only worth offering when it would show noticeably more detail. Phones
    // are left to the browser's own pinch-zoom.
    const worthEnlarging = (img) =>
      wide.matches &&
      img.naturalWidth > 0 &&
      fitFor(img).width > img.getBoundingClientRect().width * 1.15;

    const refresh = (img) => {
      const on = worthEnlarging(img);
      img.classList.toggle('is-zoomable', on);
      if (on) {
        img.tabIndex = 0;
        img.setAttribute('role', 'button');
        img.setAttribute('aria-label', `Enlarge: ${img.alt}`);
      } else {
        img.removeAttribute('tabindex');
        img.removeAttribute('role');
        img.removeAttribute('aria-label');
      }
    };

    // The transform that lays the big copy exactly over the screenshot on
    // the page, read fresh each time so a scrolled page still lines up.
    const overSource = (fit) => {
      const from = source.getBoundingClientRect();
      const scale = from.width / fit.width;
      return `translate(${from.left - fit.left}px, ${from.top - fit.top}px) scale(${scale})`;
    };

    const place = (fit) => {
      Object.assign(big.style, {
        left: `${fit.left}px`,
        top: `${fit.top}px`,
        width: `${fit.width}px`,
        height: `${fit.height}px`,
      });
    };

    const open = (img) => {
      clearTimeout(closeTimer);
      if (state === 'closed') {
        source = img;
        big.src = img.currentSrc || img.src;
        big.alt = img.alt;
        const fit = fitFor(img);
        place(fit);
        // Start sitting on top of the screenshot (or invisible, for reduced
        // motion), with no transition, then let it travel to the centre.
        big.style.transition = 'none';
        big.style.transform = calm.matches ? 'none' : overSource(fit);
        big.style.opacity = calm.matches ? '0' : '1';
        viewer.showModal();
        void big.offsetWidth; // commit the starting position before animating
        big.style.transition = '';
      }
      // Also the way back from a half-finished close: the transition picks
      // up from wherever the picture is right now.
      state = 'open';
      viewer.classList.add('is-open');
      big.style.transform = 'none';
      big.style.opacity = '1';
    };

    const finishClose = () => {
      if (state !== 'closing') return;
      state = 'closed';
      viewer.close();
      if (source.classList.contains('is-zoomable')) source.focus({ preventScroll: true });
    };

    const close = () => {
      if (state !== 'open') return;
      state = 'closing';
      viewer.classList.remove('is-open');
      if (calm.matches) big.style.opacity = '0';
      else big.style.transform = overSource(fitFor(source));
      closeTimer = setTimeout(finishClose, 400); // in case transitionend never fires
    };

    big.addEventListener('transitionend', (event) => {
      if (event.propertyName === (calm.matches ? 'opacity' : 'transform')) finishClose();
    });

    // A click anywhere closes it; a click while it's shrinking back
    // changes its mind and brings it forward again.
    viewer.addEventListener('click', () => (state === 'closing' ? open(source) : close()));
    viewer.addEventListener('cancel', (event) => {
      event.preventDefault(); // Escape: animate out instead of vanishing
      close();
    });

    window.addEventListener('resize', () => {
      shots.forEach(refresh);
      if (state === 'open') place(fitFor(source));
    });

    shots.forEach((img) => {
      if (img.complete) refresh(img);
      img.addEventListener('load', () => refresh(img));
      img.addEventListener('click', () => {
        if (img.classList.contains('is-zoomable')) open(img);
      });
      img.addEventListener('keydown', (event) => {
        if (!img.classList.contains('is-zoomable')) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open(img);
        }
      });
    });
  }

  /* ---------- Projects page: filter by discipline ---------- */
  const filterBar = document.querySelector('.filters');
  const projectCards = document.querySelectorAll('.projects-list--all .project-card');

  if (filterBar && projectCards.length) {
    const status = document.getElementById('filter-status');
    const calmFilters = window.matchMedia('(prefers-reduced-motion: reduce)');
    const slug = (text) => text.trim().toLowerCase().replace(/\s+/g, '-');
    const tagOf = (card) => slug(card.querySelector('.tag').textContent);
    const buttons = [...filterBar.querySelectorAll('.filter')];

    // Each chip shows how many projects it holds.
    buttons.forEach((button) => {
      const value = button.dataset.filter;
      const count = value === 'all'
        ? projectCards.length
        : [...projectCards].filter((card) => tagOf(card) === value).length;
      const badge = document.createElement('span');
      badge.className = 'filter-count';
      badge.textContent = count;
      button.append(badge);
    });

    const applyFilter = (value, animate) => {
      let shown = 0;
      projectCards.forEach((card) => {
        const match = value === 'all' || tagOf(card) === value;
        card.hidden = !match;
        if (!match) return;
        shown += 1;
        if (animate && !calmFilters.matches) {
          card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
        }
      });
      buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === value)));
      // Announced to screen readers only when someone changes the filter.
      if (status && animate) status.textContent = `Showing ${shown} project${shown === 1 ? '' : 's'}`;
    };

    // The choice lives in the address (?filter=branding), so a filtered view
    // can be shared or bookmarked, and survives coming back to the page.
    const valid = new Set(buttons.map((button) => button.dataset.filter));
    const initial = new URLSearchParams(window.location.search).get('filter');
    applyFilter(valid.has(initial) ? initial : 'all', false);
    filterBar.hidden = false;

    filterBar.addEventListener('click', (event) => {
      const button = event.target.closest('.filter');
      if (!button) return;
      const value = button.dataset.filter;
      applyFilter(value, true);
      const url = new URL(window.location.href);
      if (value === 'all') url.searchParams.delete('filter');
      else url.searchParams.set('filter', value);
      window.history.replaceState(null, '', url);
    });
  }

  /* ---------- Process timeline: light up the steps as they are read ---------- */
  const timeline = document.querySelector('.timeline');

  if (timeline) {
    const steps = [...timeline.querySelectorAll('.timeline-step')];
    const loop = document.querySelector('.timeline-loop');
    const stops = loop ? [...steps, loop] : steps;
    let queued = false;

    // A stop counts as reached once its marker passes 60% of the way down the
    // window, so the step lights up while it is being read, not after.
    const update = () => {
      queued = false;
      const line = window.innerHeight * 0.6;
      const reached = stops.map((stop) =>
        stop.querySelector('.timeline-marker').getBoundingClientRect().top < line);
      stops.forEach((stop, i) => stop.classList.toggle('is-reached', reached[i]));
      steps.forEach((step, i) => step.classList.toggle('is-filled', Boolean(reached[i + 1])));
    };

    const queue = () => {
      if (!queued) {
        queued = true;
        window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);

    // "Back to step 1" glides back up to the first step, then moves focus
    // there so keyboard and screen reader users carry on from step 1 too.
    const back = document.querySelector('.timeline-loop-link');
    const first = document.getElementById('step-1');
    const calmTimeline = window.matchMedia('(prefers-reduced-motion: reduce)');

    if (back && first) {
      back.addEventListener('click', (event) => {
        event.preventDefault();
        first.scrollIntoView({
          behavior: calmTimeline.matches ? 'auto' : 'smooth',
          block: 'center',
        });
        first.focus({ preventScroll: true });
        window.history.replaceState(null, '', '#step-1');
      });
    }
  }
});
