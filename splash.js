/* ==========================================================================
   MESA DE JOGOS — Realistic 3D Dice Opening Splash & PWA Fresh-Load Guard
   Pure Vanilla JS (rAF rigid-body bounce + dynamic face lighting), zero libs.
   ========================================================================== */

(() => {
  const RELOAD_VER_KEY = 'mesa_reloaded_ver_v1';

  const safeSessionGet = (key) => {
    try { return window.sessionStorage.getItem(key); } catch (_) { return null; }
  };
  const safeSessionSet = (key, val) => {
    try { window.sessionStorage.setItem(key, val); } catch (_) {}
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

  // Always show the opening splash on initial load and every page reload
  document.documentElement.classList.add('mesa-splash-pending', 'mesa-splash-preboot');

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

  function buildStatsBackdropMarkup() {
    const isPortrait = window.innerWidth < 680 && window.innerHeight > window.innerWidth;

    if (isPortrait) {
      const topBars = [
        { x: 42, h: 42, d: 0.08, s: 1.15, cls: '' },
        { x: 74, h: 66, d: 0.13, s: 1.32, cls: 'ms-vbar-hi' },
        { x: 106, h: 52, d: 0.18, s: 1.08, cls: '' },
        { x: 138, h: 78, d: 0.23, s: 1.42, cls: 'ms-vbar-sec' },
        { x: 170, h: 58, d: 0.28, s: 1.18, cls: '' },
        { x: 202, h: 46, d: 0.33, s: 1.28, cls: '' },
        { x: 234, h: 72, d: 0.38, s: 1.12, cls: 'ms-vbar-hi' },
        { x: 266, h: 54, d: 0.43, s: 1.36, cls: '' },
        { x: 298, h: 62, d: 0.48, s: 1.22, cls: 'ms-vbar-sec' },
        { x: 330, h: 44, d: 0.53, s: 1.10, cls: '' },
        { x: 362, h: 36, d: 0.58, s: 1.30, cls: '' }
      ].map((b) =>
        `<rect class="ms-vbar ${b.cls}" x="${b.x}" y="${276 - b.h}" width="18" height="${b.h}" rx="3" style="--bar-d:${(b.d * 1.4).toFixed(2)}s;--bar-spd:${(b.s * 1.45).toFixed(2)}s"/>`
      ).join('');

      const pBubbles = [
        { cx: 256, cy: 658, r: 7, d: 0.32, s: 1.5, bx: 5, by: -6, cls: '' },
        { cx: 282, cy: 632, r: 10, d: 0.42, s: 1.8, bx: -6, by: -8, cls: 'ms-bubble-sec' },
        { cx: 312, cy: 648, r: 8, d: 0.52, s: 1.6, bx: 6, by: 5, cls: '' },
        { cx: 336, cy: 606, r: 13, d: 0.62, s: 1.9, bx: -5, by: 7, cls: '' },
        { cx: 364, cy: 626, r: 9, d: 0.72, s: 1.55, bx: 7, by: -5, cls: 'ms-bubble-sec' }
      ].map((b) =>
        `<circle class="ms-bubble ${b.cls}" cx="${b.cx}" cy="${b.cy}" r="${b.r}" style="--bub-d:${(b.d * 1.4).toFixed(2)}s;--bub-spd:${(b.s * 1.45).toFixed(2)}s;--bx:${b.bx}px;--by:${b.by}px"/>`
      ).join('');

      const pNodes = [
        [34, 666, 0.24], [66, 646, 0.36], [98, 654, 0.48],
        [130, 622, 0.60], [162, 632, 0.72], [194, 602, 0.84]
      ].map(([cx, cy, d]) =>
        `<circle class="ms-node" cx="${cx}" cy="${cy}" r="3.2" style="--node-d:${(d * 1.4).toFixed(2)}s"/>`
      ).join('');

      return `
        <div class="mesa-splash-bg-stats" aria-hidden="true">
          <svg class="mesa-splash-stats-svg" viewBox="0 0 420 760" preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="ms-trend-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="currentColor" stop-opacity="0.32"/>
                <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
              </linearGradient>
            </defs>

            <!-- Top-left: Donut rings -->
            <g transform="translate(88, 106)">
              <circle class="ms-ring-track" cx="0" cy="0" r="34" stroke-width="6"/>
              <circle class="ms-ring-arc" cx="0" cy="0" r="34" stroke-width="6"/>
              <circle class="ms-ring-track" cx="0" cy="0" r="24" stroke-width="3.5" opacity="0.5"/>
              <circle class="ms-ring-arc ms-ring-arc-2" cx="0" cy="0" r="24"/>
              <text class="ms-caption" x="0" y="56" text-anchor="middle" font-size="9.5">VITÓRIAS</text>
            </g>

            <!-- Top-right: Horizontal efficiency bars -->
            <g transform="translate(168, 72)">
              <text class="ms-caption" x="0" y="0" font-size="9.5">APROVEITAMENTO</text>
              <rect class="ms-hbar-track" x="0" y="12" width="214" height="11" rx="3"/>
              <rect class="ms-hbar-fill" x="0" y="12" width="168" height="11" rx="3" style="animation-delay:0.18s, 1.35s"/>
              <rect class="ms-hbar-track" x="0" y="32" width="214" height="11" rx="3"/>
              <rect class="ms-hbar-fill ms-hbar-fill-alt" x="0" y="32" width="132" height="11" rx="3" style="animation-delay:0.36s, 1.55s"/>
              <rect class="ms-hbar-track" x="0" y="52" width="214" height="11" rx="3"/>
              <rect class="ms-hbar-fill" x="0" y="52" width="98" height="11" rx="3" style="animation-delay:0.54s, 1.75s"/>
            </g>

            <!-- Upper-mid band: Ranking bars above the dice stage -->
            <g>
              <line class="ms-grid-line" x1="34" y1="212" x2="386" y2="212"/>
              <line class="ms-grid-line" x1="34" y1="244" x2="386" y2="244"/>
              <line class="ms-grid-line" x1="34" y1="276" x2="386" y2="276"/>
              ${topBars}
            </g>

            <!-- Bottom-left: Score evolution trend + live signal + live % -->
            <g>
              <text class="ms-big-pct" id="mesa-splash-pct" x="32" y="576" font-size="30">0%</text>
              <text class="ms-caption" x="32" y="594" font-size="9">EVOLUÇÃO DE PONTOS</text>
              <path class="ms-trend-area" d="M34 666 L66 646 L98 654 L130 622 L162 632 L194 602 L194 692 L34 692 Z"/>
              <path class="ms-trend-line" d="M34 666 L66 646 L98 654 L130 622 L162 632 L194 602"/>
              <path class="ms-trend-signal" d="M34 666 L66 646 L98 654 L130 622 L162 632 L194 602"/>
              <path class="ms-trend-ma" d="M34 662 C88 648, 138 628, 194 608"/>
              ${pNodes}
              <line class="ms-grid-line" x1="32" y1="692" x2="202" y2="692"/>
            </g>

            <!-- Bottom-right: Quadrant bubble scatter -->
            <g>
              <text class="ms-caption" x="236" y="576" font-size="9">VOLUME × EFICIÊNCIA</text>
              <line class="ms-grid-line" x1="236" y1="692" x2="386" y2="692"/>
              <line class="ms-grid-line" x1="236" y1="590" x2="236" y2="692"/>
              <line class="ms-grid-dash" x1="311" y1="590" x2="311" y2="692"/>
              <line class="ms-grid-dash" x1="236" y1="641" x2="386" y2="641"/>
              ${pBubbles}
            </g>
          </svg>
        </div>
      `;
    }

    const vBars = [
      { x: 118, h: 68, d: 0.08, s: 1.15, cls: '' },
      { x: 162, h: 112, d: 0.13, s: 1.32, cls: '' },
      { x: 206, h: 92, d: 0.18, s: 1.08, cls: '' },
      { x: 250, h: 152, d: 0.23, s: 1.42, cls: 'ms-vbar-hi' },
      { x: 294, h: 126, d: 0.28, s: 1.18, cls: '' },
      { x: 338, h: 104, d: 0.33, s: 1.28, cls: 'ms-vbar-sec' },
      { x: 646, h: 146, d: 0.22, s: 1.22, cls: 'ms-vbar-hi' },
      { x: 690, h: 118, d: 0.27, s: 1.36, cls: '' },
      { x: 734, h: 88, d: 0.32, s: 1.10, cls: '' },
      { x: 778, h: 132, d: 0.37, s: 1.30, cls: 'ms-vbar-sec' },
      { x: 822, h: 96, d: 0.42, s: 1.16, cls: '' },
      { x: 866, h: 74, d: 0.47, s: 1.38, cls: '' }
    ];

    const vBarsSvg = vBars.map((b) =>
      `<rect class="ms-vbar ${b.cls}" x="${b.x}" y="${392 - b.h}" width="26" height="${b.h}" rx="4" style="--bar-d:${(b.d * 1.4).toFixed(2)}s;--bar-spd:${(b.s * 1.45).toFixed(2)}s"/>`
    ).join('');

    const bubbles = [
      { cx: 706, cy: 562, r: 9, d: 0.32, s: 1.5, bx: 7, by: -8, cls: '' },
      { cx: 744, cy: 526, r: 14, d: 0.42, s: 1.8, bx: -8, by: -9, cls: 'ms-bubble-sec' },
      { cx: 786, cy: 552, r: 10, d: 0.52, s: 1.6, bx: 8, by: 6, cls: '' },
      { cx: 818, cy: 498, r: 17, d: 0.62, s: 1.9, bx: -7, by: 8, cls: '' },
      { cx: 856, cy: 534, r: 12, d: 0.72, s: 1.55, bx: 9, by: -6, cls: 'ms-bubble-sec' },
      { cx: 892, cy: 472, r: 11, d: 0.80, s: 1.7, bx: -6, by: -7, cls: '' }
    ];
    const bubblesSvg = bubbles.map((b) =>
      `<circle class="ms-bubble ${b.cls}" cx="${b.cx}" cy="${b.cy}" r="${b.r}" style="--bub-d:${(b.d * 1.4).toFixed(2)}s;--bub-spd:${(b.s * 1.45).toFixed(2)}s;--bx:${b.bx}px;--by:${b.by}px"/>`
    ).join('');

    const trendNodes = [
      [112, 578, 0.24], [164, 548, 0.36], [218, 560, 0.48],
      [272, 514, 0.60], [326, 528, 0.72], [380, 488, 0.84], [434, 496, 0.96]
    ].map(([cx, cy, d]) =>
      `<circle class="ms-node" cx="${cx}" cy="${cy}" r="3.8" style="--node-d:${(d * 1.4).toFixed(2)}s"/>`
    ).join('');

    return `
      <div class="mesa-splash-bg-stats" aria-hidden="true">
        <svg class="mesa-splash-stats-svg" viewBox="0 0 1000 680" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="ms-trend-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="currentColor" stop-opacity="0.32"/>
              <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
            </linearGradient>
          </defs>

          <!-- Subtle infographic grid -->
          <g>
            <line class="ms-grid-line" x1="88" y1="224" x2="912" y2="224"/>
            <line class="ms-grid-line" x1="88" y1="280" x2="912" y2="280"/>
            <line class="ms-grid-line" x1="88" y1="336" x2="912" y2="336"/>
            <line class="ms-grid-line" x1="88" y1="392" x2="912" y2="392"/>
          </g>

          <!-- Top-left: Donut / radial rings (Fatias da vitória) -->
          <g transform="translate(178, 118)">
            <circle class="ms-ring-track" cx="0" cy="0" r="42"/>
            <circle class="ms-ring-arc" cx="0" cy="0" r="42"/>
            <circle class="ms-ring-track" cx="0" cy="0" r="30" stroke-width="4" opacity="0.5"/>
            <circle class="ms-ring-arc ms-ring-arc-2" cx="0" cy="0" r="30"/>
            <text class="ms-caption" x="0" y="68" text-anchor="middle">VITÓRIAS</text>
          </g>

          <g transform="translate(306, 118)">
            <circle class="ms-ring-track" cx="0" cy="0" r="34" stroke-width="5"/>
            <circle class="ms-ring-arc" cx="0" cy="0" r="34" stroke-width="5" style="animation-delay:0.35s, 1.45s"/>
            <text class="ms-caption" x="0" y="68" text-anchor="middle">PÓDIO</text>
          </g>

          <!-- Top-right: Horizontal efficiency bars (Taxa de aproveitamento) -->
          <g transform="translate(620, 74)">
            <text class="ms-caption" x="0" y="0">APROVEITAMENTO</text>
            <rect class="ms-hbar-track" x="0" y="14" width="272" height="14" rx="4"/>
            <rect class="ms-hbar-fill" x="0" y="14" width="214" height="14" rx="4" style="animation-delay:0.18s, 1.35s"/>
            <rect class="ms-hbar-track" x="0" y="40" width="272" height="14" rx="4"/>
            <rect class="ms-hbar-fill ms-hbar-fill-alt" x="0" y="40" width="168" height="14" rx="4" style="animation-delay:0.36s, 1.55s"/>
            <rect class="ms-hbar-track" x="0" y="66" width="272" height="14" rx="4"/>
            <rect class="ms-hbar-fill" x="0" y="66" width="128" height="14" rx="4" style="animation-delay:0.54s, 1.75s"/>
          </g>

          <!-- Middle left & right bands: Vertical ranking bars (kept clear of center dice stage) -->
          <g>
            ${vBarsSvg}
          </g>

          <!-- Bottom-left: Score evolution line + live signal + live KPI % readout -->
          <g>
            <text class="ms-big-pct" id="mesa-splash-pct" x="108" y="476">0%</text>
            <text class="ms-caption" x="196" y="468">EVOLUÇÃO DE PONTOS</text>
            <path class="ms-trend-area" d="M112 578 L164 548 L218 560 L272 514 L326 528 L380 488 L434 496 L434 612 L112 612 Z"/>
            <path class="ms-trend-line" d="M112 578 L164 548 L218 560 L272 514 L326 528 L380 488 L434 496"/>
            <path class="ms-trend-signal" d="M112 578 L164 548 L218 560 L272 514 L326 528 L380 488 L434 496"/>
            <path class="ms-trend-ma" d="M112 572 C190 554, 286 526, 434 498"/>
            ${trendNodes}
            <line class="ms-grid-line" x1="106" y1="612" x2="444" y2="612"/>
          </g>

          <!-- Bottom-right: Quadrant Volume x Efficiency bubble scatter -->
          <g>
            <text class="ms-caption" x="676" y="454">VOLUME × EFICIÊNCIA</text>
            <line class="ms-grid-line" x1="676" y1="612" x2="914" y2="612"/>
            <line class="ms-grid-line" x1="676" y1="468" x2="676" y2="612"/>
            <line class="ms-grid-dash" x1="795" y1="468" x2="795" y2="612"/>
            <line class="ms-grid-dash" x1="676" y1="540" x2="914" y2="540"/>
            ${bubblesSvg}
          </g>
        </svg>
      </div>
    `;
  }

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

    const overlay = document.createElement('div');
    overlay.className = 'mesa-splash';
    overlay.id = 'mesa-splash';
    overlay.setAttribute('role', 'presentation');
    overlay.setAttribute('aria-hidden', 'true');

    const reqGameParam = (new URLSearchParams(location.search).get('game') || '').toLowerCase();
    overlay.dataset.splashTheme = reqGameParam.includes('wonder')
      ? 'seven-wonders'
      : (reqGameParam.includes('austria') || reqGameParam.includes('grand') || reqGameParam.includes('hotel'))
        ? 'grand-austria'
        : 'azul';

    const reducedMotion = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    if (reducedMotion) {
      overlay.classList.add('is-reduced');
    } else {
      overlay.innerHTML = `
        ${buildStatsBackdropMarkup()}
        <div class="mesa-splash-stage" aria-hidden="true">
          ${buildDieMarkup(2, 'mesa-die-variant-dark')}
          ${buildDieMarkup(1, 'mesa-die-variant-ivory')}
          <div class="mesa-splash-tagline">
            <span class="mesa-splash-phrase">
              <span class="mesa-splash-word-mask"><span class="mesa-splash-word" style="--wd:1.15s">Cada</span></span>
              <span class="mesa-splash-word-mask"><span class="mesa-splash-word" style="--wd:1.38s">jogatina</span></span>
              <span class="mesa-splash-word-mask"><span class="mesa-splash-word" style="--wd:1.61s">vira</span></span>
              <span class="mesa-splash-word-mask"><span class="mesa-splash-word mesa-splash-word-accent" style="--wd:1.84s">história!</span></span>
            </span>
            <span class="mesa-splash-phrase-line" aria-hidden="true"></span>
            <div class="mesa-shuffle-loader" id="mesa-shuffle-loader" aria-hidden="true">
              <span class="mesa-shuffle-block" data-idx="0"></span>
              <span class="mesa-shuffle-block" data-idx="1"></span>
              <span class="mesa-shuffle-block" data-idx="2"></span>
              <span class="mesa-shuffle-block" data-idx="3"></span>
              <span class="mesa-shuffle-block" data-idx="4"></span>
            </div>
          </div>
        </div>
      `;
    }

    document.body.prepend(overlay);
    document.documentElement.classList.remove('mesa-splash-preboot');

    let rafId = 0;
    const timers = [];
    let removed = false;
    let skipping = false;

    const notifyOverlayClear = () => {
      try { window.dispatchEvent(new CustomEvent('mesa:overlay-clear')); } catch (_) {}
    };

    const cleanup = () => {
      if (removed) return;
      removed = true;
      if (rafId) cancelAnimationFrame(rafId);
      timers.forEach((id) => clearTimeout(id));
      overlay.removeEventListener('pointerdown', skipSplash);
      window.removeEventListener('keydown', onKeySkip);
      document.documentElement.classList.remove('mesa-splash-pending');
      overlay.remove();
      notifyOverlayClear();
    };

    const skipSplash = () => {
      if (removed || skipping) return;
      skipping = true;
      if (rafId) cancelAnimationFrame(rafId);
      timers.forEach((id) => clearTimeout(id));
      overlay.classList.remove('is-fading-out');
      overlay.classList.add('is-skipping');
      notifyOverlayClear();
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
        rollDuration: 2.35,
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
        bounce: createBounceSolver({ h0: 154, vy0: 100, gravity: 904, restitution: 0.50, bounces: 3 })
      },
      {
        id: 1,
        delay: 0.20,
        rollDuration: 2.18,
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
        bounce: createBounceSolver({ h0: 132, vy0: 72, gravity: 932, restitution: 0.47, bounces: 3 })
      }
    ];

    const diceNodes = diceConfigs.map((cfg) => {
      const mover = overlay.querySelector(`#mesa-mover-${cfg.id}`);
      const cube = overlay.querySelector(`#mesa-cube-${cfg.id}`);
      const shadow = overlay.querySelector(`#mesa-shadow-${cfg.id}`);
      const shades = [...cube.querySelectorAll('.mesa-die-shade')];
      return { cfg, mover, cube, shadow, shades };
    });

    const pctEl = overlay.querySelector('#mesa-splash-pct');
    const startTime = performance.now();
    const FADE_START_MS = 4350;
    const REMOVE_AT_MS = 5120;
    let fadeTriggered = false;

    const tick = (now) => {
      if (removed || skipping) return;
      const elapsedMs = now - startTime;
      const elapsed = elapsedMs / 1000;

      if (pctEl) {
        const pProg = Math.min(1, elapsed / 2.1);
        const basePct = (1 - Math.pow(1 - pProg, 3)) * 84;
        const liveWave = elapsed > 1.5 ? Math.sin((elapsed - 1.5) * 3.0) * 5.5 : 0;
        const pVal = Math.max(0, Math.min(99, Math.round(basePct + liveWave)));
        pctEl.textContent = `${pVal}%`;
      }

      for (let i = 0; i < diceNodes.length; i++) {
        const { cfg, mover, cube, shadow, shades } = diceNodes[i];
        const t = elapsed - cfg.delay;

        if (t <= 0) {
          mover.style.opacity = '0';
          shadow.style.opacity = '0';
          continue;
        }

        // Smooth fade-in as the die enters frame
        const enterOpacity = Math.min(1, t / 0.18);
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
        notifyOverlayClear();
      }

      if (elapsedMs >= REMOVE_AT_MS) {
        cleanup();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    // Hover.dev-style Shuffle Loader: 5 rounded tiles rhythmically lift, swap slots & settle
    const shuffleBlocks = [...overlay.querySelectorAll('.mesa-shuffle-block')];
    if (shuffleBlocks.length === 5) {
      const PITCH = 18; // 10px block + 8px gap
      const order = [0, 1, 2, 3, 4]; // slot -> block index
      const pairs = [
        [1, 3], [0, 2], [2, 4], [1, 4], [0, 3], [2, 3], [0, 4], [1, 2]
      ];
      let stepIdx = 0;

      const placeBlock = (blockEl, slot, y = 0, scale = 1) => {
        blockEl.style.transform = `translate3d(${slot * PITCH}px, ${y}px, 0) scale(${scale})`;
      };

      // Initial resting positions
      order.forEach((bIdx, slot) => placeBlock(shuffleBlocks[bIdx], slot, 0, 1));

      const runShuffleStep = () => {
        if (removed || skipping) return;
        const [slotA, slotB] = pairs[stepIdx % pairs.length];
        stepIdx++;
        const blockA = shuffleBlocks[order[slotA]];
        const blockB = shuffleBlocks[order[slotB]];

        // 1. Lift A up & drop B down
        blockA.classList.add('is-swapping');
        blockB.classList.add('is-swapping');
        placeBlock(blockA, slotA, -11, 1.15);
        placeBlock(blockB, slotB, 11, 1.15);

        // 2. Cross horizontally into each other's slot
        timers.push(window.setTimeout(() => {
          if (removed || skipping) return;
          const tmp = order[slotA];
          order[slotA] = order[slotB];
          order[slotB] = tmp;
          placeBlock(blockA, slotB, -11, 1.15);
          placeBlock(blockB, slotA, 11, 1.15);
        }, 145));

        // 3. Settle cleanly back into the line
        timers.push(window.setTimeout(() => {
          if (removed || skipping) return;
          placeBlock(blockA, slotB, 0, 1);
          placeBlock(blockB, slotA, 0, 1);
          blockA.classList.remove('is-swapping');
          blockB.classList.remove('is-swapping');
        }, 325));

        // 4. Queue next swap smoothly
        timers.push(window.setTimeout(runShuffleStep, 540));
      };

      timers.push(window.setTimeout(runShuffleStep, 1250));
    }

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
