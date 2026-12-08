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

  const params = new URLSearchParams(location.search);
  if (params.has('static')) return;

  const root = document.documentElement;
  const body = document.body;
  const loader = document.getElementById('stage-loader');
  const stageEl = document.getElementById('parallax-stage');
  const storyEl = document.getElementById('story');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = matchMedia('(pointer: coarse)');

  const isScreenshot = params.get('screenshot') === '1';
  const forceReduced = params.get('reducedMotion') === '1';
  const rawPParam = params.has('p') ? parseFloat(params.get('p')) : NaN;
  const pOverride = Number.isFinite(rawPParam) ? Math.min(1, Math.max(0, rawPParam)) : null;

  const isReduced = () => forceReduced || reduce.matches;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const ramp = (v, a, b) => smooth((v - a) / (b - a));

  if (isScreenshot && loader) {
    loader.style.display = 'none';
  }

  const scenes = [1, 2, 3, 4, 5].map((n) => {
    const el = document.getElementById(`scene-s${n}`);
    return {
      n,
      el,
      bg: el ? el.querySelector('.z-scene') : null,
      mid: el ? el.querySelector('.z-mid') : null,
      near: el ? el.querySelector('.z-near') : null,
      title: el ? el.querySelector('.cover-title-plane') : null,
    };
  });

  const beats = [1, 2, 3, 4, 5].map((n) => document.querySelector(`.story-beat[data-beat="${n}"]`));
  const wipes = {
    w1: document.getElementById('wipe-1'),
    w2l: document.getElementById('wipe-2-left'),
    w2r: document.getElementById('wipe-2-right'),
    w3: document.getElementById('wipe-3'),
    w4: document.getElementById('wipe-4'),
  };

  const regions = [...document.querySelectorAll('.company-section')];
  const siteNav = [...document.querySelectorAll('.global-nav a, .mobile-nav nav a, .header-contact')];

  let regionOffsets = [];
  let storyStart = 0;
  let storySpan = 1;
  let storyEnd = 1;
  let maxScroll = 1;
  let activeRegion = -2;
  let readingState = false;
  let chromeState = null;

  let pSmooth = pOverride !== null ? pOverride : 0;
  let pxTarget = 0;
  let pyTarget = 0;
  let pxSmooth = 0;
  let pySmooth = 0;
  let raf = 0;
  let lastStamp = 0;
  let lastRenderedKey = '';

  function setPlaneTransform(node, xPct, yPct, scaleVal) {
    if (!node) return;
    node.style.transform = `translate3d(${xPct.toFixed(3)}%, ${yPct.toFixed(3)}%, 0) scale(${scaleVal.toFixed(4)})`;
  }

  function setLayerVisible(node, visible) {
    if (!node) return;
    const target = visible ? 'visible' : 'hidden';
    if (node.style.visibility !== target) node.style.visibility = target;
    node.style.willChange = visible ? 'transform' : 'auto';
  }

  function renderParallax(p, px, py) {
    const mobile = innerWidth <= 760;
    const reduced = isReduced();
    const ptrX = reduced || isScreenshot || coarsePointer.matches ? 0 : px;
    const ptrY = reduced || isScreenshot || coarsePointer.matches ? 0 : py;

    // Mobile horizontal framing pan per scene so focal subjects center cleanly on 390px viewports
    const mobilePan = [0, 14, -10, -14, 0];

    // Transition boundaries (strictly locked with zero pre-activation padding)
    const w1Active = p >= 0.16 && p < 0.22;
    const w2Active = p >= 0.38 && p < 0.44;
    const w3Active = p >= 0.60 && p < 0.66;
    const w4Active = p >= 0.82 && p < 0.88;

    const t1 = w1Active ? clamp((p - 0.16) / 0.06) : p >= 0.22 ? 1 : 0;
    const t2 = w2Active ? clamp((p - 0.38) / 0.06) : p >= 0.44 ? 1 : 0;
    const t3 = w3Active ? clamp((p - 0.60) / 0.06) : p >= 0.66 ? 1 : 0;
    const t4 = w4Active ? clamp((p - 0.82) / 0.06) : p >= 0.88 ? 1 : 0;

    // Active scene windows
    const s1On = p < 0.22;
    const s2On = p >= 0.16 && p < 0.41;
    const s3On = p >= 0.41 && p < 0.66;
    const s4On = p >= 0.60 && p < 0.88;
    const s5On = p >= 0.82;
    const activeFlags = [s1On, s2On, s3On, s4On, s5On];

    // Rest window normalized progress per scene
    const localProgress = [
      clamp(p / 0.16),
      clamp((p - 0.22) / 0.16),
      clamp((p - 0.44) / 0.16),
      clamp((p - 0.66) / 0.16),
      clamp((p - 0.88) / 0.12),
    ];

    // Apply transforms & culling per scene (<= 6 active 4K textures at any p)
    scenes.forEach((sc, idx) => {
      const on = activeFlags[idx];
      if (!sc.el) return;
      if (!on) {
        sc.el.style.visibility = 'hidden';
        sc.el.style.clipPath = 'none';
        setLayerVisible(sc.bg, false);
        setLayerVisible(sc.mid, false);
        setLayerVisible(sc.near, false);
        return;
      }

      sc.el.style.visibility = 'visible';
      const u = reduced ? 0.2 : localProgress[idx];
      const basePanX = mobile ? mobilePan[idx] : 0;
      sc.el.style.transform = basePanX ? `translate3d(${basePanX}%, 0, 0)` : 'none';

      // Determine outgoing/incoming near & mid culling during active wipes to keep <= 6 4K textures
      let showMid = true;
      let showNear = true;
      if (idx === 0 && w1Active) {
        if (t1 > 0.01) showNear = false;
        if (t1 > 0.48) showMid = false;
      } else if (idx === 1 && w1Active) {
        if (t1 < 0.52) showNear = false;
      } else if (idx === 1 && w2Active) {
        if (t2 > 0.05) showNear = false;
      } else if (idx === 2 && w2Active) {
        if (t2 < 0.58) showNear = false;
      } else if (idx === 2 && w3Active) {
        if (t3 > 0.01) showNear = false;
        if (t3 > 0.48) showMid = false;
      } else if (idx === 3 && w3Active) {
        if (t3 < 0.52) showNear = false;
      } else if (idx === 3 && w4Active) {
        if (t4 > 0.01) showNear = false;
        if (t4 > 0.48) showMid = false;
      } else if (idx === 4 && w4Active) {
        if (t4 < 0.52) showNear = false;
      }

      // Background plate: subtle forward zoom + gentle counter-pan
      setLayerVisible(sc.bg, true);
      const bgScale = reduced ? 1.02 : mix(1.01, 1.065, u);
      const bgTx = reduced ? 0 : mix(0.4, -0.5, u) + ptrX * 0.45;
      const bgTy = reduced ? 0 : mix(0.2, -0.35, u) + ptrY * 0.35;
      setPlaneTransform(sc.bg, bgTx, bgTy, bgScale);

      // Midground & Near-lens planes with strict asymmetric edge clamping
      setLayerVisible(sc.mid, showMid);
      setLayerVisible(sc.near, showNear);

      if (idx === 0) {
        // s1-mid: anchored right + bottom (tx >= 0, ty >= 0)
        if (showMid) {
          const midTx = Math.max(0, (reduced ? 0 : mix(0.2, 2.6, u)) - ptrX * 0.85);
          const midTy = Math.max(0, (reduced ? 0 : mix(0.1, 2.2, u)) - ptrY * 0.65);
          setPlaneTransform(sc.mid, midTx, midTy, reduced ? 1.02 : mix(1.02, 1.10, u));
        }
        // s1-near: anchored left + bottom (tx <= 0, ty >= 0)
        if (showNear) {
          const nearTx = Math.min(0, (reduced ? 0 : mix(-0.3, -4.8, u)) - ptrX * 1.45);
          const nearTy = Math.max(0, (reduced ? 0 : mix(0.2, 3.2, u)) - ptrY * 1.05);
          setPlaneTransform(sc.near, nearTx, nearTy, reduced ? 1.02 : mix(1.03, 1.16, u));
        }
        // Z-sandwiched monumental cover title (behind s1-mid and s1-near, in front of s1-scene)
        if (sc.title) {
          const titleAlpha = reduced ? (p < 0.04 ? 1 : 0) : (1 - ramp(p, 0.012, 0.052));
          if (titleAlpha <= 0.005) {
            sc.title.style.visibility = 'hidden';
            sc.title.style.opacity = '0';
          } else {
            sc.title.style.visibility = 'visible';
            sc.title.style.opacity = titleAlpha.toFixed(3);
            const tDriftY = reduced ? 0 : -5.5 * ramp(p, 0.012, 0.052);
            const tScale = reduced ? 1 : mix(1, 1.05, ramp(p, 0.012, 0.052));
            sc.title.style.transform = `translate3d(${(-ptrX * 0.55).toFixed(3)}%, ${(tDriftY - ptrY * 0.4).toFixed(3)}%, 0) scale(${tScale.toFixed(4)})`;
          }
        }
      } else if (idx === 1) {
        // s2-mid: anchored right + bottom (tx >= 0, ty >= 0)
        if (showMid) {
          const midTx = Math.max(0, (reduced ? 0 : mix(0.2, 2.8, u)) - ptrX * 0.85);
          const midTy = Math.max(0, (reduced ? 0 : mix(0.1, 2.1, u)) - ptrY * 0.65);
          setPlaneTransform(sc.mid, midTx, midTy, reduced ? 1.02 : mix(1.02, 1.11, u));
        }
        // s2-near: anchored left + bottom (tx <= 0, ty >= 0)
        if (showNear) {
          const nearTx = Math.min(0, (reduced ? 0 : mix(-0.4, -4.5, u)) - ptrX * 1.45);
          const nearTy = Math.max(0, (reduced ? 0 : mix(0.2, 2.8, u)) - ptrY * 1.0);
          setPlaneTransform(sc.near, nearTx, nearTy, reduced ? 1.02 : mix(1.03, 1.15, u));
        }
      } else if (idx === 2) {
        // s3-mid: anchored left + bottom (tx <= 0, ty >= 0)
        if (showMid) {
          const midTx = Math.min(0, (reduced ? 0 : mix(-0.2, -2.5, u)) - ptrX * 0.85);
          const midTy = Math.max(0, (reduced ? 0 : mix(0.1, 2.0, u)) - ptrY * 0.6);
          setPlaneTransform(sc.mid, midTx, midTy, reduced ? 1.02 : mix(1.02, 1.09, u));
        }
        // s3-near: anchored right + top + bottom (tx >= 0, ty = 0)
        if (showNear) {
          const nearTx = Math.max(0, (reduced ? 0 : mix(0.3, 4.2, u)) - ptrX * 1.35);
          setPlaneTransform(sc.near, nearTx, 0, reduced ? 1.02 : mix(1.02, 1.12, u));
        }
      } else if (idx === 3) {
        // s4-mid: anchored left + bottom (tx <= 0, ty >= 0)
        if (showMid) {
          const midTx = Math.min(0, (reduced ? 0 : mix(-0.2, -2.8, u)) - ptrX * 0.85);
          const midTy = Math.max(0, (reduced ? 0 : mix(0.1, 2.2, u)) - ptrY * 0.65);
          setPlaneTransform(sc.mid, midTx, midTy, reduced ? 1.02 : mix(1.02, 1.10, u));
        }
        // s4-near: anchored right + top (tx >= 0, ty <= 0)
        if (showNear) {
          const nearTx = Math.max(0, (reduced ? 0 : mix(0.3, 4.6, u)) - ptrX * 1.4);
          const nearTy = Math.min(0, (reduced ? 0 : mix(-0.2, -2.8, u)) - ptrY * 1.0);
          setPlaneTransform(sc.near, nearTx, nearTy, reduced ? 1.02 : mix(1.03, 1.15, u));
        }
      } else if (idx === 4) {
        // s5-mid: anchored right + bottom (tx >= 0, ty >= 0)
        if (showMid) {
          const midTx = Math.max(0, (reduced ? 0 : mix(0.2, 2.6, u)) - ptrX * 0.85);
          const midTy = Math.max(0, (reduced ? 0 : mix(0.1, 2.0, u)) - ptrY * 0.6);
          setPlaneTransform(sc.mid, midTx, midTy, reduced ? 1.02 : mix(1.02, 1.09, u));
        }
        // s5-near: anchored left + bottom (tx <= 0, ty >= 0)
        if (showNear) {
          const nearTx = Math.min(0, (reduced ? 0 : mix(-0.3, -4.4, u)) - ptrX * 1.45);
          const nearTy = Math.max(0, (reduced ? 0 : mix(0.2, 2.8, u)) - ptrY * 1.0);
          setPlaneTransform(sc.near, nearTx, nearTy, reduced ? 1.02 : mix(1.03, 1.15, u));
        }
      }
    });

    // Clip incoming scenes strictly behind physical wipes (zero pre-activation padding)
    if (scenes[1].el) {
      if (w1Active) {
        const tx1 = mix(68, -68, t1);
        const revealLeft = clamp(50 + tx1, 0, 100);
        scenes[1].el.style.clipPath = `inset(0 0 0 ${revealLeft.toFixed(2)}%)`;
        setLayerVisible(wipes.w1, true);
        setPlaneTransform(wipes.w1, tx1, 0, 1.02);
      } else {
        scenes[1].el.style.clipPath = 'none';
        setLayerVisible(wipes.w1, false);
      }
    }

    if (w2Active) {
      let leftTx = -54;
      let rightTx = 54;
      if (t2 <= 0.45) {
        const k = smooth(t2 / 0.45);
        leftTx = mix(-54, 0.4, k);
        rightTx = mix(54, -0.4, k);
      } else if (t2 < 0.55) {
        leftTx = 0.4;
        rightTx = -0.4;
      } else {
        const k = smooth((t2 - 0.55) / 0.45);
        leftTx = mix(0.4, -54, k);
        rightTx = mix(-0.4, 54, k);
      }
      setLayerVisible(wipes.w2l, true);
      setLayerVisible(wipes.w2r, true);
      setPlaneTransform(wipes.w2l, leftTx, 0, 1.02);
      setPlaneTransform(wipes.w2r, rightTx, 0, 1.02);
    } else {
      setLayerVisible(wipes.w2l, false);
      setLayerVisible(wipes.w2r, false);
    }

    if (scenes[3].el) {
      if (w3Active) {
        const ty3 = mix(68, -68, t3);
        const revealTop = clamp(50 + ty3, 0, 100);
        scenes[3].el.style.clipPath = `inset(${revealTop.toFixed(2)}% 0 0 0)`;
        setLayerVisible(wipes.w3, true);
        setPlaneTransform(wipes.w3, 0, ty3, 1.02);
      } else {
        scenes[3].el.style.clipPath = 'none';
        setLayerVisible(wipes.w3, false);
      }
    }

    if (scenes[4].el) {
      if (w4Active) {
        const tx4 = mix(68, -68, t4);
        const revealLeft = clamp(50 + tx4, 0, 100);
        scenes[4].el.style.clipPath = `inset(0 0 0 ${revealLeft.toFixed(2)}%)`;
        setLayerVisible(wipes.w4, true);
        setPlaneTransform(wipes.w4, tx4, 0, 1.02);
      } else {
        scenes[4].el.style.clipPath = 'none';
        setLayerVisible(wipes.w4, false);
      }
    }

    // Story copy beats opacity & gentle drift
    const beatWindows = [
      [0.050, 0.068, 0.142, 0.160],
      [0.222, 0.242, 0.358, 0.378],
      [0.442, 0.462, 0.578, 0.598],
      [0.662, 0.682, 0.798, 0.818],
      [0.882, 0.902, 1.050, 1.100],
    ];
    beats.forEach((beat, i) => {
      if (!beat) return;
      const [a0, a1, b0, b1] = beatWindows[i];
      let alpha = 0;
      if (reduced) {
        alpha = p >= a0 && p <= b1 ? 1 : 0;
      } else {
        alpha = ramp(p, a0, a1) * (1 - ramp(p, b0, b1));
      }
      if (readingState) alpha = 0;
      if (alpha <= 0.005) {
        beat.style.visibility = 'hidden';
        beat.style.opacity = '0';
        beat.classList.remove('is-active');
      } else {
        beat.style.visibility = 'visible';
        beat.style.opacity = alpha.toFixed(3);
        beat.classList.toggle('is-active', alpha > 0.35);
      }
    });
  }

  function measure() {
    const y = scrollY;
    storyStart = storyEl ? storyEl.getBoundingClientRect().top + y : 0;
    storyEnd = storyEl ? storyEl.getBoundingClientRect().bottom + y : innerHeight;
    storySpan = Math.max(1, storyEnd - innerHeight - storyStart);
    regionOffsets = regions.map((s) => s.getBoundingClientRect().top + y);
    maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    activeRegion = -2;
    lastRenderedKey = '';
    schedule();
  }

  function schedule() {
    if (!raf && !document.hidden) raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    raf = 0;
    const stamp = typeof now === 'number' ? now : performance.now();
    const dt = lastStamp ? Math.min((stamp - lastStamp) / 1000, 1 / 30) : 1 / 60;
    lastStamp = stamp;

    const y = scrollY;
    const reading = pOverride === null && y + headerHeight + 2 >= storyEnd;
    const storyCulled = pOverride === null && y >= storyEnd + 40;
    root.style.setProperty('--page-progress', clamp(y / maxScroll).toFixed(4));

    if (reading !== readingState) {
      readingState = reading;
      body.classList.toggle('reading', reading);
      lastRenderedKey = '';
    }

    if (stageEl) stageEl.classList.toggle('is-culled', storyCulled);

    let region = -1;
    if (pOverride === null) {
      if (y + innerHeight >= document.documentElement.scrollHeight - 48) {
        region = regions.length - 1;
      } else {
        for (let i = 0; i < regionOffsets.length; i++) {
          if (y + headerHeight + 2 >= regionOffsets[i]) region = i;
        }
      }
    }
    if (region !== activeRegion) {
      activeRegion = region;
      body.classList.toggle('reading-ink', region >= 0 && regions[region].classList.contains('ink'));
      body.classList.toggle('reading-mineral', region >= 0 && regions[region].classList.contains('mineral'));
      const activeId = region >= 0 ? '#' + regions[region].id : '';
      siteNav.forEach((a) => {
        if (activeId && a.hash === activeId) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    }

    const pRaw = pOverride !== null ? pOverride : clamp((y - storyStart) / storySpan, 0, 1);
    const reduced = isReduced();
    if (reduced || isScreenshot || pOverride !== null) {
      pSmooth = pRaw;
      pxSmooth = 0;
      pySmooth = 0;
    } else {
      const alpha = 1 - Math.exp(-dt / 0.11);
      pSmooth += (pRaw - pSmooth) * alpha;
      if (Math.abs(pRaw - pSmooth) < 0.00025) pSmooth = pRaw;
      const pAlpha = 1 - Math.exp(-dt / 0.14);
      pxSmooth += (pxTarget - pxSmooth) * pAlpha;
      pySmooth += (pyTarget - pySmooth) * pAlpha;
      if (Math.abs(pxTarget - pxSmooth) < 0.001) pxSmooth = pxTarget;
      if (Math.abs(pyTarget - pySmooth) < 0.001) pySmooth = pyTarget;
    }

    const showStoryChrome = !reading && pSmooth >= 0.025;
    if (showStoryChrome !== chromeState) {
      chromeState = showStoryChrome;
      body.classList.toggle('story-chrome', showStoryChrome);
    }
    if (header) {
      header.inert = !reading && !showStoryChrome;
    }

    const key = `${pSmooth.toFixed(5)}|${pxSmooth.toFixed(3)}|${pySmooth.toFixed(3)}|${reading ? 1 : 0}|${innerWidth}`;
    if (key !== lastRenderedKey) {
      lastRenderedKey = key;
      if (!storyCulled) {
        renderParallax(pSmooth, pxSmooth, pySmooth);
      } else {
        beats.forEach((b) => { if (b) { b.style.visibility = 'hidden'; b.style.opacity = '0'; } });
      }
    }

    const settling = !reduced && !isScreenshot && pOverride === null && (
      Math.abs(pRaw - pSmooth) >= 0.00025 ||
      Math.abs(pxTarget - pxSmooth) >= 0.001 ||
      Math.abs(pyTarget - pySmooth) >= 0.001
    );
    if (settling && !document.hidden) schedule();
    else lastStamp = 0;
  }

  root.classList.add('motion-ready');
  measure();
  tick();

  if (!coarsePointer.matches && !isReduced() && !isScreenshot) {
    addEventListener('pointermove', (e) => {
      pxTarget = ((e.clientX / Math.max(1, innerWidth)) - 0.5) * 2;
      pyTarget = ((e.clientY / Math.max(1, innerHeight)) - 0.5) * 2;
      schedule();
    }, { passive: true });
    addEventListener('pointerleave', () => {
      pxTarget = 0;
      pyTarget = 0;
      schedule();
    }, { passive: true });
  }

  // Boot loader & background warm-decode of offscreen 4K layers
  const beat0Imgs = [...document.querySelectorAll('#scene-s1 img')];
  const allStageImgs = [...document.querySelectorAll('#parallax-stage img')];

  function warmDecodeRest() {
    allStageImgs.forEach((img) => {
      if (!beat0Imgs.includes(img) && typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    });
  }

  if (isScreenshot) {
    const waitVisibleImgs = allStageImgs
      .filter((img) => {
        const sc = img.closest('.scene-layer, .wipe-layer');
        return sc && getComputedStyle(sc).visibility !== 'hidden' && getComputedStyle(img).visibility !== 'hidden';
      })
      .map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((res) => {
          img.addEventListener('load', res, { once: true });
          img.addEventListener('error', res, { once: true });
          setTimeout(res, 6000);
        });
      });

    Promise.all([Promise.all(waitVisibleImgs), document.fonts.ready]).then(() => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        document.body.id = 'screenshot-ready';
      }));
    });
  } else {
    const finishBoot = () => {
      if (loader) loader.classList.add('is-ready');
      warmDecodeRest();
    };
    const beat0Ready = beat0Imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise((res) => {
        img.addEventListener('load', res, { once: true });
        img.addEventListener('error', res, { once: true });
        setTimeout(res, 4000);
      });
    });
    Promise.all(beat0Ready).then(finishBoot);
  }

  document.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', measure));
  if ('ResizeObserver' in window) {
    let resizeRaf = 0;
    new ResizeObserver(() => {
      if (!resizeRaf) resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; measure(); });
    }).observe(document.querySelector('main'));
  }

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', measure, { passive: true });
  addEventListener('pageshow', measure);
  reduce.addEventListener('change', () => { lastRenderedKey = ''; schedule(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      lastStamp = 0;
    } else {
      lastRenderedKey = '';
      schedule();
    }
  });
})();
