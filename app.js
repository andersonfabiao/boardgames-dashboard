/* ==========================================================================
   MESA DE JOGOS — Core State, Filters, KPIs, Tabs & Lazy-Render Engine
   ========================================================================== */

(() => {
  const DATA_URL = './data/partidas.json';
  const SUPABASE_CONFIG = window.BOARDGAMES_SUPABASE || {};

  // Capture auth callback params BEFORE Supabase JS consumes/clears location.hash
  function parseAuthParamsFromUrl() {
    const query = new URLSearchParams(location.search);
    const hashStr = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
    const hash = new URLSearchParams(hashStr);
    const get = (k) => query.get(k) || hash.get(k) || '';
    const error = get('error');
    const errorCode = get('error_code');
    const errorDescription = get('error_description');
    const code = query.get('code') || '';
    const tokenHash = query.get('token_hash') || '';
    const type = query.get('type') || hash.get('type') || '';
    const hasAccessToken = Boolean(hash.get('access_token'));
    return {
      error,
      errorCode,
      errorDescription,
      code,
      tokenHash,
      type,
      hasCallback: Boolean(error || code || tokenHash || hasAccessToken)
    };
  }

  const initialAuthUrl = parseAuthParamsFromUrl();

  const supabaseClient = SUPABASE_CONFIG.url && SUPABASE_CONFIG.publishableKey && window.supabase?.createClient
    ? window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.publishableKey, {
        auth: {
          flowType: 'implicit',
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true
        }
      })
    : null;
  const STORE_KEY = 'boardgames-dashboard.local-matches.v2';
  const LEGACY_STORE_KEY = 'boardgames-dashboard.matches.v1';
  const PLAYERS_STORE_KEY = 'boardgames-dashboard.players.v1';
  const COLOR_MODE_KEY = 'boardgames-dashboard.color-mode.v1';

  // Color-blind-safe harmonized palettes (Okabe-Ito inspired, 8 distinct hues)
  const AZUL_PALETTE = ['#0f4c81', '#e69f00', '#009e73', '#d55e00', '#56b4e9', '#cc79a7', '#3b5b92', '#8c6d46'];
  const WONDERS_PALETTE = ['#e6b84c', '#4cb274', '#4fa3e0', '#e06658', '#b07cd8', '#e5924c', '#3bb3a9', '#c2a67d'];
  const AUSTRIA_PALETTE = ['#e5a93c', '#e05a52', '#49b87a', '#5da7e0', '#d182b6', '#e68c45', '#46bfb5', '#c8b18e'];
  const SUPPORTED_GAMES = ['Azul', '7 Wonders', 'Grand Austria Hotel'];

  const CATEGORY_META = [
    ['military', 'Militar',  '#d55e00'],
    ['coins',    'Moedas',   '#e69f00'],
    ['base',     'Base',     '#a67443'],
    ['civilian', 'Civil',    '#2b7bba'],
    ['trade',    'Comércio', '#d4a72c'],
    ['guilds',   'Guildas',  '#9b6bc2'],
    ['science',  'Ciência',  '#2a9d6f']
  ];

  // Grand Austria Hotel official scoring breakdown (matching Grand_Austria_Hotel_-_Scoresheets.png)
  const AUSTRIA_CATEGORY_META = [
    ['emperor',   'Imperador',       '#c9a24b'],
    ['politics',  'Política',        '#7b9bb8'],
    ['track',     'Trilha (PV)',     '#e5a93c'],
    ['staff',     'Funcionários',    '#b8834b'],
    ['rooms',     'Quartos',         '#8f8596'],
    ['leftovers', 'Coroas/Cozinha',  '#49a868'],
    ['cafe',      'Café (-5)',       '#c94038']
  ];

  // Inline Lucide-style SVG icon map (zero text-glyph icons)
  const ICONS = {
    trophy: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
    crown: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/></svg>',
    flame: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
    chart: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    target: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
    pin: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    spark: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>',
    chevron: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
    trash: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    landmark: '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>'
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
  const formatDecimal = (value, digits = 1) => Number(value || 0).toFixed(digits).replace('.', ',');
  const finiteCoordinate = (value) => value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
  const isCompactViewport = () => window.innerWidth < 560;
  const savedColorMode = () => {
    try {
      const m = localStorage.getItem(COLOR_MODE_KEY);
      return m === 'light' || m === 'dark' ? m : null;
    } catch (_) { return null; }
  };

  const state = {
    seedMatches: [],
    localMatches: [],
    allMatches: [],
    currentMatches: [],
    registeredPlayers: [],
    localPlayers: [],
    playersTableAvailable: false,
    activeGame: 'Azul',
    colorMode: savedColorMode(), // null = iconic default per game (Azul light, 7 Wonders dark)
    activeTab: 'overview',
    renderedTabs: new Set(),
    adminUser: null,
    signedInUser: null,
    databaseOnline: false,
    chartInstances: {},
    playerColorMap: new Map(),
    winrateMinGames: 1,
    scoreViewMode: 'dumbbell',
    trendWindow: '20',
    shareViewMode: 'primary',
    wondersRadarMode: 'radar',
    historyPage: 1,
    historyPageSize: '20',
    historySearch: '',
    historySort: 'date-desc',
    toastTimer: null
  };

  const BG = window.BG = {
    DATA_URL,
    STORE_KEY,
    LEGACY_STORE_KEY,
    PLAYERS_STORE_KEY,
    SUPPORTED_GAMES,
    CATEGORY_META,
    AUSTRIA_CATEGORY_META,
    ICONS,
    supabaseClient,
    state,
    $,
    $$,
    escapeHtml,
    number,
    formatDecimal,
    finiteCoordinate,
    isCompactViewport,
    charts: {},
    views: {}
  };

  BG.gameMatches = () => state.allMatches.filter((m) => m.game === state.activeGame);
  BG.uniquePlayers = (matches) => [...new Set(matches.flatMap((m) => m.players.map((p) => p.name).filter(Boolean)))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  BG.allKnownPlayers = () => {
    const byKey = new Map();
    const sources = [
      ...BG.uniquePlayers(state.allMatches),
      ...(state.registeredPlayers || []),
      ...(state.localPlayers || [])
    ];
    for (const raw of sources) {
      const name = String(raw || '').trim().replace(/\s+/g, ' ');
      if (!name) continue;
      const key = name.toLocaleLowerCase('pt-BR');
      if (!byKey.has(key)) byKey.set(key, name);
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  };
  BG.persistLocalPlayers = () => {
    try {
      localStorage.setItem(PLAYERS_STORE_KEY, JSON.stringify(state.localPlayers));
    } catch (_) {}
  };
  BG.uniqueSortedValues = (matches, key) => [...new Set(matches.map((m) => String(m[key] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  BG.themeKeyForGame = (game = state.activeGame) => {
    if (game === '7 Wonders') return 'seven-wonders';
    if (game === 'Grand Austria Hotel') return 'grand-austria';
    return 'azul';
  };

  BG.getEffectiveMode = () => state.colorMode || 'dark';

  BG.getThemeConfig = () => {
    const isAzul = state.activeGame === 'Azul';
    const isAustria = state.activeGame === 'Grand Austria Hotel';
    const isDark = BG.getEffectiveMode() === 'dark';
    if (isAustria && isDark) {
      return {
        isAzul: false,
        isAustria: true,
        isDark: true,
        palette: AUSTRIA_PALETTE,
        text: '#f5e9da',
        muted: '#ccb29a',
        grid: 'rgba(229, 169, 60, 0.13)',
        surface: '#251518',
        track: 'rgba(229, 169, 60, 0.17)',
        tooltipBg: '#180c0d',
        tooltipTitle: '#fce29d',
        tooltipBody: '#f5e9da',
        tooltipBorder: '#d48924',
        centerNumber: '#f5cf7b',
        centerLabel: '#ccb29a',
        barPrimary: '#b8322a',
        barPrimaryEnd: '#e5a93c',
        barSecondary: '#49b87a',
        barLocation: '#d48924',
        refLine: 'rgba(243, 200, 106, 0.74)',
        refBg: '#d48924',
        refText: '#1c0c0d',
        areaTop: 'rgba(214, 69, 65, 0.25)',
        areaBottom: 'rgba(214, 69, 65, 0.0)',
        radarPrimary: '#e5a93c',
        radarPrimaryFill: 'rgba(229, 169, 60, 0.28)',
        radarSecondary: '#e05a52',
        radarSecondaryFill: 'rgba(224, 90, 82, 0.16)',
        dumbbellTrack: 'rgba(229, 169, 60, 0.30)',
        dumbbellMin: '#ae927b',
        dumbbellMax: '#49b87a'
      };
    }
    if (isAustria && !isDark) {
      return {
        isAzul: false,
        isAustria: true,
        isDark: false,
        palette: ['#9e221e', '#b87a14', '#1f7a4c', '#26619c', '#88438e', '#c76121', '#1c7c77', '#6a5244'],
        text: '#2c1816',
        muted: '#705348',
        grid: 'rgba(158, 34, 30, 0.11)',
        surface: '#fffdf9',
        track: '#ebdcca',
        tooltipBg: '#241112',
        tooltipTitle: '#fce29d',
        tooltipBody: '#f5e9da',
        tooltipBorder: '#b87a14',
        centerNumber: '#9e221e',
        centerLabel: '#705348',
        barPrimary: '#9e221e',
        barPrimaryEnd: '#c9861f',
        barSecondary: '#1f7a4c',
        barLocation: '#9e221e',
        refLine: 'rgba(158, 34, 30, 0.72)',
        refBg: '#9e221e',
        refText: '#ffffff',
        areaTop: 'rgba(158, 34, 30, 0.20)',
        areaBottom: 'rgba(158, 34, 30, 0.0)',
        radarPrimary: '#9e221e',
        radarPrimaryFill: 'rgba(158, 34, 30, 0.22)',
        radarSecondary: '#b87a14',
        radarSecondaryFill: 'rgba(184, 122, 20, 0.14)',
        dumbbellTrack: '#dfcab2',
        dumbbellMin: '#8f7264',
        dumbbellMax: '#1f7a4c'
      };
    }
    if (!isAzul && isDark) {
      return {
        isAzul: false,
        isDark: true,
        palette: WONDERS_PALETTE,
        text: '#efe4d0',
        muted: '#b9a684',
        grid: 'rgba(224, 175, 82, 0.12)',
        surface: '#1f1913',
        track: 'rgba(224, 175, 82, 0.16)',
        tooltipBg: '#16110b',
        tooltipTitle: '#f7db94',
        tooltipBody: '#efe4d0',
        tooltipBorder: '#c9973e',
        centerNumber: '#f5d68e',
        centerLabel: '#b9a684',
        barPrimary: '#b8945e',
        barPrimaryEnd: '#e6be67',
        barSecondary: '#4cb274',
        barLocation: '#c99235',
        refLine: 'rgba(240, 201, 117, 0.72)',
        refBg: '#d9a74a',
        refText: '#1a1309',
        areaTop: 'rgba(224, 175, 82, 0.24)',
        areaBottom: 'rgba(224, 175, 82, 0.0)',
        radarPrimary: '#e6be67',
        radarPrimaryFill: 'rgba(230, 190, 103, 0.26)',
        radarSecondary: '#4cb274',
        radarSecondaryFill: 'rgba(76, 178, 116, 0.14)',
        dumbbellTrack: 'rgba(224, 175, 82, 0.28)',
        dumbbellMin: '#9d8a6c',
        dumbbellMax: '#4cb274'
      };
    }
    if (!isAzul && !isDark) {
      return {
        isAzul: false,
        isDark: false,
        palette: ['#9a6417', '#247249', '#2563a6', '#b8322a', '#7c4da0', '#c26d1f', '#1d7a74', '#6b583e'],
        text: '#2c2114',
        muted: '#69563c',
        grid: 'rgba(154, 100, 23, 0.11)',
        surface: '#fffdf8',
        track: '#e8decb',
        tooltipBg: '#23190d',
        tooltipTitle: '#f7db94',
        tooltipBody: '#efe4d0',
        tooltipBorder: '#b8832c',
        centerNumber: '#8a5710',
        centerLabel: '#69563c',
        barPrimary: '#9a6417',
        barPrimaryEnd: '#c9861f',
        barSecondary: '#247249',
        barLocation: '#9a6417',
        refLine: 'rgba(184, 50, 42, 0.72)',
        refBg: '#b8322a',
        refText: '#ffffff',
        areaTop: 'rgba(154, 100, 23, 0.20)',
        areaBottom: 'rgba(154, 100, 23, 0.0)',
        radarPrimary: '#9a6417',
        radarPrimaryFill: 'rgba(154, 100, 23, 0.22)',
        radarSecondary: '#247249',
        radarSecondaryFill: 'rgba(36, 114, 73, 0.14)',
        dumbbellTrack: 'rgba(154, 100, 23, 0.24)',
        dumbbellMin: '#7e694d',
        dumbbellMax: '#247249'
      };
    }
    if (isDark) {
      return {
        isAzul: true,
        isDark: true,
        palette: ['#4aa3e3', '#f2b441', '#2dd4bf', '#f87171', '#818cf8', '#f472b6', '#38bdf8', '#c084fc'],
        text: '#e2ecf6',
        muted: '#94abc2',
        grid: 'rgba(125, 196, 232, 0.12)',
        surface: '#122134',
        track: 'rgba(125, 196, 232, 0.14)',
        tooltipBg: '#091320',
        tooltipTitle: '#f8fbff',
        tooltipBody: '#cfe3f5',
        tooltipBorder: '#3b82b8',
        centerNumber: '#7cc4fa',
        centerLabel: '#94abc2',
        barPrimary: '#2b7cc2',
        barPrimaryEnd: '#2dd4bf',
        barSecondary: '#f2b441',
        barLocation: '#3b8ec9',
        refLine: 'rgba(248, 113, 113, 0.78)',
        refBg: '#dc4c4c',
        refText: '#ffffff',
        areaTop: 'rgba(74, 163, 227, 0.28)',
        areaBottom: 'rgba(74, 163, 227, 0.0)',
        radarPrimary: '#4aa3e3',
        radarPrimaryFill: 'rgba(74, 163, 227, 0.26)',
        radarSecondary: '#f2b441',
        radarSecondaryFill: 'rgba(242, 180, 65, 0.16)',
        dumbbellTrack: 'rgba(125, 196, 232, 0.26)',
        dumbbellMin: '#7d98b3',
        dumbbellMax: '#f2b441'
      };
    }
    return {
      isAzul: true,
      isDark: false,
      palette: AZUL_PALETTE,
      text: '#1e293b',
      muted: '#64748b',
      grid: 'rgba(15, 76, 129, 0.08)',
      surface: '#ffffff',
      track: '#e6edf5',
      tooltipBg: '#0c233a',
      tooltipTitle: '#f8fafc',
      tooltipBody: '#cbd5e1',
      tooltipBorder: '#2a6f9e',
      centerNumber: '#0f4c81',
      centerLabel: '#64748b',
      barPrimary: '#0f4c81',
      barPrimaryEnd: '#0ea5a4',
      barSecondary: '#e69f00',
      barLocation: '#166ea8',
      refLine: 'rgba(213, 94, 0, 0.72)',
      refBg: '#d55e00',
      refText: '#ffffff',
      areaTop: 'rgba(15, 76, 129, 0.20)',
      areaBottom: 'rgba(15, 76, 129, 0.0)',
      radarPrimary: '#0f4c81',
      radarPrimaryFill: 'rgba(15, 76, 129, 0.22)',
      radarSecondary: '#e69f00',
      radarSecondaryFill: 'rgba(230, 159, 0, 0.16)',
      dumbbellTrack: 'rgba(15, 76, 129, 0.22)',
      dumbbellMin: '#64748b',
      dumbbellMax: '#e69f00'
    };
  };

  // Consistent color per player across EVERY chart for the active game
  BG.rebuildPlayerColorMap = () => {
    const theme = BG.getThemeConfig();
    const base = BG.gameMatches();
    // Order by total games played descending so regular players always claim the most distinct primary hues
    const counts = new Map();
    for (const m of base) {
      for (const p of m.players) counts.set(p.name, (counts.get(p.name) || 0) + 1);
    }
    const ordered = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
      .map(([name]) => name);
    state.playerColorMap = new Map();
    ordered.forEach((name, idx) => {
      state.playerColorMap.set(name, theme.palette[idx % theme.palette.length]);
    });
  };

  BG.getPlayerColor = (name) => {
    const theme = BG.getThemeConfig();
    if (state.playerColorMap.has(name)) return state.playerColorMap.get(name);
    let hash = 0;
    for (let i = 0; i < String(name).length; i++) hash = (hash * 31 + String(name).charCodeAt(i)) >>> 0;
    return theme.palette[hash % theme.palette.length];
  };

  BG.showToast = (message, durationMs) => {
    const stack = $('#toast');
    if (!stack) return;
    const text = String(message || '').trim();
    if (!text) return;
    const ms = durationMs || (text.length > 65 ? 5500 : 3400);

    const isError = /não foi possível|não consegui|erro|expirou|indisponível|não tem acesso/i.test(text);
    const isSuccess = !isError && /!|ativado|salva|importada|cadastrado|atualizado/i.test(text);
    const tone = isError ? 'is-error' : isSuccess ? 'is-success' : 'is-info';
    const iconSvg = isError
      ? '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
      : isSuccess
        ? '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
        : '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';

    // Cap visible stack to 3 notifications cleanly
    const existing = [...stack.querySelectorAll('.toast-item:not(.is-leaving)')];
    while (existing.length >= 3) {
      const oldest = existing.shift();
      oldest?.remove();
    }

    const item = document.createElement('div');
    item.className = `toast-item ${tone}`;
    item.setAttribute('role', 'status');
    item.style.setProperty('--toast-ms', `${ms}ms`);
    item.innerHTML = `
      <span class="toast-icon">${iconSvg}</span>
      <span class="toast-text">${escapeHtml(text)}</span>
      <button type="button" class="toast-close" aria-label="Fechar notificação">
        <svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
      <span class="toast-progress" aria-hidden="true"></span>
    `;

    let remaining = ms;
    let startedAt = performance.now();
    let timerId = null;
    let dismissed = false;

    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      if (timerId) clearTimeout(timerId);
      item.classList.add('is-leaving');
      window.setTimeout(() => item.remove(), 250);
    };

    const scheduleDismiss = (delay) => {
      if (timerId) clearTimeout(timerId);
      startedAt = performance.now();
      timerId = window.setTimeout(dismiss, Math.max(200, delay));
    };

    item.addEventListener('mouseenter', () => {
      if (dismissed) return;
      if (timerId) clearTimeout(timerId);
      remaining = Math.max(250, remaining - (performance.now() - startedAt));
    });
    item.addEventListener('mouseleave', () => {
      if (!dismissed) scheduleDismiss(remaining);
    });
    item.querySelector('.toast-close')?.addEventListener('click', dismiss);

    stack.appendChild(item);
    scheduleDismiss(ms);
  };

  BG.normalizeMatches = (list) => {
    if (!Array.isArray(list)) throw new Error('O arquivo de dados precisa conter uma lista de partidas.');
    return list.filter((m) => m && SUPPORTED_GAMES.includes(m.game) && Array.isArray(m.players)).map((m, i) => ({
      id: String(m.id || `${m.game}-${m.date || 'sem-data'}-${i}`),
      game: m.game,
      date: m.date || m.match_date || '',
      variant: m.variant || (m.game === 'Azul' ? 'Padrão' : m.game === 'Grand Austria Hotel' ? 'Base' : 'A'),
      venue: m.venue || '',
      city: m.city || '',
      latitude: finiteCoordinate(m.latitude),
      longitude: finiteCoordinate(m.longitude),
      players: m.players.map((p) => ({
        name: String(p.name || '').trim(),
        score: number(p.score),
        rank: number(p.rank),
        won: Boolean(p.won),
        wonder: p.wonder || '',
        relativeScore: number(p.relativeScore),
        categories: p.categories || {}
      })).filter((p) => p.name)
    }));
  };

  BG.playerSummary = (matches) => {
    const result = new Map();
    for (const match of matches) {
      for (const p of match.players) {
        const cur = result.get(p.name) || { name: p.name, played: 0, wins: 0, seconds: 0, podiums: 0, scores: [] };
        cur.played++;
        if (p.won) cur.wins++;
        else if (p.rank === 2) cur.seconds++;
        if (p.won || (p.rank > 0 && p.rank <= 2)) cur.podiums++;
        cur.scores.push(p.score);
        result.set(p.name, cur);
      }
    }
    return [...result.values()].map((p) => {
      const sum = p.scores.reduce((a, b) => a + b, 0);
      return {
        ...p,
        winRate: p.played ? (p.wins / p.played) * 100 : 0,
        secondRate: p.played ? (p.seconds / p.played) * 100 : 0,
        podiumRate: p.played ? (p.podiums / p.played) * 100 : 0,
        average: p.scores.length ? sum / p.scores.length : 0,
        best: Math.max(...p.scores),
        worst: Math.min(...p.scores)
      };
    });
  };

  BG.applyTheme = (triggerFlash = false) => {
    const themeKey = BG.themeKeyForGame(state.activeGame);
    const mode = BG.getEffectiveMode();
    document.body.dataset.theme = themeKey;
    document.body.dataset.mode = mode;

    const meta = $('#theme-color-meta');
    if (meta) {
      const themeColors = {
        azul: mode === 'dark' ? '#0b1522' : '#0f4c81',
        'seven-wonders': mode === 'dark' ? '#120f0b' : '#f8f3e8',
        'grand-austria': mode === 'dark' ? '#160c0d' : '#faf4eb'
      };
      meta.setAttribute('content', themeColors[themeKey] || '#0b1522');
    }

    const modeBtn = $('#theme-mode-toggle');
    const modeLbl = $('#theme-mode-label');
    const nextAction = mode === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo escuro';
    if (modeBtn) {
      modeBtn.setAttribute('aria-label', nextAction);
      modeBtn.setAttribute('title', nextAction);
      modeBtn.setAttribute('aria-checked', String(mode === 'dark'));
    }
    if (modeLbl) modeLbl.textContent = mode === 'dark' ? 'Claro' : 'Escuro';

    if (triggerFlash) {
      const veil = $('#theme-veil');
      if (veil) {
        veil.className = 'theme-veil';
        void veil.offsetWidth;
        const flashClass = themeKey === 'azul'
          ? 'flash-azul'
          : themeKey === 'grand-austria'
            ? 'flash-austria'
            : 'flash-wonders';
        veil.classList.add(flashClass);
      }
    }
  };

  // ========================================================================
  // GLOBAL FILTERS (Jogador, Período, Modo/Lado, Local + Chips Ativos + Limpar)
  // ========================================================================

  BG.buildFilterOptions = () => {
    const base = BG.gameMatches();

    const fillSelect = (id, values, allLabel = 'Todos') => {
      const sel = $(id);
      if (!sel) return;
      const cur = sel.value;
      sel.innerHTML = `<option value="all">${allLabel}</option>` +
        values.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
      if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
      else sel.value = 'all';
    };

    fillSelect('#player-filter', BG.uniquePlayers(base), 'Todos');
    const variants = [...new Set(base.map((m) => m.variant).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const variantLabel = $('#variant-filter-label');
    if (variantLabel) {
      variantLabel.textContent = state.activeGame === 'Azul'
        ? 'Modo'
        : state.activeGame === 'Grand Austria Hotel'
          ? 'Edição'
          : 'Lado';
    }
    fillSelect('#variant-filter', variants, 'Todos');

    const venues = [...new Set(base.map((m) => m.venue || m.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    fillSelect('#venue-filter', venues, 'Todos');
  };

  BG.filteredMatches = () => {
    let matches = BG.gameMatches().slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const person = $('#player-filter')?.value || 'all';
    const period = $('#period-filter')?.value || 'all';
    const variant = $('#variant-filter')?.value || 'all';
    const venue = $('#venue-filter')?.value || 'all';

    if (period === 'year') matches = matches.filter((m) => m.date.startsWith(String(new Date().getFullYear())));
    if (person !== 'all') matches = matches.filter((m) => m.players.some((p) => p.name === person));
    if (variant !== 'all') matches = matches.filter((m) => (m.variant || '') === variant);
    if (venue !== 'all') matches = matches.filter((m) => (m.venue || m.city || '') === venue);
    if (period === 'recent') matches = matches.slice(-10);

    return { matches, person, period, variant, venue };
  };

  BG.updateFilterStatus = ({ person, period, variant, venue }) => {
    const row = $('#filter-status-row');
    const chips = $('#active-filters-chips');
    if (!row || !chips) return;
    const active = [];
    if (person !== 'all') active.push(`Jogador: ${person}`);
    if (period === 'year') active.push('Período: Este ano');
    if (period === 'recent') active.push('Período: Últimas 10');
    if (variant !== 'all') active.push(`${state.activeGame === 'Azul' ? 'Modo' : 'Lado'}: ${variant}`);
    if (venue !== 'all') active.push(`Local: ${venue}`);

    row.classList.toggle('hidden', active.length === 0);
    chips.innerHTML = active.map((label) => `<span class="active-filter-tag">${escapeHtml(label)}</span>`).join('');
  };

  BG.clearFilters = () => {
    ['#player-filter', '#period-filter', '#variant-filter', '#venue-filter'].forEach((id) => {
      const el = $(id);
      if (el) el.value = 'all';
    });
    state.historyPage = 1;
    BG.render();
  };

  // ========================================================================
  // EXECUTIVE 5-CARD KPI ROW (WITH SPARKLINES & DELTAS)
  // ========================================================================

  function buildSparklineAreaSvg(values, color, idSuffix) {
    if (values.length < 2) return '';
    const w = 78, h = 28, pad = 2;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const coords = values.map((v, i) => [
      pad + (i / (values.length - 1)) * (w - pad * 2),
      h - pad - ((v - min) / span) * (h - pad * 2)
    ]);
    const linePath = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${h} L${coords[0][0].toFixed(1)},${h} Z`;
    const last = coords[coords.length - 1];
    const gradId = `kpi-sp-${idSuffix}`;
    return `
      <svg class="kpi-sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.34"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
        <path class="kpi-sparkline-area" d="${areaPath}" fill="url(#${gradId})"/>
        <path class="kpi-sparkline-line" d="${linePath}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle class="kpi-sparkline-area" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.6" fill="${color}"/>
      </svg>
    `;
  }

  function buildMiniBarsSvg(counts, color) {
    if (!counts.length) return '';
    const w = 68, h = 24;
    const max = Math.max(...counts, 1);
    const gap = 3;
    const bw = Math.max(4, (w - gap * (counts.length - 1)) / counts.length);
    const rects = counts.map((c, i) => {
      const bh = Math.max(3, (c / max) * (h - 2));
      const x = i * (bw + gap);
      const y = h - bh;
      const op = (0.4 + 0.6 * (c / max)).toFixed(2);
      const delay = (i * 55 + 80);
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${color}" fill-opacity="${op}" style="animation-delay:${delay}ms"/>`;
    }).join('');
    return `<svg class="kpi-minibars" viewBox="0 0 ${w} ${h}" aria-hidden="true">${rects}</svg>`;
  }

  // Hover.dev-inspired Count Up Stats Engine (viewport-triggered + overlay-aware)
  const countUpRafs = new WeakMap();
  const deferredCountUps = new Set();
  let countUpObserver = null;

  function isOverlayBlocking() {
    const splash = $('#mesa-splash');
    if (splash && !splash.classList.contains('is-fading-out') && !splash.classList.contains('is-skipping') && !splash.classList.contains('is-reduced-out')) {
      return true;
    }
    const trans = $('#game-transition');
    if (trans && trans.classList.contains('is-visible')) return true;
    return false;
  }

  function formatCountValue(value, decimals = 0, prefix = '', suffix = '', signed = false) {
    const safeVal = Number.isFinite(value) ? value : 0;
    const signPrefix = signed && safeVal >= 0 ? '+' : '';
    const rounded = decimals > 0
      ? safeVal.toFixed(decimals).replace('.', ',')
      : String(Math.round(safeVal));
    // Avoid "-0" or "-0,0" during animation start
    const cleanNum = (rounded === '-0' || rounded === '-0,0') ? rounded.slice(1) : rounded;
    return `${prefix}${signPrefix}${cleanNum}${suffix}`;
  }

  function animateCounter(el, target, opts = {}) {
    if (!el) return;
    const decimals = Number(opts.decimals ?? el.dataset.decimals ?? 0) || 0;
    const prefix = opts.prefix ?? el.dataset.prefix ?? '';
    const suffix = opts.suffix ?? el.dataset.suffix ?? '';
    const signed = opts.signed ?? (el.dataset.signed === '1');
    const duration = Math.max(300, Number(opts.duration ?? el.dataset.duration ?? 1750) || 1750);
    const delay = Math.max(0, Number(opts.delay ?? el.dataset.delay ?? 0) || 0);

    const prevHandle = countUpRafs.get(el);
    if (prevHandle) {
      if (prevHandle.raf) cancelAnimationFrame(prevHandle.raf);
      if (prevHandle.timer) clearTimeout(prevHandle.timer);
      countUpRafs.delete(el);
    }

    const reducedMotion = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    if (!Number.isFinite(target) || reducedMotion) {
      el.textContent = formatCountValue(target, decimals, prefix, suffix, signed);
      el.classList.remove('is-counting');
      el.dataset.counted = '1';
      return;
    }

    el.dataset.counted = '1';
    el.textContent = formatCountValue(0, decimals, prefix, suffix, signed);

    const startAnim = () => {
      if (!el.isConnected) return;
      el.classList.remove('is-counted');
      el.classList.add('is-counting');
      const startTime = performance.now();
      const handle = { raf: 0, timer: 0 };
      countUpRafs.set(el, handle);

      const step = (now) => {
        if (!el.isConnected) return;
        const progress = Math.max(0, Math.min(1, (now - startTime) / duration));
        // Hover.dev-style easeOutQuart: brisk launch, smooth odometer deceleration
        const eased = 1 - Math.pow(1 - progress, 4);
        const current = target * eased;
        el.textContent = formatCountValue(current, decimals, prefix, suffix, signed);
        if (progress < 1) {
          handle.raf = requestAnimationFrame(step);
        } else {
          el.textContent = formatCountValue(target, decimals, prefix, suffix, signed);
          el.classList.remove('is-counting');
          el.classList.add('is-counted');
          countUpRafs.delete(el);
        }
      };
      handle.raf = requestAnimationFrame(step);
    };

    if (delay > 0) {
      const handle = { raf: 0, timer: window.setTimeout(startAnim, delay) };
      countUpRafs.set(el, handle);
    } else {
      startAnim();
    }
  }

  function triggerCountUpEl(el) {
    if (!el || !el.isConnected || el.dataset.counted === '1') return;
    if (isOverlayBlocking()) {
      deferredCountUps.add(el);
      return;
    }
    const target = Number(el.dataset.countUp);
    animateCounter(el, target);
  }

  function flushDeferredCountUps() {
    if (isOverlayBlocking() || deferredCountUps.size === 0) return;
    const list = [...deferredCountUps];
    deferredCountUps.clear();
    list.forEach((el) => {
      if (!el.isConnected || el.dataset.counted === '1') return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      if (rect.height > 0 && rect.top < vh * 1.05 && rect.bottom > -40) {
        triggerCountUpEl(el);
      } else if (countUpObserver) {
        countUpObserver.observe(el);
      } else {
        triggerCountUpEl(el);
      }
    });
  }

  window.addEventListener('mesa:overlay-clear', () => {
    // Small beat so the user sees the counters roll right as the overlay fades away
    window.setTimeout(flushDeferredCountUps, 110);
  });

  BG.observeCountUps = (root = document) => {
    if (!root) return;
    const nodes = [...root.querySelectorAll('[data-count-up]')];
    if (!nodes.length) return;

    if (!countUpObserver && 'IntersectionObserver' in window) {
      countUpObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          countUpObserver.unobserve(el);
          triggerCountUpEl(el);
        });
      }, { threshold: 0.01, rootMargin: '0px 0px 40px 0px' });
    }

    nodes.forEach((el) => {
      if (el.dataset.counted === '1') return;
      const decimals = Number(el.dataset.decimals || 0) || 0;
      const prefix = el.dataset.prefix || '';
      const suffix = el.dataset.suffix || '';
      const signed = el.dataset.signed === '1';
      el.textContent = formatCountValue(0, decimals, prefix, suffix, signed);
      if (countUpObserver) {
        countUpObserver.observe(el);
      } else {
        triggerCountUpEl(el);
      }
    });
  };

  const MONTHS_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function formatMonthYear(dateStr) {
    if (!dateStr || dateStr.length < 7) return '—';
    const [year, month] = dateStr.split('-');
    const mIdx = Number(month) - 1;
    if (!year || mIdx < 0 || mIdx > 11) return dateStr;
    return `${MONTHS_PT[mIdx]}/${year}`;
  }

  function renderKPIs(matches, person) {
    const grid = $('#stats-grid');
    if (!grid) return;
    const theme = BG.getThemeConfig();
    const summaries = BG.playerSummary(matches);
    const rows = matches.flatMap((m) => m.players);
    const visibleRows = person === 'all' ? rows : rows.filter((p) => p.name === person);
    const mean = visibleRows.length ? visibleRows.reduce((s, p) => s + p.score, 0) / visibleRows.length : 0;

    // Leader of wins & Best win rate (>= 5 games, fallback to all)
    const leader = summaries.slice().sort((a, b) => b.wins - a.wins || b.winRate - a.winRate)[0];
    const eligibleWinRate = summaries.filter((p) => p.played >= 5);
    const bestEfficiencyPool = eligibleWinRate.length ? eligibleWinRate : summaries;
    const bestEfficiency = bestEfficiencyPool.slice().sort((a, b) => b.winRate - a.winRate || b.wins - a.wins)[0];

    // Highest single score
    const bestEntry = matches
      .flatMap((m) => m.players.map((p) => ({ ...p, date: m.date })))
      .filter((p) => person === 'all' || p.name === person)
      .reduce((top, cur) => (!top || cur.score > top.score ? cur : top), null);

    // Current & best streak
    const chrono = matches.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const streaks = new Map();
    for (const m of chrono) {
      for (const p of m.players) {
        const s = streaks.get(p.name) || { cur: 0, best: 0 };
        if (p.won) { s.cur++; if (s.cur > s.best) s.best = s.cur; }
        else s.cur = 0;
        streaks.set(p.name, s);
      }
    }
    const latestMatch = chrono[chrono.length - 1];
    const latestWinners = latestMatch ? latestMatch.players.filter((p) => p.won).map((p) => p.name) : [];
    const activeWinner = latestWinners.join(' & ');
    const activeStreak = latestWinners[0] ? (streaks.get(latestWinners[0])?.cur || 0) : 0;
    const bestOverallStreak = [...streaks.entries()].sort((a, b) => b[1].best - a[1].best || b[1].cur - a[1].cur)[0];

    // Sparkline data: yearly matches & last 12 average scores
    const yearCountsMap = new Map();
    for (const m of matches) {
      const y = (m.date || '').slice(0, 4) || '—';
      yearCountsMap.set(y, (yearCountsMap.get(y) || 0) + 1);
    }
    const yearCounts = [...yearCountsMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, c]) => c);

    const matchMeans = chrono.map((m) => {
      const list = person === 'all' ? m.players : m.players.filter((p) => p.name === person);
      return list.length ? list.reduce((s, p) => s + p.score, 0) / list.length : null;
    }).filter((v) => v !== null);
    const recentSlice = matchMeans.slice(-5);
    const recentMean = recentSlice.length ? recentSlice.reduce((a, b) => a + b, 0) / recentSlice.length : mean;
    const meanDelta = recentMean - mean;

    const firstYear = chrono.map((m) => (m.date || '').slice(0, 4)).filter(Boolean)[0] || '';
    const latestDateLabel = latestMatch?.date ? formatMonthYear(latestMatch.date) : '—';

    const kpis = [
      {
        label: 'Total de partidas',
        icon: ICONS.chart,
        color: theme.palette[0],
        numeric: matches.length,
        decimals: 0,
        visual: buildMiniBarsSvg(yearCounts, theme.palette[0]),
        detail: `${BG.uniquePlayers(matches).length} jogadores ativos`,
        badge: firstYear ? `Desde ${firstYear}` : `${matches.length}`,
        badgeClass: 'delta-neutral',
        targetTab: null,
        targetId: 'history-section',
        targetLabel: 'Ir para a tabela geral de partidas'
      },
      {
        label: 'Líder de vitórias',
        icon: ICONS.crown,
        color: theme.palette[1],
        textValue: leader ? leader.name : '—',
        detail: leader ? `${leader.wins} vit. em ${leader.played} jogos` : 'Sem partidas',
        badge: leader ? `${leader.wins} vit.` : '0',
        badgeCount: leader ? { target: leader.wins, decimals: 0, suffix: ' vit.' } : null,
        badgeClass: 'delta-up',
        targetTab: 'overview',
        targetId: 'panel-ranking-wins',
        targetLabel: 'Ir para o gráfico de ranking de vitórias'
      },
      {
        label: 'Melhor aproveitamento',
        icon: ICONS.target,
        color: theme.palette[4] || theme.palette[2],
        textValue: bestEfficiency ? bestEfficiency.name : '—',
        detail: bestEfficiency
          ? `${bestEfficiency.wins}/${bestEfficiency.played} jogos${eligibleWinRate.length ? ' · mín. 5' : ''}`
          : 'Sem partidas',
        badge: bestEfficiency ? `${formatDecimal(bestEfficiency.winRate, 1)}%` : '0%',
        badgeCount: bestEfficiency ? { target: bestEfficiency.winRate, decimals: 1, suffix: '%' } : null,
        badgeClass: 'delta-up',
        targetTab: 'overview',
        targetId: 'panel-winrate',
        targetLabel: 'Ir para o gráfico de taxa de aproveitamento'
      },
      {
        label: 'Maior pontuação',
        icon: ICONS.trophy,
        color: theme.palette[2],
        numeric: bestEntry ? bestEntry.score : 0,
        decimals: 0,
        detail: bestEntry ? `${bestEntry.name}` : 'Sem registros',
        badge: bestEntry?.date ? formatMonthYear(bestEntry.date) : '—',
        badgeClass: 'delta-neutral',
        targetTab: 'performance',
        targetId: 'panel-score-range',
        targetLabel: 'Ir para o gráfico de faixa e recorde de pontuação'
      },
      {
        label: 'Pontuação média',
        icon: ICONS.spark,
        color: theme.palette[0],
        numeric: mean,
        decimals: 1,
        visual: buildSparklineAreaSvg(matchMeans.slice(-14), theme.palette[0], 'mean'),
        detail: recentSlice.length ? `Últimas 5: ${formatDecimal(recentMean, 1)} pts` : 'Sem histórico recente',
        badge: `${meanDelta >= 0 ? '+' : ''}${formatDecimal(meanDelta, 1)} pts`,
        badgeCount: matches.length ? { target: meanDelta, decimals: 1, suffix: ' pts', signed: true } : null,
        badgeClass: meanDelta > 0.2 ? 'delta-up' : meanDelta < -0.2 ? 'delta-down' : 'delta-neutral',
        targetTab: 'overview',
        targetId: 'panel-trend',
        targetLabel: 'Ir para o gráfico de evolução das pontuações'
      },
      {
        label: 'Maior sequência de vitórias',
        icon: ICONS.flame,
        color: theme.palette[3],
        textValue: bestOverallStreak ? `${bestOverallStreak[0]} (${bestOverallStreak[1].best}×)` : '—',
        textHtml: bestOverallStreak
          ? `${escapeHtml(bestOverallStreak[0])} (<span data-count-up="${bestOverallStreak[1].best}" data-decimals="0" data-suffix="×" data-duration="1550" data-delay="360">0×</span>)`
          : '—',
        detail: activeWinner ? `Último vencedor: ${activeWinner}` : 'Sem vencedor recente',
        badge: latestDateLabel,
        badgeClass: 'delta-neutral',
        targetTab: 'table',
        targetId: 'panel-streaks',
        targetLabel: 'Ir para o painel de sequências e taxa de pódio'
      }
    ];

    grid.innerHTML = kpis.map((card, i) => `
      <article class="stat-card is-clickable"
               role="button"
               tabindex="0"
               data-target-tab="${card.targetTab || ''}"
               data-target-id="${card.targetId || ''}"
               aria-label="${escapeHtml(`${card.label} — ${card.targetLabel}`)}"
               title="${escapeHtml(card.targetLabel)}"
               style="--stat-color:${card.color};--card-i:${i};animation-delay:${i * 40}ms">
        <div class="stat-head">
          <div class="stat-label">${card.label}</div>
          <span class="stat-icon">${card.icon}</span>
        </div>
        <div class="stat-main">
          ${card.textValue !== undefined
            ? `<div class="stat-value stat-value-text" title="${escapeHtml(card.textValue)}">${card.textHtml || escapeHtml(card.textValue)}</div>`
            : `<div class="stat-value" data-count-up="${card.numeric}" data-decimals="${card.decimals}" data-duration="1750" data-delay="${i * 75}">0</div>`
          }
          ${card.visual ? `<div class="stat-micro">${card.visual}</div>` : ''}
        </div>
        <div class="stat-foot">
          <span class="stat-detail" title="${escapeHtml(card.detail)}">${escapeHtml(card.detail)}</span>
          ${card.badgeCount
            ? `<span class="delta-badge ${card.badgeClass}" data-count-up="${card.badgeCount.target}" data-decimals="${card.badgeCount.decimals}" data-suffix="${escapeHtml(card.badgeCount.suffix || '')}" data-signed="${card.badgeCount.signed ? '1' : '0'}" data-duration="1500" data-delay="${i * 75 + 120}">${escapeHtml(card.badge)}</span>`
            : `<span class="delta-badge ${card.badgeClass}">${escapeHtml(card.badge)}</span>`
          }
        </div>
      </article>
    `).join('');

    grid.querySelectorAll('.stat-card.is-clickable').forEach((cardEl) => {
      const activate = () => {
        grid.querySelectorAll('.stat-card.is-selected').forEach((el) => el.classList.remove('is-selected'));
        cardEl.classList.add('is-selected');
        BG.jumpToTarget({
          tab: cardEl.dataset.targetTab || null,
          targetId: cardEl.dataset.targetId || ''
        });
      };
      cardEl.addEventListener('click', activate);
      cardEl.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          activate();
        }
      });
    });

    BG.observeCountUps(grid);
  }

  BG.selectPanelCard = (panelEl) => {
    $$('.panel.is-selected').forEach((el) => {
      if (el !== panelEl) el.classList.remove('is-selected');
    });
    if (panelEl && panelEl.classList.contains('panel')) {
      panelEl.classList.add('is-selected');
    }
  };

  BG.jumpToTarget = ({ tab = null, targetId = '' } = {}) => {
    if (!targetId) return;
    const switchingTab = Boolean(tab && state.activeTab !== tab);
    if (switchingTab) {
      BG.switchTab(tab);
    }

    const scrollAndPulse = () => {
      const targetEl = $(`#${targetId}`);
      if (!targetEl) return;
      BG.selectPanelCard(targetEl);
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.dispatchEvent(new Event('scroll'));

      targetEl.classList.remove('panel-jump-highlight');
      void targetEl.offsetWidth;
      targetEl.classList.add('panel-jump-highlight');
      window.setTimeout(() => {
        targetEl.classList.remove('panel-jump-highlight');
        window.dispatchEvent(new Event('scroll'));
      }, 1800);
    };

    if (switchingTab) {
      window.setTimeout(scrollAndPulse, 85);
    } else {
      requestAnimationFrame(scrollAndPulse);
    }
  };

  // ========================================================================
  // TABS & SCROLL-TRIGGERED LAZY-REVEAL ENGINE
  // ========================================================================

  const panelObservers = new Map();

  BG.schedulePanelReveals = (tabName, drawEntries = []) => {
    const prevCleanup = panelObservers.get(tabName);
    if (prevCleanup) {
      prevCleanup();
      panelObservers.delete(tabName);
    }

    const panelSection = $(`#panel-${tabName}`);
    if (!panelSection) return;
    const slowOnPhone = window.innerWidth < 768;
    const allPanels = [...panelSection.querySelectorAll('.panel')];

    // Map each .panel element to any lazy Chart.js draw callbacks inside it
    const panelDrawMap = new Map();
    drawEntries.forEach(([canvasId, fn]) => {
      const el = $(`#${canvasId}`)?.closest('.panel');
      if (el) {
        if (!panelDrawMap.has(el)) panelDrawMap.set(el, []);
        panelDrawMap.get(el).push(fn);
      } else {
        fn();
      }
    });

    const pendingPanels = new Set();
    const revealTimers = new Set();
    let observer = null;
    let scrollRaf = 0;

    const cleanup = () => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      window.removeEventListener('scroll', onScrollCheck);
      window.removeEventListener('resize', onScrollCheck);
      revealTimers.forEach((timer) => clearTimeout(timer));
      revealTimers.clear();
      if (scrollRaf) {
        cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
    };

    const staggerFor = (panelEl) => (slowOnPhone ? Math.min(300, allPanels.indexOf(panelEl) * 90) : 0);

    const revealPanel = (panelEl, stagger = 0) => {
      if (panelEl.dataset.revealed === '1') return;
      panelEl.dataset.revealed = '1';
      pendingPanels.delete(panelEl);
      if (observer) observer.unobserve(panelEl);
      const commit = () => {
        panelEl.classList.remove('reveal-pending');
        panelEl.classList.add('is-revealed');
        const fns = panelDrawMap.get(panelEl);
        if (fns) fns.forEach((fn) => fn());
        BG.observeCountUps(panelEl);
        if (pendingPanels.size === 0 && revealTimers.size === 0) {
          cleanup();
          panelObservers.delete(tabName);
        }
      };
      if (stagger) {
        const timer = window.setTimeout(() => {
          revealTimers.delete(timer);
          commit();
        }, stagger);
        revealTimers.add(timer);
      } else {
        commit();
      }
    };

    const isInRevealZone = (el) => {
      if (panelSection.hidden) return false;
      const vh = window.innerHeight || 900;
      const rect = el.getBoundingClientRect();
      const lead = slowOnPhone ? -vh * 0.14 : 80;
      return rect.height > 0 && rect.top < vh + lead;
    };

    function checkVisiblePending() {
      scrollRaf = 0;
      if (panelSection.hidden || pendingPanels.size === 0) return;
      [...pendingPanels].forEach((p) => {
        if (isInRevealZone(p)) revealPanel(p, staggerFor(p));
      });
    }

    function onScrollCheck() {
      if (!scrollRaf) scrollRaf = requestAnimationFrame(checkVisiblePending);
    }

    allPanels.forEach((p, index) => {
      p.dataset.revealed = '0';
      p.style.setProperty('--reveal-i', String(index));
      p.classList.remove('is-revealed');
      p.classList.add('reveal-pending');
      pendingPanels.add(p);
    });

    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && isInRevealZone(entry.target)) {
            revealPanel(entry.target, staggerFor(entry.target));
          }
        });
      }, {
        threshold: slowOnPhone ? 0.08 : 0.01,
        rootMargin: slowOnPhone ? '0px' : '0px 0px 80px 0px'
      });
    }

    window.addEventListener('scroll', onScrollCheck, { passive: true });
    window.addEventListener('resize', onScrollCheck, { passive: true });
    panelObservers.set(tabName, cleanup);

    // Double RAF ensures initial 0% width paints before transitioning to --target-w for visible panels
    requestAnimationFrame(() => {
      allPanels.forEach((p) => {
        if (isInRevealZone(p)) {
          requestAnimationFrame(() => revealPanel(p, staggerFor(p)));
        } else if (observer) {
          observer.observe(p);
        }
      });
    });
  };

  BG.renderActiveTab = () => {
    const { matches, person } = BG.filteredMatches();
    const tab = state.activeTab;
    state.renderedTabs.add(tab);

    if (tab === 'overview') BG.charts.renderOverviewTab?.(matches, person);
    else if (tab === 'performance') BG.charts.renderPerformanceTab?.(matches, person);
    else if (tab === 'table') BG.charts.renderTableTab?.(matches, person);
    else if (tab === 'duels') BG.charts.renderDuelsTab?.(matches, person);
    else if (tab === 'locations') {
      BG.charts.renderLocationChart?.(matches);
      BG.views.renderMap?.(matches);
    }
  };

  BG.switchTab = (tabName, focusBtn = false) => {
    if (!tabName) return;
    state.activeTab = tabName;
    $$('.dash-tab').forEach((btn) => {
      const selected = btn.dataset.tab === tabName;
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
      if (selected && focusBtn) btn.focus();
    });
    $$('.tab-panel').forEach((panel) => {
      panel.hidden = panel.id !== `panel-${tabName}`;
    });
    if (!state.renderedTabs.has(tabName) || tabName === 'locations') {
      BG.renderActiveTab();
    } else {
      requestAnimationFrame(() => window.dispatchEvent(new Event('scroll')));
    }
  };

  function initHeroParallax() {
    const hero = $('#hero');
    const stage = $('#hero-stage');
    if (!hero || !stage) return;
    hero.addEventListener('pointermove', (event) => {
      const rect = hero.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      stage.style.transform = `translate3d(${(nx * -10).toFixed(1)}px, ${(ny * -7).toFixed(1)}px, 0)`;
    });
    hero.addEventListener('pointerleave', () => {
      stage.style.transform = 'translate3d(0, 0, 0)';
    });
  }

  function initTabs() {
    const tabs = $$('.dash-tab');
    tabs.forEach((btn, idx) => {
      btn.addEventListener('click', () => BG.switchTab(btn.dataset.tab));
      btn.addEventListener('keydown', (event) => {
        let next = null;
        if (event.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        if (next !== null) {
          event.preventDefault();
          BG.switchTab(tabs[next].dataset.tab, true);
        }
      });
    });
  }

  // ========================================================================
  // MAIN RENDER & BOOTSTRAP
  // ========================================================================

  function renderGameEmptyState(isEmpty) {
    const emptyEl = $('#game-empty-state');
    const filterWrap = $('.filter-bar-wrap');
    const statsGrid = $('#stats-grid');
    const tabsWrap = $('#tabs-bar-wrap');
    const historySec = $('#history-section');
    const panels = $$('.tab-panel');

    if (emptyEl) emptyEl.classList.toggle('hidden', !isEmpty);
    filterWrap?.classList.toggle('hidden', isEmpty);
    statsGrid?.classList.toggle('hidden', isEmpty);
    tabsWrap?.classList.toggle('hidden', isEmpty);
    historySec?.classList.toggle('hidden', isEmpty);
    panels.forEach((p) => {
      if (isEmpty) p.hidden = true;
      else p.hidden = p.id !== `panel-${state.activeTab}`;
    });

    if (!isEmpty || !emptyEl) return;

    const themeKey = BG.themeKeyForGame(state.activeGame);
    const emblemMap = {
      azul: { webp: './assets/emblem-azul.webp', jpg: './assets/emblem-azul.jpg' },
      'seven-wonders': { webp: './assets/emblem-7wonders.webp', jpg: './assets/emblem-7wonders.jpg' },
      'grand-austria': { webp: './assets/emblem-grand-austria.webp', jpg: './assets/emblem-grand-austria.jpg' }
    };
    const emb = emblemMap[themeKey] || emblemMap.azul;
    const canAddDirectly = !supabaseClient || Boolean(state.adminUser && state.databaseOnline);
    const ctaLabel = canAddDirectly ? 'Registrar primeira partida' : 'Entrar como admin para registrar';
    const featurePills = state.activeGame === 'Grand Austria Hotel'
      ? ['Placar oficial (7 categorias)', 'DNA do Hotel & Radar', 'Ranking, confrontos & mapa']
      : ['Indicadores automáticos', 'Evolução & recordes', 'Ranking, confrontos & mapa'];

    emptyEl.innerHTML = `
      <div class="empty-state-card panel is-selected">
        <div class="empty-state-visual" aria-hidden="true">
          <div class="empty-state-ring"></div>
          <div class="empty-state-medallion">
            <picture>
              <source srcset="${emb.webp}" type="image/webp">
              <img src="${emb.jpg}" alt="" width="96" height="96" decoding="async" class="medallion-img">
            </picture>
          </div>
        </div>
        <p class="eyebrow">NOVA MESA PRONTA</p>
        <h2 class="empty-state-title">Estreie o ${escapeHtml(state.activeGame)}!</h2>
        <p class="empty-state-copy">
          Ainda não há partidas registradas neste jogo. Assim que o primeiro placar for salvo, todos os indicadores, gráficos de desempenho, confrontos e mapa serão preenchidos automaticamente.
        </p>
        <div class="empty-state-pills" aria-hidden="true">
          ${featurePills.map((p) => `<span class="empty-state-pill">${escapeHtml(p)}</span>`).join('')}
        </div>
        <div class="empty-state-actions">
          <button type="button" class="add-button empty-state-cta" id="empty-state-cta">
            <svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${canAddDirectly
              ? '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'
              : '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
            }</svg>
            <span>${ctaLabel}</span>
          </button>
        </div>
      </div>
    `;

    $('#empty-state-cta')?.addEventListener('click', () => {
      if (canAddDirectly) {
        $('#open-form')?.click();
      } else {
        $('#admin-button')?.click();
      }
    });
  }

  BG.render = () => {
    BG.rebuildPlayerColorMap();
    const base = BG.gameMatches();
    const filterState = BG.filteredMatches();
    const { matches, person } = filterState;
    state.currentMatches = matches;
    state.renderedTabs.clear();

    const players = BG.uniquePlayers(base);

    const titleEl = $('#hero-title');
    if (titleEl) titleEl.textContent = state.activeGame;
    $('#hero-meta-text').textContent = base.length
      ? `${base.length} ${base.length === 1 ? 'partida registrada' : 'partidas registradas'}`
      : '0 partidas';
    $('#hero-players').textContent = base.length
      ? `${players.length} ${players.length === 1 ? 'jogador' : 'jogadores'}`
      : 'pronto para estrear';

    if (base.length === 0) {
      renderGameEmptyState(true);
      return;
    }

    renderGameEmptyState(false);
    BG.updateFilterStatus(filterState);
    renderKPIs(matches, person);
    BG.renderActiveTab();
    BG.views.renderHistory?.(matches);
  };

  BG.persistLocal = () => {
    localStorage.setItem(STORE_KEY, JSON.stringify(state.localMatches));
    state.allMatches = BG.normalizeMatches([...state.seedMatches, ...state.localMatches]);
    BG.buildFilterOptions();
    BG.render();
  };

  let announcedAdminSessionId = null;

  function cleanAuthParamsFromUrl() {
    if (!initialAuthUrl.hasCallback && !location.hash.includes('access_token') && !location.search.includes('code=')) return;
    try {
      const url = new URL(location.href);
      ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description'].forEach((k) => url.searchParams.delete(k));
      const hash = url.hash || '';
      if (/access_token=|refresh_token=|error=|error_code=|type=magiclink/i.test(hash)) {
        url.hash = '';
      }
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (_) {}
  }

  function formatAuthCallbackError({ error, errorCode, errorDescription }) {
    const code = (errorCode || error || '').toLowerCase();
    if (code === 'otp_expired' || /expired|invalid/i.test(errorDescription || '')) {
      return 'O link de acesso expirou ou já foi usado (no iPhone, apps de e-mail podem pré-carregar o link). Solicite um novo link ou use o código de 6 dígitos.';
    }
    if (errorDescription) return `Não foi possível entrar: ${errorDescription.replace(/\+/g, ' ')}`;
    return 'Não foi possível concluir o acesso de administrador. Tente novamente.';
  }

  BG.updateAdminUI = async (user, opts = false) => {
    const options = typeof opts === 'boolean' ? { showFeedback: opts } : (opts || {});
    const showFeedback = Boolean(options.showFeedback);
    state.signedInUser = user || null;
    let authorized = false;
    let accessCheckFailed = false;
    if (user && supabaseClient && state.databaseOnline) {
      const { data, error } = await supabaseClient.rpc('is_boardgames_admin');
      authorized = !error && data === true;
      accessCheckFailed = Boolean(error);
    }
    state.adminUser = authorized ? user : null;
    const adminBtn = $('#admin-button');
    const adminLabel = $('#admin-button-label');
    if (adminBtn) {
      adminBtn.classList.toggle('hidden', !supabaseClient);
      adminBtn.classList.toggle('is-admin-active', Boolean(state.adminUser));
      const labelTitle = state.adminUser
        ? `Administrador ativo (${state.adminUser.email || ''}) — abrir opções`
        : state.signedInUser
          ? 'Conta conectada — abrir opções'
          : 'Área do administrador';
      adminBtn.setAttribute('title', labelTitle);
      adminBtn.setAttribute('aria-label', labelTitle);
    }
    const nextAdminLabel = state.adminUser ? 'Admin ativo' : state.signedInUser ? 'Conta' : 'Admin';
    if (adminBtn) adminBtn.dataset.targetLabel = nextAdminLabel;
    if (adminLabel) adminLabel.textContent = nextAdminLabel;
    const isNewMatchOpen = !$('#new-match-page')?.classList.contains('hidden');
    const hideAdd = Boolean(supabaseClient) && (!state.databaseOnline || !state.adminUser);
    $('#open-form')?.classList.toggle('hidden', hideAdd);
    $('#open-form-fab')?.classList.toggle('hidden', hideAdd || isNewMatchOpen);
    BG.views.syncAdminDialog?.();
    if (BG.gameMatches().length === 0) renderGameEmptyState(true);
    else if (state.allMatches.length && state.currentMatches) BG.views.renderHistory?.(state.currentMatches);

    if (state.adminUser) {
      cleanAuthParamsFromUrl();
      if (showFeedback && announcedAdminSessionId !== state.adminUser.id) {
        announcedAdminSessionId = state.adminUser.id;
        BG.showToast('Modo administrador ativado! Agora você pode registrar e editar partidas.');
      }
    } else if (!state.signedInUser) {
      announcedAdminSessionId = null;
    } else if (showFeedback && state.signedInUser && !state.adminUser) {
      BG.showToast(accessCheckFailed ? 'Não consegui verificar a permissão. Tente novamente.' : 'Esta conta não tem acesso de administrador.');
    }
  };

  // ========================================================================
  // CINEMATIC GAME SWITCH TRANSITION ENGINE
  // ========================================================================

  const transitionCtrl = {
    token: 0,
    active: false,
    timers: [],
    cleanupVideo: null,
    activeGamePending: null
  };

  function clearTransitionRuntime() {
    transitionCtrl.timers.forEach((id) => clearTimeout(id));
    transitionCtrl.timers = [];
    if (transitionCtrl.cleanupVideo) {
      transitionCtrl.cleanupVideo();
      transitionCtrl.cleanupVideo = null;
    }
  }

  function scheduleTransitionTimer(fn, ms) {
    const id = window.setTimeout(fn, ms);
    transitionCtrl.timers.push(id);
    return id;
  }

  function syncNavGameButtons(gameName) {
    $$('.nav-game').forEach((b) => {
      const active = b.dataset.game === gameName;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }

  function commitGameSwitch(nextGame, flashVeil = false) {
    state.activeGame = nextGame;
    state.historyPage = 1;
    state.shareViewMode = 'primary';
    $$('[data-share-mode]').forEach((b) => b.classList.toggle('active', b.dataset.shareMode === 'primary'));
    syncNavGameButtons(nextGame);

    // Close New Match subpage if open when switching games
    const newMatchPage = $('#new-match-page');
    if (newMatchPage && !newMatchPage.classList.contains('hidden')) {
      newMatchPage.classList.add('hidden');
      document.body.classList.remove('page-open');
    }

    BG.applyTheme(flashVeil);
    BG.buildFilterOptions();
    window.scrollTo({ top: 0, behavior: 'instant' });
    BG.render();
  }

  BG.switchGame = (nextGame, options = {}) => {
    const { animate = true } = options;
    if (!nextGame || !SUPPORTED_GAMES.includes(nextGame)) return;
    if (state.activeGame === nextGame && !transitionCtrl.active) return;
    if (transitionCtrl.active && transitionCtrl.activeGamePending === nextGame) return;

    const overlay = $('#game-transition');
    const videoAzul = $('#transition-video-azul');
    const videoWonders = $('#transition-video-wonders');
    const progressEl = $('#game-transition-progress');
    const labelEl = $('#game-transition-label');

    // Cancel any previous in-flight transition cleanly
    const myToken = ++transitionCtrl.token;
    clearTransitionRuntime();
    [videoAzul, videoWonders].forEach((v) => {
      if (!v) return;
      try { v.pause(); } catch (_) {}
    });

    if (!animate || !overlay) {
      transitionCtrl.active = false;
      transitionCtrl.activeGamePending = null;
      commitGameSwitch(nextGame, true);
      return;
    }

    const themeKey = BG.themeKeyForGame(nextGame);
    const activeVideo = themeKey === 'azul'
      ? videoAzul
      : themeKey === 'seven-wonders'
        ? videoWonders
        : null;
    const isAnimatedScene = themeKey === 'grand-austria';
    let dataCommitted = false;
    let finishing = false;

    transitionCtrl.active = true;
    transitionCtrl.activeGamePending = nextGame;

    // Immediate tactile feedback on the header nav pill
    syncNavGameButtons(nextGame);

    // Configure themed transition overlay
    overlay.dataset.target = themeKey;
    overlay.setAttribute('aria-hidden', 'false');
    if (labelEl) {
      labelEl.textContent = themeKey === 'azul'
        ? 'Carregando Azul…'
        : themeKey === 'grand-austria'
          ? 'Carregando Grand\u00A0Austria\u00A0Hotel…'
          : 'Carregando 7\u00A0Wonders…';
    }
    if (progressEl) {
      progressEl.style.transition = 'none';
      progressEl.style.transform = 'scaleX(0)';
    }

    const ensureCommitted = () => {
      if (dataCommitted || transitionCtrl.token !== myToken) return;
      dataCommitted = true;
      commitGameSwitch(nextGame, false);
    };

    const finishTransition = () => {
      if (finishing || transitionCtrl.token !== myToken) return;
      finishing = true;
      ensureCommitted();
      clearTransitionRuntime();

      if (progressEl) {
        progressEl.style.transition = 'transform 0.22s ease-out';
        progressEl.style.transform = 'scaleX(1)';
      }

      // Gently reveal the newly loaded dashboard beneath the dissolving overlay
      document.body.classList.remove('is-game-entering');
      void document.body.offsetWidth;
      document.body.classList.add('is-game-entering');

      overlay.classList.remove('is-visible');
      overlay.classList.add('is-leaving');
      try { window.dispatchEvent(new CustomEvent('mesa:overlay-clear')); } catch (_) {}

      scheduleTransitionTimer(() => {
        if (transitionCtrl.token !== myToken) return;
        overlay.classList.remove('is-leaving');
        overlay.setAttribute('aria-hidden', 'true');
        if (activeVideo) {
          try {
            activeVideo.pause();
            activeVideo.currentTime = 0;
          } catch (_) {}
        }
        transitionCtrl.active = false;
        transitionCtrl.activeGamePending = null;
      }, 520);

      scheduleTransitionTimer(() => {
        document.body.classList.remove('is-game-entering');
      }, 620);
    };

    // Show overlay smoothly (reset CSS animations cleanly for replays)
    overlay.classList.remove('is-leaving', 'is-visible');
    void overlay.offsetWidth;
    overlay.classList.add('is-visible');

    // Swap data & theme silently right after the overlay becomes opaque
    scheduleTransitionTimer(ensureCommitted, 290);

    // Allow impatient users to click/tap overlay or press Escape to skip
    const onSkip = () => {
      if (transitionCtrl.token !== myToken) return;
      finishTransition();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onSkip();
    };

    // Play the optimized themed video or CSS/SVG Viennese cinematic scene
    let videoListenersAttached = false;
    const onTimeUpdate = () => {
      if (!activeVideo || transitionCtrl.token !== myToken) return;
      const dur = Number.isFinite(activeVideo.duration) && activeVideo.duration > 0 ? activeVideo.duration : 2.5;
      const ratio = Math.min(1, Math.max(0, activeVideo.currentTime / Math.max(0.1, dur - 0.28)));
      if (progressEl) {
        progressEl.style.transition = 'transform 0.14s linear';
        progressEl.style.transform = `scaleX(${ratio.toFixed(3)})`;
      }
      // Begin smooth exit dissolve right as the video enters its built-in fade-out tail
      if (activeVideo.currentTime >= dur - 0.28) {
        finishTransition();
      }
    };
    const onEnded = () => finishTransition();
    const onError = () => {
      // Graceful fallback if video fails to load
      if (progressEl) {
        progressEl.style.transition = 'transform 0.75s cubic-bezier(0.22, 1, 0.36, 1)';
        progressEl.style.transform = 'scaleX(1)';
      }
      scheduleTransitionTimer(finishTransition, 800);
    };

    overlay.addEventListener('click', onSkip);
    window.addEventListener('keydown', onKeyDown);

    if (isAnimatedScene) {
      const reducedMotion = Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
      const sceneMs = reducedMotion ? 650 : 3050;
      requestAnimationFrame(() => {
        if (transitionCtrl.token !== myToken) return;
        if (progressEl) {
          progressEl.style.transition = `transform ${(sceneMs / 1000).toFixed(2)}s cubic-bezier(0.22, 1, 0.36, 1)`;
          progressEl.style.transform = 'scaleX(1)';
        }
      });
      scheduleTransitionTimer(finishTransition, sceneMs);
    } else if (activeVideo) {
      activeVideo.muted = true;
      activeVideo.playsInline = true;
      try { activeVideo.currentTime = 0; } catch (_) {}
      activeVideo.addEventListener('timeupdate', onTimeUpdate);
      activeVideo.addEventListener('ended', onEnded);
      activeVideo.addEventListener('error', onError);
      videoListenersAttached = true;

      const playPromise = activeVideo.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => onError());
      }
    } else {
      onError();
    }

    transitionCtrl.cleanupVideo = () => {
      overlay.removeEventListener('click', onSkip);
      window.removeEventListener('keydown', onKeyDown);
      if (activeVideo && videoListenersAttached) {
        activeVideo.removeEventListener('timeupdate', onTimeUpdate);
        activeVideo.removeEventListener('ended', onEnded);
        activeVideo.removeEventListener('error', onError);
      }
    };

    // Hard safety timeout guarantees the transition never hangs even on stalled networks
    scheduleTransitionTimer(finishTransition, 4200);
  };

  // ========================================================================
  // HORIZONTAL SWIPE GESTURE TO SWITCH GAMES (TOUCH / MOBILE)
  // ========================================================================

  const GAME_ORDER = SUPPORTED_GAMES.slice();

  function initGameSwipe() {
    const hintEl = $('#swipe-game-hint');
    const arrowEl = $('#swipe-game-hint-arrow');
    const textEl = $('#swipe-game-hint-text');

    let tracking = false;
    let axisLocked = null; // 'x' | 'y' | null
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let startTime = 0;

    const SWIPE_THRESHOLD = 82;
    const FLICK_THRESHOLD = 54;
    const FLICK_MAX_MS = 260;

    function isSwipeBlocked(target) {
      if (!target || typeof target.closest !== 'function') return true;
      if (transitionCtrl.active) return true;
      if ($('#mesa-splash')) return true;
      if (!$('#new-match-page')?.classList.contains('hidden')) return true;
      if (document.querySelector('dialog[open]')) return true;
      if (target.closest('#location-map, .leaflet-container, .map-stage, input, textarea, select')) return true;

      // Avoid hijacking horizontal scroll inside wide tables, charts, or scrollable chip/tab strips
      let node = target;
      while (node && node !== document.body && node !== document.documentElement) {
        if (node.scrollWidth > node.clientWidth + 6) {
          const style = window.getComputedStyle(node);
          if (style.overflowX === 'auto' || style.overflowX === 'scroll') return true;
        }
        node = node.parentElement;
      }
      return false;
    }

    function targetGameForSwipe(dx) {
      const idx = Math.max(0, GAME_ORDER.indexOf(state.activeGame));
      // Swipe left (dx < 0) -> next game; swipe right (dx > 0) -> previous game (wraps seamlessly)
      const nextIdx = dx < 0
        ? (idx + 1) % GAME_ORDER.length
        : (idx - 1 + GAME_ORDER.length) % GAME_ORDER.length;
      return GAME_ORDER[nextIdx];
    }

    function hideHint() {
      if (!hintEl) return;
      hintEl.classList.remove('is-active', 'is-ready', 'from-left', 'from-right');
      hintEl.style.opacity = '0';
      hintEl.style.transform = 'translate3d(0, -50%, 0)';
    }

    function updateHint(dx) {
      if (!hintEl || !textEl || !arrowEl) return;
      const absX = Math.abs(dx);
      if (absX < 24) {
        hideHint();
        return;
      }
      const nextGame = targetGameForSwipe(dx);
      const fromRight = dx < 0;
      const progress = Math.min(1, (absX - 24) / (SWIPE_THRESHOLD - 24));
      const offset = (1 - progress) * 26 * (fromRight ? 1 : -1);

      hintEl.dataset.nextTheme = BG.themeKeyForGame(nextGame);
      hintEl.classList.add('is-active');
      hintEl.classList.toggle('from-right', fromRight);
      hintEl.classList.toggle('from-left', !fromRight);
      hintEl.classList.toggle('is-ready', absX >= SWIPE_THRESHOLD);
      arrowEl.textContent = fromRight ? '›' : '‹';
      textEl.textContent = nextGame;
      hintEl.style.opacity = (0.35 + progress * 0.65).toFixed(2);
      hintEl.style.transform = `translate3d(${offset.toFixed(1)}px, -50%, 0)`;
    }

    document.addEventListener('touchstart', (event) => {
      if (!event.touches || event.touches.length !== 1) {
        tracking = false;
        hideHint();
        return;
      }
      if (isSwipeBlocked(event.target)) {
        tracking = false;
        return;
      }
      const t = event.touches[0];
      tracking = true;
      axisLocked = null;
      startX = lastX = t.clientX;
      startY = lastY = t.clientY;
      startTime = performance.now();
    }, { passive: true });

    document.addEventListener('touchmove', (event) => {
      if (!tracking || !event.touches || event.touches.length !== 1) return;
      const t = event.touches[0];
      lastX = t.clientX;
      lastY = t.clientY;
      const dx = lastX - startX;
      const dy = lastY - startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (!axisLocked && (absX > 14 || absY > 14)) {
        if (absY > absX * 0.85) {
          axisLocked = 'y';
          tracking = false;
          hideHint();
          return;
        }
        if (absX > absY * 1.35) {
          axisLocked = 'x';
        }
      }

      if (axisLocked === 'x') {
        updateHint(dx);
      }
    }, { passive: true });

    const finishTouch = (cancelled) => {
      if (!tracking) {
        hideHint();
        return;
      }
      const dx = lastX - startX;
      const dy = lastY - startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      const elapsed = performance.now() - startTime;

      tracking = false;
      const wasHorizontal = axisLocked === 'x';
      axisLocked = null;
      hideHint();

      if (cancelled || !wasHorizontal) return;
      const passedDistance = absX >= SWIPE_THRESHOLD;
      const passedFlick = absX >= FLICK_THRESHOLD && elapsed <= FLICK_MAX_MS;
      if ((passedDistance || passedFlick) && absX > absY * 1.5) {
        const nextGame = targetGameForSwipe(dx);
        if (nextGame && nextGame !== state.activeGame) {
          BG.switchGame(nextGame, { animate: true });
        }
      }
    };

    document.addEventListener('touchend', () => finishTouch(false), { passive: true });
    document.addEventListener('touchcancel', () => finishTouch(true), { passive: true });
  }

  function initEncryptAdminButton() {
    const btn = $('#admin-button');
    const labelEl = $('#admin-button-label');
    if (!btn || !labelEl) return;

    const CHARS = '!@#$%^&*():{};|,.<>/?0123456789ABCDEF';
    const CYCLES_PER_LETTER = 2;
    const SHUFFLE_TIME = 42;
    let intervalId = null;
    let beamTimer = null;

    const getTargetText = () => btn.dataset.targetLabel || labelEl.textContent || 'Admin';

    const stopScramble = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
      labelEl.textContent = getTargetText();
      labelEl.classList.remove('is-scrambling');
    };

    const triggerBeam = (ms = 650) => {
      btn.classList.add('is-encrypting');
      if (beamTimer) clearTimeout(beamTimer);
      beamTimer = window.setTimeout(() => btn.classList.remove('is-encrypting'), ms);
    };

    const scramble = () => {
      const reducedMotion = Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
      if (reducedMotion) return;

      stopScramble();
      const targetText = getTargetText();
      let pos = 0;
      labelEl.classList.add('is-scrambling');
      triggerBeam(targetText.length * CYCLES_PER_LETTER * SHUFFLE_TIME + 180);

      intervalId = window.setInterval(() => {
        const scrambled = targetText
          .split('')
          .map((char, idx) => {
            if (char === ' ' || pos / CYCLES_PER_LETTER > idx) return char;
            return CHARS[Math.floor(Math.random() * CHARS.length)];
          })
          .join('');
        labelEl.textContent = scrambled;
        pos++;
        if (pos >= targetText.length * CYCLES_PER_LETTER) {
          stopScramble();
        }
      }, SHUFFLE_TIME);
    };

    btn.addEventListener('mouseenter', scramble);
    btn.addEventListener('focus', scramble);
    btn.addEventListener('click', scramble);
    btn.addEventListener('mouseleave', () => {
      stopScramble();
      btn.classList.remove('is-encrypting');
    });
  }

  function initPanelCardSelection() {
    document.addEventListener('click', (event) => {
      const panelEl = event.target?.closest?.('.panel');
      if (panelEl) {
        BG.selectPanelCard(panelEl);
      }
    });
  }

  function initHoverTiltAndSpotlights() {
    const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reducedMotion) return;

    let activeCard = null;
    const resetCard = (el) => {
      if (!el) return;
      el.classList.remove('is-spotlit', 'is-tilting');
      el.style.removeProperty('--tilt-rx');
      el.style.removeProperty('--tilt-ry');
    };

    document.addEventListener('pointermove', (event) => {
      // 1. Hover Tilt + Spotlight on KPI cards & Personal Record highlight
      const card = event.target?.closest?.('.stat-card, .highlight-content');
      if (activeCard && activeCard !== card) {
        resetCard(activeCard);
        activeCard = null;
      }
      if (card) {
        activeCard = card;
        const rect = card.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const x = event.clientX - rect.left;
          const y = event.clientY - rect.top;
          const nx = (x / rect.width) * 2 - 1;  // -1..1
          const ny = (y / rect.height) * 2 - 1; // -1..1
          const maxTilt = card.classList.contains('highlight-content') ? 3.5 : 5;
          card.style.setProperty('--spot-x', `${x.toFixed(1)}px`);
          card.style.setProperty('--spot-y', `${y.toFixed(1)}px`);
          card.style.setProperty('--tilt-rx', `${(-ny * maxTilt).toFixed(2)}deg`);
          card.style.setProperty('--tilt-ry', `${(nx * maxTilt).toFixed(2)}deg`);
          card.classList.add('is-spotlit', 'is-tilting');
        }
      }

      // 2. Spotlight tracking on primary CTA buttons (.add-button)
      const cta = event.target?.closest?.('.add-button');
      if (cta) {
        const rect = cta.getBoundingClientRect();
        cta.style.setProperty('--btn-x', `${(event.clientX - rect.left).toFixed(1)}px`);
        cta.style.setProperty('--btn-y', `${(event.clientY - rect.top).toFixed(1)}px`);
      }
    }, { passive: true });

    document.addEventListener('pointerout', (event) => {
      if (activeCard && !activeCard.contains(event.relatedTarget)) {
        resetCard(activeCard);
        activeCard = null;
      }
    }, { passive: true });
  }

  function initBackToTop() {
    const btn = $('#back-to-top');
    if (!btn) return;
    let raf = 0;
    const sync = () => {
      raf = 0;
      const show = window.scrollY > 320 && !document.body.classList.contains('page-open');
      btn.classList.toggle('is-visible', show);
    };
    window.addEventListener('scroll', () => {
      if (!raf) raf = requestAnimationFrame(sync);
    }, { passive: true });
    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    sync();
  }

  async function start() {
    const params = new URLSearchParams(location.search);
    const reqGame = (params.get('game') || '').toLowerCase();
    if (reqGame.includes('wonder')) {
      state.activeGame = '7 Wonders';
    } else if (reqGame.includes('austria') || reqGame.includes('grand') || reqGame.includes('hotel')) {
      state.activeGame = 'Grand Austria Hotel';
    }
    if (state.activeGame !== 'Azul') {
      syncNavGameButtons(state.activeGame);
    }
    const reqTab = params.get('tab');
    if (reqTab && ['overview', 'performance', 'table', 'duels', 'locations'].includes(reqTab)) {
      state.activeTab = reqTab;
    }

    initTabs();
    initHeroParallax();
    initGameSwipe();
    initEncryptAdminButton();
    initPanelCardSelection();
    initHoverTiltAndSpotlights();
    initBackToTop();
    BG.views.bindModalsAndActions?.();
    BG.applyTheme(false);

    // Sync initial tab visibility
    $$('.dash-tab').forEach((btn) => {
      const sel = btn.dataset.tab === state.activeTab;
      btn.setAttribute('aria-selected', String(sel));
      btn.tabIndex = sel ? 0 : -1;
    });
    $$('.tab-panel').forEach((panel) => {
      panel.hidden = panel.id !== `panel-${state.activeTab}`;
    });

    // Global game switch & filters
    $$('.nav-game').forEach((button) => button.addEventListener('click', () => {
      BG.switchGame(button.dataset.game, { animate: true });
    }));

    ['#player-filter', '#period-filter', '#variant-filter', '#venue-filter'].forEach((id) => {
      $(id)?.addEventListener('change', () => { state.historyPage = 1; BG.render(); });
    });
    $('#clear-filters-btn')?.addEventListener('click', BG.clearFilters);

    // Hover.dev-style Slider Toggle (Light / Dark mode with persistent preference)
    $('#theme-mode-toggle')?.addEventListener('click', (event) => {
      const currentMode = BG.getEffectiveMode();
      const clickedOpt = event.target?.closest?.('[data-set-mode]');
      const requestedMode = clickedOpt?.dataset?.setMode;
      const nextMode = requestedMode && requestedMode !== currentMode
        ? requestedMode
        : (currentMode === 'dark' ? 'light' : 'dark');
      state.colorMode = nextMode;
      try { localStorage.setItem(COLOR_MODE_KEY, nextMode); } catch (_) {}
      BG.applyTheme(false);
      BG.render();
    });

    let resizeTimer;
    let lastCompact = isCompactViewport();
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const nowCompact = isCompactViewport();
        if (nowCompact !== lastCompact) {
          lastCompact = nowCompact;
          BG.renderActiveTab();
        }
      }, 180);
    });

    // Load saved local players (fallback when offline or before players table migration)
    try {
      const savedPlayers = JSON.parse(localStorage.getItem(PLAYERS_STORE_KEY) || '[]');
      if (Array.isArray(savedPlayers)) {
        state.localPlayers = savedPlayers.map((n) => String(n || '').trim()).filter(Boolean);
      }
    } catch (_) {
      state.localPlayers = [];
    }

    // Load data (Supabase with JSON fallback)
    try {
      if (supabaseClient) {
        const { data, error } = await supabaseClient
          .from('matches')
          .select('id,game,match_date,variant,venue,city,latitude,longitude,players')
          .order('match_date');
        if (error) throw error;
        state.seedMatches = BG.normalizeMatches(data.map((m) => ({ ...m, date: m.match_date })));
        state.databaseOnline = true;
        try {
          const { data: playersData, error: playersErr } = await supabaseClient
            .from('players')
            .select('name')
            .order('name');
          if (!playersErr && Array.isArray(playersData)) {
            state.registeredPlayers = playersData.map((r) => String(r.name || '').trim()).filter(Boolean);
            state.playersTableAvailable = true;
          }
        } catch (_) {}
      } else {
        const response = await fetch(DATA_URL, { cache: 'no-cache' });
        if (!response.ok) throw new Error('Não consegui abrir o histórico integrado.');
        state.seedMatches = BG.normalizeMatches(await response.json());
      }

      const baseKeys = new Set(state.seedMatches.map((m) => `${m.game}:${m.id}`));
      const stored = supabaseClient ? null : localStorage.getItem(STORE_KEY);
      if (stored) {
        state.localMatches = BG.normalizeMatches(JSON.parse(stored)).filter((m) => !baseKeys.has(`${m.game}:${m.id}`));
        localStorage.setItem(STORE_KEY, JSON.stringify(state.localMatches));
      } else {
        const legacy = supabaseClient ? null : localStorage.getItem(LEGACY_STORE_KEY);
        if (legacy) {
          state.localMatches = BG.normalizeMatches(JSON.parse(legacy)).filter((m) => !baseKeys.has(`${m.game}:${m.id}`));
          if (state.localMatches.length) localStorage.setItem(STORE_KEY, JSON.stringify(state.localMatches));
        }
      }

      state.allMatches = BG.normalizeMatches([...state.seedMatches, ...state.localMatches]);
      $('#reset-button')?.classList.toggle('hidden', Boolean(supabaseClient));
      if (supabaseClient) {
        if (initialAuthUrl.error) {
          BG.showToast(formatAuthCallbackError(initialAuthUrl));
          cleanAuthParamsFromUrl();
        } else if (initialAuthUrl.tokenHash) {
          const { error: otpErr } = await supabaseClient.auth.verifyOtp({
            token_hash: initialAuthUrl.tokenHash,
            type: initialAuthUrl.type || 'magiclink'
          });
          if (otpErr) BG.showToast(formatAuthCallbackError({ errorDescription: otpErr.message }));
        } else if (initialAuthUrl.code) {
          const { data: pre } = await supabaseClient.auth.getSession();
          if (!pre?.session) {
            const { error: codeErr } = await supabaseClient.auth.exchangeCodeForSession(initialAuthUrl.code);
            if (codeErr) {
              BG.showToast('Link aberto em outro navegador do iPhone. Copie o link para o Safari ou use o código de 6 dígitos na área Admin.');
            }
          }
        }

        const { data: { session } } = await supabaseClient.auth.getSession();
        await BG.updateAdminUI(session?.user || null, { showFeedback: initialAuthUrl.hasCallback });
        if (initialAuthUrl.hasCallback && !initialAuthUrl.error && !session?.user) {
          // Wait briefly in case Supabase finishes parsing URL hash asynchronously
          window.setTimeout(async () => {
            const { data: { session: lateSession } } = await supabaseClient.auth.getSession();
            if (lateSession?.user) {
              await BG.updateAdminUI(lateSession.user, { showFeedback: true });
            } else if (!state.signedInUser) {
              BG.showToast('Não consegui concluir o login pelo link. No iPhone, tente abrir o link no Safari ou usar o código de 6 dígitos.');
            }
          }, 1200);
        }

        supabaseClient.auth.onAuthStateChange((event, nextSession) => {
          window.setTimeout(() => {
            BG.updateAdminUI(nextSession?.user || null, { showFeedback: event === 'SIGNED_IN' });
          }, 0);
        });
      } else {
        await BG.updateAdminUI(null);
      }
      BG.buildFilterOptions();
      BG.render();
    } catch (error) {
      if (supabaseClient) {
        try {
          const response = await fetch(DATA_URL, { cache: 'no-cache' });
          if (response.ok) {
            state.seedMatches = BG.normalizeMatches(await response.json());
            state.allMatches = state.seedMatches.slice();
            state.databaseOnline = false;
            $('#reset-button')?.classList.add('hidden');
            await BG.updateAdminUI(null);
            BG.buildFilterOptions();
            BG.render();
            BG.showToast('Base indisponível; exibindo o histórico público integrado.');
            return;
          }
        } catch (_) {}
      }
      $('#hero-meta-text').textContent = 'Não foi possível carregar os dados';
      BG.showToast(error.message || 'Erro ao abrir o histórico.');
    }
  }

  window.addEventListener('DOMContentLoaded', start);
})();
