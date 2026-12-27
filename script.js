/* ==========================================================================
   Aneesh Vishwakarma — Portfolio Interactivity & Animations
   Vanilla ES6, zero dependencies, reduced-motion aware
   ========================================================================== */

(() => {
  'use strict';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let prefersReducedMotion = reducedMotionQuery.matches;
  let neuralController = null;

  const isLightTheme = () => document.documentElement.getAttribute('data-theme') === 'light';

  /* ------------------------------------------------------------------------
     1. Theme Toggle (Light / Dark)
     ------------------------------------------------------------------------ */
  const themeToggle = document.getElementById('themeToggle');
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme, persist = true) {
    document.documentElement.setAttribute('data-theme', theme);
    if (themeToggle) {
      themeToggle.setAttribute(
        'aria-label',
        theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
      );
    }
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', theme === 'dark' ? '#060d1f' : '#f6f8fc');
    }
    if (persist) {
      try {
        localStorage.setItem('av-theme', theme);
      } catch (_) {}
    }
    // Redraw static neural network if reduced motion is active
    if (typeof neuralController?.renderOnce === 'function') {
      neuralController.renderOnce();
    }
  }

  if (themeToggle) {
    const initial = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(initial, false);

    themeToggle.addEventListener('click', () => {
      const next = isLightTheme() ? 'dark' : 'light';
      applyTheme(next, true);
    });
  }

  /* ------------------------------------------------------------------------
     2. Mobile Navigation Drawer & Header Scroll State
     ------------------------------------------------------------------------ */
  const siteHeader = document.getElementById('siteHeader');
  const menuToggle = document.getElementById('menuToggle');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const mobileLinks = mobileDrawer ? Array.from(mobileDrawer.querySelectorAll('a')) : [];

  function setDrawerOpen(open) {
    if (!menuToggle || !mobileDrawer) return;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    mobileDrawer.classList.toggle('is-open', open);
    mobileDrawer.setAttribute('aria-hidden', String(!open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open && mobileLinks.length > 0) {
      mobileLinks[0].focus();
    }
  }

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener('click', () => {
      const open = menuToggle.getAttribute('aria-expanded') === 'true';
      setDrawerOpen(!open);
    });

    mobileLinks.forEach((link) => {
      link.addEventListener('click', () => setDrawerOpen(false));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
        setDrawerOpen(false);
        menuToggle.focus();
      }
    });
  }

  /* ------------------------------------------------------------------------
     3. Hero Name Letter Assembly on Load
     ------------------------------------------------------------------------ */
  const heroName = document.getElementById('heroName');
  if (heroName) {
    const fullText = heroName.textContent.trim();
    heroName.setAttribute('aria-label', fullText);
    heroName.textContent = '';

    let charIndex = 0;
    const words = fullText.split(/\s+/);

    words.forEach((word, wIdx) => {
      const wordSpan = document.createElement('span');
      wordSpan.className = 'hero-word';
      wordSpan.setAttribute('aria-hidden', 'true');

      for (const ch of word) {
        const span = document.createElement('span');
        span.className = 'hero-letter';
        span.textContent = ch;

        // Deterministic slight arc/scatter per letter for clean assembly feel
        const seed = Math.sin(charIndex * 1.9 + 0.5);
        const tx = Math.round(seed * 18);
        const ty = Math.round(22 + Math.abs(Math.cos(charIndex * 1.3)) * 22);
        const rot = (seed * 9).toFixed(1);

        span.style.setProperty('--i', String(charIndex));
        span.style.setProperty('--tx', `${tx}px`);
        span.style.setProperty('--ty', `${ty}px`);
        span.style.setProperty('--rot', `${rot}deg`);

        wordSpan.appendChild(span);
        charIndex += 1;
      }

      heroName.appendChild(wordSpan);
      if (wIdx < words.length - 1) {
        heroName.appendChild(document.createTextNode(' '));
      }
    });
  }

  /* ------------------------------------------------------------------------
     4. Interactive Neural Network Canvas + "Train the model" -> AV
     ------------------------------------------------------------------------ */
  const canvas = document.getElementById('neuralCanvas');
  const heroSection = document.getElementById('top');
  const trainBtn = document.getElementById('trainModelBtn');
  const trainLabel = document.getElementById('trainModelLabel');
  const statusFill = document.getElementById('modelStatusFill');
  const statusText = document.getElementById('modelStatusText');

  neuralController = (() => {
    if (!canvas || !heroSection) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = null;
    let heroVisible = true;
    let nodes = [];
    let avTargets = [];
    let avEdges = []; // pairs of indices [a, b] forming crisp AV wireframe
    let mode = 'ambient'; // 'ambient' | 'training' | 'trained'
    let trainProgress = 0; // 0 -> 1 qualitative visual convergence
    let pulseWave = 0;

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
      radius: 170
    };

    const ripples = [];

    function getNodeCount() {
      if (width < 640) return 52;
      if (width < 1024) return 68;
      return 86;
    }

    function palette() {
      if (isLightTheme()) {
        return {
          accent: '29, 99, 240',
          nodeBase: '10, 22, 48',
          edgeBase: '10, 22, 48',
          edgeAlpha: 0.12,
          nodeAlpha: 0.42
        };
      }
      return {
        accent: '59, 130, 255',
        nodeBase: '220, 232, 255',
        edgeBase: '140, 175, 240',
        edgeAlpha: 0.15,
        nodeAlpha: 0.55
      };
    }

    function buildAVFormation() {
      // Normalized glyph coordinates for bold, geometric "A" and "V"
      // Positioned cleanly in the right half on desktop, centered below/behind on mobile
      const desktop = width >= 960;
      const boxWidth = desktop ? Math.min(width * 0.3, 380) : Math.min(width * 0.68, 280);
      const letterH = boxWidth * 0.58;
      const cx = desktop ? width * 0.78 : width * 0.5;
      const cy = desktop ? height * 0.5 : height * 0.52;
      const leftX = cx - boxWidth / 2;
      const topY = cy - letterH / 2;

      const pts = [];
      const edges = [];

      function addStroke(x1, y1, x2, y2, steps) {
        const startIdx = pts.length;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          pts.push({
            x: x1 + (x2 - x1) * t,
            y: y1 + (y2 - y1) * t,
            group: 'av'
          });
          if (s > 0) {
            edges.push([startIdx + s - 1, startIdx + s]);
          }
        }
      }

      // Letter A (spans 0.0 -> 0.44 of boxWidth)
      const aL = leftX;
      const aR = leftX + boxWidth * 0.44;
      const aMid = (aL + aR) / 2;
      const aTop = topY;
      const aBot = topY + letterH;
      const crossY = topY + letterH * 0.64;
      const crossInset = (aR - aL) * 0.18;

      addStroke(aL, aBot, aMid, aTop, 8);        // Left leg
      addStroke(aMid, aTop, aR, aBot, 8);        // Right leg
      addStroke(aL + crossInset, crossY, aR - crossInset, crossY, 4); // Crossbar

      // Letter V (spans 0.54 -> 1.0 of boxWidth)
      const vL = leftX + boxWidth * 0.54;
      const vR = leftX + boxWidth;
      const vMid = (vL + vR) / 2;

      addStroke(vL, aTop, vMid, aBot, 8);        // Left diagonal
      addStroke(vMid, aBot, vR, aTop, 8);        // Right diagonal

      // Deduplicate near-identical vertex joins while remapping edges cleanly
      const unique = [];
      const remap = new Array(pts.length);
      for (let i = 0; i < pts.length; i++) {
        let found = -1;
        for (let j = 0; j < unique.length; j++) {
          const dx = pts[i].x - unique[j].x;
          const dy = pts[i].y - unique[j].y;
          if (dx * dx + dy * dy < 36) {
            found = j;
            break;
          }
        }
        if (found === -1) {
          remap[i] = unique.length;
          unique.push(pts[i]);
        } else {
          remap[i] = found;
        }
      }

      const uniqueEdges = edges
        .map(([a, b]) => [remap[a], remap[b]])
        .filter(([a, b]) => a !== b);

      return { targets: unique, edges: uniqueEdges };
    }

    function initNodes() {
      const formation = buildAVFormation();
      avTargets = formation.targets;
      avEdges = formation.edges;

      const count = Math.max(getNodeCount(), avTargets.length + 14);
      const nextNodes = [];

      for (let i = 0; i < count; i++) {
        const prev = nodes[i];
        const x = prev ? Math.min(Math.max(prev.x, 12), width - 12) : Math.random() * width;
        const y = prev ? Math.min(Math.max(prev.y, 12), height - 12) : Math.random() * height;
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.22 + Math.random() * 0.38;

        nextNodes.push({
          x,
          y,
          vx: prev ? prev.vx : Math.cos(angle) * speed,
          vy: prev ? prev.vy : Math.sin(angle) * speed,
          radius: i < avTargets.length ? 2.4 + (i % 3) * 0.55 : 1.5 + (i % 3) * 0.5,
          isAV: i < avTargets.length,
          phase: Math.random() * Math.PI * 2
        });
      }

      nodes = nextNodes;

      if (mode === 'trained' && prefersReducedMotion) {
        snapToAV();
      }
    }

    function snapToAV() {
      for (let i = 0; i < nodes.length; i++) {
        if (i < avTargets.length) {
          nodes[i].x = avTargets[i].x;
          nodes[i].y = avTargets[i].y;
          nodes[i].vx = 0;
          nodes[i].vy = 0;
        }
      }
    }

    function resize() {
      const rect = heroSection.getBoundingClientRect();
      width = Math.max(rect.width, 320);
      height = Math.max(rect.height, 420);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      initNodes();
      renderFrame(0);
    }

    function setUIStatus(label, statusMsg, fillScale, pressed, trainingClass) {
      if (trainLabel) trainLabel.textContent = label;
      if (statusText) statusText.textContent = statusMsg;
      if (statusFill) statusFill.style.transform = `scaleX(${fillScale})`;
      if (trainBtn) {
        trainBtn.setAttribute('aria-pressed', String(pressed));
        trainBtn.classList.toggle('is-training', trainingClass);
      }
    }

    function toggleTrain() {
      if (mode === 'ambient') {
        if (prefersReducedMotion) {
          mode = 'trained';
          trainProgress = 1;
          snapToAV();
          setUIStatus('Reset network', 'Converged · AV', 1, true, false);
          renderFrame(0);
          return;
        }
        mode = 'training';
        trainProgress = 0;
        pulseWave = 0;
        setUIStatus('Training…', 'Organizing nodes…', 0.35, true, true);
      } else {
        mode = 'ambient';
        trainProgress = 0;
        // Gently scatter nodes back outward
        for (let i = 0; i < nodes.length; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.6 + Math.random() * 2.2;
          nodes[i].vx = Math.cos(angle) * speed;
          nodes[i].vy = Math.sin(angle) * speed;
        }
        setUIStatus('Train the model', 'Network: Ambient', 0.18, false, false);
        if (prefersReducedMotion) {
          initNodes();
          renderFrame(0);
        }
      }
    }

    function updateSimulation(timeSec) {
      const linkDist = width < 640 ? 115 : 145;

      if (mode === 'training') {
        trainProgress = Math.min(1, trainProgress + 0.016);
        if (statusFill) {
          statusFill.style.transform = `scaleX(${0.2 + trainProgress * 0.8})`;
        }
        if (trainProgress >= 1) {
          mode = 'trained';
          pulseWave = 1;
          setUIStatus('Reset network', 'Converged · AV', 1, true, false);
        }
      } else if (mode === 'trained') {
        pulseWave = Math.max(0, pulseWave - 0.018);
      }

      // Advance click ripples
      for (let r = ripples.length - 1; r >= 0; r--) {
        ripples[r].radius += 5.5;
        ripples[r].alpha -= 0.022;
        if (ripples[r].alpha <= 0) ripples.splice(r, 1);
      }

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];

        if ((mode === 'training' || mode === 'trained') && n.isAV) {
          const target = avTargets[i];
          const dx = target.x - n.x;
          const dy = target.y - n.y;
          const stiffness = mode === 'training' ? 0.055 + trainProgress * 0.055 : 0.1;
          const damping = mode === 'training' ? 0.8 : 0.76;

          n.vx = (n.vx + dx * stiffness) * damping;
          n.vy = (n.vy + dy * stiffness) * damping;

          // Subtle gentle hover breathing once converged
          if (mode === 'trained') {
            n.vx += Math.sin(timeSec * 1.6 + n.phase) * 0.015;
            n.vy += Math.cos(timeSec * 1.4 + n.phase) * 0.015;
          }
        } else {
          // Ambient drift
          n.vx *= 0.992;
          n.vy *= 0.992;
          const speed = Math.hypot(n.vx, n.vy);
          const minSpeed = 0.22;
          const maxSpeed = mode === 'trained' ? 0.35 : 0.8;
          if (speed < minSpeed) {
            const a = Math.atan2(n.vy, n.vx) || n.phase;
            n.vx += Math.cos(a) * 0.02;
            n.vy += Math.sin(a) * 0.02;
          } else if (speed > maxSpeed) {
            n.vx = (n.vx / speed) * maxSpeed;
            n.vy = (n.vy / speed) * maxSpeed;
          }
        }

        // Cursor interaction (works in both ambient and subtle parallax deflection in AV mode)
        if (pointer.active) {
          const dx = n.x - pointer.x;
          const dy = n.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && dist < pointer.radius) {
            const force = (1 - dist / pointer.radius);
            const strength = mode === 'trained' ? 0.65 : 1.15;
            n.vx += (dx / dist) * force * strength;
            n.vy += (dy / dist) * force * strength;
          }
        }

        n.x += n.vx;
        n.y += n.vy;

        // Soft viewport bounds for free-floating nodes
        if (!(mode !== 'ambient' && n.isAV)) {
          if (n.x < 10) { n.x = 10; n.vx = Math.abs(n.vx); }
          if (n.x > width - 10) { n.x = width - 10; n.vx = -Math.abs(n.vx); }
          if (n.y < 10) { n.y = 10; n.vy = Math.abs(n.vy); }
          if (n.y > height - 10) { n.y = height - 10; n.vy = -Math.abs(n.vy); }
        }
      }

      return linkDist;
    }

    function renderFrame(timeSec) {
      const linkDist = width < 640 ? 115 : 145;
      const p = palette();
      ctx.clearRect(0, 0, width, height);

      // Click ripples
      for (const rip of ripples) {
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${p.accent}, ${rip.alpha * 0.45})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Draw ambient synaptic links
      const maxLinkSq = linkDist * linkDist;
      const ambientEdgeScale = mode === 'trained' ? 0.28 : 1;

      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq > maxLinkSq) continue;

          const t = 1 - Math.sqrt(dSq) / linkDist;
          const nearPointer =
            pointer.active &&
            (Math.hypot(a.x - pointer.x, a.y - pointer.y) < pointer.radius ||
              Math.hypot(b.x - pointer.x, b.y - pointer.y) < pointer.radius);

          if (nearPointer) {
            ctx.strokeStyle = `rgba(${p.accent}, ${t * 0.55})`;
          } else {
            ctx.strokeStyle = `rgba(${p.edgeBase}, ${t * p.edgeAlpha * ambientEdgeScale})`;
          }

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      // Draw structured "AV" neural edges during training/trained states
      if (mode === 'training' || mode === 'trained') {
        const edgeStrength = mode === 'trained' ? 0.92 : Math.max(0.2, trainProgress);
        ctx.save();
        ctx.lineWidth = 2;
        ctx.strokeStyle = `rgba(${p.accent}, ${0.85 * edgeStrength})`;
        ctx.shadowColor = `rgba(${p.accent}, ${0.55 * edgeStrength})`;
        ctx.shadowBlur = mode === 'trained' ? 12 + pulseWave * 16 : 8;

        ctx.beginPath();
        for (const [aIdx, bIdx] of avEdges) {
          const a = nodes[aIdx];
          const b = nodes[bIdx];
          if (!a || !b) continue;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Pointer attraction filaments
      if (pointer.active && mode === 'ambient') {
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          const dist = Math.hypot(n.x - pointer.x, n.y - pointer.y);
          if (dist < pointer.radius) {
            const alpha = (1 - dist / pointer.radius) * 0.36;
            ctx.beginPath();
            ctx.moveTo(pointer.x, pointer.y);
            ctx.lineTo(n.x, n.y);
            ctx.strokeStyle = `rgba(${p.accent}, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // Draw nodes
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const isLitAV = (mode === 'training' || mode === 'trained') && n.isAV;
        const distPtr = pointer.active ? Math.hypot(n.x - pointer.x, n.y - pointer.y) : 9999;
        const litPtr = distPtr < pointer.radius;

        ctx.beginPath();
        const r = isLitAV
          ? n.radius + 0.9 + (mode === 'trained' ? Math.sin(timeSec * 2 + n.phase) * 0.35 : 0)
          : litPtr
            ? n.radius + 1
            : n.radius;

        ctx.arc(n.x, n.y, Math.max(1.2, r), 0, Math.PI * 2);

        if (isLitAV) {
          ctx.fillStyle = `rgba(${p.accent}, 1)`;
          ctx.shadowColor = `rgba(${p.accent}, 0.75)`;
          ctx.shadowBlur = 12;
        } else if (litPtr) {
          ctx.fillStyle = `rgba(${p.accent}, 0.92)`;
          ctx.shadowColor = `rgba(${p.accent}, 0.5)`;
          ctx.shadowBlur = 8;
        } else {
          const fade = mode === 'trained' ? 0.25 : 1;
          ctx.fillStyle = `rgba(${p.nodeBase}, ${p.nodeAlpha * fade})`;
          ctx.shadowBlur = 0;
        }

        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    function loop(now) {
      if (!heroVisible || prefersReducedMotion) {
        rafId = null;
        return;
      }
      const timeSec = now * 0.001;
      updateSimulation(timeSec);
      renderFrame(timeSec);
      rafId = requestAnimationFrame(loop);
    }

    function startLoop() {
      if (prefersReducedMotion || rafId !== null || !heroVisible) return;
      rafId = requestAnimationFrame(loop);
    }

    function stopLoop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    // Pointer tracking scoped to hero
    heroSection.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    });

    heroSection.addEventListener('pointerleave', () => {
      pointer.active = false;
    });

    heroSection.addEventListener('pointerdown', (e) => {
      if (e.target.closest('a, button')) return;
      const rect = canvas.getBoundingClientRect();
      ripples.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        radius: 6,
        alpha: 1
      });
    });

    if (trainBtn) {
      trainBtn.addEventListener('click', toggleTrain);
    }

    // Pause animation when hero scrolls out of view
    if ('IntersectionObserver' in window) {
      const heroObs = new IntersectionObserver(
        (entries) => {
          heroVisible = entries[0]?.isIntersecting ?? true;
          if (heroVisible) {
            startLoop();
          } else {
            stopLoop();
          }
        },
        { threshold: 0.05 }
      );
      heroObs.observe(heroSection);
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 120);
    });

    resize();
    startLoop();

    return {
      renderOnce: () => renderFrame(0),
      syncReducedMotion: (reduced) => {
        if (reduced) {
          stopLoop();
          if (mode !== 'ambient') {
            mode = 'trained';
            trainProgress = 1;
            snapToAV();
            setUIStatus('Reset network', 'Converged · AV', 1, true, false);
          }
          renderFrame(0);
        } else {
          startLoop();
        }
      }
    };
  })();

  /* ------------------------------------------------------------------------
     5. 3D Tilt Project Cards (Hover + Smooth Lerp + Sheen)
     ------------------------------------------------------------------------ */
  const tiltCards = Array.from(document.querySelectorAll('[data-tilt]'));
  tiltCards.forEach((card) => {
    let targetRX = 0;
    let targetRY = 0;
    let currentRX = 0;
    let currentRY = 0;
    let tiltRaf = null;
    let hovering = false;

    function updateTilt() {
      currentRX += (targetRX - currentRX) * 0.12;
      currentRY += (targetRY - currentRY) * 0.12;

      card.style.transform =
        `rotateX(${currentRX.toFixed(2)}deg) rotateY(${currentRY.toFixed(2)}deg) translateZ(0)`;

      const settled =
        !hovering && Math.abs(currentRX) < 0.05 && Math.abs(currentRY) < 0.05;

      if (settled) {
        card.style.transform = '';
        tiltRaf = null;
        return;
      }
      tiltRaf = requestAnimationFrame(updateTilt);
    }

    function kickTilt() {
      if (prefersReducedMotion || tiltRaf !== null) return;
      tiltRaf = requestAnimationFrame(updateTilt);
    }

    card.addEventListener('pointermove', (e) => {
      if (prefersReducedMotion || e.pointerType === 'touch') return;
      const rect = card.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;

      hovering = true;
      targetRY = (px - 0.5) * 12;
      targetRX = (0.5 - py) * 9;

      card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      kickTilt();
    });

    card.addEventListener('pointerleave', () => {
      hovering = false;
      targetRX = 0;
      targetRY = 0;
      kickTilt();
    });
  });

  /* ------------------------------------------------------------------------
     6. Scroll-Driven Progress Bar, Header State & Self-Drawing Timeline
     ------------------------------------------------------------------------ */
  const progressBar = document.getElementById('scrollProgressBar');
  const timeline = document.getElementById('experienceTimeline');
  const timelineLine = document.getElementById('timelineLine');
  const timelineItems = timeline
    ? Array.from(timeline.querySelectorAll('[data-timeline-item]'))
    : [];

  let scrollTicking = false;

  function updateScrollEffects() {
    scrollTicking = false;
    const scrollY = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;

    // Header backdrop
    if (siteHeader) {
      siteHeader.classList.toggle('is-scrolled', scrollY > 18);
    }

    // Top progress hairline
    if (progressBar && docHeight > 0) {
      const pct = Math.min(1, Math.max(0, scrollY / docHeight));
      progressBar.style.transform = `scaleX(${pct.toFixed(4)})`;
    }

    // Experience timeline self-drawing rail
    if (timeline && timelineLine) {
      if (prefersReducedMotion) {
        timelineLine.style.height = '100%';
        timelineItems.forEach((item) => item.classList.add('is-reached'));
      } else {
        const rect = timeline.getBoundingClientRect();
        const vh = window.innerHeight;
        // Start drawing as top enters ~80% viewport height, finish near ~48%
        const start = vh * 0.8;
        const end = vh * 0.48;
        const total = rect.height + (start - end);
        const raw = (start - rect.top) / Math.max(total, 1);
        const progress = Math.min(1, Math.max(0, raw));

        timelineLine.style.height = `${(progress * 100).toFixed(2)}%`;

        timelineItems.forEach((item) => {
          const itemTop = item.getBoundingClientRect().top - rect.top;
          const threshold = Math.max(0.05, Math.min(0.95, itemTop / Math.max(rect.height, 1)));
          item.classList.toggle('is-reached', progress >= threshold * 0.85);
        });
      }
    }
  }

  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(updateScrollEffects);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  updateScrollEffects();

  /* ------------------------------------------------------------------------
     7. Scroll Reveal & Active Nav Highlight
     ------------------------------------------------------------------------ */
  const revealEls = Array.from(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && !prefersReducedMotion) {
    const revealObs = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: '0px 0px -40px 0px' }
    );
    revealEls.forEach((el) => revealObs.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  const navLinks = Array.from(document.querySelectorAll('.nav__link'));
  const observedSections = navLinks
    .map((link) => {
      const id = link.getAttribute('href');
      return id && id.startsWith('#') ? document.querySelector(id) : null;
    })
    .filter(Boolean);

  if ('IntersectionObserver' in window && observedSections.length > 0) {
    const navObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = `#${entry.target.id}`;
            navLinks.forEach((link) => {
              link.classList.toggle('is-active', link.getAttribute('href') === id);
            });
          }
        });
      },
      { rootMargin: '-38% 0px -55% 0px', threshold: 0 }
    );
    observedSections.forEach((sec) => navObs.observe(sec));
  }

  /* ------------------------------------------------------------------------
     8. Copy Email Button
     ------------------------------------------------------------------------ */
  const copyEmailBtn = document.getElementById('copyEmailBtn');
  const copyEmailLabel = document.getElementById('copyEmailLabel');
  const copyFeedback = document.getElementById('copyFeedback');
  const EMAIL = 'aneeshvishwakarma7419@gmail.com';
  let copyTimer = null;

  if (copyEmailBtn) {
    copyEmailBtn.addEventListener('click', async () => {
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(EMAIL);
          ok = true;
        }
      } catch (_) {}

      if (!ok) {
        const ta = document.createElement('textarea');
        ta.value = EMAIL;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          ok = document.execCommand('copy');
        } catch (_) {}
        document.body.removeChild(ta);
      }

      if (copyEmailLabel) copyEmailLabel.textContent = ok ? 'Copied' : 'Select email';
      if (copyFeedback) copyFeedback.textContent = ok ? 'Email address copied to clipboard.' : 'Could not copy automatically.';

      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        if (copyEmailLabel) copyEmailLabel.textContent = 'Copy';
        if (copyFeedback) copyFeedback.textContent = '';
      }, 2200);
    });
  }

  /* ------------------------------------------------------------------------
     9. Live Reduced Motion Preference Updates
     ------------------------------------------------------------------------ */
  reducedMotionQuery.addEventListener('change', (e) => {
    prefersReducedMotion = e.matches;
    if (prefersReducedMotion) {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    }
    updateScrollEffects();
    if (neuralController) {
      neuralController.syncReducedMotion(prefersReducedMotion);
    }
  });
})();
