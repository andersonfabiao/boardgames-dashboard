/* ==========================================================================
   MESA DE JOGOS — Opening Splash Controller & PWA Fresh-Load Guard
   Pure Vanilla JS, zero dependencies, self-contained.
   ========================================================================== */

(() => {
  const SPLASH_KEY = 'mesa_splash_seen_v1';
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

      // Clear any Cache Storage entries if present
      if ('caches' in window && window.caches?.keys) {
        try {
          const keys = await window.caches.keys();
          await Promise.all(keys.map((k) => window.caches.delete(k)));
        } catch (_) {}
      }

      // Prime browser cache with fresh index before reloading
      try {
        await fetch(location.href, { cache: 'reload' });
      } catch (_) {}
      window.location.reload();
    } catch (_) {
      // Offline or network hiccup: silently keep working with local page
    } finally {
      checkingFreshness = false;
    }
  }

  // Re-check whenever user re-enters the PWA from background or bfcache
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      checkForFreshBuild(true);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForFreshBuild(false);
    }
  });

  // ========================================================================
  // 2. OPENING SPLASH ANIMATION (once per session, click/tap skip, reduced motion)
  // ========================================================================

  const alreadySeen = safeSessionGet(SPLASH_KEY) === '1';

  if (!alreadySeen) {
    safeSessionSet(SPLASH_KEY, '1');
    document.documentElement.classList.add('mesa-splash-pending', 'mesa-splash-preboot');
  }

  function buildSplashMarkup() {
    return `
      <div class="mesa-splash-stage" aria-hidden="true">
        <div class="mesa-splash-die-scene">
          <div class="mesa-splash-die-shadow"></div>
          <div class="mesa-splash-die-mover">
            <div class="mesa-splash-die-cube">
              <div class="mesa-splash-face mesa-splash-face-6">
                <span class="mesa-splash-pip pip-tl"></span>
                <span class="mesa-splash-pip pip-tr"></span>
                <span class="mesa-splash-pip pip-ml"></span>
                <span class="mesa-splash-pip pip-mr"></span>
                <span class="mesa-splash-pip pip-bl"></span>
                <span class="mesa-splash-pip pip-br"></span>
              </div>
              <div class="mesa-splash-face mesa-splash-face-1">
                <span class="mesa-splash-pip pip-mc"></span>
              </div>
              <div class="mesa-splash-face mesa-splash-face-2">
                <span class="mesa-splash-pip pip-tl"></span>
                <span class="mesa-splash-pip pip-br"></span>
              </div>
              <div class="mesa-splash-face mesa-splash-face-5">
                <span class="mesa-splash-pip pip-tl"></span>
                <span class="mesa-splash-pip pip-tr"></span>
                <span class="mesa-splash-pip pip-mc"></span>
                <span class="mesa-splash-pip pip-bl"></span>
                <span class="mesa-splash-pip pip-br"></span>
              </div>
              <div class="mesa-splash-face mesa-splash-face-3">
                <span class="mesa-splash-pip pip-tl"></span>
                <span class="mesa-splash-pip pip-mc"></span>
                <span class="mesa-splash-pip pip-br"></span>
              </div>
              <div class="mesa-splash-face mesa-splash-face-4">
                <span class="mesa-splash-pip pip-tl"></span>
                <span class="mesa-splash-pip pip-tr"></span>
                <span class="mesa-splash-pip pip-bl"></span>
                <span class="mesa-splash-pip pip-br"></span>
              </div>
            </div>
          </div>
        </div>

        <div class="mesa-splash-cards-wrap">
          <div class="mesa-splash-card mesa-splash-card-1">
            <span class="mesa-splash-card-emblem">I</span>
            <span class="mesa-splash-card-label">ERA I</span>
            <span class="mesa-splash-card-sub"></span>
          </div>
          <div class="mesa-splash-card mesa-splash-card-2">
            <span class="mesa-splash-card-emblem">II</span>
            <span class="mesa-splash-card-label">ERA II</span>
            <span class="mesa-splash-card-sub"></span>
          </div>
          <div class="mesa-splash-card mesa-splash-card-3">
            <span class="mesa-splash-card-emblem">III</span>
            <span class="mesa-splash-card-label">ERA III</span>
            <span class="mesa-splash-card-sub"></span>
          </div>
        </div>
      </div>
    `;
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
      overlay.innerHTML = buildSplashMarkup();
    }

    document.body.prepend(overlay);
    document.documentElement.classList.remove('mesa-splash-preboot');

    const timers = [];
    let removed = false;
    let skipping = false;

    const cleanup = () => {
      if (removed) return;
      removed = true;
      timers.forEach((id) => clearTimeout(id));
      overlay.removeEventListener('pointerdown', skipSplash);
      window.removeEventListener('keydown', onKeySkip);
      document.documentElement.classList.remove('mesa-splash-pending');
      overlay.remove();
    };

    const skipSplash = () => {
      if (removed || skipping) return;
      skipping = true;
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
      // Reduced motion: simple 300ms fade-out only
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!removed) overlay.classList.add('is-reduced-out');
        });
      });
      timers.push(window.setTimeout(cleanup, 330));
      return;
    }

    // Stage 3 (2.4s – 3.0s): fade-out synchronized with card fan lift, then remove from DOM
    timers.push(window.setTimeout(() => {
      if (!removed && !skipping) overlay.classList.add('is-fading-out');
    }, 2400));

    timers.push(window.setTimeout(cleanup, 3040));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountSplash, { once: true });
  } else {
    mountSplash();
  }
})();
