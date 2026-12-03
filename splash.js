/* ==========================================================================
   MESA DE JOGOS — Realistic 3D Dice Opening Splash & PWA Fresh-Load Guard
   Pure Vanilla JS (rAF rigid-body bounce + dynamic face lighting), zero libs.
   ========================================================================== */

(() => {
  const SPLASH_KEY = 'mesa_splash_seen_v2';
  const RELOAD_VER_KEY = 'mesa_reloaded_ver_v1';

  const safeSessionGet = (key) => {
    try { return window.sessionStorage.getItem(key); } catch (_) { return null; }
  };
  const safeSessionSet = (key, val) => {
    try { window.sessionStorage.setItem(key, val); } catch (_) {}
  };
  const safeSessionRemove = (key) => {
    try { window.sessionStorage.removeItem(key); } catch (_) {}
  };

  // ========================================================================
  // 1. PWA / MOBILE FRESH-LOAD CHECK (detects newly deployed GitHub Pages build)
  // ========================================================================

  let lastCheckAt = 0;
  let checkingFreshness = false;

  async function checkForFreshBuild(forceCheck = false) {
    if (checkingFreshness) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    const now = Date.now();
    if (!forceCheck && now - lastCheckAt < 8000) return;
    lastCheckAt = now;

    const currentMeta = document.querySelector('meta[name="app-version"]');
    const currentVersion = currentMeta ? currentMeta.getAttribute('content') : '';
    if (!currentVersion) return;

    checkingFreshness = true;
    try {
      const basePath = location.pathname.endsWith('/') ? `${location.pathname}index.html` : location.pathname;
      const res = await fetch(`${basePath}?_fresh=${now}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (!res.ok) return;
      const html = await res.text();
      const match = html.match(/<meta\s+name=["']app-version["']\s+content=["']([^"']+)["']/i)
        || html.match(/<meta\s+content=["']([^"']+)["']\s+name=["']app-version["']/i);
      const remoteVersion = match ? match[1].trim() : '';
      if (!remoteVersion || remoteVersion === currentVersion) return;
      if (safeSessionGet(RELOAD_VER_KEY) === remoteVersion) return;

      safeSessionSet(RELOAD_VER_KEY, remoteVersion);
      safeSessionRemove(SPLASH_KEY);

      if ('caches' in window && window.caches?.keys) {
        try {
          const keys = await window.caches.keys();
          await Promise.all(keys.map((k) => window.caches.delete(k)));
        } catch (_) {}
      }

      try {
        await fetch(location.href, { cache: 'reload' });
      } catch (_) {}
      window.location.reload();
    } catch (_) {
      // Offline or network hiccup: silently continue
    } finally {
      checkingFreshness = false;
    }
  }

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) checkForFreshBuild(true);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForFreshBuild(false);
  });

  // ========================================================================
  // 2. REALISTIC 3D DICE PHYSICS ENGINE (60/120fps rAF, zero frame kinks)
  // ========================================================================

  const alreadySeen = safeSessionGet(SPLASH_KEY) === '1';

  if (!alreadySeen) {
    safeSessionSet(SPLASH_KEY, '1');
    document.documentElement.classList.add('mesa-splash-pending', 'mesa-splash-preboot');
  }

  // Overhead studio key light (normalized)
  const LIGHT = (() => {
    const lx = -0.26, ly = -0.80, lz = 0.54;
    const len = Math.hypot(lx, ly, lz);
    return [lx / len, ly / len, lz / len];
  })();

  // Unit face normals matching CSS face transforms: 6(Top), 1(Bottom), 2(Front), 5(Back), 3(Right), 4(Left)
  const FACE_NORMALS = [
    [0, -1, 0], // face 6 (top)
    [0,  1, 0], // face 1 (bottom)
    [0,  0, 1], // face 2 (front)
    [0,  0,-1], // face 5 (back)
    [1,  0, 0], // face 3 (right)
    [-1, 0, 0]  // face 4 (left)
  ];

  const DEG = Math.PI / 180;

  function buildDieMarkup(id, variantClass) {
    return `
      <div class="mesa-die-shadow" id="mesa-shadow-${id}"></div>
      <div class="mesa-die-mover ${variantClass}" id="mesa-mover-${id}">
        <div class="mesa-die-cube" id="mesa-cube-${id}">
          <div class="mesa-die-core mesa-die-core-xy"></div>
          <div class="mesa-die-core mesa-die-core-xz"></div>
          <div class="mesa-die-core mesa-die-core-yz"></div>
          <div class="mesa-die-face mesa-die-face-6">
            <span class="mesa-die-pip pip-tl"></span>
            <span class="mesa-die-pip pip-tr"></span>
            <span class="mesa-die-pip pip-ml"></span>
            <span class="mesa-die-pip pip-mr"></span>
            <span class="mesa-die-pip pip-bl"></span>
            <span class="mesa-die-pip pip-br"></span>
            <span class="mesa-die-shade"></span>
          </div>
          <div class="mesa-die-face mesa-die-face-1">
            <span class="mesa-die-pip pip-mc"></span>
            <span class="mesa-die-shade"></span>
          </div>
          <div class="mesa-die-face mesa-die-face-2">
            <span class="mesa-die-pip pip-tl"></span>
            <span class="mesa-die-pip pip-br"></span>
            <span class="mesa-die-shade"></span>
          </div>
          <div class="mesa-die-face mesa-die-face-5">
            <span class="mesa-die-pip pip-tl"></span>
            <span class="mesa-die-pip pip-tr"></span>
            <span class="mesa-die-pip pip-mc"></span>
            <span class="mesa-die-pip pip-bl"></span>
            <span class="mesa-die-pip pip-br"></span>
            <span class="mesa-die-shade"></span>
          </div>
          <div class="mesa-die-face mesa-die-face-3">
            <span class="mesa-die-pip pip-tl"></span>
            <span class="mesa-die-pip pip-mc"></span>
            <span class="mesa-die-pip pip-br"></span>
            <span class="mesa-die-shade"></span>
          </div>
          <div class="mesa-die-face mesa-die-face-4">
            <span class="mesa-die-pip pip-tl"></span>
            <span class="mesa-die-pip pip-tr"></span>
            <span class="mesa-die-pip pip-bl"></span>
            <span class="mesa-die-pip pip-br"></span>
            <span class="mesa-die-shade"></span>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Builds an exact Newtonian parabolic multi-bounce height solver.
   * Returns height >= 0 at local time t (seconds) with zero discontinuities.
   */
  function createBounceSolver({ h0, vy0, gravity, restitution, bounces }) {
    const phases = [];
    // Initial drop phase: h(u) = h0 + vy0*u - 0.5*g*u^2 = 0
    const disc = vy0 * vy0 + 2 * gravity * h0;
    const t0End = (vy0 + Math.sqrt(Math.max(0, disc))) / gravity;
    phases.push({ tStart: 0, tEnd: t0End, hStart: h0, vStart: vy0 });

    let tCursor = t0End;
    let impactSpeed = Math.abs(vy0 - gravity * t0End);

    for (let i = 0; i < bounces; i++) {
      const vUp = impactSpeed * restitution;
      const dt = (2 * vUp) / gravity;
      phases.push({ tStart: tCursor, tEnd: tCursor + dt, hStart: 0, vStart: vUp });
      tCursor += dt;
      impactSpeed = vUp;
    }

    return {
      firstImpact: t0End,
      bounceEnd: tCursor,
      heightAt(t) {
        if (t <= 0) return h0;
        if (t >= tCursor) return 0;
        for (let i = 0; i < phases.length; i++) {
          const ph = phases[i];
          if (t <= ph.tEnd) {
            const u = t - ph.tStart;
            return Math.max(0, ph.hStart + ph.vStart * u - 0.5 * gravity * u * u);
          }
        }
        return 0;
      }
    };
  }

  /**
   * Updates per-face dynamic lighting using Rx(rx) * Ry(ry) * Rz(rz) normal rotation.
   */
  function updateFaceLighting(shades, rxDeg, ryDeg, rzDeg, shadeScale) {
    const cx = Math.cos(rxDeg * DEG), sx = Math.sin(rxDeg * DEG);
    const cy = Math.cos(ryDeg * DEG), sy = Math.sin(ryDeg * DEG);
    const cz = Math.cos(rzDeg * DEG), sz = Math.sin(rzDeg * DEG);

    const [lx, ly, lz] = LIGHT;

    for (let i = 0; i < 6; i++) {
      const [nx0, ny0, nz0] = FACE_NORMALS[i];
      // 1. Rz
      const x1 = nx0 * cz - ny0 * sz;
      const y1 = nx0 * sz + ny0 * cz;
      const z1 = nz0;
      // 2. Ry
      const x2 = x1 * cy + z1 * sy;
      const y2 = y1;
      const z2 = -x1 * sy + z1 * cy;
      // 3. Rx
      const x3 = x2;
      const y3 = y2 * cx - z2 * sx;
      const z3 = y2 * sx + z2 * cx;

      const ndotl = x3 * lx + y3 * ly + z3 * lz;
      const darkness = Math.max(0, Math.min(0.46, (0.72 - ndotl) * shadeScale));
      shades[i].style.opacity = darkness.toFixed(3);
    }
  }

  function mountSplash() {
    checkForFreshBuild(true);
    if (alreadySeen) return;

    const overlay = document.createElement('div');
    overlay.className = 'mesa-splash';
    overlay.id = 'mesa-splash';
    overlay.setAttribute('role', 'presentation');
    overlay.setAttribute('aria-hidden', 'true');

    const isWondersUrl = new URLSearchParams(location.search).get('game')?.toLowerCase().includes('wonder');
    overlay.dataset.splashTheme = isWondersUrl ? 'seven-wonders' : 'azul';

    const reducedMotion = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    if (reducedMotion) {
      overlay.classList.add('is-reduced');
    } else {
      overlay.innerHTML = `
        <div class="mesa-splash-stage" aria-hidden="true">
          ${buildDieMarkup(2, 'mesa-die-variant-dark')}
          ${buildDieMarkup(1, 'mesa-die-variant-ivory')}
        </div>
      `;
    }

    document.body.prepend(overlay);
    document.documentElement.classList.remove('mesa-splash-preboot');

    let rafId = 0;
    const timers = [];
    let removed = false;
    let skipping = false;

    const cleanup = () => {
      if (removed) return;
      removed = true;
      if (rafId) cancelAnimationFrame(rafId);
      timers.forEach((id) => clearTimeout(id));
      overlay.removeEventListener('pointerdown', skipSplash);
      window.removeEventListener('keydown', onKeySkip);
      document.documentElement.classList.remove('mesa-splash-pending');
      overlay.remove();
    };

    const skipSplash = () => {
      if (removed || skipping) return;
      skipping = true;
      if (rafId) cancelAnimationFrame(rafId);
      timers.forEach((id) => clearTimeout(id));
      overlay.classList.remove('is-fading-out');
      overlay.classList.add('is-skipping');
      timers.push(window.setTimeout(cleanup, 190));
    };

    const onKeySkip = (event) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        skipSplash();
      }
    };

    overlay.addEventListener('pointerdown', skipSplash, { passive: true });
    window.addEventListener('keydown', onKeySkip);

    if (reducedMotion) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!removed) overlay.classList.add('is-reduced-out');
        });
      });
      timers.push(window.setTimeout(cleanup, 330));
      return;
    }

    // Configure two realistic dice with staggered throw, Newtonian bounces & double-6 landing
    const isNarrow = window.innerWidth < 480;
    const throwStart = isNarrow ? -210 : -295;
    const spread = isNarrow ? 48 : 58;

    const diceConfigs = [
      {
        id: 2,
        delay: 0.0,
        rollDuration: 1.62,
        xStart: throwStart,
        xEnd: spread,
        yStart: -44,
        yEnd: -8,
        rxEnd: -50,
        ryEnd: 24,
        rzEnd: 0,
        rxDelta: 740,
        ryDelta: 410,
        rzDelta: -860, // faster roll traveling further right (leads the pair — zero overlap!)
        shadeScale: 0.36,
        bounce: createBounceSolver({ h0: 154, vy0: 145, gravity: 1900, restitution: 0.50, bounces: 3 })
      },
      {
        id: 1,
        delay: 0.13,
        rollDuration: 1.50,
        xStart: throwStart - 22,
        xEnd: -spread,
        yStart: -12,
        yEnd: 10,
        rxEnd: -52,
        ryEnd: -26,
        rzEnd: 0,
        rxDelta: 620,
        ryDelta: -360,
        rzDelta: -720, // clockwise rolling left -> right, settles cleanly on left
        shadeScale: 0.28,
        bounce: createBounceSolver({ h0: 132, vy0: 105, gravity: 1960, restitution: 0.47, bounces: 3 })
      }
    ];

    const diceNodes = diceConfigs.map((cfg) => {
      const mover = overlay.querySelector(`#mesa-mover-${cfg.id}`);
      const cube = overlay.querySelector(`#mesa-cube-${cfg.id}`);
      const shadow = overlay.querySelector(`#mesa-shadow-${cfg.id}`);
      const shades = [...cube.querySelectorAll('.mesa-die-shade')];
      return { cfg, mover, cube, shadow, shades };
    });

    const startTime = performance.now();
    const FADE_START_MS = 2250;
    const REMOVE_AT_MS = 2780;
    let fadeTriggered = false;

    const tick = (now) => {
      if (removed || skipping) return;
      const elapsedMs = now - startTime;
      const elapsed = elapsedMs / 1000;

      for (let i = 0; i < diceNodes.length; i++) {
        const { cfg, mover, cube, shadow, shades } = diceNodes[i];
        const t = elapsed - cfg.delay;

        if (t <= 0) {
          mover.style.opacity = '0';
          shadow.style.opacity = '0';
          continue;
        }

        // Smooth fade-in as the die enters frame
        const enterOpacity = Math.min(1, t / 0.12);
        const u = Math.min(1, t / cfg.rollDuration);

        // Smooth physical horizontal deceleration (fast airborne flight, natural felt friction roll)
        const slideEase = 1 - Math.pow(1 - u, 2.65);
        const x = cfg.xStart + (cfg.xEnd - cfg.xStart) * slideEase;
        const yTable = cfg.yStart + (cfg.yEnd - cfg.yStart) * slideEase;

        // Exact parabolic bounce height
        let h = cfg.bounce.heightAt(t);

        // Subtle physical corner-lift bobbing while rolling flat after bounces
        if (t > cfg.bounce.bounceEnd && u < 0.96) {
          const rollFrac = 1 - (t - cfg.bounce.bounceEnd) / Math.max(0.1, cfg.rollDuration - cfg.bounce.bounceEnd);
          h += Math.abs(Math.sin(u * Math.PI * 6)) * 5.5 * rollFrac * rollFrac;
        }

        // Continuous angular decay + subtle damped harmonic settle rock on final landing
        const spinDecay = Math.pow(1 - u, 2.55);
        let wobbleX = 0;
        let wobbleZ = 0;
        if (u > 0.72) {
          const w = (u - 0.72) / 0.28; // 0 -> 1
          const env = Math.exp(-5.2 * w) * (1 - w);
          wobbleX = Math.sin(w * Math.PI * 2.5) * 4.2 * env;
          wobbleZ = Math.cos(w * Math.PI * 2.0) * 3.4 * env;
        }

        const rx = cfg.rxEnd + cfg.rxDelta * spinDecay + wobbleX;
        const ry = cfg.ryEnd + cfg.ryDelta * spinDecay;
        const rz = cfg.rzEnd + cfg.rzDelta * spinDecay + wobbleZ;

        // Apply GPU-only transforms
        mover.style.opacity = enterOpacity.toFixed(3);
        mover.style.transform = `translate3d(${x.toFixed(2)}px, ${(yTable - h).toFixed(2)}px, 0)`;
        cube.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;

        // Synced elliptical tabletop contact shadow (shifts subtly with overhead light + scales with height)
        const shadowScale = 1 / (1 + h * 0.0085);
        const shadowOpacity = enterOpacity * (0.86 / (1 + h * 0.011));
        const shadowX = x + h * 0.14;
        const shadowY = yTable + (isNarrow ? 31 : 35) + h * 0.05;
        shadow.style.opacity = shadowOpacity.toFixed(3);
        shadow.style.transform = `translate3d(${shadowX.toFixed(2)}px, ${shadowY.toFixed(2)}px, 0) scale(${shadowScale.toFixed(3)})`;

        // Dynamic real-time lighting across all 6 faces
        updateFaceLighting(shades, rx, ry, rz, cfg.shadeScale);
      }

      if (!fadeTriggered && elapsedMs >= FADE_START_MS) {
        fadeTriggered = true;
        overlay.classList.add('is-fading-out');
      }

      if (elapsedMs >= REMOVE_AT_MS) {
        cleanup();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    // Hard safety cleanup in case tab was backgrounded mid-animation
    timers.push(window.setTimeout(() => {
      if (!removed && !skipping) overlay.classList.add('is-fading-out');
    }, FADE_START_MS + 120));
    timers.push(window.setTimeout(cleanup, REMOVE_AT_MS + 350));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountSplash, { once: true });
  } else {
    mountSplash();
  }
})();
