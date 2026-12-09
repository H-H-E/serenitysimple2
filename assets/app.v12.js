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
  const $ = (id) => document.getElementById(id);
  const stage = document.querySelector('.stage');
  const sections = [...document.querySelectorAll('.chapter')];
  const nav = [...document.querySelectorAll('.chapter-nav a')];
  const reduceQuery = new URLSearchParams(location.search).has('reducedMotion');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduceQuery || reduce.matches) root.classList.add('reduced-motion');
  const isReduced = () => reduceQuery || reduce.matches;

  const ids = [
    'sky', 'hero-cue', 'hero-word', 'world', 'terrain', 'water', 'ground', 'site-trees',
    'source', 'source-label', 'loads', 'windows', 'monitor-trace', 'monitor-signal',
    'control-light', 'unit', 'unit-inside', 'unit-shell', 'unit-overview-label',
    'handling-layer', 'conversion-layer', 'output-layer', 'lid', 'stage-connectors',
    'stage-gas-pulse', 'stage-power-pulse', 'anatomy-labels', 'gas-held', 'electrical',
    'branch-one', 'branch-two', 'pump-port', 'control-port', 'pump-pulse', 'control-pulse',
    'thread', 'thread-under', 'signals', 'legend', 'end-orbit', 'end-bridge',
    'chapter-count', 'rail-hint', 'art-caption'
  ];
  const el = Object.fromEntries(ids.map((id) => [id, $(id)]));

  const curves = [
    [64, 600, 193, 566, 301, 618, 413, 583, 525, 548, 640, 601, 753, 574, 866, 547, 922, 580, 1027, 551],
    [291, 498, 313, 508, 331, 509, 350, 503, 369, 497, 384, 488, 402, 479, 420, 470, 438, 464, 458, 461],
    [291, 498, 313, 508, 331, 509, 350, 503, 369, 497, 384, 488, 402, 479, 420, 470, 438, 464, 458, 461],
    [650, 505, 680, 520, 700, 534, 742, 510, 780, 490, 790, 475, 820, 468, 845, 461, 859, 457, 874, 447],
    [650, 505, 680, 520, 700, 534, 742, 510, 780, 490, 790, 475, 820, 468, 845, 461, 859, 457, 874, 447]
  ];

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const ramp = (p, a, b) => smooth((p - a) / (b - a));
  const opacity = (id, v) => { if (el[id]) el[id].style.opacity = clamp(v).toFixed(3); };
  const trans = (id, x, y, s = 1) => {
    if (el[id]) el[id].setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s.toFixed(4)})`);
  };

  const chapterNav = document.querySelector('.chapter-nav');
  const rail = document.querySelector('.footer-rail');
  const storyEl = $('story');
  const siteNav = [...document.querySelectorAll('.global-nav a, .mobile-nav nav a, .header-contact')];
  const trackedZones = [...document.querySelectorAll('main > .experience, main > section')];
  const bands = [...document.querySelectorAll('.parallax-band')];
  const labBand = document.getElementById('lab-band');

  const bandStates = bands.map((bandEl) => {
    const layers = [...bandEl.querySelectorAll('.band-layer')].map((img) => {
      const speed = parseFloat(img.dataset.speed || '0.5');
      const ptr = parseFloat(img.dataset.ptr ?? String(-speed));
      const scale = parseFloat(getComputedStyle(img).getPropertyValue('--scale') || '1.10');
      const anchors = (img.dataset.anchor || '').split(/\s+/).filter(Boolean);
      return {
        img,
        speed,
        ptr,
        scale,
        anchorLeft: anchors.includes('left'),
        anchorRight: anchors.includes('right'),
        anchorTop: anchors.includes('top'),
        anchorBottom: anchors.includes('bottom'),
        dof: img.dataset.dof === '1',
      };
    });
    return {
      el: bandEl,
      layers,
      wordmark: bandEl.querySelector('.cover-wordmark'),
      copy: bandEl.querySelector('.band-copy'),
      mobilePan: parseFloat(bandEl.dataset.mobilePan || '0'),
      near: false,
    };
  });

  const sectionStates = [...document.querySelectorAll('.company-section')].map((secEl) => {
    const layers = [...secEl.querySelectorAll('.sp-layer')].map((layer) => ({
      el: layer,
      speed: parseFloat(layer.dataset.spSpeed || '0.2'),
      ptr: parseFloat(layer.dataset.spPtr || '0.25'),
    }));
    return { el: secEl, layers, near: false };
  }).filter((s) => s.layers.length > 0);

  // Reveal company section headings & cards cleanly as reader scrolls down (skip #anatomy-figure so anchor scroll-margin-top never shifts)
  document.querySelectorAll('.company-section .section-top, .company-section h2, .impact-spread, .development-grid').forEach((node) => {
    if (!node.closest('.experience')) node.classList.add('story-reveal');
  });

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
  impactBtns.forEach((btn) => btn.addEventListener('click', () => setImpactMode(btn.dataset.impactBtn)));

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

  function setScaleStage(stageKey, manual = false) {
    if (!scaleFigure || !SCALE_LABELS[stageKey]) return;
    if (manual) userPickedScale = true;
    scaleFigure.dataset.scaleActive = stageKey;
    scaleBtns.forEach((btn) => {
      const active = btn.dataset.scaleBtn === stageKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    scaleUnits.forEach((u) => u.classList.toggle('is-active', u.dataset.scaleStage === stageKey));
    if (fig3Readout) fig3Readout.textContent = SCALE_LABELS[stageKey];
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

  // --- Engine 1: Original 5-Chapter 2D SVG Anatomy Story (.experience#story) ---
  let storyEnd = 0;
  let maxScroll = 1;
  let chromeState = true;
  let mobileHideState = false;
  let offsets = [];
  let frame = 0;
  let last = -1;
  let pSmooth = NaN;
  let lastFrameTime = 0;
  let flowClock = 0;
  let active = -1;
  let inView = true;

  const pulses = [0, 1, 2].map((i) => [$('pulse' + i), $('epulse' + i)]);

  function makeRoute(points) {
    const lengths = points.slice(1).map((v, i) => Math.hypot(v[0] - points[i][0], v[1] - points[i][1]));
    return { points, lengths, total: lengths.reduce((a, b) => a + b, 0) };
  }

  const outputRoute = makeRoute([[693, 524], [743, 549], [788, 527], [819, 542]]);
  const controlRoute = makeRoute([[743, 549], [743, 568], [707, 586]]);
  const gasTransferRoute = makeRoute([[495, 480], [510, 470], [525, 458]]);
  const powerTransferRoute = makeRoute([[600, 478], [615, 485], [638, 500]]);

  function along(route, t) {
    let distance = clamp(t) * route.total;
    for (let i = 0; i < route.lengths.length; i++) {
      const len = route.lengths[i];
      if (distance <= len || i === route.lengths.length - 1) {
        const q = len ? clamp(distance / len) : 0;
        return route.points[i].map((n, j) => mix(n, route.points[i + 1][j], q));
      }
      distance -= len;
    }
    return route.points[route.points.length - 1];
  }

  function point(a, t) {
    t = clamp(t, 0, 0.99999) * 3;
    const seg = Math.floor(t);
    const u = t - seg;
    const q = 1 - u;
    const k = seg * 6;
    const start = seg ? k : 0;
    return [0, 1].map((j) =>
      q * q * q * a[start + j] +
      3 * q * q * u * a[k + 2 + j] +
      3 * q * u * u * a[k + 4 + j] +
      u * u * u * a[k + 6 + j]
    );
  }

  function measure() {
    const y = scrollY;
    offsets = sections.map((s) => s.getBoundingClientRect().top + y);
    storyEnd = storyEl ? storyEl.getBoundingClientRect().bottom + y : 0;
    maxScroll = Math.max(1, root.scrollHeight - innerHeight);
    last = -1;
    scheduleStory();
    queueBandUpdate();
  }

  function scheduleStory() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(renderStory);
  }

  function renderStory(now) {
    frame = 0;
    if (!storyEl || !offsets.length) return;
    const stamp = typeof now === 'number' ? now : performance.now();
    const dt = lastFrameTime ? Math.min((stamp - lastFrameTime) / 1000, 1 / 30) : 1 / 60;
    lastFrameTime = stamp;

    const y = window.scrollY;
    const pastStory = y + headerHeight + 2 >= storyEnd;
    const chromeVisible = y <= storyEnd - innerHeight + 40;
    const mobileStoryHide = y >= storyEnd - innerHeight * 0.56;

    if (chromeVisible !== chromeState) {
      chromeState = chromeVisible;
      if (chapterNav) chapterNav.hidden = !chromeVisible;
      if (rail) rail.hidden = !chromeVisible;
      body.classList.toggle('story-exit', !chromeVisible);
    }
    if (mobileStoryHide !== mobileHideState) {
      mobileHideState = mobileStoryHide;
      body.classList.toggle('mobile-story-hide', mobileStoryHide);
    }

    let idx = 0;
    while (idx < 4 && y >= offsets[idx + 1]) idx++;
    const raw = clamp(
      idx + (y - offsets[idx]) / Math.max(1, (offsets[idx + 1] ?? offsets[idx] + innerHeight) - offsets[idx]),
      0,
      4
    );
    const reduced = isReduced();
    if (reduced) {
      pSmooth = Math.round(raw);
    } else if (Number.isNaN(pSmooth)) {
      pSmooth = raw;
    } else {
      const alpha = 1 - Math.exp(-dt / 0.12);
      pSmooth += (raw - pSmooth) * alpha;
      if (Math.abs(raw - pSmooth) < 0.0004) pSmooth = raw;
    }
    const p = pSmooth;
    const flowActive = !reduced && inView && !document.hidden && !pastStory && p > 0.35;
    if (flowActive) flowClock = (flowClock + dt * 0.22) % 1;

    root.style.setProperty('--progress', (raw / 4).toFixed(4));
    const settling = !reduced && Math.abs(raw - pSmooth) >= 0.0004;
    if (p === last && !flowActive) {
      lastFrameTime = 0;
      return;
    }
    last = p;

    const n = Math.min(4, Math.floor(raw + 0.5));
    if (n !== active) {
      active = n;
      sections.forEach((section, i) => section.classList.toggle('is-active', i === n));
      nav.forEach((a, i) => (i === n ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
      if (el['chapter-count']) el['chapter-count'].textContent = '0' + (n + 1);
      if (el['rail-hint']) el['rail-hint'].textContent = n === 4 ? 'Continue for technical & site overview' : 'Scroll to learn more';
    }

    const born = ramp(p, 0.35, 0.90);
    const open = ramp(p, 1.18, 1.94) * (1 - ramp(p, 2.12, 2.78));
    const shell = (1 - ramp(p, 1.35, 1.55)) + ramp(p, 2.46, 2.66);
    const inside = ramp(p, 1.42, 1.62) * (1 - ramp(p, 2.39, 2.59));
    const labels = ramp(p, 1.82, 1.96) * (1 - ramp(p, 2.10, 2.25));
    const power = ramp(p, 2.4, 3);
    const end = ramp(p, 3.2, 4);
    const quiet = 1 - ramp(p, 0.06, 0.43);
    const pump = ramp(power, 0.38, 0.78);
    const control = ramp(power, 0.55, 0.92);

    opacity('sky', quiet);
    opacity('hero-cue', reduced ? 0 : quiet);
    opacity('hero-word', quiet);
    opacity('terrain', mix(0.9, 0.22, born) + 0.23 * end);
    opacity('water', mix(0.85, 0.08, born) + 0.2 * end);
    opacity('ground', born * (1 - 0.55 * open));
    opacity('site-trees', born * (1 - 0.9 * open));
    opacity('source', born * (1 - 0.8 * open));
    opacity('source-label', born * (1 - open) * (1 - power));
    opacity('loads', born * (0.28 + 0.72 * power) * (1 - 0.83 * open));
    opacity('unit', born);
    opacity('unit-shell', shell);
    opacity('unit-inside', inside);
    opacity('stage-connectors', ramp(p, 1.7, 1.95) * (1 - ramp(p, 2.10, 2.35)));
    opacity('handling-layer', ramp(p, 1.25, 1.52));
    opacity('conversion-layer', ramp(p, 1.42, 1.72));
    opacity('output-layer', ramp(p, 1.58, 1.88));
    opacity('unit-overview-label', born * shell);
    opacity('anatomy-labels', labels);
    opacity('windows', ramp(power, 0.78, 0.86) * 0.8);
    opacity('monitor-trace', ramp(power, 0.82, 0.91));
    opacity('monitor-signal', ramp(power, 0.91, 1));
    opacity('control-light', mix(0.15, 1, ramp(control, 0.94, 1)));
    opacity('pump-port', ramp(pump, 0.94, 1));
    opacity('control-port', ramp(control, 0.94, 1));
    opacity('pump-pulse', ramp(pump, 0, 0.06) * (1 - ramp(pump, 0.94, 1)));
    opacity('control-pulse', ramp(control, 0, 0.06) * (1 - ramp(control, 0.94, 1)));
    opacity('electrical', power);
    opacity('gas-held', ramp(p, 1.65, 1.95));
    opacity('legend', born * (1 - 0.8 * open));
    opacity('end-orbit', end * 0.55);
    opacity('end-bridge', end);

    const transfer = ramp(p, 1.62, 2.15);
    const gp = along(gasTransferRoute, transfer);
    const sp = along(powerTransferRoute, ramp(transfer, 0.55, 1));
    trans('stage-gas-pulse', gp[0], gp[1]);
    trans('stage-power-pulse', sp[0] - 3, sp[1] - 3);
    opacity('stage-gas-pulse', 1 - ramp(transfer, 0.45, 0.6));
    opacity('stage-power-pulse', ramp(transfer, 0.55, 0.72));
    trans('handling-layer', 0, 0);
    trans('conversion-layer', 0, 0);
    trans('lid', 0, -66 * open);
    trans('unit-shell', 0, -24 * open);
    if (el.world) {
      el.world.setAttribute(
        'transform',
        `translate(${(-21 * open - 12 * end).toFixed(2)} ${(15 * born - 12 * open + 17 * end).toFixed(2)}) translate(550 470) scale(${(1 + 0.1 * open - 0.04 * end).toFixed(4)}) translate(-550 -470)`
      );
    }

    if (el['branch-one']) el['branch-one'].style.strokeDashoffset = (1 - pump).toFixed(3);
    if (el['branch-two']) el['branch-two'].style.strokeDashoffset = (1 - control).toFixed(3);
    const pp = along(outputRoute, pump);
    const cp = along(controlRoute, control);
    trans('pump-pulse', pp[0] - 2.5, pp[1] - 2.5);
    trans('control-pulse', cp[0] - 2.5, cp[1] - 2.5);

    const c = Math.min(3, Math.floor(p));
    const f = smooth(p - c);
    const coords = curves[c].map((v, i) => mix(v, curves[c + 1][i], f));
    let d = `M${coords[0].toFixed(2)} ${coords[1].toFixed(2)}`;
    for (let i = 2; i < coords.length; i += 6) {
      d += 'C' + coords.slice(i, i + 6).map((v) => v.toFixed(2)).join(' ');
    }
    if (el.thread) {
      el.thread.setAttribute('d', d);
      el.thread.style.stroke = `color-mix(in srgb, var(--power) ${(power * 100).toFixed(1)}%, color-mix(in srgb, var(--gas) ${(born * 100).toFixed(1)}%, var(--line)))`;
      el.thread.style.strokeWidth = String(mix(1.2, 2, born));
    }
    if (el['thread-under']) el['thread-under'].setAttribute('d', d);
    opacity('thread', (0.65 + 0.35 * born) * (1 - ramp(p, 1.65, 1.95)));
    opacity('thread-under', 0.7 * (1 - ramp(p, 1.65, 1.95)));
    opacity('signals', born);

    pulses.forEach(([gas, electric], i) => {
      if (!gas || !electric) return;
      const q = reduced ? (i + 1) / 4 : (p * 0.45 + flowClock + i * 0.28) % 1;
      const pos = point(p >= 1 ? curves[1] : coords, q);
      gas.setAttribute('cx', pos[0].toFixed(2));
      gas.setAttribute('cy', pos[1].toFixed(2));
      gas.style.opacity = String((1 - power) * (reduced ? 1 : smooth(q / 0.12) * smooth((1 - q) / 0.12)));
      const ePhase = reduced ? clamp(pump - (i + 1) * 0.14) : (flowClock * 1.35 + i * 0.31) % 1;
      const qout = clamp(pump * ePhase);
      const ep = along(outputRoute, qout);
      electric.setAttribute('transform', `translate(${(ep[0] - 3).toFixed(2)} ${(ep[1] - 3).toFixed(2)})`);
      electric.style.opacity = String(
        power *
        ramp(pump, (i + 1) * 0.12, (i + 1) * 0.12 + 0.08) *
        (reduced ? 1 : smooth(ePhase / 0.12) * smooth((1 - ePhase) / 0.12))
      );
    });

    body.classList.toggle('ambient-on', p < 0.7 && !reduced && inView && !pastStory);
    if (!document.hidden && ((inView && flowActive) || settling)) {
      scheduleStory();
    } else {
      lastFrameTime = 0;
    }
  }

  // --- Engine 2: Distributed Editorial Parallax Bands + Unified Header Chrome ---
  let pointerX = 0;
  let pointerY = 0;
  let targetX = 0;
  let targetY = 0;
  let bandRafId = 0;

  function updateChromeState() {
    const y = scrollY;
    const probeY = y + Math.max(70, headerHeight + 28);
    let activeZone = storyEl || trackedZones[0];

    for (let i = 0; i < trackedZones.length; i += 1) {
      const top = trackedZones[i].getBoundingClientRect().top + y;
      if (top <= probeY) {
        activeZone = trackedZones[i];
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
  }

  function renderBands() {
    bandRafId = 0;
    updateChromeState();

    const reduced = isReduced();
    if (reduced) {
      if (labBand) labBand.style.setProperty('--explode', '0.78');
      bandStates.forEach((s) => {
        s.layers.forEach(({ img }) => {
          img.style.setProperty('--tx', '0px');
          img.style.setProperty('--ty', '0px');
          img.style.setProperty('--zs', '1');
          if (img.style.filter && img.style.filter !== 'none') img.style.filter = 'none';
        });
        if (s.wordmark) {
          s.wordmark.style.setProperty('--wx', '0px');
          s.wordmark.style.setProperty('--wy', '0px');
        }
        if (s.copy) {
          s.copy.style.setProperty('--copy-y', '0px');
        }
      });
      sectionStates.forEach((s) => {
        s.layers.forEach(({ el: spEl }) => {
          spEl.style.setProperty('--spx', '0px');
          spEl.style.setProperty('--spy', '0px');
        });
      });
      return;
    }

    pointerX += (targetX - pointerX) * 0.14;
    pointerY += (targetY - pointerY) * 0.14;

    const vw = innerWidth;
    const vh = innerHeight;
    const isMobile = vw <= 760;

    bandStates.forEach((s) => {
      if (!s.near) {
        s.layers.forEach((l) => {
          if (l.dof && l.img.style.filter && l.img.style.filter !== 'none') l.img.style.filter = 'none';
        });
        return;
      }
      const rect = s.el.getBoundingClientRect();
      const raw = (vh - rect.top) / Math.max(1, vh + rect.height);
      const bp = Math.min(1.05, Math.max(-0.05, raw));
      const centered = bp - 0.5;

      if (s.el === labBand) {
        const exp = Math.min(1, Math.max(0, Math.sin(Math.min(1, Math.max(0, bp)) * Math.PI) * 1.15));
        labBand.style.setProperty('--explode', exp.toFixed(3));
      }

      if (s.copy) {
        const enterT = Math.max(0, Math.min(1, (bp - 0.05) / 0.22));
        const copyY = (1 - enterT) * 10;
        s.copy.style.setProperty('--copy-y', `${copyY.toFixed(1)}px`);
      }

      const bh = rect.height;
      s.layers.forEach(({ img, speed, ptr, scale, anchorLeft, anchorRight, anchorTop, anchorBottom, dof }) => {
        const safeMarginX = Math.max(0, ((Math.max(vw, bh * 16 / 9) * scale - vw) / 2) - 2);
        const safeMarginY = Math.max(0, ((Math.max(bh, vw * 9 / 16) * scale - bh) / 2) - 2);

        const panX = isMobile ? centered * s.mobilePan * (speed * 0.9) : 0;
        const ptrX = isMobile ? 0 : pointerX * ptr * 18;
        const rawTx = panX + ptrX;
        const rawTy = centered * speed * -68 + (isMobile ? 0 : pointerY * ptr * 12);

        const minX = anchorLeft ? -safeMarginX * 1.6 : -safeMarginX;
        const maxX = anchorRight ? safeMarginX * 1.6 : safeMarginX;
        const minY = anchorTop ? -safeMarginY * 1.6 : -safeMarginY;
        const maxY = anchorBottom ? safeMarginY * 1.6 : safeMarginY;

        const tx = Math.max(minX, Math.min(maxX, rawTx));
        const ty = Math.max(minY, Math.min(maxY, rawTy));
        img.style.setProperty('--tx', `${tx.toFixed(1)}px`);
        img.style.setProperty('--ty', `${ty.toFixed(1)}px`);

        if (dof) {
          const zs = 1 + Math.abs(centered) * 0.032;
          const blurPx = Math.min(2.2, Math.abs(centered) * 3.4);
          img.style.setProperty('--zs', zs.toFixed(4));
          img.style.filter = blurPx < 0.15 ? 'none' : `blur(${blurPx.toFixed(2)}px)`;
        }
      });

      if (s.wordmark) {
        const wx = isMobile ? 0 : pointerX * -6;
        const wy = centered * -22 + (isMobile ? 0 : pointerY * -4);
        s.wordmark.style.setProperty('--wx', `${wx.toFixed(1)}px`);
        s.wordmark.style.setProperty('--wy', `${wy.toFixed(1)}px`);
      }
    });

    sectionStates.forEach((s) => {
      if (!s.near) return;
      const rect = s.el.getBoundingClientRect();
      const raw = (vh - rect.top) / Math.max(1, vh + rect.height);
      const spCentered = Math.min(1.05, Math.max(-0.05, raw)) - 0.5;
      s.layers.forEach(({ el: spEl, speed, ptr }) => {
        const spx = isMobile ? 0 : pointerX * ptr * 16;
        const spy = spCentered * speed * -54 + (isMobile ? 0 : pointerY * ptr * 10);
        spEl.style.setProperty('--spx', `${spx.toFixed(1)}px`);
        spEl.style.setProperty('--spy', `${spy.toFixed(1)}px`);
      });
    });

    if (scaleFigure && !userPickedScale) {
      const r = scaleFigure.getBoundingClientRect();
      if (r.top < vh * 0.85 && r.bottom > 0) {
        const prog = Math.min(1, Math.max(0, (vh * 0.72 - r.top) / (vh * 0.55)));
        const stageKey = prog < 0.34 ? '100w' : prog < 0.72 ? '1kw' : '100kw';
        if (scaleFigure.dataset.scaleActive !== stageKey) setScaleStage(stageKey, false);
      }
    }

    if (Math.abs(targetX - pointerX) > 0.008 || Math.abs(targetY - pointerY) > 0.008) {
      queueBandUpdate();
    }
  }

  function queueBandUpdate() {
    if (!bandRafId) bandRafId = requestAnimationFrame(renderBands);
  }

  if ('IntersectionObserver' in window) {
    const nearObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const state = bandStates.find((s) => s.el === entry.target) || sectionStates.find((s) => s.el === entry.target);
          if (!state) return;
          state.near = entry.isIntersecting;
          state.el.classList.toggle('is-near', entry.isIntersecting);
          if (entry.isIntersecting) queueBandUpdate();
        });
      },
      { threshold: 0, rootMargin: '85% 0px' }
    );
    bandStates.forEach((s) => nearObserver.observe(s.el));
    sectionStates.forEach((s) => nearObserver.observe(s.el));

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
    document.querySelectorAll('.story-reveal').forEach((node) => revealObserver.observe(node));

    if (stage) {
      new IntersectionObserver((e) => {
        inView = e[e.length - 1].isIntersecting;
        body.classList.toggle('paused', !inView || document.hidden);
        if (!inView) {
          cancelAnimationFrame(frame);
          frame = 0;
          lastFrameTime = 0;
        } else {
          last = -1;
          lastFrameTime = 0;
          scheduleStory();
        }
      }, { threshold: 0, rootMargin: '120px 0px' }).observe(stage);
    }
  } else {
    bandStates.forEach((s) => { s.near = true; s.el.classList.add('is-near'); });
    sectionStates.forEach((s) => { s.near = true; s.el.classList.add('is-near'); });
    document.querySelectorAll('.story-reveal').forEach((node) => node.classList.add('is-revealed'));
  }

  if (matchMedia('(pointer: fine)').matches) {
    addEventListener(
      'pointermove',
      (e) => {
        if (isReduced()) return;
        targetX = (e.clientX / Math.max(1, innerWidth) - 0.5) * 2;
        targetY = (e.clientY / Math.max(1, innerHeight) - 0.5) * 2;
        queueBandUpdate();
      },
      { passive: true }
    );
  }

  root.classList.add('motion-ready');
  measure();
  renderStory();
  renderBands();

  const bandImgs = document.querySelectorAll('.parallax-band img.band-layer');
  if (bandImgs.length) {
    const scheduleIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 250));
    scheduleIdle(() => {
      bandImgs.forEach((img) => {
        if (typeof img.decode === 'function') img.decode().catch(() => {});
      });
    });
  }

  document.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', measure));
  if ('ResizeObserver' in window) {
    let resizeRaf = 0;
    const mainEl = document.querySelector('main');
    if (mainEl) {
      new ResizeObserver(() => {
        if (!resizeRaf) resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; measure(); });
      }).observe(mainEl);
    }
  }

  const onScroll = () => {
    scheduleStory();
    queueBandUpdate();
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', measure, { passive: true });
  addEventListener('pageshow', measure);
  reduce.addEventListener('change', () => {
    root.classList.toggle('reduced-motion', isReduced());
    last = -1;
    scheduleStory();
    queueBandUpdate();
  });
  document.addEventListener('visibilitychange', () => {
    body.classList.toggle('paused', document.hidden);
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrameTime = 0;
    } else {
      last = -1;
      lastFrameTime = 0;
      scheduleStory();
      queueBandUpdate();
    }
  });
})();
