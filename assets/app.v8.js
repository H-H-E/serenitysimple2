(() => {
  'use strict';

  // Native hash navigation also needs the current height after text zoom or a font swap.
  const header = document.querySelector('.header');
  let headerHeight = 0;
  if (header) {
    const measureHeader = () => {
      headerHeight = Math.ceil(header.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--header-height', headerHeight + 'px');
    };
    measureHeader();
    if ('ResizeObserver' in window) new ResizeObserver(measureHeader).observe(header);
    else addEventListener('resize', measureHeader, { passive: true });
  }

  const menu = document.querySelector('.mobile-nav');
  if (menu) {
    menu.addEventListener('click', (e) => {
      if (e.target.closest('a')) menu.open = false;
    });
    document.addEventListener('click', (e) => {
      if (menu.open && !menu.contains(e.target)) menu.open = false;
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.open) {
        menu.open = false;
        const sum = menu.querySelector('summary');
        if (sum) sum.focus();
      }
    });
  }

  // Copy direct email button
  const copyEmail = document.getElementById('copy-email');
  const copyFeedback = document.getElementById('copy-feedback');
  let copyTimer = 0;
  if (copyEmail && window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
    copyEmail.hidden = false;
    copyEmail.addEventListener('click', async () => {
      clearTimeout(copyTimer);
      try {
        await navigator.clipboard.writeText('contact@serenitypower.ca');
        copyFeedback.textContent = 'Email copied: contact@serenitypower.ca';
      } catch {
        copyFeedback.textContent = 'Copy the address above: contact@serenitypower.ca';
      }
      copyTimer = setTimeout(() => { copyFeedback.textContent = ''; }, 4000);
    });
  }

  // Dynamic cover toggle state + Anatomy FIG. 01 motion engine
  const anatomyFigure = document.getElementById('anatomy-figure');
  const coverToggleBtn = document.getElementById('cover-toggle');
  const isCoverOpen = () => Boolean(anatomyFigure && anatomyFigure.dataset.cover === 'open');
  const syncCoverControl = () => {
    const open = isCoverOpen();
    if (coverToggleBtn) {
      coverToggleBtn.setAttribute('aria-pressed', String(open));
      coverToggleBtn.textContent = open ? 'Cover: Open' : 'Cover: Closed';
    }
  };
  const setCoverOpen = (open) => {
    if (anatomyFigure) anatomyFigure.dataset.cover = open ? 'open' : 'closed';
    syncCoverControl();
  };
  let onAnatomySync = null;
  let onAnatomyInteract = null;
  syncCoverControl();
  if (coverToggleBtn) {
    coverToggleBtn.addEventListener('click', () => {
      setCoverOpen(!isCoverOpen());
      if (onAnatomyInteract) onAnatomyInteract();
      if (onAnatomySync) onAnatomySync();
    });
  }
  document.querySelectorAll('.stage-label').forEach((l) =>
    l.addEventListener('click', () => {
      setCoverOpen(true);
      if (onAnatomyInteract) onAnatomyInteract();
      if (onAnatomySync) onAnatomySync();
    })
  );
  document.querySelectorAll('.stage-radio').forEach((r) =>
    r.addEventListener('change', () => {
      setCoverOpen(true);
      if (onAnatomyInteract) onAnatomyInteract();
      if (onAnatomySync) onAnatomySync();
    })
  );

  (function initAnatomyFigure() {
    const figure = document.getElementById('anatomy-figure');
    if (!figure || new URLSearchParams(location.search).has('static')) return;
    const svg = figure.querySelector('.iso-svg');
    if (!svg) return;

    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const readout = document.getElementById('anatomy-readout');
    const coverEl = svg.querySelector('.anatomy-cover');
    const stageKeys = ['gas', 'conversion', 'output'];
    const stageNames = {
      gas: '01 GAS HANDLING',
      conversion: '02 FUEL-CELL CONVERSION',
      output: '03 ELECTRICAL OUTPUT'
    };
    const stageEls = Object.fromEntries(stageKeys.map((k) => [k, svg.querySelector('.stage-' + k)]));
    const radios = Object.fromEntries(stageKeys.map((k) => [k, document.getElementById('stage-' + k)]));
    const parseMove = (node) => {
      const nums = (node?.dataset.move || '0 0').trim().split(/\s+/).map(Number);
      return [nums[0] || 0, nums[1] || 0];
    };
    const moves = {
      cover: parseMove(coverEl),
      gas: parseMove(stageEls.gas),
      conversion: parseMove(stageEls.conversion),
      output: parseMove(stageEls.output)
    };
    const clamp01 = (v) => Math.min(1, Math.max(0, v));
    const activeStage = () => stageKeys.find((k) => radios[k] && radios[k].checked) || 'gas';

    figure.classList.add('anatomy-live');

    const initOpen = isCoverOpen();
    const initStage = activeStage();
    const springs = {
      cover: { x: initOpen ? 1 : 0, v: 0, target: initOpen ? 1 : 0, pending: null },
      gas: { x: initOpen && initStage === 'gas' ? 1 : 0, v: 0, target: initOpen && initStage === 'gas' ? 1 : 0, pending: null },
      conversion: { x: initOpen && initStage === 'conversion' ? 1 : 0, v: 0, target: initOpen && initStage === 'conversion' ? 1 : 0, pending: null },
      output: { x: initOpen && initStage === 'output' ? 1 : 0, v: 0, target: initOpen && initStage === 'output' ? 1 : 0, pending: null }
    };

    let figRaf = 0;
    let figLast = 0;
    let figInView = true;
    let interacting = false;
    let hoverStage = '';
    let manualSelection = false;
    let tourStartTimer = 0;
    let tourLoopTimer = 0;
    let tourResumeTimer = 0;

    function updateReadout() {
      if (!readout) return;
      const cx = springs.cover.x;
      let label = '';
      if (cx < 0.08 && springs.cover.target < 0.5) {
        label = 'CLOSED Â· HOUSING SEALED';
      } else if (cx < 0.85) {
        const pct = Math.round(clamp01(cx) * 100);
        label = (springs.cover.target > 0.5 ? 'LIFTING COVER Â· ' : 'LOWERING COVER Â· ') + pct + '%';
      } else {
        label = 'OPEN Â· ' + stageNames[activeStage()];
      }
      if (readout.textContent !== label) readout.textContent = label;
    }

    function applyVisuals() {
      if (coverEl) {
        const cx = springs.cover.x;
        coverEl.setAttribute('transform', `translate(${(moves.cover[0] * cx).toFixed(2)} ${(moves.cover[1] * cx).toFixed(2)})`);
        coverEl.style.opacity = (1 - 0.84 * clamp01(cx)).toFixed(3);
      }
      for (const k of stageKeys) {
        const node = stageEls[k];
        if (!node) continue;
        const sx = springs[k].x;
        node.setAttribute('transform', `translate(${(moves[k][0] * sx).toFixed(2)} ${(moves[k][1] * sx).toFixed(2)})`);
      }
      updateReadout();
    }

    function tickFig(now) {
      figRaf = 0;
      if (!figInView || document.hidden) {
        figLast = 0;
        return;
      }
      const dt = figLast ? Math.min((now - figLast) / 1000, 1 / 30) : 1 / 60;
      figLast = now;
      const omega = 15;
      const zeta = 0.78;
      const steps = 4;
      const sub = dt / steps;
      let moving = false;

      for (const k of ['cover', ...stageKeys]) {
        const s = springs[k];
        if (s.pending) {
          s.pending.wait -= dt;
          if (s.pending.wait <= 0) {
            s.target = s.pending.target;
            s.pending = null;
          } else {
            moving = true;
          }
        }
        for (let i = 0; i < steps; i++) {
          const a = -omega * omega * (s.x - s.target) - 2 * zeta * omega * s.v;
          s.v += a * sub;
          s.x += s.v * sub;
        }
        if (Math.abs(s.x - s.target) > 0.0005 || Math.abs(s.v) > 0.001) {
          moving = true;
        } else if (!s.pending) {
          s.x = s.target;
          s.v = 0;
        }
      }

      applyVisuals();
      if (moving) figRaf = requestAnimationFrame(tickFig);
      else figLast = 0;
    }

    function syncTargets() {
      const isOpen = isCoverOpen();
      const current = activeStage();
      const goals = {
        cover: isOpen ? 1 : 0,
        gas: isOpen && current === 'gas' ? 1 : 0,
        conversion: isOpen && current === 'conversion' ? 1 : 0,
        output: isOpen && current === 'output' ? 1 : 0
      };
      if (reduceMotion.matches) {
        cancelAnimationFrame(figRaf);
        figRaf = 0;
        figLast = 0;
        for (const k of ['cover', ...stageKeys]) {
          springs[k].x = springs[k].target = goals[k];
          springs[k].v = 0;
          springs[k].pending = null;
        }
        applyVisuals();
        return;
      }

      const anyStageUp = stageKeys.some((k) => springs[k].x > 0.15);
      for (const k of ['cover', ...stageKeys]) {
        const s = springs[k];
        s.pending = null;
        let wait = 0;
        if (k === 'cover' && !isOpen && anyStageUp) wait = 0.06;
        if (k !== 'cover' && isOpen && goals[k] === 1 && springs.cover.x < 0.5) wait = 0.055;
        if (wait > 0 && Math.abs(s.target - goals[k]) > 0.001) {
          s.pending = { target: goals[k], wait };
        } else {
          s.target = goals[k];
        }
      }

      if (!figRaf && figInView && !document.hidden) {
        figRaf = requestAnimationFrame(tickFig);
      }
    }

    function selectStage(key, ensureOpen) {
      if (ensureOpen && !isCoverOpen()) setCoverOpen(true);
      if (radios[key] && !radios[key].checked) radios[key].checked = true;
      syncTargets();
    }

    function stopTour() {
      clearTimeout(tourStartTimer);
      clearInterval(tourLoopTimer);
      tourStartTimer = 0;
      tourLoopTimer = 0;
    }

    function scheduleTour(delay = 1400) {
      stopTour();
      clearTimeout(tourResumeTimer);
      if (manualSelection || reduceMotion.matches || !figInView || document.hidden || interacting) return;
      tourStartTimer = setTimeout(() => {
        tourStartTimer = 0;
        if (manualSelection || reduceMotion.matches || !figInView || document.hidden || interacting) return;
        tourLoopTimer = setInterval(() => {
          if (!figInView || document.hidden || interacting || !isCoverOpen()) return;
          const idx = stageKeys.indexOf(activeStage());
          selectStage(stageKeys[(idx + 1) % stageKeys.length], false);
        }, 3200);
      }, delay);
    }

    function markInteract() {
      manualSelection = true;
      stopTour();
      clearTimeout(tourResumeTimer);
      if (!interacting && figInView && !document.hidden && !reduceMotion.matches) {
        tourResumeTimer = setTimeout(() => scheduleTour(0), 3600);
      }
    }

    onAnatomySync = syncTargets;
    onAnatomyInteract = markInteract;

    figure.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') {
        interacting = true;
        stopTour();
        clearTimeout(tourResumeTimer);
      }
    });
    figure.addEventListener('pointerleave', () => {
      interacting = false;
      hoverStage = '';
      clearTimeout(tourResumeTimer);
      if (figInView && !document.hidden && !reduceMotion.matches) {
        tourResumeTimer = setTimeout(() => scheduleTour(0), 3600);
      }
    });
    figure.addEventListener('focusin', () => {
      interacting = true;
      stopTour();
      clearTimeout(tourResumeTimer);
    });
    figure.addEventListener('focusout', (e) => {
      if (!figure.contains(e.relatedTarget)) {
        interacting = false;
        clearTimeout(tourResumeTimer);
        if (figInView && !document.hidden && !reduceMotion.matches) {
          tourResumeTimer = setTimeout(() => scheduleTour(0), 3600);
        }
      }
    });

    svg.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch' || !isCoverOpen()) return;
      const stageEl = e.target.closest('.anatomy-stage');
      const k = stageEl && stageEl.dataset.stage;
      if (k && k !== hoverStage && radios[k]) {
        hoverStage = k;
        selectStage(k, false);
      }
    });

    svg.addEventListener('click', (e) => {
      const stageEl = e.target.closest('.anatomy-stage');
      if (stageEl && stageEl.dataset.stage && radios[stageEl.dataset.stage]) {
        selectStage(stageEl.dataset.stage, true);
        markInteract();
        return;
      }
      if (e.target.closest('.anatomy-cover')) {
        setCoverOpen(!isCoverOpen());
        syncTargets();
        markInteract();
      }
    });

    figure.addEventListener('keydown', (e) => {
      // Native radio arrows move both focus and selection. The figure itself
      // also supports these shortcuts when reached via the hero link.
      if (e.target !== figure) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = stageKeys[(stageKeys.indexOf(activeStage()) + 1) % stageKeys.length];
        selectStage(next, true);
        markInteract();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = stageKeys[(stageKeys.indexOf(activeStage()) + stageKeys.length - 1) % stageKeys.length];
        selectStage(prev, true);
        markInteract();
      } else if ((e.key === ' ' || e.key === 'Enter') && e.target === figure) {
        e.preventDefault();
        setCoverOpen(!isCoverOpen());
        syncTargets();
        markInteract();
      }
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          figInView = entry.isIntersecting;
          figure.classList.toggle('anatomy-paused', !figInView || document.hidden);
          if (figInView && !document.hidden) {
            syncTargets();
            if (!interacting) scheduleTour(1400);
          } else {
            cancelAnimationFrame(figRaf);
            figRaf = 0;
            figLast = 0;
            stopTour();
          }
        },
        { threshold: 0, rootMargin: '120px 0px' }
      ).observe(figure);
    }

    document.addEventListener('visibilitychange', () => {
      figure.classList.toggle('anatomy-paused', !figInView || document.hidden);
      if (document.hidden) {
        cancelAnimationFrame(figRaf);
        figRaf = 0;
        figLast = 0;
        stopTour();
      } else if (figInView) {
        syncTargets();
        if (!interacting) scheduleTour(1400);
      }
    });

    reduceMotion.addEventListener('change', () => {
      stopTour();
      syncTargets();
      if (!reduceMotion.matches && figInView && !document.hidden && !interacting) scheduleTour(1400);
    });

    applyVisuals();
    scheduleTour(1400);
  })();

  const coverageToggle = document.getElementById('more-coverage-toggle');
  const coverageSummary = coverageToggle ? coverageToggle.querySelector('summary') : null;
  const coverageClosedText = coverageSummary ? coverageSummary.textContent.trim() : 'More coverage';
  const syncCoverageLabel = () => {
    if (coverageSummary) {
      coverageSummary.textContent = coverageToggle.open ? 'Show fewer updates' : coverageClosedText;
    }
  };
  if (coverageToggle) {
    syncCoverageLabel();
    coverageToggle.addEventListener('toggle', syncCoverageLabel);
  }

  // Dual-scale comparison tabs (100 W beachhead vs 300 kW platform)
  const compTabs = [...document.querySelectorAll('[data-comp-tab]')];
  const compPanels = {
    '100w': document.getElementById('comp-panel-100w'),
    '300kw': document.getElementById('comp-panel-300kw'),
  };
  const activateCompTab = (key) => {
    compTabs.forEach((btn) => {
      const active = btn.dataset.compTab === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    Object.entries(compPanels).forEach(([k, panel]) => {
      if (panel) panel.hidden = k !== key;
    });
    dispatchEvent(new Event('resize'));
  };
  if (compTabs.length) {
    compTabs.forEach((btn, idx) => {
      btn.addEventListener('click', () => activateCompTab(btn.dataset.compTab));
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = compTabs[(idx + (e.key === 'ArrowRight' ? 1 : compTabs.length - 1)) % compTabs.length];
          activateCompTab(next.dataset.compTab);
          next.focus();
        }
      });
    });
  }

  const inquiryForm = document.getElementById('draft-form');
  const inqTypeSelect = document.getElementById('inq-type');
  const inqNameInput = document.getElementById('inq-name');
  const inqCompany = document.getElementById('inq-company');
  const companyOptional = document.getElementById('company-optional');
  const messageHint = document.getElementById('inq-hint');
  const inquiryHints = {
    'Investor / Strategic Partner': 'Tell us about your investment or partnership interest and what you would like to review.',
    '100 W Field Monitoring Pilot': 'Where is the site? What gas is available? Include its pressure or composition if known, the equipment you need to power, and when it runs.',
    '1 kW+ Industrial / Microgrid': 'Share the site location, available fuel, typical and peak electrical loads, and operating hours.',
    'Careers / R&D': 'Tell us about your research or engineering interests and your availability.',
    'Press / General': 'What would you like to ask? Include a deadline if you have one.',
  };
  function updateInquiryFields() {
    const focus = inqTypeSelect.value;
    const optional = focus === 'Press / General';
    inqCompany.required = !optional;
    companyOptional.hidden = !optional;
    messageHint.textContent = inquiryHints[focus] || 'Tell us what you would like to discuss.';
  }
  if (inquiryForm) {
    inquiryForm.hidden = false;
    updateInquiryFields();
    inqTypeSelect.addEventListener('change', updateInquiryFields);
    addEventListener('pageshow', updateInquiryFields);
  }
  document.querySelectorAll('[data-prefill-type]').forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (!inqTypeSelect || !inqNameInput) return;
      inqTypeSelect.value = trigger.dataset.prefillType;
      inqTypeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      // Keep the link's native URL/history behavior and the label's scroll margin.
      inqNameInput.focus({ preventScroll: true });
      requestAnimationFrame(() => inqNameInput.focus({ preventScroll: true }));
    });
  });

  // Drafts are kept in this page until the visitor chooses a mail app or copies the text.
  const inquiryReady = document.getElementById('inquiry-ready');
  const inquiryPreview = document.getElementById('inquiry-preview');
  const copyDetailsBtn = document.getElementById('copy-inquiry-details');
  const openGmailLink = document.getElementById('open-gmail-draft');
  const openMailtoLink = document.getElementById('open-mailto-draft');
  const inquiryStatus = document.getElementById('inquiry-copy-status');
  let lastPreparedMessage = '';
  if (inquiryForm) {
    const buildInquiry = (scrollPreview) => {
      const data = new FormData(inquiryForm);
      const name = String(data.get('name') || '').trim();
      const email = String(data.get('email') || '').trim();
      const company = String(data.get('company') || '').trim();
      const inquiryType = String(data.get('inquiryType') || '').trim();
      const industry = String(data.get('industry') || '').trim();
      const message = String(data.get('message') || '').trim();

      const subjectPrefix = inquiryType || 'Inquiry';
      const subject = `Serenity Power (${subjectPrefix}): ${company || name || 'New conversation'}`;
      const bodyLines = [
        'Hello Serenity Power,',
        '',
        message || 'I would like to discuss Serenity Power systems.',
        '',
        `Focus: ${inquiryType || 'Not specified'}`,
        `Name: ${name}`,
        `Email: ${email}`,
        ...(company ? [`Company / Organisation: ${company}`] : []),
        `Sector: ${industry || 'Not specified'}`,
      ];
      const bodyText = bodyLines.join('\n');
      lastPreparedMessage = `To: contact@serenitypower.ca\nSubject: ${subject}\n\n${bodyText}`;

      const mailtoUrl = `mailto:contact@serenitypower.ca?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent('contact@serenitypower.ca')}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;

      if (inquiryPreview) inquiryPreview.textContent = lastPreparedMessage;
      if (openGmailLink) openGmailLink.href = gmailUrl;
      if (openMailtoLink) openMailtoLink.href = mailtoUrl;
      if (inquiryStatus) inquiryStatus.textContent = '';
      if (inquiryReady) {
        inquiryReady.hidden = false;
        if (scrollPreview) {
          inquiryReady.focus({ preventScroll: true });
          inquiryReady.scrollIntoView({ block: 'start' });
        }
      }
    };
    inquiryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      buildInquiry(true);
    });
    const syncLiveInquiry = () => {
      if (!inquiryReady || inquiryReady.hidden) return;
      if (inquiryForm.matches(':valid')) buildInquiry(false);
      else inquiryReady.hidden = true;
    };
    inquiryForm.addEventListener('input', syncLiveInquiry);
    inquiryForm.addEventListener('change', syncLiveInquiry);
  }
  if (copyDetailsBtn && !navigator.clipboard?.writeText) {
    copyDetailsBtn.hidden = true;
    if (copyDetailsBtn.parentElement) copyDetailsBtn.parentElement.classList.add('no-copy');
  }
  if (copyDetailsBtn && navigator.clipboard?.writeText) {
    copyDetailsBtn.addEventListener('click', async () => {
      if (!lastPreparedMessage) return;
      try {
        await navigator.clipboard.writeText(lastPreparedMessage);
        if (inquiryStatus) inquiryStatus.textContent = 'Inquiry details copied to clipboard.';
      } catch {
        if (inquiryStatus) inquiryStatus.textContent = 'Copy manually from the preview above and send to contact@serenitypower.ca.';
      }
    });
  }

  const marketRows = [...document.querySelectorAll('.market-list details')];
  marketRows.forEach((row) => {
    row.addEventListener('toggle', () => {
      if (!row.open) return;
      marketRows.forEach((other) => {
        if (other !== row && other.open) other.open = false;
      });
      dispatchEvent(new Event('resize'));
    });
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.target.classList.toggle('is-visible', e.isIntersecting)),
      { threshold: 0, rootMargin: '80px 0px' }
    );
    document.querySelectorAll('.market-motion, .contact-contour').forEach((e) => observer.observe(e));
    document.addEventListener('visibilitychange', () =>
      document.documentElement.classList.toggle('tab-hidden', document.hidden)
    );
  }


  if (new URLSearchParams(location.search).has('static')) return;

  const root = document.documentElement;
  const body = document.body;
  const reduceQuery = new URLSearchParams(location.search).has('reducedMotion');
  const reduceMedia = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduceQuery || reduceMedia.matches) root.classList.add('reduced-motion');

  const isReduced = () => reduceQuery || reduceMedia.matches;
  const hero = document.getElementById('horizon');
  const heroSky = document.getElementById('sky');
  const heroWord = document.getElementById('hero-word');
  const heroTerrain = document.getElementById('terrain');
  const heroWater = document.getElementById('water');

  const bands = [...document.querySelectorAll('.parallax-band')];
  const regions = [...document.querySelectorAll('.company-section')];
  const siteNav = [...document.querySelectorAll('.global-nav a, .mobile-nav nav a, .header-contact')];
  const railLinks = [...document.querySelectorAll('.story-rail a')];
  const trackedZones = [...document.querySelectorAll('main > section')];
  const labBand = document.getElementById('lab-band');

  const bandStates = bands.map((el) => {
    const layers = [...el.querySelectorAll('.band-layer')].map((img) => {
      const speed = parseFloat(img.dataset.speed || '0.5');
      const scale = parseFloat(getComputedStyle(img).getPropertyValue('--scale') || '1.08');
      return { img, speed, scale };
    });
    return {
      el,
      layers,
      wordmark: el.querySelector('.cover-wordmark'),
      copy: el.querySelector('.band-copy'),
      mobilePan: parseFloat(el.dataset.mobilePan || '0'),
      near: false,
    };
  });

  // Reveal company section headings & cards cleanly as reader scrolls down (skip #anatomy-figure so anchor scroll-margin-top never shifts)
  document.querySelectorAll('.company-section .section-top, .company-section h2, .impact-spread, .development-grid').forEach((el) => {
    if (!el.closest('.hero-section')) el.classList.add('story-reveal');
  });

  if ('IntersectionObserver' in window) {
    const nearObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const state = bandStates.find((s) => s.el === entry.target);
          if (!state) return;
          state.near = entry.isIntersecting;
          state.el.classList.toggle('is-near', entry.isIntersecting);
          if (entry.isIntersecting) queueUpdate();
        });
      },
      { threshold: 0, rootMargin: '85% 0px' }
    );
    bandStates.forEach((s) => nearObserver.observe(s.el));

    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );
    document.querySelectorAll('.story-reveal').forEach((el) => revealObserver.observe(el));

    if (hero) {
      const heroObserver = new IntersectionObserver(
        (entries) => {
          const on = entries[0]?.isIntersecting && !isReduced();
          root.classList.toggle('ambient-on', !!on);
        },
        { threshold: 0.05 }
      );
      heroObserver.observe(hero);
      if (!isReduced()) root.classList.add('ambient-on');
    }
  } else {
    bandStates.forEach((s) => {
      s.near = true;
      s.el.classList.add('is-near');
    });
    document.querySelectorAll('.story-reveal').forEach((el) => el.classList.add('is-revealed'));
    if (!isReduced()) root.classList.add('ambient-on');
  }

  // Interactive FIG. 02 (Impact Comparison: 1 Unit vs 1,000 Units)
  const impactFigure = document.getElementById('impact-figure');
  const fig2Needle = document.getElementById('fig2-needle');
  const fig2Readout = document.getElementById('fig2-readout');
  const impactBtns = [...document.querySelectorAll('[data-impact-btn]')];

  function setImpactMode(mode) {
    if (!impactFigure) return;
    const isFleet = mode === 'fleet';
    impactFigure.dataset.impactMode = isFleet ? 'fleet' : 'single';
    impactBtns.forEach((btn) => {
      const active = btn.dataset.impactBtn === (isFleet ? 'fleet' : 'single');
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    if (fig2Readout) {
      fig2Readout.textContent = isFleet
        ? '1,000 UNITS · 8,000 t CO₂ / YR · 1,700 CARS EQUIV.'
        : '1 UNIT · 77% FUEL SAVED · 8 t CO₂ / YR';
    }
    if (fig2Needle && fig2Needle.dataset.pivot) {
      const [px, py] = fig2Needle.dataset.pivot.split(',');
      const angle = isFleet ? -22 : -118;
      fig2Needle.setAttribute('transform', `rotate(${angle} ${px} ${py})`);
    }
  }

  impactBtns.forEach((btn) => {
    btn.addEventListener('click', () => setImpactMode(btn.dataset.impactBtn));
  });

  // Interactive FIG. 03 (Platform Scale Bench: 100 W -> 1 kW -> 100 kW+)
  const scaleFigure = document.getElementById('scale-figure');
  const fig3Readout = document.getElementById('fig3-readout');
  const scaleBtns = [...document.querySelectorAll('[data-scale-btn]')];
  const scaleUnits = [...document.querySelectorAll('.scale-unit[data-scale-stage]')];
  const SCALE_ORDER = ['100w', '1kw', '100kw'];
  const SCALE_LABELS = {
    '100w': '01 · 100 W · FIELD TELEMETRY PILOT',
    '1kw': '02 · 1 kW-CLASS · PORTABLE CHARGING (DAIR)',
    '100kw': '03 · 100 kW+ · MODULAR INDUSTRIAL SKID',
  };
  let userPickedScale = false;

  function setScaleStage(stage, manual = false) {
    if (!scaleFigure || !SCALE_LABELS[stage]) return;
    if (manual) userPickedScale = true;
    scaleFigure.dataset.scaleActive = stage;
    scaleBtns.forEach((btn) => {
      const active = btn.dataset.scaleBtn === stage;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    scaleUnits.forEach((u) => {
      u.classList.toggle('is-active', u.dataset.scaleStage === stage);
    });
    if (fig3Readout) fig3Readout.textContent = SCALE_LABELS[stage];
  }

  scaleBtns.forEach((btn) => btn.addEventListener('click', () => setScaleStage(btn.dataset.scaleBtn, true)));
  scaleUnits.forEach((unit) => {
    unit.addEventListener('click', () => setScaleStage(unit.dataset.scaleStage, true));
    unit.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setScaleStage(unit.dataset.scaleStage, true);
      }
    });
  });

  if (scaleFigure) {
    scaleFigure.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const cur = Math.max(0, SCALE_ORDER.indexOf(scaleFigure.dataset.scaleActive || '100w'));
      const next = (cur + (e.key === 'ArrowRight' ? 1 : SCALE_ORDER.length - 1)) % SCALE_ORDER.length;
      setScaleStage(SCALE_ORDER[next], true);
    });
  }

  let pointerX = 0;
  let pointerY = 0;
  let targetX = 0;
  let targetY = 0;
  let rafId = 0;

  if (matchMedia('(pointer: fine)').matches) {
    addEventListener(
      'pointermove',
      (e) => {
        if (isReduced()) return;
        targetX = (e.clientX / Math.max(1, innerWidth) - 0.5) * 2;
        targetY = (e.clientY / Math.max(1, innerHeight) - 0.5) * 2;
        queueUpdate();
      },
      { passive: true }
    );
  }

  const CHAPTER_ANCHORS = ['horizon', 'technology', 'applications', 'impact', 'progress', 'company', 'contact'];

  function updateHeaderState() {
    const probeY = scrollY + Math.max(70, headerHeight + 28);
    let activeZone = hero;
    let activeChapter = 'horizon';

    for (let i = 0; i < trackedZones.length; i += 1) {
      const top = trackedZones[i].getBoundingClientRect().top + scrollY;
      if (top <= probeY) {
        activeZone = trackedZones[i];
        if (CHAPTER_ANCHORS.includes(trackedZones[i].id)) {
          activeChapter = trackedZones[i].id;
        }
      }
    }

    const isParallax = activeZone && activeZone.classList.contains('parallax-band');
    const isRegion = activeZone && activeZone.classList.contains('company-section');

    body.classList.toggle('over-parallax', !!isParallax);
    body.classList.toggle('reading', !!isRegion);
    body.classList.toggle('reading-ink', !!(isRegion && activeZone.classList.contains('ink')));
    body.classList.toggle('reading-mineral', !!(isRegion && activeZone.classList.contains('mineral')));

    const activeHref = isRegion && activeZone.id ? `#${activeZone.id}` : '';
    siteNav.forEach((link) => {
      const match = activeHref && link.getAttribute('href') === activeHref;
      if (match) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });

    railLinks.forEach((link) => {
      const match = link.getAttribute('href') === `#${activeChapter}`;
      if (match) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  function render() {
    rafId = 0;
    const maxScroll = Math.max(1, root.scrollHeight - innerHeight);
    root.style.setProperty('--page-progress', Math.min(1, Math.max(0, scrollY / maxScroll)).toFixed(4));

    updateHeaderState();

    const reduced = isReduced();
    if (reduced) {
      if (heroSky) heroSky.removeAttribute('transform');
      if (heroWord) heroWord.setAttribute('transform', 'translate(0 60)');
      if (heroTerrain) heroTerrain.removeAttribute('transform');
      if (heroWater) heroWater.removeAttribute('transform');
      if (labBand) labBand.style.setProperty('--explode', '0.78');

      bandStates.forEach((s) => {
        s.layers.forEach(({ img }) => {
          img.style.setProperty('--tx', '0px');
          img.style.setProperty('--ty', '0px');
        });
        if (s.wordmark) {
          s.wordmark.style.setProperty('--wx', '0px');
          s.wordmark.style.setProperty('--wy', '0px');
        }
        if (s.copy) {
          s.copy.style.setProperty('--copy-y', '0px');
          s.copy.style.setProperty('--copy-o', '1');
        }
      });
      return;
    }

    pointerX += (targetX - pointerX) * 0.14;
    pointerY += (targetY - pointerY) * 0.14;

    const vw = innerWidth;
    const vh = innerHeight;
    const isMobile = vw <= 760;

    // Smooth SVG hero depth glide while scrolling out of #horizon
    if (hero && scrollY < vh * 1.15) {
      const hp = Math.min(1, Math.max(0, scrollY / Math.max(1, vh)));
      if (heroSky) heroSky.setAttribute('transform', `translate(0 ${(hp * -14).toFixed(1)})`);
      if (heroWord) heroWord.setAttribute('transform', `translate(0 ${(60 + hp * -26).toFixed(1)})`);
      if (heroTerrain) heroTerrain.setAttribute('transform', `translate(0 ${(hp * -38).toFixed(1)})`);
      if (heroWater) heroWater.setAttribute('transform', `translate(0 ${(hp * -48).toFixed(1)})`);
    }

    bandStates.forEach((s) => {
      if (!s.near) return;
      const rect = s.el.getBoundingClientRect();
      const travel = Math.max(1, rect.height - vh);
      const raw = (-rect.top) / travel;
      const p = Math.min(1.15, Math.max(-0.15, raw));
      const centered = p - 0.5;

      // Exploded MS-SOFC core drive for #lab-band: expands through p in [0.18..0.72]
      if (s.el === labBand) {
        const exp = Math.min(1, Math.max(0, Math.sin(Math.min(1, Math.max(0, p)) * Math.PI) * 1.18));
        labBand.style.setProperty('--explode', exp.toFixed(3));
      }

      // Subtle choreographed caption settle on entry & exit while remaining rock-solid at center
      if (s.copy) {
        let copyO = 1;
        let copyY = 0;
        if (p < 0.08) {
          const t = Math.max(0, Math.min(1, (p + 0.15) / 0.23));
          copyO = 0.72 + t * 0.28;
          copyY = (1 - t) * 12;
        } else if (p > 0.92) {
          const t = Math.max(0, Math.min(1, (p - 0.92) / 0.23));
          copyO = 1 - t * 0.22;
          copyY = -t * 10;
        }
        s.copy.style.setProperty('--copy-y', `${copyY.toFixed(1)}px`);
        s.copy.style.setProperty('--copy-o', copyO.toFixed(3));
      }

      s.layers.forEach(({ img, speed, scale }) => {
        const safeMarginX = Math.max(0, ((Math.max(vw, vh * 16 / 9) * (scale - 1)) / 2) - 2);
        const safeMarginY = Math.max(0, ((Math.max(vh, vw * 9 / 16) * (scale - 1)) / 2) - 2);

        const panX = isMobile ? centered * s.mobilePan * (speed * 0.9) : 0;
        const ptrX = pointerX * speed * -14;
        const rawTx = panX + ptrX;
        const rawTy = centered * speed * -52 + pointerY * speed * -10;

        const tx = Math.max(-safeMarginX, Math.min(safeMarginX, rawTx));
        const ty = Math.max(-safeMarginY, Math.min(safeMarginY, rawTy));
        img.style.setProperty('--tx', `${tx.toFixed(1)}px`);
        img.style.setProperty('--ty', `${ty.toFixed(1)}px`);
      });

      if (s.wordmark) {
        const wx = pointerX * -12;
        const wy = centered * -32 + pointerY * -8;
        s.wordmark.style.setProperty('--wx', `${wx.toFixed(1)}px`);
        s.wordmark.style.setProperty('--wy', `${wy.toFixed(1)}px`);
      }
    });

    // Subtly cue FIG. 03 progression along scroll when user hasn't manually clicked a stage
    if (scaleFigure && !userPickedScale) {
      const r = scaleFigure.getBoundingClientRect();
      if (r.top < vh * 0.85 && r.bottom > 0) {
        const prog = Math.min(1, Math.max(0, (vh * 0.72 - r.top) / (vh * 0.55)));
        const stage = prog < 0.34 ? '100w' : prog < 0.72 ? '1kw' : '100kw';
        if (scaleFigure.dataset.scaleActive !== stage) setScaleStage(stage, false);
      }
    }

    if (Math.abs(targetX - pointerX) > 0.008 || Math.abs(targetY - pointerY) > 0.008) {
      queueUpdate();
    }
  }

  function queueUpdate() {
    if (!rafId) rafId = requestAnimationFrame(render);
  }

  addEventListener('scroll', queueUpdate, { passive: true });
  addEventListener('resize', queueUpdate, { passive: true });
  reduceMedia.addEventListener('change', () => {
    root.classList.toggle('reduced-motion', isReduced());
    root.classList.toggle('ambient-on', !isReduced());
    queueUpdate();
  });

  render();
})();
