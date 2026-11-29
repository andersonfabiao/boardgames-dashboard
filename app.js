const DATA_URL = './data/partidas.json';
const SUPABASE_CONFIG = window.BOARDGAMES_SUPABASE || {};
const supabaseClient = SUPABASE_CONFIG.url && SUPABASE_CONFIG.publishableKey && window.supabase?.createClient
  ? window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.publishableKey)
  : null;
const STORE_KEY = 'boardgames-dashboard.local-matches.v2';
const LEGACY_STORE_KEY = 'boardgames-dashboard.matches.v1';

// Authentic Boardgame Palettes
const AZUL_COLORS = ['#14599d', '#e09a24', '#1f92a8', '#bc3428', '#233240', '#4f8dc2', '#d47c45'];
const WONDERS_COLORS = ['#d9a74a', '#c94338', '#3b945e', '#347ab8', '#8e63ad', '#b37a45', '#8f9ba6'];

const CATEGORY_META = [
  ['military', 'Militar',  '#c94338', '⚔'],
  ['coins',    'Moedas',   '#d9a74a', '◉'],
  ['base',     'Base',     '#a67443', '▲'],
  ['civilian', 'Civil',    '#347ab8', '♛'],
  ['trade',    'Comércio', '#e0b341', '⚖'],
  ['guilds',   'Guildas',  '#8e63ad', '✦'],
  ['science',  'Ciência',  '#3b945e', '⚙']
];

const KPI_GLYPHS_AZUL = ['❖', '★', '◈', '◎', '◩', '♛', '▽', '⇄'];
const KPI_GLYPHS_WONDERS = ['🏛', '♛', '✦', '⚔', '⚙', '★', '⛨', '⚖'];

let seedMatches = [];
let localMatches = [];
let allMatches = [];
let activeGame = 'Azul';
let adminUser = null;
let signedInUser = null;
let databaseOnline = false;
const chartInstances = {};
let toastTimer;

// Interactive UI state
let winrateMinGames = 1;
let scoreViewMode = 'dumbbell'; // 'dumbbell' | 'avg' | 'both'
let trendWindow = '20';         // '20' | 'all'
let shareViewMode = 'primary';  // 'primary' | 'secondary'
let wondersRadarMode = 'radar'; // 'radar' | 'bar'
let historyPage = 1;
let historyPageSize = '20';
let historySearch = '';
let historySort = 'date-desc';

// Interactive Map state (Leaflet)
let leafletMap = null;
let mapMarkersLayer = null;
let mapBaseLayers = null;
let activeMapLayerKey = 'streets';
let mapLocationIndex = new Map();
let lastMapPoints = [];
let currentRenderedMatches = [];

const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const formatDecimal = (value, digits = 1) => Number(value || 0).toFixed(digits).replace('.', ',');
const gameMatches = () => allMatches.filter((match) => match.game === activeGame);
const uniquePlayers = (matches) => [...new Set(matches.flatMap((m) => m.players.map((p) => p.name).filter(Boolean)))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

function getThemeConfig() {
  const isAzul = activeGame === 'Azul';
  return isAzul ? {
    isAzul: true,
    palette: AZUL_COLORS,
    text: '#0f253a',
    muted: '#5d7488',
    grid: 'rgba(20, 89, 157, 0.10)',
    surface: '#ffffff',
    tooltipBg: '#0c2742',
    tooltipTitle: '#f5f9fc',
    tooltipBody: '#cbe3f2',
    tooltipBorder: '#2a77a8',
    centerNumber: '#0f4c81',
    centerLabel: '#586e82',
    displayFont: '"Yeseva One", "Cormorant Garamond", Georgia, serif',
    barPrimary: '#14599d',
    barPrimaryEnd: '#1f92a8',
    barSecondary: '#e09a24',
    barSecondaryEnd: '#f0b84c',
    barTertiary: '#1f92a8',
    barLocation: '#1b7a99',
    refLine: 'rgba(188, 52, 40, 0.72)',
    refBg: '#bc3428',
    refText: '#ffffff',
    areaTop: 'rgba(20, 89, 157, 0.24)',
    areaBottom: 'rgba(20, 89, 157, 0.01)',
    radarPrimary: '#14599d',
    radarPrimaryFill: 'rgba(20, 89, 157, 0.24)',
    radarSecondary: '#e09a24',
    radarSecondaryFill: 'rgba(224, 154, 36, 0.18)',
    dumbbellTrack: 'rgba(20, 89, 157, 0.24)',
    dumbbellMin: '#6b869e',
    dumbbellAvg: '#14599d',
    dumbbellMax: '#e09a24',
    rankColors: ['#e09a24', '#14599d', '#1f92a8', '#4f8dc2']
  } : {
    isAzul: false,
    palette: WONDERS_COLORS,
    text: '#f2e8d5',
    muted: '#b5a180',
    grid: 'rgba(217, 167, 74, 0.14)',
    surface: '#1f1913',
    tooltipBg: '#17110a',
    tooltipTitle: '#f6d98f',
    tooltipBody: '#eadbc0',
    tooltipBorder: '#c9973e',
    centerNumber: '#f4d384',
    centerLabel: '#b5a180',
    displayFont: '"Cinzel", Georgia, serif',
    barPrimary: '#8c724d',
    barPrimaryEnd: '#b8945e',
    barSecondary: '#d9a74a',
    barSecondaryEnd: '#f1cc76',
    barTertiary: '#3b945e',
    barLocation: '#b8843b',
    refLine: 'rgba(230, 190, 103, 0.82)',
    refBg: '#c99235',
    refText: '#1a1309',
    areaTop: 'rgba(230, 190, 103, 0.28)',
    areaBottom: 'rgba(230, 190, 103, 0.01)',
    radarPrimary: '#e6be67',
    radarPrimaryFill: 'rgba(230, 190, 103, 0.28)',
    radarSecondary: '#58b880',
    radarSecondaryFill: 'rgba(59, 148, 94, 0.16)',
    dumbbellTrack: 'rgba(230, 190, 103, 0.28)',
    dumbbellMin: '#8f7d60',
    dumbbellAvg: '#e6be67',
    dumbbellMax: '#58b880',
    rankColors: ['#e6be67', '#3b945e', '#347ab8', '#9e7f52']
  };
}

function makeHorizontalGradient(startColor, endColor) {
  return (context) => {
    const { ctx, chartArea } = context.chart;
    if (!chartArea) return startColor;
    const grad = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
    grad.addColorStop(0, startColor);
    grad.addColorStop(1, endColor);
    return grad;
  };
}

function makeVerticalGradient(topColor, bottomColor) {
  return (context) => {
    const { ctx, chartArea } = context.chart;
    if (!chartArea) return topColor;
    const grad = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    return grad;
  };
}

function applyTheme(triggerFlash = false) {
  const isAzul = activeGame === 'Azul';
  document.body.dataset.theme = isAzul ? 'azul' : 'seven-wonders';
  const meta = $('#theme-color-meta');
  if (meta) meta.setAttribute('content', isAzul ? '#0f4c81' : '#13100c');

  if (triggerFlash) {
    const veil = $('#theme-veil');
    if (veil) {
      veil.className = 'theme-veil';
      void veil.offsetWidth;
      veil.classList.add(isAzul ? 'flash-azul' : 'flash-wonders');
    }
  }
}

async function start() {
  const requestedGame = new URLSearchParams(location.search).get('game');
  if (requestedGame && requestedGame.toLowerCase().includes('wonder')) {
    activeGame = '7 Wonders';
    document.querySelectorAll('.nav-game').forEach((b) => b.classList.toggle('active', b.dataset.game === activeGame));
  }
  initScrollReveal();
  initHeroParallax();
  applyTheme(false);
  try {
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('matches').select('id,game,match_date,variant,venue,city,latitude,longitude,players').order('match_date');
      if (error) throw error;
      seedMatches = normalizeMatches(data.map((m) => ({ ...m, date: m.match_date })));
      databaseOnline = true;
    } else {
      const response = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error('Não consegui abrir o histórico integrado. Atualize a página e tente novamente.');
      seedMatches = normalizeMatches(await response.json());
    }
    const baseKeys = new Set(seedMatches.map((m) => `${m.game}:${m.id}`));
    const stored = supabaseClient ? null : localStorage.getItem(STORE_KEY);
    if (stored) {
      localMatches = normalizeMatches(JSON.parse(stored)).filter((m) => !baseKeys.has(`${m.game}:${m.id}`));
      localStorage.setItem(STORE_KEY, JSON.stringify(localMatches));
    } else {
      const legacy = supabaseClient ? null : localStorage.getItem(LEGACY_STORE_KEY);
      if (legacy) {
        localMatches = normalizeMatches(JSON.parse(legacy)).filter((m) => !baseKeys.has(`${m.game}:${m.id}`));
        if (localMatches.length) localStorage.setItem(STORE_KEY, JSON.stringify(localMatches));
      }
    }
    allMatches = normalizeMatches([...seedMatches, ...localMatches]);
    $('#reset-button').classList.toggle('hidden', Boolean(supabaseClient));
    updateAdminUI(adminUser);
    if (supabaseClient) {
      const { data: { session } } = await supabaseClient.auth.getSession();
      await updateAdminUI(session?.user || null);
      supabaseClient.auth.onAuthStateChange((event, session) => {
        window.setTimeout(() => updateAdminUI(session?.user || null, event === 'SIGNED_IN'), 0);
      });
    }
    buildPlayerFilter();
    render();
  } catch (error) {
    if (supabaseClient) {
      try {
        const response = await fetch(DATA_URL, { cache: 'no-cache' });
        if (response.ok) {
          seedMatches = normalizeMatches(await response.json());
          allMatches = seedMatches.slice();
          databaseOnline = false;
          $('#reset-button').classList.add('hidden');
          updateAdminUI(null);
          buildPlayerFilter();
          render();
          showToast('Base indisponível; exibindo o histórico público integrado.');
          return;
        }
      } catch (_) {}
    }
    $('#hero-meta-text').textContent = 'Não foi possível carregar os dados';
    showToast(error.message || 'Erro ao abrir o histórico.');
  }
}

function normalizeMatches(list) {
  if (!Array.isArray(list)) throw new Error('O arquivo de dados precisa conter uma lista de partidas.');
  return list.filter((m) => m && ['Azul', '7 Wonders'].includes(m.game) && Array.isArray(m.players)).map((m, i) => ({
    id: String(m.id || `${m.game}-${m.date || 'sem-data'}-${i}`),
    game: m.game,
    date: m.date || m.match_date || '',
    variant: m.variant || (m.game === 'Azul' ? 'Padrão' : 'A'),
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
}

function finiteCoordinate(value) {
  return value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

async function updateAdminUI(user, showDenied = false) {
  signedInUser = user || null;
  let authorized = false;
  let accessCheckFailed = false;
  if (user && supabaseClient && databaseOnline) {
    const { data, error } = await supabaseClient.rpc('is_boardgames_admin');
    authorized = !error && data === true;
    accessCheckFailed = Boolean(error);
  }
  adminUser = authorized ? user : null;
  $('#admin-button').classList.toggle('hidden', !supabaseClient);
  $('#admin-button').textContent = adminUser ? 'Sair da área admin' : signedInUser ? 'Sair da sessão' : 'Área do administrador';
  $('#open-form').classList.toggle('hidden', Boolean(supabaseClient) && (!databaseOnline || !adminUser));
  if (showDenied && signedInUser && !adminUser) {
    showToast(accessCheckFailed ? 'Não consegui verificar a permissão. Tente novamente.' : 'Esta conta não tem acesso de administrador.');
  }
}

function persist() {
  localStorage.setItem(STORE_KEY, JSON.stringify(localMatches));
  allMatches = normalizeMatches([...seedMatches, ...localMatches]);
  buildPlayerFilter();
  render();
}

function buildPlayerFilter() {
  const select = $('#player-filter');
  const current = select.value;
  select.innerHTML = '<option value="all">Todos os jogadores</option>' +
    uniquePlayers(gameMatches()).map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');
  if ([...select.options].some((o) => o.value === current)) select.value = current;
}

function filteredMatches() {
  let matches = gameMatches().slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const period = $('#period-filter').value;
  const person = $('#player-filter').value;
  if (period === 'year') matches = matches.filter((m) => m.date.startsWith(String(new Date().getFullYear())));
  if (person !== 'all') matches = matches.filter((m) => m.players.some((p) => p.name === person));
  if (period === 'recent') matches = matches.slice(-10);
  return { matches, person };
}

function render() {
  const base = gameMatches();
  const { matches, person } = filteredMatches();
  currentRenderedMatches = matches;
  const players = uniquePlayers(base);
  const isAzul = activeGame === 'Azul';
  const sinceYear = base.map((m) => m.date.slice(0, 4)).filter(Boolean).sort()[0] || '2020';

  $('#hero-title').textContent = activeGame;
  $('#hero-subtitle').textContent = isAzul
    ? 'Azulejos do Palácio Real de Évora — cada partida deixa sua marca no muro.'
    : 'Três eras, sete monumentos — uma lenda construída a cada partida.';
  $('#hero-meta-text').textContent = base.length
    ? `${base.length} ${base.length === 1 ? 'partida registrada' : 'partidas registradas'}`
    : 'Histórico integrado indisponível';
  $('#hero-players').textContent = base.length
    ? `${players.length} ${players.length === 1 ? 'jogador' : 'jogadores'}`
    : 'os dados ficam neste navegador';
  $('#hero-caption').textContent = isAzul
    ? 'AZULEJOS DO PALÁCIO · EDIÇÃO DA CASA'
    : 'SETE MARAVILHAS · CRÔNICAS DA ANTIGUIDADE';
  $('#hero-eyebrow').innerHTML = (isAzul ? 'PALÁCIO REAL DE ÉVORA' : 'CRÔNICAS DAS ERAS') +
    ` <span>•</span> DESDE ${escapeHtml(sinceYear)}`;

  const overviewKicker = $('#overview-kicker');
  const overviewTitle = $('#overview-title');
  if (overviewKicker) overviewKicker.textContent = isAzul ? 'MURAL DA TEMPORADA' : 'ANÁLISE DO IMPÉRIO';
  if (overviewTitle) overviewTitle.textContent = isAzul ? 'O placar da temporada' : 'O legado das eras';

  renderStats(matches, person);
  renderCharts(matches, person);
  renderStreaksAndPodium(matches, person);
  renderMap(matches);
  renderInsights(matches, person);
  renderHistory(matches);
}

function animateCounter(el, target, decimals = 0, suffix = '') {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !Number.isFinite(target)) {
    el.textContent = (decimals ? target.toFixed(decimals).replace('.', ',') : String(Math.round(target))) + suffix;
    return;
  }
  const duration = 560;
  const startTime = performance.now();
  function step(now) {
    const progress = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = target * eased;
    el.textContent = (decimals ? current.toFixed(decimals).replace('.', ',') : String(Math.round(current))) + suffix;
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// ==========================================================================
// KPI CARDS WITH INLINE SVG MICRO-VISUALS (GAUGE & SPARKLINES)
// ==========================================================================

function buildRadialGaugeSvg(percent, color) {
  const clamped = Math.max(0, Math.min(100, percent));
  const arcLen = 94.25; // pi * r (r=30)
  const dashOffset = (arcLen * (1 - clamped / 100)).toFixed(2);
  return `
    <svg class="kpi-gauge" viewBox="0 0 74 44" aria-hidden="true">
      <path d="M 7 38 A 30 30 0 0 1 67 38" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M 7 38 A 30 30 0 0 1 67 38" fill="none" stroke="${color}" stroke-width="6.5" stroke-linecap="round"
            stroke-dasharray="${arcLen}" stroke-dashoffset="${dashOffset}"/>
    </svg>
  `;
}

function buildSparklineAreaSvg(values, color, idSuffix) {
  if (values.length < 2) return '';
  const w = 104, h = 34, pad = 3;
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
  const gradId = `spark-grad-${idSuffix}`;
  return `
    <svg class="kpi-sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#${gradId})"/>
      <path d="${linePath}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.8" fill="${color}"/>
    </svg>
  `;
}

function buildMiniBarsSvg(counts, color) {
  if (!counts.length) return '';
  const w = 96, h = 30;
  const max = Math.max(...counts, 1);
  const gap = 3;
  const bw = Math.max(4, (w - gap * (counts.length - 1)) / counts.length);
  const rects = counts.map((c, i) => {
    const bh = Math.max(4, (c / max) * (h - 2));
    const x = i * (bw + gap);
    const y = h - bh;
    const opacity = (0.45 + 0.55 * (c / max)).toFixed(2);
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2.5" fill="${color}" fill-opacity="${opacity}"/>`;
  }).join('');
  return `<svg class="kpi-minibars" viewBox="0 0 ${w} ${h}" aria-hidden="true">${rects}</svg>`;
}

function renderStats(matches, person) {
  const rounds = matches.length;
  const rows = matches.flatMap((m) => m.players);
  const visibleRows = person === 'all' ? rows : rows.filter((p) => p.name === person);
  const wins = visibleRows.filter((p) => p.won).length;
  const mean = visibleRows.length ? visibleRows.reduce((s, p) => s + p.score, 0) / visibleRows.length : 0;
  const best = visibleRows.length ? Math.max(...visibleRows.map((p) => p.score)) : 0;
  const worst = visibleRows.length ? Math.min(...visibleRows.map((p) => p.score)) : 0;
  const winRate = visibleRows.length ? (wins / visibleRows.length) * 100 : 0;
  const gaps = matches
    .map((m) => m.players.map((p) => p.score).sort((a, b) => b - a))
    .filter((scores) => scores.length > 1)
    .map((scores) => scores[0] - scores[1]);
  const averageGap = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;

  const theme = getThemeConfig();
  const glyphs = theme.isAzul ? KPI_GLYPHS_AZUL : KPI_GLYPHS_WONDERS;

  // Prepare micro-visual series
  const yearCountsMap = new Map();
  for (const m of matches) {
    const y = (m.date || '').slice(0, 4) || '—';
    yearCountsMap.set(y, (yearCountsMap.get(y) || 0) + 1);
  }
  const yearCounts = [...yearCountsMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, c]) => c);

  const recentMeans = matches.slice(-14).map((m) => {
    const list = person === 'all' ? m.players : m.players.filter((p) => p.name === person);
    return list.length ? list.reduce((s, p) => s + p.score, 0) / list.length : null;
  }).filter((v) => v !== null);

  const cards = [
    {
      label: 'PARTIDAS',
      value: rounds,
      decimals: 0,
      suffix: '',
      detail: `${visibleRows.length} participações`,
      visual: buildMiniBarsSvg(yearCounts, theme.palette[0])
    },
    {
      label: 'VITÓRIAS',
      value: wins,
      decimals: 0,
      suffix: '',
      detail: person === 'all' ? 'somadas entre os jogadores' : `de ${escapeHtml(person)}`
    },
    {
      label: 'APROVEITAMENTO',
      value: winRate,
      decimals: 1,
      suffix: '%',
      detail: 'vitórias / participações',
      visual: buildRadialGaugeSvg(winRate, theme.palette[2])
    },
    {
      label: 'JOGADORES',
      value: uniquePlayers(matches).length,
      decimals: 0,
      suffix: '',
      detail: 'na seleção atual'
    },
    {
      label: 'PONTUAÇÃO MÉDIA',
      value: mean,
      decimals: 1,
      suffix: '',
      detail: 'por jogador / partida',
      visual: buildSparklineAreaSvg(recentMeans, theme.barPrimary, 'mean')
    },
    {
      label: 'RECORDE',
      value: best,
      decimals: 0,
      suffix: '',
      detail: person === 'all' ? 'maior pontuação' : 'recorde pessoal'
    },
    {
      label: 'MENOR PONTUAÇÃO',
      value: worst,
      decimals: 0,
      suffix: '',
      detail: person === 'all' ? 'menor resultado' : 'resultado pessoal'
    },
    {
      label: 'DISTÂNCIA MÉDIA',
      value: averageGap,
      decimals: 1,
      suffix: '',
      detail: 'pontos entre 1º e 2º'
    }
  ];

  const grid = $('#stats-grid');
  grid.innerHTML = cards.map((card, i) => {
    const color = theme.palette[i % theme.palette.length];
    return `
      <article class="stat-card" style="--stat-color:${color}">
        <span class="stat-accent"></span>
        <div class="stat-head">
          <div class="stat-label">${card.label}</div>
          <span class="stat-glyph" aria-hidden="true">${glyphs[i]}</span>
        </div>
        <div class="stat-main">
          <div class="stat-value" data-target="${card.value}" data-decimals="${card.decimals}" data-suffix="${card.suffix}">0</div>
          ${card.visual ? `<div class="stat-micro">${card.visual}</div>` : ''}
        </div>
        <div class="stat-detail">${card.detail}</div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('.stat-value').forEach((el) => {
    animateCounter(el, Number(el.dataset.target), Number(el.dataset.decimals), el.dataset.suffix || '');
  });
}

// ==========================================================================
// CHART.JS CUSTOM PLUGINS
// ==========================================================================

function drawChart(id, type, data, options, plugins = []) {
  const canvas = $(`#${id}`);
  if (!canvas || typeof Chart === 'undefined') return;
  if (chartInstances[id]) chartInstances[id].destroy();
  chartInstances[id] = new Chart(canvas, { type, data, options, plugins });
}

function makeChartStyles(theme) {
  return {
    tooltip: {
      backgroundColor: theme.tooltipBg,
      titleColor: theme.tooltipTitle,
      bodyColor: theme.tooltipBody,
      borderColor: theme.tooltipBorder,
      borderWidth: 1,
      padding: 12,
      cornerRadius: 8,
      titleFont: { family: 'Plus Jakarta Sans', weight: '700', size: 11.5 },
      bodyFont: { family: 'Plus Jakarta Sans', size: 11 }
    },
    legend: {
      position: 'bottom',
      labels: {
        usePointStyle: true,
        boxWidth: 8,
        boxHeight: 8,
        padding: 14,
        color: theme.muted,
        font: { family: 'Plus Jakarta Sans', size: 10.5, weight: '600' }
      }
    },
    xTicks: { color: theme.muted, font: { family: 'Plus Jakarta Sans', size: 10 } },
    yTicks: { color: theme.text, font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' } }
  };
}

const centerLabelPlugin = {
  id: 'centerLabel',
  afterDraw(chart, args, opts) {
    if (!opts?.value && opts?.value !== 0) return;
    const { ctx, chartArea } = chart;
    if (!chartArea) return;
    const x = (chartArea.left + chartArea.right) / 2;
    const y = (chartArea.top + chartArea.bottom) / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.numberColor || '#0f4c81';
    ctx.font = `700 24px ${opts.displayFont || 'Georgia, serif'}`;
    ctx.fillText(String(opts.value), x, y - 6);
    ctx.fillStyle = opts.labelColor || '#6c7c89';
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(opts.label || '', x, y + 14);
    ctx.restore();
  }
};

const barValueLabelPlugin = {
  id: 'barValueLabel',
  afterDatasetsDraw(chart, args, opts) {
    if (!opts?.enabled) return;
    const { ctx, chartArea } = chart;
    if (!chartArea) return;
    ctx.save();
    ctx.font = opts.font || '700 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) return;
      meta.data.forEach((bar, dataIndex) => {
        const raw = dataset.data[dataIndex];
        if (raw === null || raw === undefined) return;
        const label = typeof opts.formatter === 'function'
          ? opts.formatter(raw, { datasetIndex, dataIndex, dataset, chart })
          : String(raw);
        if (!label) return;
        const x = Math.max(bar.x, chartArea.left) + (opts.offset ?? 6);
        const y = bar.y;
        ctx.fillStyle = typeof opts.color === 'function'
          ? opts.color(raw, { datasetIndex, dataIndex })
          : (opts.color || '#0f253a');
        ctx.fillText(label, x, y);
      });
    });
    ctx.restore();
  }
};

const verticalBarValuePlugin = {
  id: 'verticalBarValue',
  afterDatasetsDraw(chart, args, opts) {
    if (!opts?.enabled) return;
    const { ctx } = chart;
    const meta = chart.getDatasetMeta(opts.datasetIndex ?? 0);
    if (!meta || meta.hidden) return;
    ctx.save();
    ctx.font = '700 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = opts.color || '#0f253a';
    meta.data.forEach((bar, idx) => {
      const val = chart.data.datasets[opts.datasetIndex ?? 0].data[idx];
      if (val === null || val === undefined) return;
      const text = opts.formatter ? opts.formatter(val, idx) : String(val);
      ctx.fillText(text, bar.x, bar.y - 5);
    });
    ctx.restore();
  }
};

const referenceLinePlugin = {
  id: 'referenceLine',
  afterDatasetsDraw(chart, args, opts) {
    if (!opts?.enabled || !Number.isFinite(opts.value)) return;
    const xScale = chart.scales.x;
    const { ctx, chartArea } = chart;
    if (!xScale || !chartArea) return;
    const x = xScale.getPixelForValue(opts.value);
    if (x < chartArea.left || x > chartArea.right) return;

    ctx.save();
    ctx.strokeStyle = opts.lineColor || 'rgba(188, 52, 40, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.setLineDash([]);

    if (opts.label) {
      ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
      const padX = 7;
      const textWidth = ctx.measureText(opts.label).width;
      const boxW = textWidth + padX * 2;
      const boxH = 18;
      let boxX = x - boxW / 2;
      boxX = Math.max(chartArea.left, Math.min(chartArea.right - boxW, boxX));
      const boxY = Math.max(2, chartArea.top - boxH - 4);

      ctx.fillStyle = opts.badgeBg || '#bc3428';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(boxX, boxY, boxW, boxH, 4);
      else ctx.rect(boxX, boxY, boxW, boxH);
      ctx.fill();

      ctx.fillStyle = opts.badgeText || '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.label, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
    }
    ctx.restore();
  }
};

// Draws Min / Avg / Max lollipop nodes on top of horizontal floating range bars
const dumbbellDotsPlugin = {
  id: 'dumbbellDots',
  afterDatasetsDraw(chart, args, opts) {
    if (!opts?.enabled || !Array.isArray(opts.items)) return;
    const { ctx, scales } = chart;
    const xScale = scales.x;
    const meta = chart.getDatasetMeta(0);
    if (!xScale || !meta) return;

    ctx.save();
    opts.items.forEach((p, idx) => {
      const bar = meta.data[idx];
      if (!bar) return;
      const y = bar.y;
      const xMin = xScale.getPixelForValue(p.worst);
      const xAvg = xScale.getPixelForValue(p.average);
      const xMax = xScale.getPixelForValue(p.best);

      // Min hollow node
      ctx.beginPath();
      ctx.arc(xMin, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = opts.surface || '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = opts.minColor || '#6b869e';
      ctx.stroke();

      // Max bright node
      ctx.beginPath();
      ctx.arc(xMax, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = opts.maxColor || '#e09a24';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = opts.surface || '#ffffff';
      ctx.stroke();

      // Avg prominent ring node
      ctx.beginPath();
      ctx.arc(xAvg, y, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = opts.avgColor || '#14599d';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = opts.surface || '#ffffff';
      ctx.stroke();

      // Right label: "69,7 (44–125)"
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = opts.textColor || '#0f253a';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${formatDecimal(p.average, 1)}`, xMax + 9, y);
    });
    ctx.restore();
  }
};

// Draws quadrant crosshairs, corner tags, and player labels on bubble chart
const quadrantBubblePlugin = {
  id: 'quadrantBubble',
  beforeDatasetsDraw(chart, args, opts) {
    if (!opts?.enabled) return;
    const { ctx, chartArea, scales } = chart;
    if (!chartArea || !scales.x || !scales.y) return;
    const cx = scales.x.getPixelForValue(opts.midX);
    const cy = scales.y.getPixelForValue(opts.midY);

    ctx.save();
    ctx.strokeStyle = opts.lineColor || 'rgba(128,128,128,0.28)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    if (cx >= chartArea.left && cx <= chartArea.right) {
      ctx.beginPath();
      ctx.moveTo(cx, chartArea.top);
      ctx.lineTo(cx, chartArea.bottom);
      ctx.stroke();
    }
    if (cy >= chartArea.top && cy <= chartArea.bottom) {
      ctx.beginPath();
      ctx.moveTo(chartArea.left, cy);
      ctx.lineTo(chartArea.right, cy);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = opts.labelColor || 'rgba(120,120,120,0.65)';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'right';
    ctx.fillText('VETERANOS DOMINANTES', chartArea.right - 6, chartArea.top + 6);
    ctx.textAlign = 'left';
    ctx.fillText('ALTA EFICIÊNCIA', chartArea.left + 6, chartArea.top + 6);
    ctx.textBaseline = 'bottom';
    ctx.fillText('ESPORÁDICOS', chartArea.left + 6, chartArea.bottom - 6);
    ctx.textAlign = 'right';
    ctx.fillText('FREQUENTES', chartArea.right - 6, chartArea.bottom - 6);
    ctx.restore();
  },
  afterDatasetsDraw(chart, args, opts) {
    if (!opts?.enabled || !Array.isArray(opts.items)) return;
    const { ctx, chartArea } = chart;
    const meta = chart.getDatasetMeta(0);
    if (!meta || !chartArea) return;
    ctx.save();
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const placed = [];

    meta.data.forEach((pt, idx) => {
      const item = opts.items[idx];
      if (!item) return;
      const r = pt.options?.radius || 10;
      const textW = ctx.measureText(item.name).width + 6;
      const textH = 13;
      const candidates = [
        [pt.x, pt.y - r - 9],
        [pt.x, pt.y + r + 9],
        [pt.x + r + textW / 2 + 4, pt.y],
        [pt.x - r - textW / 2 - 4, pt.y],
        [pt.x, pt.y - r - 22],
        [pt.x, pt.y + r + 22]
      ];
      let chosen = candidates[0];
      for (const [cx, cy] of candidates) {
        const clampedX = Math.max(chartArea.left + textW / 2 + 2, Math.min(chartArea.right - textW / 2 - 2, cx));
        const clampedY = Math.max(chartArea.top + 8, Math.min(chartArea.bottom - 8, cy));
        const overlaps = placed.some((b) => Math.abs(b.x - clampedX) < (b.w + textW) / 2 && Math.abs(b.y - clampedY) < (b.h + textH) / 2);
        if (!overlaps) {
          chosen = [clampedX, clampedY];
          break;
        }
      }
      const lx = Math.max(chartArea.left + textW / 2 + 2, Math.min(chartArea.right - textW / 2 - 2, chosen[0]));
      const ly = Math.max(chartArea.top + 8, Math.min(chartArea.bottom - 8, chosen[1]));
      placed.push({ x: lx, y: ly, w: textW, h: textH });

      ctx.lineWidth = 3.5;
      ctx.strokeStyle = opts.surface || '#ffffff';
      ctx.lineJoin = 'round';
      ctx.strokeText(item.name, lx, ly);
      ctx.fillStyle = opts.textColor || '#0f253a';
      ctx.fillText(item.name, lx, ly);
    });
    ctx.restore();
  }
};

function playerSummary(matches) {
  const result = new Map();
  for (const match of matches) {
    for (const p of match.players) {
      const current = result.get(p.name) || { name: p.name, played: 0, wins: 0, podiums: 0, scores: [] };
      current.played++;
      current.wins += p.won ? 1 : 0;
      if (p.won || (p.rank > 0 && p.rank <= 2)) current.podiums++;
      current.scores.push(p.score);
      result.set(p.name, current);
    }
  }
  return [...result.values()].map((p) => {
    const sum = p.scores.reduce((a, b) => a + b, 0);
    return {
      ...p,
      winRate: p.played ? (p.wins / p.played) * 100 : 0,
      podiumRate: p.played ? (p.podiums / p.played) * 100 : 0,
      average: p.scores.length ? sum / p.scores.length : 0,
      best: Math.max(...p.scores),
      worst: Math.min(...p.scores)
    };
  });
}

function makeDoughnut(id, labels, values, colors, total, label, theme, styles) {
  const show = values.some((value) => value > 0);
  const sum = values.reduce((a, b) => a + b, 0);
  drawChart(
    id,
    'doughnut',
    {
      labels: show ? labels : [],
      datasets: [{
        data: show ? values : [],
        backgroundColor: colors,
        borderColor: theme.surface,
        borderWidth: 3,
        hoverOffset: 9
      }]
    },
    {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '66%',
      animation: { duration: 700, easing: 'easeOutQuart' },
      plugins: {
        legend: { ...styles.legend },
        tooltip: {
          ...styles.tooltip,
          callbacks: {
            label(ctx) {
              const v = ctx.parsed;
              const pct = sum ? formatDecimal((v / sum) * 100, 1) : '0,0';
              return ` ${ctx.label}: ${v} (${pct}%)`;
            }
          }
        },
        centerLabel: {
          value: total,
          label,
          numberColor: theme.centerNumber,
          labelColor: theme.centerLabel,
          displayFont: theme.displayFont
        }
      }
    },
    [centerLabelPlugin]
  );
}

// ==========================================================================
// MAIN CHARTS RENDERER (BOTH AZUL & 7 WONDERS)
// ==========================================================================

function renderCharts(matches, person) {
  const theme = getThemeConfig();
  const styles = makeChartStyles(theme);
  const allSummaries = playerSummary(matches);
  const allRows = matches.flatMap((m) => m.players);
  const overallAvgScore = allRows.length ? allRows.reduce((s, p) => s + p.score, 0) / allRows.length : 0;
  const overallWinRate = allRows.length ? (allRows.filter((p) => p.won).length / allRows.length) * 100 : 0;

  const setRankHeight = (id, count, base = 292) => {
    const canvas = $(`#${id}`);
    if (canvas?.parentElement) canvas.parentElement.style.height = `${Math.max(base, count * 31)}px`;
  };

  // 1. Vitórias e partidas por jogador
  const rankingList = allSummaries
    .slice()
    .sort((a, b) => b.wins - a.wins || b.played - a.played || b.average - a.average);
  setRankHeight('ranking-chart', rankingList.length);

  drawChart(
    'ranking-chart',
    'bar',
    {
      labels: rankingList.map((p) => p.name),
      datasets: [
        {
          label: 'Partidas',
          data: rankingList.map((p) => p.played),
          backgroundColor: makeHorizontalGradient(theme.barPrimary, theme.barPrimaryEnd),
          borderRadius: 6,
          barPercentage: 0.82,
          categoryPercentage: 0.78
        },
        {
          label: 'Vitórias',
          data: rankingList.map((p) => p.wins),
          backgroundColor: makeHorizontalGradient(theme.barSecondary, theme.barSecondaryEnd),
          borderRadius: 6,
          barPercentage: 0.82,
          categoryPercentage: 0.78
        }
      ]
    },
    {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 36, top: 4 } },
      animation: { duration: 650 },
      plugins: {
        legend: { ...styles.legend },
        tooltip: {
          ...styles.tooltip,
          callbacks: {
            afterBody(items) {
              const p = rankingList[items[0]?.dataIndex];
              if (!p) return '';
              return [
                `Aproveitamento: ${formatDecimal(p.winRate, 1)}% · Pódio (Top 2): ${formatDecimal(p.podiumRate, 1)}%`,
                `Pontuação média: ${formatDecimal(p.average, 1)} pts (Rec: ${p.best})`
              ];
            }
          }
        },
        barValueLabel: { enabled: true, color: theme.text, offset: 6, formatter: (val) => String(val) }
      },
      scales: {
        x: { beginAtZero: true, ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
        y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
      }
    },
    [barValueLabelPlugin]
  );

  // 2. Ranking — Taxa de aproveitamento (%)
  let winrateList = allSummaries.filter((p) => p.played >= winrateMinGames);
  const fellBackWinrate = winrateList.length === 0 && allSummaries.length > 0;
  if (fellBackWinrate) winrateList = allSummaries.slice();
  winrateList = winrateList.sort((a, b) => b.winRate - a.winRate || b.wins - a.wins || b.played - a.played);
  setRankHeight('winrate-chart', winrateList.length);

  const winrateNote = $('#winrate-note');
  if (winrateNote) {
    winrateNote.textContent = winrateMinGames > 1 && !fellBackWinrate
      ? `Jogadores com pelo menos ${winrateMinGames} partidas · Linha tracejada: média geral (${formatDecimal(overallWinRate, 1)}%)`
      : `Percentual de vitórias sobre partidas disputadas · Linha tracejada: média geral (${formatDecimal(overallWinRate, 1)}%)`;
  }

  const maxWinrate = Math.max(50, ...winrateList.map((p) => p.winRate), overallWinRate);
  drawChart(
    'winrate-chart',
    'bar',
    {
      labels: winrateList.map((p, i) => `${i + 1}º ${p.name}`),
      datasets: [{
        label: 'Aproveitamento (%)',
        data: winrateList.map((p) => Number(p.winRate.toFixed(1))),
        backgroundColor: winrateList.map((_, i) => theme.rankColors[Math.min(i, theme.rankColors.length - 1)]),
        borderRadius: 6,
        maxBarThickness: 20
      }]
    },
    {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 98, top: 24 } },
      animation: { duration: 650 },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...styles.tooltip,
          callbacks: {
            label(ctx) {
              const p = winrateList[ctx.dataIndex];
              return ` Aproveitamento: ${formatDecimal(p.winRate, 1)}%`;
            },
            afterLabel(ctx) {
              const p = winrateList[ctx.dataIndex];
              return [
                ` Vitórias: ${p.wins} de ${p.played} partidas`,
                ` Pódio (Top 2): ${formatDecimal(p.podiumRate, 1)}% · Média: ${formatDecimal(p.average, 1)} pts`
              ];
            }
          }
        },
        barValueLabel: {
          enabled: true,
          color: theme.text,
          offset: 7,
          formatter: (val, ctx) => {
            const p = winrateList[ctx.dataIndex];
            return `${formatDecimal(val, 1)}% (${p.wins}/${p.played})`;
          }
        },
        referenceLine: {
          enabled: allRows.length > 0,
          value: overallWinRate,
          label: `Média ${formatDecimal(overallWinRate, 1)}%`,
          lineColor: theme.refLine,
          badgeBg: theme.refBg,
          badgeText: theme.refText
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          suggestedMax: Math.min(100, Math.ceil((maxWinrate + 8) / 10) * 10),
          ticks: { ...styles.xTicks, callback: (v) => `${v}%` },
          grid: { color: theme.grid },
          border: { display: false }
        },
        y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
      }
    },
    [barValueLabelPlugin, referenceLinePlugin]
  );

  // 3. Ranking — Pontuação (Faixa Dumbbell / Média / Média × Recorde)
  const scoreList = allSummaries.slice().sort((a, b) => b.average - a.average || b.best - a.best);
  setRankHeight('score-chart', scoreList.length);

  const scoreTitleEl = $('#score-chart-title');
  const scoreNoteEl = $('#score-note');

  if (scoreViewMode === 'dumbbell') {
    if (scoreTitleEl) scoreTitleEl.textContent = 'Faixa de pontuação (Mín · Média · Máx)';
    if (scoreNoteEl) scoreNoteEl.textContent = `Círculo vazio: mínima · Ponto central: média · Ponta destacada: recorde · Tracejado: média geral (${formatDecimal(overallAvgScore, 1)} pts)`;

    const minFloor = scoreList.length ? Math.max(0, Math.floor((Math.min(...scoreList.map((p) => p.worst)) - 6) / 10) * 10) : 0;
    const maxCeil = scoreList.length ? Math.ceil((Math.max(...scoreList.map((p) => p.best)) + 10) / 10) * 10 : 100;

    drawChart(
      'score-chart',
      'bar',
      {
        labels: scoreList.map((p, i) => `${i + 1}º ${p.name}`),
        datasets: [{
          label: 'Amplitude (Mín – Máx)',
          data: scoreList.map((p) => [p.worst, p.best]),
          backgroundColor: theme.dumbbellTrack,
          borderRadius: 99,
          borderSkipped: false,
          barThickness: 6
        }]
      },
      {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: 54, top: 24 } },
        animation: { duration: 650 },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...styles.tooltip,
            callbacks: {
              label(ctx) {
                const p = scoreList[ctx.dataIndex];
                return ` Média: ${formatDecimal(p.average, 1)} pts`;
              },
              afterLabel(ctx) {
                const p = scoreList[ctx.dataIndex];
                return [
                  ` Mínima: ${p.worst} pts · Recorde: ${p.best} pts`,
                  ` Amplitude: ${p.best - p.worst} pts · ${p.played} partidas`
                ];
              }
            }
          },
          dumbbellDots: {
            enabled: true,
            items: scoreList,
            surface: theme.surface,
            minColor: theme.dumbbellMin,
            avgColor: theme.dumbbellAvg,
            maxColor: theme.dumbbellMax,
            textColor: theme.text
          },
          referenceLine: {
            enabled: allRows.length > 0,
            value: overallAvgScore,
            label: `Média ${formatDecimal(overallAvgScore, 1)}`,
            lineColor: theme.refLine,
            badgeBg: theme.refBg,
            badgeText: theme.refText
          }
        },
        scales: {
          x: { min: minFloor, suggestedMax: maxCeil, ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
          y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
        }
      },
      [dumbbellDotsPlugin, referenceLinePlugin]
    );
  } else if (scoreViewMode === 'avg') {
    if (scoreTitleEl) scoreTitleEl.textContent = 'Ranking — Pontuação média';
    if (scoreNoteEl) scoreNoteEl.textContent = `Média de pontos por jogador · Linha tracejada: média geral (${formatDecimal(overallAvgScore, 1)} pts)`;

    drawChart(
      'score-chart',
      'bar',
      {
        labels: scoreList.map((p, i) => `${i + 1}º ${p.name}`),
        datasets: [{
          label: 'Pontuação média',
          data: scoreList.map((p) => Number(p.average.toFixed(1))),
          backgroundColor: scoreList.map((_, i) => theme.rankColors[Math.min(i, theme.rankColors.length - 1)]),
          borderRadius: 6,
          maxBarThickness: 20
        }]
      },
      {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: 86, top: 24 } },
        animation: { duration: 650 },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...styles.tooltip,
            callbacks: {
              label(ctx) {
                const p = scoreList[ctx.dataIndex];
                return ` Média: ${formatDecimal(p.average, 1)} pts`;
              },
              afterLabel(ctx) {
                const p = scoreList[ctx.dataIndex];
                return [
                  ` Recorde: ${p.best} pts · Menor: ${p.worst} pts`,
                  ` Partidas: ${p.played} · Vitórias: ${p.wins} (${formatDecimal(p.winRate, 1)}%)`
                ];
              }
            }
          },
          barValueLabel: {
            enabled: true,
            color: theme.text,
            offset: 7,
            formatter: (val, ctx) => {
              const p = scoreList[ctx.dataIndex];
              return `${formatDecimal(val, 1)} (máx ${p.best})`;
            }
          },
          referenceLine: {
            enabled: allRows.length > 0,
            value: overallAvgScore,
            label: `Média ${formatDecimal(overallAvgScore, 1)}`,
            lineColor: theme.refLine,
            badgeBg: theme.refBg,
            badgeText: theme.refText
          }
        },
        scales: {
          x: { beginAtZero: true, ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
          y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
        }
      },
      [barValueLabelPlugin, referenceLinePlugin]
    );
  } else {
    if (scoreTitleEl) scoreTitleEl.textContent = 'Média e recorde por jogador';
    if (scoreNoteEl) scoreNoteEl.textContent = 'Comparação entre a pontuação média e a maior marca pessoal';

    drawChart(
      'score-chart',
      'bar',
      {
        labels: scoreList.map((p, i) => `${i + 1}º ${p.name}`),
        datasets: [
          { label: 'Média', data: scoreList.map((p) => Number(p.average.toFixed(1))), backgroundColor: theme.barTertiary, borderRadius: 5, barPercentage: 0.82, categoryPercentage: 0.78 },
          { label: 'Recorde', data: scoreList.map((p) => p.best), backgroundColor: theme.barSecondary, borderRadius: 5, barPercentage: 0.82, categoryPercentage: 0.78 }
        ]
      },
      {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: 44, top: 4 } },
        animation: { duration: 650 },
        plugins: {
          legend: { ...styles.legend },
          tooltip: {
            ...styles.tooltip,
            callbacks: {
              afterBody(items) {
                const p = scoreList[items[0]?.dataIndex];
                if (!p) return '';
                return [`Menor pontuação: ${p.worst} pts`, `Partidas: ${p.played} · Vitórias: ${p.wins}`];
              }
            }
          },
          barValueLabel: {
            enabled: true,
            color: theme.text,
            offset: 6,
            formatter: (val, ctx) => ctx.datasetIndex === 0 ? formatDecimal(val, 1) : String(val)
          }
        },
        scales: {
          x: { beginAtZero: true, ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
          y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
        }
      },
      [barValueLabelPlugin]
    );
  }

  // 4. Evolução das pontuações (Area Spline com gradiente + média móvel da mesa)
  const ordered = trendWindow === 'all' ? matches.slice() : matches.slice(-20);
  const footNote = $('#trend-foot-note');
  if (footNote) {
    footNote.textContent = trendWindow === 'all'
      ? `Todo o histórico filtrado (${ordered.length} partidas)`
      : `Últimas ${ordered.length} partidas`;
  }
  const activeRankedPlayers = allSummaries.slice().sort((a, b) => b.played - a.played).map((p) => p.name);
  const people = person === 'all' ? activeRankedPlayers.slice(0, 6) : [person];
  const labels = ordered.map((m) => m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '—');

  const singlePlayerMode = people.length === 1;
  const trendSets = people
    .map((name, i) => {
      const series = ordered.map((m) => m.players.find((p) => p.name === name)?.score ?? null);
      const peak = Math.max(...series.filter((v) => v !== null), -Infinity);
      const color = theme.palette[i % theme.palette.length];
      return {
        label: name,
        data: series,
        borderColor: color,
        backgroundColor: singlePlayerMode ? makeVerticalGradient(theme.areaTop, theme.areaBottom) : `${color}22`,
        fill: singlePlayerMode ? 'origin' : false,
        pointRadius: series.map((v) => (v !== null && v === peak && ordered.length <= 35) ? 5.5 : (ordered.length > 30 ? 1.8 : 2.8)),
        pointHoverRadius: 6,
        pointBackgroundColor: series.map((v) => (v !== null && v === peak && ordered.length <= 35) ? color : theme.surface),
        pointBorderWidth: 2,
        borderWidth: singlePlayerMode ? 2.8 : 2.1,
        tension: 0.36,
        spanGaps: true
      };
    })
    .filter((dataset) => dataset.data.some((value) => value !== null));

  if (ordered.length > 0) {
    const averageTrend = ordered.map((match, index) => {
      const windowMatches = ordered.slice(Math.max(0, index - 4), index + 1);
      const scores = windowMatches.flatMap((item) => item.players.map((p) => p.score));
      return scores.length ? Number((scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1)) : null;
    });
    trendSets.push({
      label: 'Média móvel da mesa (5 partidas)',
      data: averageTrend,
      borderColor: theme.text,
      backgroundColor: singlePlayerMode ? 'transparent' : makeVerticalGradient(theme.areaTop, theme.areaBottom),
      fill: singlePlayerMode ? false : 'origin',
      borderWidth: 2.6,
      borderDash: [6, 4],
      pointRadius: 0,
      pointHoverRadius: 4.5,
      tension: 0.34,
      spanGaps: true
    });
  }

  drawChart('trend-chart', 'line', { labels, datasets: trendSets }, {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    animation: { duration: 650, easing: 'easeOutQuart' },
    plugins: {
      legend: { ...styles.legend, display: trendSets.length > 1 },
      tooltip: {
        ...styles.tooltip,
        callbacks: {
          title(items) {
            const m = ordered[items[0]?.dataIndex];
            if (!m) return '';
            const dateText = m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Sem data';
            return `${dateText}${m.venue ? ' · ' + m.venue : ''}`;
          }
        }
      }
    },
    scales: {
      x: { ticks: { ...styles.xTicks, maxTicksLimit: 8 }, grid: { display: false }, border: { display: false } },
      y: { ticks: { ...styles.xTicks, maxTicksLimit: 6 }, grid: { color: theme.grid }, border: { display: false } }
    }
  });

  // 5. Quadrante de Desempenho — Gráfico de Bolhas (Volume × Eficiência × Média)
  const bubbleItems = allSummaries.slice().sort((a, b) => b.played - a.played);
  const avgPlayed = bubbleItems.length ? bubbleItems.reduce((s, p) => s + p.played, 0) / bubbleItems.length : 0;
  const minAvg = bubbleItems.length ? Math.min(...bubbleItems.map((p) => p.average)) : 0;
  const maxAvg = bubbleItems.length ? Math.max(...bubbleItems.map((p) => p.average)) : 1;
  const avgSpan = maxAvg - minAvg || 1;
  const maxPlayedX = bubbleItems.length ? Math.max(...bubbleItems.map((p) => p.played)) : 10;
  const maxRateY = bubbleItems.length ? Math.max(45, ...bubbleItems.map((p) => p.winRate)) : 50;

  drawChart(
    'bubble-chart',
    'bubble',
    {
      datasets: [{
        label: 'Jogadores',
        data: bubbleItems.map((p) => ({
          x: p.played,
          y: Number(p.winRate.toFixed(1)),
          r: Math.round(9 + ((p.average - minAvg) / avgSpan) * 13)
        })),
        backgroundColor: bubbleItems.map((_, i) => `${theme.palette[i % theme.palette.length]}cc`),
        borderColor: theme.surface,
        borderWidth: 2,
        hoverBorderWidth: 3
      }]
    },
    {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18, right: 20, left: 6 } },
      animation: { duration: 700 },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...styles.tooltip,
          callbacks: {
            title(items) {
              return bubbleItems[items[0]?.dataIndex]?.name || '';
            },
            label(ctx) {
              const p = bubbleItems[ctx.dataIndex];
              if (!p) return '';
              return [
                ` Partidas: ${p.played} · Vitórias: ${p.wins}`,
                ` Aproveitamento: ${formatDecimal(p.winRate, 1)}%`,
                ` Pontuação média: ${formatDecimal(p.average, 1)} pts (Rec: ${p.best})`
              ];
            }
          }
        },
        quadrantBubble: {
          enabled: bubbleItems.length > 0,
          midX: avgPlayed,
          midY: overallWinRate,
          items: bubbleItems,
          surface: theme.surface,
          lineColor: theme.grid.replace('0.10', '0.35').replace('0.14', '0.38'),
          labelColor: theme.muted,
          textColor: theme.text
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          suggestedMax: Math.ceil((maxPlayedX + 6) / 5) * 5,
          title: { display: true, text: 'Partidas jogadas', color: theme.muted, font: { family: 'Plus Jakarta Sans', size: 10.5, weight: '600' } },
          ticks: { precision: 0, ...styles.xTicks },
          grid: { color: theme.grid },
          border: { display: false }
        },
        y: {
          beginAtZero: true,
          suggestedMax: Math.min(100, Math.ceil((maxRateY + 10) / 10) * 10),
          title: { display: true, text: 'Aproveitamento (%)', color: theme.muted, font: { family: 'Plus Jakarta Sans', size: 10.5, weight: '600' } },
          ticks: { ...styles.xTicks, callback: (v) => `${v}%` },
          grid: { color: theme.grid },
          border: { display: false }
        }
      }
    },
    [quadrantBubblePlugin]
  );

  // 6. Atividade e Evolução por Temporada (Anual ou Mensal se só houver 1 ano)
  const yearsPresent = new Set(matches.map((m) => (m.date || '').slice(0, 4)).filter(Boolean));
  const useMonthly = yearsPresent.size <= 1;
  const buckets = new Map();
  for (const m of matches) {
    if (!m.date) continue;
    const key = useMonthly ? m.date.slice(0, 7) : m.date.slice(0, 4);
    const b = buckets.get(key) || { key, count: 0, scoreSum: 0, scoreCount: 0, wins: 0 };
    b.count++;
    const list = person === 'all' ? m.players : m.players.filter((p) => p.name === person);
    for (const p of list) {
      b.scoreSum += p.score;
      b.scoreCount++;
      if (p.won) b.wins++;
    }
    buckets.set(key, b);
  }
  const timelineRows = [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
  const timelineLabels = timelineRows.map((r) => useMonthly
    ? new Date(`${r.key}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
    : r.key
  );
  const timelineTitleEl = $('#timeline-title');
  if (timelineTitleEl) {
    timelineTitleEl.textContent = useMonthly ? 'Atividade e média por mês' : 'Atividade e média por temporada';
  }

  drawChart(
    'timeline-chart',
    'bar',
    {
      labels: timelineLabels,
      datasets: [
        {
          type: 'bar',
          label: 'Partidas',
          data: timelineRows.map((r) => r.count),
          backgroundColor: makeVerticalGradient(theme.barPrimary, theme.barPrimaryEnd),
          borderRadius: 7,
          maxBarThickness: 42,
          yAxisID: 'y'
        },
        {
          type: 'line',
          label: 'Pontuação média',
          data: timelineRows.map((r) => r.scoreCount ? Number((r.scoreSum / r.scoreCount).toFixed(1)) : null),
          borderColor: theme.barSecondary,
          backgroundColor: theme.barSecondary,
          pointRadius: 4.5,
          pointHoverRadius: 7,
          pointBackgroundColor: theme.surface,
          pointBorderWidth: 2.5,
          borderWidth: 2.6,
          tension: 0.34,
          yAxisID: 'y1'
        }
      ]
    },
    {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18 } },
      animation: { duration: 650 },
      plugins: {
        legend: { ...styles.legend },
        tooltip: {
          ...styles.tooltip,
          callbacks: {
            afterBody(items) {
              const r = timelineRows[items[0]?.dataIndex];
              if (!r || person === 'all') return '';
              return `Vitórias de ${person}: ${r.wins} (${r.count ? formatDecimal((r.wins / r.count) * 100, 1) : '0,0'}%)`;
            }
          }
        },
        verticalBarValue: { enabled: true, datasetIndex: 0, color: theme.text }
      },
      scales: {
        x: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } },
        y: { beginAtZero: true, grace: '24%', position: 'left', ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
        y1: { beginAtZero: true, grace: '14%', position: 'right', ticks: { ...styles.xTicks }, grid: { drawOnChartArea: false }, border: { display: false } }
      }
    },
    [verticalBarValuePlugin]
  );

  // 7 & 8. Gráficos específicos do jogo (Polar/Rosca + Radar/Barras)
  const winsByName = new Map();
  const wonderStats = new Map();
  const matchesByMode = new Map();
  const categoryTotals = new Map(CATEGORY_META.map(([key]) => [key, 0]));
  const categoryCounts = new Map(CATEGORY_META.map(([key]) => [key, 0]));
  const winnerCatTotals = new Map(CATEGORY_META.map(([key]) => [key, 0]));
  const winnerCatCounts = new Map(CATEGORY_META.map(([key]) => [key, 0]));
  const personCatTotals = new Map(CATEGORY_META.map(([key]) => [key, 0]));
  const personCatCounts = new Map(CATEGORY_META.map(([key]) => [key, 0]));

  for (const match of matches) {
    matchesByMode.set(match.variant || 'Não informado', (matchesByMode.get(match.variant || 'Não informado') || 0) + 1);
    for (const p of match.players) {
      if (p.wonder) {
        const ws = wonderStats.get(p.wonder) || { name: p.wonder, played: 0, wins: 0, scoreSum: 0 };
        ws.played++;
        if (p.won) ws.wins++;
        ws.scoreSum += p.score;
        wonderStats.set(p.wonder, ws);
      }
      for (const [key] of CATEGORY_META) {
        if (p.categories[key] !== undefined && p.categories[key] !== null) {
          const val = number(p.categories[key]);
          categoryTotals.set(key, categoryTotals.get(key) + val);
          categoryCounts.set(key, categoryCounts.get(key) + 1);
          if (p.won) {
            winnerCatTotals.set(key, winnerCatTotals.get(key) + val);
            winnerCatCounts.set(key, winnerCatCounts.get(key) + 1);
          }
          if (person !== 'all' && p.name === person) {
            personCatTotals.set(key, personCatTotals.get(key) + val);
            personCatCounts.set(key, personCatCounts.get(key) + 1);
          }
        }
      }
    }
    for (const winner of match.players.filter((p) => p.won)) {
      winsByName.set(winner.name, (winsByName.get(winner.name) || 0) + 1);
    }
  }

  const winsTotal = [...winsByName.values()].reduce((a, b) => a + b, 0);
  const wondersRadarToggle = $('#wonders-radar-toggle');
  const shareBtnPrimary = $('#share-btn-primary');
  const shareBtnSecondary = $('#share-btn-secondary');
  const shareNoteEl = $('#share-note');
  const breakdownNoteEl = $('#breakdown-note');

  if (activeGame === '7 Wonders') {
    wondersRadarToggle?.classList.remove('hidden');
    if (shareBtnPrimary) shareBtnPrimary.textContent = 'Eficiência (%)';
    if (shareBtnSecondary) shareBtnSecondary.textContent = 'Vitórias';

    const wonderList = [...wonderStats.values()]
      .map((w) => ({ ...w, winRate: w.played ? (w.wins / w.played) * 100 : 0, avg: w.played ? w.scoreSum / w.played : 0 }))
      .sort((a, b) => b.winRate - a.winRate || b.wins - a.wins);

    if (shareViewMode === 'primary') {
      $('#share-kicker').textContent = 'MARAVILHAS CAMPEÃS';
      $('#share-title').textContent = 'Eficiência das maravilhas (%)';
      if (shareNoteEl) shareNoteEl.textContent = 'Área polar proporcional à taxa de vitória real de cada maravilha (vitórias / vezes jogadas)';

      drawChart(
        'win-share-chart',
        'polarArea',
        {
          labels: wonderList.map((w) => w.name),
          datasets: [{
            label: 'Taxa de vitória (%)',
            data: wonderList.map((w) => Number(w.winRate.toFixed(1))),
            backgroundColor: wonderList.map((_, i) => `${theme.palette[i % theme.palette.length]}cc`),
            borderColor: theme.surface,
            borderWidth: 2
          }]
        },
        {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 700 },
          scales: {
            r: {
              beginAtZero: true,
              grid: { color: theme.grid },
              angleLines: { color: theme.grid },
              ticks: { display: false }
            }
          },
          plugins: {
            legend: { ...styles.legend },
            tooltip: {
              ...styles.tooltip,
              callbacks: {
                label(ctx) {
                  const w = wonderList[ctx.dataIndex];
                  return [
                    ` Taxa de vitória: ${formatDecimal(w.winRate, 1)}% (${w.wins}/${w.played})`,
                    ` Pontuação média: ${formatDecimal(w.avg, 1)} pts`
                  ];
                }
              }
            }
          }
        }
      );
    } else {
      $('#share-kicker').textContent = 'MARAVILHAS CAMPEÃS';
      $('#share-title').textContent = 'Total de vitórias por maravilha';
      if (shareNoteEl) shareNoteEl.textContent = 'Distribuição do número absoluto de vitórias por maravilha';
      const byWins = wonderList.slice().sort((a, b) => b.wins - a.wins);
      makeDoughnut(
        'win-share-chart',
        byWins.map((w) => w.name),
        byWins.map((w) => w.wins),
        byWins.map((_, i) => theme.palette[i % theme.palette.length]),
        winsTotal,
        'vitórias',
        theme,
        styles
      );
    }

    // 7 Wonders DNA da Civilização: Radar (default) vs Barras
    $('#breakdown-kicker').textContent = 'DNA DA CIVILIZAÇÃO';
    if (wondersRadarMode === 'radar') {
      $('#breakdown-title').textContent = person === 'all' ? 'Perfil estratégico — Vencedores × Mesa' : `Perfil estratégico — ${person} × Mesa`;
      if (breakdownNoteEl) {
        breakdownNoteEl.textContent = person === 'all'
          ? 'Média de pontos por categoria: compara como os vencedores pontuam frente à média geral'
          : `Média de pontos por categoria de ${person} comparada à média geral da mesa`;
      }

      const radarLabels = CATEGORY_META.map(([, label]) => label);
      const tableAvgData = CATEGORY_META.map(([key]) => categoryCounts.get(key) ? Number((categoryTotals.get(key) / categoryCounts.get(key)).toFixed(1)) : 0);
      const focusData = person === 'all'
        ? CATEGORY_META.map(([key]) => winnerCatCounts.get(key) ? Number((winnerCatTotals.get(key) / winnerCatCounts.get(key)).toFixed(1)) : 0)
        : CATEGORY_META.map(([key]) => personCatCounts.get(key) ? Number((personCatTotals.get(key) / personCatCounts.get(key)).toFixed(1)) : 0);

      drawChart(
        'score-share-chart',
        'radar',
        {
          labels: radarLabels,
          datasets: [
            {
              label: person === 'all' ? 'Média dos vencedores' : `Média de ${person}`,
              data: focusData,
              borderColor: theme.radarPrimary,
              backgroundColor: theme.radarPrimaryFill,
              borderWidth: 2.4,
              pointRadius: 3.5,
              pointBackgroundColor: theme.radarPrimary
            },
            {
              label: 'Média geral da mesa',
              data: tableAvgData,
              borderColor: theme.radarSecondary,
              backgroundColor: theme.radarSecondaryFill,
              borderWidth: 1.8,
              borderDash: [4, 4],
              pointRadius: 2.5,
              pointBackgroundColor: theme.radarSecondary
            }
          ]
        },
        {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 700 },
          scales: {
            r: {
              beginAtZero: true,
              grid: { color: theme.grid },
              angleLines: { color: theme.grid },
              pointLabels: { color: theme.text, font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' } },
              ticks: { display: false }
            }
          },
          plugins: {
            legend: { ...styles.legend },
            tooltip: {
              ...styles.tooltip,
              callbacks: {
                label(ctx) {
                  return ` ${ctx.dataset.label}: ${formatDecimal(ctx.parsed.r, 1)} pts/jogo`;
                }
              }
            }
          }
        }
      );
    } else {
      $('#breakdown-title').textContent = 'Pontos totais por categoria';
      if (breakdownNoteEl) breakdownNoteEl.textContent = 'Soma acumulada de pontos em cada categoria no filtro atual';
      const categoryRows = CATEGORY_META.map(([key, label, color]) => ({
        label,
        color,
        value: categoryTotals.get(key),
        avg: categoryCounts.get(key) ? categoryTotals.get(key) / categoryCounts.get(key) : 0
      })).sort((a, b) => b.value - a.value);

      drawChart(
        'score-share-chart',
        'bar',
        {
          labels: categoryRows.map((c) => c.label),
          datasets: [{ label: 'Pontos', data: categoryRows.map((c) => c.value), backgroundColor: categoryRows.map((c) => c.color), borderRadius: 5, barThickness: 16 }]
        },
        {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { right: 56 } },
          animation: { duration: 650 },
          plugins: {
            legend: { display: false },
            tooltip: {
              ...styles.tooltip,
              callbacks: {
                label(ctx) {
                  const c = categoryRows[ctx.dataIndex];
                  return ` Total: ${c.value} pts (média ${formatDecimal(c.avg, 1)} / jogador)`;
                }
              }
            },
            barValueLabel: { enabled: true, color: theme.text, offset: 6, formatter: (val) => `${val} pts` }
          },
          scales: {
            x: { ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
            y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
          }
        },
        [barValueLabelPlugin]
      );
    }
  } else {
    wondersRadarToggle?.classList.add('hidden');
    if (shareBtnPrimary) shareBtnPrimary.textContent = 'Rosca';
    if (shareBtnSecondary) shareBtnSecondary.textContent = 'Polar';

    $('#share-kicker').textContent = 'FATIAS DA VITÓRIA';
    $('#share-title').textContent = 'Vitórias por jogador';
    $('#breakdown-kicker').textContent = 'DISTRIBUIÇÃO DE PARTIDAS';
    $('#breakdown-title').textContent = 'Partidas por modo (Padrão × Aleatório)';
    if (breakdownNoteEl) breakdownNoteEl.textContent = 'Proporção de partidas jogadas no tabuleiro Padrão vs. Aleatório';

    const winEntries = [...winsByName].sort((a, b) => b[1] - a[1]);
    if (shareViewMode === 'primary') {
      if (shareNoteEl) shareNoteEl.textContent = 'Participação de cada jogador no total de vitórias';
      makeDoughnut(
        'win-share-chart',
        winEntries.map(([name]) => name),
        winEntries.map(([, count]) => count),
        winEntries.map((_, i) => theme.palette[i % theme.palette.length]),
        winsTotal,
        'vitórias',
        theme,
        styles
      );
    } else {
      if (shareNoteEl) shareNoteEl.textContent = 'Visão polar proporcional ao volume de vitórias por jogador';
      drawChart(
        'win-share-chart',
        'polarArea',
        {
          labels: winEntries.map(([name]) => name),
          datasets: [{
            label: 'Vitórias',
            data: winEntries.map(([, count]) => count),
            backgroundColor: winEntries.map((_, i) => `${theme.palette[i % theme.palette.length]}cc`),
            borderColor: theme.surface,
            borderWidth: 2
          }]
        },
        {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 700 },
          scales: { r: { beginAtZero: true, grid: { color: theme.grid }, angleLines: { color: theme.grid }, ticks: { display: false } } },
          plugins: { legend: { ...styles.legend }, tooltip: { ...styles.tooltip } }
        }
      );
    }

    const modes = [...matchesByMode].sort((a, b) => b[1] - a[1]);
    makeDoughnut(
      'score-share-chart',
      modes.map(([name]) => name),
      modes.map(([, count]) => count),
      modes.map((_, i) => theme.palette[i % theme.palette.length]),
      matches.length,
      'partidas',
      theme,
      styles
    );
  }

  // 9. Desempenho por tamanho da mesa (nº de jogadores)
  const sizeMap = new Map();
  for (const m of matches) {
    const n = m.players.length;
    if (!n) continue;
    const row = sizeMap.get(n) || { size: n, count: 0, scoreSum: 0, scoreCount: 0, winScoreSum: 0 };
    row.count++;
    const scores = m.players.map((p) => p.score);
    row.winScoreSum += Math.max(...scores);
    for (const s of scores) {
      row.scoreSum += s;
      row.scoreCount++;
    }
    sizeMap.set(n, row);
  }
  const sizeRows = [...sizeMap.values()].sort((a, b) => a.size - b.size);

  drawChart(
    'table-size-chart',
    'bar',
    {
      labels: sizeRows.map((r) => `${r.size} jogadores`),
      datasets: [
        {
          type: 'bar',
          label: 'Partidas',
          data: sizeRows.map((r) => r.count),
          backgroundColor: makeVerticalGradient(theme.barTertiary, theme.barPrimary),
          borderRadius: 7,
          maxBarThickness: 48,
          yAxisID: 'y'
        },
        {
          type: 'line',
          label: 'Pontuação média',
          data: sizeRows.map((r) => r.scoreCount ? Number((r.scoreSum / r.scoreCount).toFixed(1)) : null),
          borderColor: theme.barSecondary,
          backgroundColor: theme.barSecondary,
          pointRadius: 4.5,
          pointHoverRadius: 7,
          pointBackgroundColor: theme.surface,
          pointBorderWidth: 2.5,
          borderWidth: 2.5,
          tension: 0.3,
          yAxisID: 'y1'
        }
      ]
    },
    {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18 } },
      animation: { duration: 650 },
      plugins: {
        legend: { ...styles.legend },
        tooltip: {
          ...styles.tooltip,
          callbacks: {
            afterBody(items) {
              const r = sizeRows[items[0]?.dataIndex];
              if (!r) return '';
              return `Média do vencedor: ${formatDecimal(r.winScoreSum / r.count, 1)} pts`;
            }
          }
        },
        verticalBarValue: { enabled: true, datasetIndex: 0, color: theme.text }
      },
      scales: {
        x: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } },
        y: { beginAtZero: true, grace: '24%', position: 'left', ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
        y1: { beginAtZero: true, grace: '14%', position: 'right', ticks: { ...styles.xTicks }, grid: { drawOnChartArea: false }, border: { display: false } }
      }
    },
    [verticalBarValuePlugin]
  );

  // 10. Partidas por local (altura dinâmica + tooltip enriquecido + clique no mapa)
  const places = new Map();
  for (const match of matches) {
    const name = match.venue || match.city || 'Local não informado';
    const row = places.get(name) || { count: 0, wins: new Map(), scoreTotal: 0, scoreCount: 0 };
    row.count++;
    for (const player of match.players) {
      row.scoreTotal += player.score;
      row.scoreCount++;
      if (player.won) row.wins.set(player.name, (row.wins.get(player.name) || 0) + 1);
    }
    places.set(name, row);
  }
  const placeRows = [...places].sort((a, b) => b[1].count - a[1].count);
  setRankHeight('location-chart', placeRows.length, 360);

  drawChart(
    'location-chart',
    'bar',
    {
      labels: placeRows.map(([name]) => name),
      datasets: [{
        label: 'Partidas',
        data: placeRows.map(([, row]) => row.count),
        backgroundColor: makeHorizontalGradient(theme.barLocation, theme.barPrimaryEnd),
        borderRadius: 6,
        maxBarThickness: 22
      }]
    },
    {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 52 } },
      animation: { duration: 650 },
      onHover(event, elements) {
        if (event?.native?.target) event.native.target.style.cursor = elements.length ? 'pointer' : 'default';
      },
      onClick(event, elements) {
        if (!elements.length) return;
        const venueName = placeRows[elements[0].index]?.[0];
        if (venueName) focusMapLocation(venueName);
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...styles.tooltip,
          callbacks: {
            label(ctx) {
              const [, row] = placeRows[ctx.dataIndex];
              const count = row.count;
              const pct = matches.length ? formatDecimal((count / matches.length) * 100, 1) : '0,0';
              const favorite = [...row.wins].sort((a, b) => b[1] - a[1])[0];
              return [
                ` ${count} ${count === 1 ? 'partida' : 'partidas'} (${pct}%)`,
                ` Média: ${formatDecimal(row.scoreCount ? row.scoreTotal / row.scoreCount : 0, 1)} pts por jogador`,
                favorite ? ` Mais vitórias: ${favorite[0]} (${favorite[1]})` : ''
              ].filter(Boolean);
            }
          }
        },
        barValueLabel: { enabled: true, color: theme.text, offset: 7, formatter: (val) => `${val}` }
      },
      scales: {
        x: { beginAtZero: true, ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
        y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
      }
    },
    [barValueLabelPlugin]
  );
}

// ==========================================================================
// STREAKS & PODIUM (TOP 2) PANEL
// ==========================================================================

function renderStreaksAndPodium(matches, person) {
  const highlightsEl = $('#streak-highlights');
  const barsEl = $('#podium-bars');
  if (!highlightsEl || !barsEl) return;

  if (!matches.length) {
    highlightsEl.innerHTML = '<span class="highlight-description">Sem partidas neste filtro.</span>';
    barsEl.innerHTML = '';
    return;
  }

  // Chronological order for accurate streak calculation
  const chrono = matches.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const streakMap = new Map();

  for (const m of chrono) {
    for (const p of m.players) {
      const s = streakMap.get(p.name) || { name: p.name, played: 0, wins: 0, podiums: 0, curWin: 0, bestWin: 0, curPodium: 0, bestPodium: 0 };
      s.played++;
      if (p.won) {
        s.wins++;
        s.curWin++;
        if (s.curWin > s.bestWin) s.bestWin = s.curWin;
      } else {
        s.curWin = 0;
      }
      if (p.won || (p.rank > 0 && p.rank <= 2)) {
        s.podiums++;
        s.curPodium++;
        if (s.curPodium > s.bestPodium) s.bestPodium = s.curPodium;
      } else {
        s.curPodium = 0;
      }
      streakMap.set(p.name, s);
    }
  }

  const allStats = [...streakMap.values()].map((s) => ({
    ...s,
    podiumRate: s.played ? (s.podiums / s.played) * 100 : 0
  }));

  const scoped = person === 'all' ? allStats : allStats.filter((s) => s.name === person);
  const topStreak = scoped.slice().sort((a, b) => b.bestWin - a.bestWin || b.wins - a.wins)[0];

  // Active table winning streak (who won the latest match(es))
  const latestMatch = chrono[chrono.length - 1];
  const latestWinners = latestMatch.players.filter((p) => p.won).map((p) => p.name);
  const activeWinnerName = latestWinners[0] || '';
  const activeStreakPlayer = streakMap.get(activeWinnerName);

  const podiumCandidates = scoped.filter((s) => s.played >= 5);
  const topPodium = (podiumCandidates.length ? podiumCandidates : scoped)
    .slice()
    .sort((a, b) => b.podiumRate - a.podiumRate || b.podiums - a.podiums)[0];

  highlightsEl.innerHTML = `
    <div class="streak-chip">
      <span class="streak-chip-label">Maior sequência</span>
      <strong>${topStreak ? `${escapeHtml(topStreak.name)} · ${topStreak.bestWin}×` : '—'}</strong>
    </div>
    <div class="streak-chip">
      <span class="streak-chip-label">Sequência atual</span>
      <strong>${activeStreakPlayer ? `${escapeHtml(activeStreakPlayer.name)} · ${activeStreakPlayer.curWin}×` : '—'}</strong>
    </div>
    <div class="streak-chip">
      <span class="streak-chip-label">Líder de pódio</span>
      <strong>${topPodium ? `${escapeHtml(topPodium.name)} · ${formatDecimal(topPodium.podiumRate, 0)}%` : '—'}</strong>
    </div>
  `;

  const theme = getThemeConfig();
  const displayList = (scoped.filter((s) => s.played >= 3).length ? scoped.filter((s) => s.played >= 3) : scoped)
    .slice()
    .sort((a, b) => b.podiumRate - a.podiumRate || b.podiums - a.podiums)
    .slice(0, 6);

  barsEl.innerHTML = displayList.map((s, i) => {
    const color = theme.palette[i % theme.palette.length];
    return `
      <div class="podium-row">
        <div class="podium-row-head">
          <span class="podium-name">${escapeHtml(s.name)} <small>(${s.podiums}/${s.played} jogos)</small></span>
          <span class="podium-meta">
            ${s.bestWin > 1 ? `<span class="streak-pill" title="Maior sequência de vitórias">🔥 ${s.bestWin}×</span>` : ''}
            <strong>${formatDecimal(s.podiumRate, 1)}%</strong>
          </span>
        </div>
        <div class="meter-track">
          <div class="meter-fill" style="width:${Math.min(100, s.podiumRate).toFixed(1)}%; background:${color}"></div>
        </div>
      </div>
    `;
  }).join('');
}

// ==========================================================================
// INTERACTIVE ZOOMABLE MAP (LEAFLET — GOOGLE MAPS STYLE)
// ==========================================================================

function ensureLeafletMap() {
  if (typeof L === 'undefined') return null;
  if (leafletMap) return leafletMap;
  const container = $('#location-map');
  if (!container) return null;

  container.innerHTML = '';
  leafletMap = L.map(container, {
    center: [-7.15, -34.85],
    zoom: 12,
    zoomControl: true,
    scrollWheelZoom: true
  });

  const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  });

  const classic = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri',
    maxZoom: 19
  });

  const satImagery = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri',
    maxZoom: 19
  });
  const satLabels = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    opacity: 0.9
  });
  const satellite = L.layerGroup([satImagery, satLabels]);

  mapBaseLayers = { streets, classic, satellite };
  mapBaseLayers[activeMapLayerKey].addTo(leafletMap);

  L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(leafletMap);
  mapMarkersLayer = L.layerGroup().addTo(leafletMap);

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      if (leafletMap) leafletMap.invalidateSize();
    }).observe(container);
  }
  return leafletMap;
}

function setMapBaseLayer(layerKey) {
  if (!mapBaseLayers || !mapBaseLayers[layerKey] || !leafletMap) return;
  Object.values(mapBaseLayers).forEach((layer) => {
    if (leafletMap.hasLayer(layer)) leafletMap.removeLayer(layer);
  });
  activeMapLayerKey = layerKey;
  mapBaseLayers[layerKey].addTo(leafletMap);
  document.querySelectorAll('[data-map-layer]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mapLayer === layerKey);
  });
}

function fitMapToAll() {
  if (!leafletMap || !lastMapPoints.length) return;
  leafletMap.closePopup();
  if (lastMapPoints.length === 1) {
    leafletMap.flyTo([lastMapPoints[0].latitude, lastMapPoints[0].longitude], 15, { duration: 0.7 });
  } else {
    const bounds = L.latLngBounds(lastMapPoints.map((p) => [p.latitude, p.longitude]));
    leafletMap.flyToBounds(bounds, { padding: [48, 48], maxZoom: 14, duration: 0.7 });
  }
  document.querySelectorAll('.map-quick-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.venue === '__all__');
  });
}

function focusMapLocation(name, scrollToMap = false) {
  const entry = mapLocationIndex.get(name);
  if (!entry || !leafletMap) return;
  if (scrollToMap) {
    $('#mapa-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  leafletMap.invalidateSize();
  leafletMap.flyTo([entry.point.latitude, entry.point.longitude], 16, { duration: 0.85 });
  setTimeout(() => entry.marker.openPopup(), 380);
  document.querySelectorAll('.map-quick-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.venue === name);
  });
}

function renderMap(matches) {
  const locations = new Map();
  for (const match of matches) {
    if (!Number.isFinite(match.latitude) || !Number.isFinite(match.longitude)) continue;
    const name = match.venue || match.city || 'Local não informado';
    const point = locations.get(name) || {
      name,
      city: match.city || '',
      count: 0,
      latitude: 0,
      longitude: 0,
      winsByPlayer: new Map(),
      bestScore: null
    };
    point.count++;
    point.latitude += match.latitude;
    point.longitude += match.longitude;
    if (!point.city && match.city) point.city = match.city;
    for (const p of match.players) {
      if (p.won) point.winsByPlayer.set(p.name, (point.winsByPlayer.get(p.name) || 0) + 1);
      if (!point.bestScore || p.score > point.bestScore.score) {
        point.bestScore = { name: p.name, score: p.score };
      }
    }
    locations.set(name, point);
  }

  const points = [...locations.values()]
    .map((p) => {
      const topWinner = [...p.winsByPlayer.entries()].sort((a, b) => b[1] - a[1])[0] || null;
      return {
        ...p,
        latitude: p.latitude / p.count,
        longitude: p.longitude / p.count,
        topWinner
      };
    })
    .sort((a, b) => b.count - a.count);

  lastMapPoints = points;
  mapLocationIndex = new Map();

  const quickBar = $('#map-quick-bar');
  const summaryEl = $('#map-summary');
  const totalMapped = points.reduce((sum, p) => sum + p.count, 0);

  if (!points.length) {
    if (leafletMap) {
      leafletMap.remove();
      leafletMap = null;
      mapMarkersLayer = null;
      mapBaseLayers = null;
    }
    if (quickBar) quickBar.innerHTML = '';
    $('#location-map').innerHTML = '<div class="map-empty"><span class="map-empty-icon">⌖</span><strong>Sem coordenadas nesta seleção.</strong><span>Partidas com latitude e longitude preenchidas aparecem marcadas no mapa.</span></div>';
    if (summaryEl) summaryEl.textContent = '0 partidas mapeadas';
    return;
  }

  if (quickBar) {
    quickBar.innerHTML =
      `<button type="button" class="map-quick-chip active" data-venue="__all__">Todos (${totalMapped})</button>` +
      points.map((p) => `<button type="button" class="map-quick-chip" data-venue="${escapeHtml(p.name)}">${escapeHtml(p.name)} <span>${p.count}</span></button>`).join('');
    quickBar.querySelectorAll('.map-quick-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (chip.dataset.venue === '__all__') fitMapToAll();
        else focusMapLocation(chip.dataset.venue);
      });
    });
  }

  if (summaryEl) {
    summaryEl.textContent = `${points.length} ${points.length === 1 ? 'local' : 'locais'} · ${totalMapped} partidas mapeadas`;
  }

  const map = ensureLeafletMap();
  if (!map) {
    $('#location-map').innerHTML = '<div class="map-empty"><span class="map-empty-icon">⌖</span><strong>Mapa interativo indisponível offline.</strong><span>Conecte-se à internet para explorar o mapa com zoom e visão de satélite.</span></div>';
    return;
  }

  mapMarkersLayer.clearLayers();
  const maxCount = Math.max(...points.map((p) => p.count), 1);

  points.forEach((point) => {
    const size = Math.round(28 + (point.count / maxCount) * 10);
    const icon = L.divIcon({
      className: 'game-map-marker-wrap',
      html: `<div class="game-map-pin" style="--pin-size:${size}px"><span>${point.count}</span></div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size],
      popupAnchor: [0, -(size + 2)]
    });

    const googleMapsUrl = `https://www.google.com/maps?q=${point.latitude},${point.longitude}`;
    const popupHtml = `
      <div class="map-popup-card">
        <div class="map-popup-title">${escapeHtml(point.name)}</div>
        ${point.city ? `<div class="map-popup-city">${escapeHtml(point.city)}</div>` : ''}
        <div class="map-popup-stats">
          <div><strong>${point.count}</strong> ${point.count === 1 ? 'partida' : 'partidas'}</div>
          ${point.topWinner ? `<div>Maior vencedor: <strong>${escapeHtml(point.topWinner[0])}</strong> (${point.topWinner[1]} vit.)</div>` : ''}
          ${point.bestScore ? `<div>Recorde no local: <strong>${point.bestScore.score} pts</strong> (${escapeHtml(point.bestScore.name)})</div>` : ''}
        </div>
        <div class="map-popup-coords">${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}</div>
        <a class="map-popup-link" href="${googleMapsUrl}" target="_blank" rel="noopener noreferrer">Abrir no Google Maps ↗</a>
      </div>
    `;

    const marker = L.marker([point.latitude, point.longitude], { icon, title: `${point.name} (${point.count})` })
      .bindPopup(popupHtml, { maxWidth: 270, className: 'game-leaflet-popup' })
      .bindTooltip(`${point.name} · ${point.count} ${point.count === 1 ? 'partida' : 'partidas'}`, { direction: 'top', offset: [0, -(size / 2)] })
      .addTo(mapMarkersLayer);

    mapLocationIndex.set(point.name, { point, marker });
  });

  if (points.length === 1) {
    map.setView([points[0].latitude, points[0].longitude], 15);
  } else {
    const bounds = L.latLngBounds(points.map((p) => [p.latitude, p.longitude]));
    map.fitBounds(bounds, { padding: [46, 46], maxZoom: 13 });
  }
  window.setTimeout(() => map.invalidateSize(), 120);
}

// ==========================================================================
// INSIGHTS, REGULARIDADE & DUELOS (CABO DE GUERRA)
// ==========================================================================

function renderInsights(matches, person) {
  const theme = getThemeConfig();
  const scores = matches.flatMap((m) => m.players.map((p) => ({ ...p, match: m }))).filter((p) => person === 'all' || p.name === person);
  const best = scores.reduce((winner, p) => !winner || p.score > winner.score ? p : winner, null);

  $('#highlight-title').textContent = activeGame === 'Azul' ? 'Mestre dos azulejos' : 'Pontuação lendária';
  $('#highlight-content').innerHTML = best
    ? `
      <div class="avatar">${escapeHtml(best.name.charAt(0).toUpperCase())}</div>
      <div>
        <div class="highlight-name">${escapeHtml(best.name)}</div>
        <div class="highlight-description">
          ${best.match.date ? new Date(`${best.match.date}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Data não informada'}
          ${best.wonder ? ' · ' + escapeHtml(best.wonder) : ''}
          ${best.match.venue ? ' · ' + escapeHtml(best.match.venue) : ''}
        </div>
      </div>
      <div class="highlight-number">${best.score}</div>
    `
    : '<span class="highlight-description">Sem partidas neste filtro.</span>';

  // Regularidade de pontuação (com mínimo >= 5 jogos, fallback >= 2, média + barra de estabilidade)
  const playerScores = new Map();
  for (const match of matches) {
    for (const player of match.players) {
      if (person !== 'all' && player.name !== person) continue;
      if (!playerScores.has(player.name)) playerScores.set(player.name, []);
      playerScores.get(player.name).push(player.score);
    }
  }
  const allConsistency = [...playerScores].map(([name, values]) => {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const deviation = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
    return { name, count: values.length, mean, deviation };
  });

  let consistency = allConsistency.filter((row) => row.count >= 5);
  let usedMin = 5;
  if (!consistency.length) {
    consistency = allConsistency.filter((row) => row.count >= 2);
    usedMin = 2;
  }
  consistency = consistency.sort((a, b) => a.deviation - b.deviation || b.mean - a.mean).slice(0, 6);

  const consistencyNoteEl = $('#consistency-note');
  if (consistencyNoteEl) {
    consistencyNoteEl.textContent = `Menor desvio-padrão indica resultados mais estáveis (mínimo de ${usedMin} partidas).`;
  }
  const maxDev = consistency.length ? Math.max(...consistency.map((r) => r.deviation), 1) : 1;

  $('#consistency-list').innerHTML = consistency.length
    ? consistency.map((row, i) => {
        const color = theme.palette[i % theme.palette.length];
        const stabilityPct = Math.max(18, Math.round((1 - row.deviation / (maxDev * 1.25)) * 100));
        return `
          <div class="consistency-row">
            <div class="consistency-row-head">
              <span class="consistency-name">
                <span class="rank-index">${i + 1}º</span>
                ${escapeHtml(row.name)} <small>(${row.count} jogos)</small>
              </span>
              <span class="consistency-value">Média ${formatDecimal(row.mean, 1)} · <strong>±${formatDecimal(row.deviation, 1)} pts</strong></span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" style="width:${stabilityPct}%; background:${color}"></div>
            </div>
          </div>
        `;
      }).join('')
    : '<span class="highlight-description">São necessárias pelo menos duas partidas por jogador.</span>';

  // Duelo entre jogadores — Barras proporcionais de "Cabo de Guerra" (incluindo empates)
  const duels = new Map();
  for (const match of matches) {
    const participants = match.players;
    for (let i = 0; i < participants.length; i++) {
      for (let j = i + 1; j < participants.length; j++) {
        const a = participants[i];
        const b = participants[j];
        if (person !== 'all' && a.name !== person && b.name !== person) continue;
        const pair = person !== 'all'
          ? (a.name === person ? [a.name, b.name] : [b.name, a.name])
          : [a.name, b.name].sort((x, y) => x.localeCompare(y, 'pt-BR'));
        const key = `${pair[0]}|||${pair[1]}`;
        const duel = duels.get(key) || { a: pair[0], b: pair[1], games: 0, winsA: 0, winsB: 0, ties: 0 };
        duel.games++;
        if (a.score > b.score) duel[a.name === duel.a ? 'winsA' : 'winsB']++;
        else if (b.score > a.score) duel[b.name === duel.a ? 'winsA' : 'winsB']++;
        else duel.ties++;
        duels.set(key, duel);
      }
    }
  }
  const topDuels = [...duels.values()]
    .filter((duel) => duel.games >= 2)
    .sort((a, b) => b.games - a.games || Math.abs(b.winsA - b.winsB) - Math.abs(a.winsA - a.winsB))
    .slice(0, 6);

  $('#duel-list').innerHTML = topDuels.length
    ? topDuels.map((duel) => {
        const pctA = (duel.winsA / duel.games) * 100;
        const pctT = (duel.ties / duel.games) * 100;
        const pctB = (duel.winsB / duel.games) * 100;
        const aLeads = duel.winsA > duel.winsB;
        const bLeads = duel.winsB > duel.winsA;
        return `
          <div class="duel-row">
            <div class="duel-row-head">
              <span class="duel-side ${aLeads ? 'is-leading' : ''}">${escapeHtml(duel.a)} <strong>${duel.winsA}</strong></span>
              <span class="duel-center">${duel.ties ? `${duel.ties}E · ` : ''}${duel.games} jogos</span>
              <span class="duel-side duel-side-right ${bLeads ? 'is-leading' : ''}"><strong>${duel.winsB}</strong> ${escapeHtml(duel.b)}</span>
            </div>
            <div class="tug-bar" role="img" aria-label="${escapeHtml(duel.a)} ${duel.winsA} contra ${duel.winsB} de ${escapeHtml(duel.b)}${duel.ties ? `, ${duel.ties} empates` : ''}">
              <span class="tug-a" style="width:${pctA.toFixed(1)}%"></span>
              ${duel.ties ? `<span class="tug-tie" style="width:${pctT.toFixed(1)}%"></span>` : ''}
              <span class="tug-b" style="width:${pctB.toFixed(1)}%"></span>
            </div>
          </div>
        `;
      }).join('')
    : '<span class="highlight-description">Ainda não há confrontos repetidos neste filtro.</span>';

  // Painel específico do jogo (7 Wonders: Média por categoria | Azul: Comparativo Padrão × Aleatório real)
  if (activeGame === '7 Wonders') {
    $('#game-insight-kicker').textContent = 'DNA DA CIVILIZAÇÃO';
    $('#game-insight-title').textContent = 'Média por categoria';
    const sums = CATEGORY_META.map(([key, label, color, symbol]) => ({
      label,
      color,
      symbol,
      value: scores.reduce((s, p) => s + number(p.categories[key]), 0),
      count: scores.filter((p) => p.categories[key] !== undefined && p.categories[key] !== null).length
    }));
    $('#category-list').innerHTML = sums.map((c) => `
      <div class="category-item">
        <span class="category-symbol" style="background:${c.color}" aria-hidden="true">${c.symbol}</span>
        <span>${c.label}</span>
        <span class="category-value">${c.count ? formatDecimal(c.value / c.count, 1) : '—'}</span>
      </div>
    `).join('');
  } else {
    $('#game-insight-kicker').textContent = 'COMPARATIVO DE TABULEIRO';
    $('#game-insight-title').textContent = person === 'all' ? 'Desempenho por modo (Padrão × Aleatório)' : `Desempenho de ${person} por modo`;
    const modes = {};
    for (const m of matches) {
      const mode = m.variant || 'Padrão';
      modes[mode] ??= { played: 0, wins: 0, scoreSum: 0, scoreCount: 0, gapSum: 0, gapCount: 0 };
      modes[mode].played++;
      const list = person === 'all' ? m.players : m.players.filter((p) => p.name === person);
      for (const p of list) {
        modes[mode].scoreSum += p.score;
        modes[mode].scoreCount++;
        if (p.won) modes[mode].wins++;
      }
      const sortedScores = m.players.map((p) => p.score).sort((a, b) => b - a);
      if (sortedScores.length > 1) {
        modes[mode].gapSum += sortedScores[0] - sortedScores[1];
        modes[mode].gapCount++;
      }
    }
    const entries = Object.entries(modes).sort((a, b) => b[1].played - a[1].played);
    $('#category-list').innerHTML = entries.length
      ? entries.map(([label, v], i) => {
          const avg = v.scoreCount ? formatDecimal(v.scoreSum / v.scoreCount, 1) : '—';
          const metric = person === 'all'
            ? `${v.played} jogos · Méd ${avg} · Δ ${v.gapCount ? formatDecimal(v.gapSum / v.gapCount, 1) : '—'}`
            : `${v.played} jogos · ${formatDecimal((v.wins / v.played) * 100, 0)}% vit · Méd ${avg}`;
          return `
            <div class="category-item mode-compare-item">
              <span class="category-swatch" style="background:${theme.palette[i % theme.palette.length]}"></span>
              <span>${escapeHtml(label)}</span>
              <span class="category-value">${metric}</span>
            </div>
          `;
        }).join('')
      : '<span class="highlight-description">Sem partidas neste filtro.</span>';
  }
}

// ==========================================================================
// FULL PAGINATED / SCROLLABLE HISTORY TABLE
// ==========================================================================

function getMatchTopScore(match) {
  return match.players.length ? Math.max(...match.players.map((p) => p.score)) : 0;
}

function buildPageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('…');
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < total - 1) pages.push('…');
  pages.push(total);
  return pages;
}

function renderHistory(matches) {
  const body = $('#history-body');
  const tableWrap = $('#history-table-wrap');
  const paginationEl = $('#history-pagination');
  const wonders = activeGame === '7 Wonders';

  const query = historySearch.trim().toLowerCase();
  let list = matches.slice();
  if (query) {
    list = list.filter((m) => {
      const dateStr = m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR') : '';
      const haystack = [
        m.date,
        dateStr,
        m.id,
        m.venue,
        m.city,
        m.variant,
        ...m.players.map((p) => `${p.name} ${p.wonder || ''} ${p.score}`)
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
  }

  list.sort((a, b) => {
    if (historySort === 'date-asc') return a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
    if (historySort === 'score-desc') return getMatchTopScore(b) - getMatchTopScore(a) || b.date.localeCompare(a.date);
    return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
  });

  const total = list.length;
  $('#history-count').textContent = query
    ? `${total} de ${matches.length} partidas encontradas`
    : `${total} ${total === 1 ? 'partida' : 'partidas'} no filtro`;

  $('#history-head').innerHTML = `<tr>
    <th>Data</th>
    <th>Partida</th>
    <th>Vencedor</th>
    <th>Pontuação</th>
    ${wonders ? '<th>Maravilha</th>' : '<th>Modo</th>'}
    <th>Placar dos participantes</th>
    <th>Local</th>
  </tr>`;

  const showAll = historyPageSize === 'all';
  const pageSize = showAll ? Math.max(total, 1) : Number(historyPageSize) || 20;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (historyPage > totalPages) historyPage = totalPages;
  if (historyPage < 1) historyPage = 1;

  const startIdx = showAll ? 0 : (historyPage - 1) * pageSize;
  const pageItems = showAll ? list : list.slice(startIdx, startIdx + pageSize);

  tableWrap?.classList.toggle('is-scrollable', showAll && total > 10);

  body.innerHTML = pageItems.length
    ? pageItems.map((m) => {
        const rank = m.players.slice().sort((a, b) => a.rank - b.rank || b.score - a.score);
        const winners = rank.filter((p) => p.won);
        const primaryWinner = winners[0] || rank[0];
        const winnerNames = winners.length > 1 ? winners.map((w) => w.name).join(' & ') : (primaryWinner?.name || '—');
        const fifthCell = wonders
          ? `<td>${primaryWinner?.wonder ? `<span class="wonder-pill">🏛 ${escapeHtml(primaryWinner.wonder)}</span>` : '—'}</td>`
          : `<td><span class="mode-pill">${escapeHtml(m.variant || 'Padrão')}</span></td>`;
        const venueLabel = m.venue || m.city || '—';
        const hasCoords = Number.isFinite(m.latitude) && Number.isFinite(m.longitude);
        const venueHtml = hasCoords
          ? `<button type="button" class="venue-map-link" data-focus-venue="${escapeHtml(venueLabel)}" title="Ver ${escapeHtml(venueLabel)} no mapa">${escapeHtml(venueLabel)} <span aria-hidden="true">⌖</span></button>`
          : escapeHtml(venueLabel);

        return `
          <tr>
            <td class="nowrap">${m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</td>
            <td class="muted-cell">#${escapeHtml(m.id.slice(-3))}</td>
            <td class="winner-cell"><span class="winner-crown" aria-hidden="true">${wonders ? '♛' : '❖'}</span>${escapeHtml(winnerNames)}</td>
            <td><span class="score-pill">${primaryWinner?.score ?? '—'} pts</span></td>
            ${fifthCell}
            <td class="rank-list">${rank.map((p) => `<span class="${p.won ? 'rank-winner' : ''}">${escapeHtml(p.name)} (${p.score})</span>`).join(' · ')}</td>
            <td>${venueHtml}</td>
          </tr>
        `;
      }).join('')
    : `<tr><td colspan="7" class="empty-row">Nenhuma partida encontrada para os filtros escolhidos.</td></tr>`;

  body.querySelectorAll('[data-focus-venue]').forEach((btn) => {
    btn.addEventListener('click', () => focusMapLocation(btn.dataset.focusVenue, true));
  });

  if (!paginationEl) return;
  if (!total) {
    paginationEl.innerHTML = '';
    return;
  }

  if (showAll) {
    paginationEl.innerHTML = `
      <span class="pagination-info">Exibindo todas as <strong>${total}</strong> partidas · Role a tabela para navegar</span>
      <button type="button" class="quiet-button page-mode-btn" id="switch-to-paged">Alternar para páginas</button>
    `;
    $('#switch-to-paged')?.addEventListener('click', () => {
      historyPageSize = '20';
      historyPage = 1;
      $('#history-page-size').value = '20';
      renderHistory(currentRenderedMatches);
    });
    return;
  }

  const from = startIdx + 1;
  const to = Math.min(startIdx + pageSize, total);
  const pages = buildPageNumbers(historyPage, totalPages);

  paginationEl.innerHTML = `
    <span class="pagination-info">Mostrando <strong>${from}–${to}</strong> de <strong>${total}</strong> partidas</span>
    <div class="pagination-controls">
      <button type="button" class="page-btn" data-page="1" ${historyPage === 1 ? 'disabled' : ''} aria-label="Primeira página">«</button>
      <button type="button" class="page-btn" data-page="${historyPage - 1}" ${historyPage === 1 ? 'disabled' : ''} aria-label="Página anterior">‹</button>
      ${pages.map((p) => p === '…'
        ? '<span class="page-ellipsis">…</span>'
        : `<button type="button" class="page-btn ${p === historyPage ? 'active' : ''}" data-page="${p}">${p}</button>`
      ).join('')}
      <button type="button" class="page-btn" data-page="${historyPage + 1}" ${historyPage === totalPages ? 'disabled' : ''} aria-label="Próxima página">›</button>
      <button type="button" class="page-btn" data-page="${totalPages}" ${historyPage === totalPages ? 'disabled' : ''} aria-label="Última página">»</button>
    </div>
  `;

  paginationEl.querySelectorAll('.page-btn[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.page);
      if (Number.isFinite(next) && next !== historyPage) {
        historyPage = next;
        renderHistory(currentRenderedMatches);
      }
    });
  });
}

function initScrollReveal() {
  const nodes = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    nodes.forEach((n) => n.classList.add('is-visible'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        if (entry.target.id === 'mapa-section' && leafletMap) {
          window.setTimeout(() => leafletMap.invalidateSize(), 260);
        }
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.06, rootMargin: '0px 0px -24px 0px' });
  nodes.forEach((n) => io.observe(n));
}

function initHeroParallax() {
  const hero = $('#hero');
  const stage = $('#hero-stage');
  if (!hero || !stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  hero.addEventListener('pointermove', (event) => {
    const rect = hero.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    stage.style.transform = `translate3d(${(nx * -12).toFixed(1)}px, ${(ny * -9).toFixed(1)}px, 0)`;
  });

  hero.addEventListener('pointerleave', () => {
    stage.style.transform = 'translate3d(0, 0, 0)';
  });
}

function showToast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 2700);
}

function toggleFormGame() {
  const wonders = $('#form-game').value === '7 Wonders';
  $('#variant-label').classList.toggle('hidden', wonders);
  $('#side-label').classList.toggle('hidden', !wonders);
  $('#player-entries').innerHTML = '';
  addPlayerRow();
  addPlayerRow();
}

function addPlayerRow() {
  const i = $('#player-entries').children.length;
  const row = document.createElement('div');
  row.className = 'player-row';
  const options = uniquePlayers(allMatches).map((p) => `<option value="${escapeHtml(p)}">`).join('');
  row.innerHTML = `<input class="player-name" list="known-players-${i}" placeholder="Nome do jogador" required><datalist id="known-players-${i}">${options}</datalist><input class="player-score" type="number" placeholder="Pontos" required><select class="player-wonder ${$('#form-game').value === '7 Wonders' ? '' : 'hidden'}"><option value="">Maravilha</option>${['Rhodos', 'Alexandria', 'Ephésios', 'Gizé', 'Halicarnassos', 'Babilônia', 'Olímpia'].map((w) => `<option>${w}</option>`).join('')}</select><button type="button" class="remove-player" aria-label="Remover jogador">×</button>${$('#form-game').value === '7 Wonders' ? `<details class="category-details"><summary>Detalhar categorias (opcional)</summary><div class="category-inputs">${CATEGORY_META.map(([key, label]) => `<label>${label}<input type="number" min="0" step="1" data-category="${key}" placeholder="0"></label>`).join('')}</div></details>` : ''}`;
  row.querySelector('.remove-player').addEventListener('click', () => {
    if ($('#player-entries').children.length > 2) row.remove();
  });
  $('#player-entries').appendChild(row);
}

// ==========================================================================
// EVENT LISTENERS
// ==========================================================================

document.querySelectorAll('.nav-game').forEach((button) => button.addEventListener('click', () => {
  if (activeGame === button.dataset.game) return;
  activeGame = button.dataset.game;
  historyPage = 1;
  shareViewMode = 'primary';
  document.querySelectorAll('[data-share-mode]').forEach((b) => b.classList.toggle('active', b.dataset.shareMode === 'primary'));
  document.querySelectorAll('.nav-game').forEach((b) => b.classList.toggle('active', b === button));
  applyTheme(true);
  buildPlayerFilter();
  render();
}));

$('#player-filter').addEventListener('change', () => { historyPage = 1; render(); });
$('#period-filter').addEventListener('change', () => { historyPage = 1; render(); });

// Chart segmented controls
document.querySelectorAll('[data-winrate-min]').forEach((btn) => {
  btn.addEventListener('click', () => {
    winrateMinGames = Number(btn.dataset.winrateMin) || 1;
    document.querySelectorAll('[data-winrate-min]').forEach((b) => b.classList.toggle('active', b === btn));
    const { matches, person } = filteredMatches();
    renderCharts(matches, person);
  });
});

document.querySelectorAll('[data-score-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    scoreViewMode = btn.dataset.scoreMode;
    document.querySelectorAll('[data-score-mode]').forEach((b) => b.classList.toggle('active', b === btn));
    const { matches, person } = filteredMatches();
    renderCharts(matches, person);
  });
});

document.querySelectorAll('[data-trend-window]').forEach((btn) => {
  btn.addEventListener('click', () => {
    trendWindow = btn.dataset.trendWindow;
    document.querySelectorAll('[data-trend-window]').forEach((b) => b.classList.toggle('active', b === btn));
    const { matches, person } = filteredMatches();
    renderCharts(matches, person);
  });
});

document.querySelectorAll('[data-share-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    shareViewMode = btn.dataset.shareMode;
    document.querySelectorAll('[data-share-mode]').forEach((b) => b.classList.toggle('active', b === btn));
    const { matches, person } = filteredMatches();
    renderCharts(matches, person);
  });
});

document.querySelectorAll('[data-radar-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    wondersRadarMode = btn.dataset.radarMode;
    document.querySelectorAll('[data-radar-mode]').forEach((b) => b.classList.toggle('active', b === btn));
    const { matches, person } = filteredMatches();
    renderCharts(matches, person);
  });
});

// Map controls
document.querySelectorAll('[data-map-layer]').forEach((btn) => {
  btn.addEventListener('click', () => setMapBaseLayer(btn.dataset.mapLayer));
});

$('#map-reset-btn')?.addEventListener('click', fitMapToAll);

// History table controls
$('#history-search')?.addEventListener('input', (event) => {
  historySearch = event.target.value;
  historyPage = 1;
  renderHistory(currentRenderedMatches);
});

$('#history-sort')?.addEventListener('change', (event) => {
  historySort = event.target.value;
  historyPage = 1;
  renderHistory(currentRenderedMatches);
});

$('#history-page-size')?.addEventListener('change', (event) => {
  historyPageSize = event.target.value;
  historyPage = 1;
  renderHistory(currentRenderedMatches);
});

// Admin & Match Dialogs
$('#open-form').addEventListener('click', () => {
  $('#form-game').value = activeGame;
  $('#form-date').value = new Date().toISOString().slice(0, 10);
  $('#match-form').reset();
  $('#form-game').value = activeGame;
  $('#form-date').value = new Date().toISOString().slice(0, 10);
  toggleFormGame();
  $('#match-dialog').showModal();
});

$('#close-form').addEventListener('click', () => $('#match-dialog').close());
$('#cancel-form').addEventListener('click', () => $('#match-dialog').close());
$('#form-game').addEventListener('change', toggleFormGame);
$('#add-player').addEventListener('click', addPlayerRow);

$('#admin-button').addEventListener('click', async () => {
  if (signedInUser) {
    await supabaseClient.auth.signOut();
    showToast('Sessão encerrada.');
    return;
  }
  if (!supabaseClient || !databaseOnline) {
    showToast('A conexão com a base ainda não está disponível.');
    return;
  }
  $('#admin-message').textContent = '';
  $('#admin-dialog').showModal();
});

$('#close-admin').addEventListener('click', () => $('#admin-dialog').close());
$('#cancel-admin').addEventListener('click', () => $('#admin-dialog').close());

$('#admin-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('#admin-email').value.trim().toLowerCase();
  if (!supabaseClient) {
    $('#admin-message').textContent = 'A configuração do Supabase está incompleta.';
    return;
  }
  const { error } = await supabaseClient.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href } });
  $('#admin-message').textContent = error
    ? `Não consegui enviar o link: ${error.message}`
    : 'Link enviado. Abra o e-mail neste dispositivo para entrar na área do administrador.';
});

$('#match-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const rows = [...$('#player-entries').querySelectorAll('.player-row')];
  if (rows.length < 2) {
    $('#form-message').textContent = 'Inclua ao menos dois jogadores.';
    return;
  }
  const players = rows.map((row) => {
    const categories = {};
    row.querySelectorAll('[data-category]').forEach((input) => {
      if (input.value !== '') categories[input.dataset.category] = number(input.value);
    });
    return {
      name: row.querySelector('.player-name').value.trim(),
      score: number(row.querySelector('.player-score').value),
      wonder: row.querySelector('.player-wonder').value,
      rank: 0,
      won: false,
      categories
    };
  });
  if (players.some((p) => !p.name)) {
    $('#form-message').textContent = 'Preencha o nome de todos os jogadores.';
    return;
  }
  const sorted = players.slice().sort((a, b) => b.score - a.score);
  let previous = null;
  let rank = 0;
  sorted.forEach((p, i) => {
    if (p.score !== previous) rank = i + 1;
    p.rank = rank;
    p.won = p.score === sorted[0].score;
    previous = p.score;
  });
  const game = $('#form-game').value;
  const latitude = finiteCoordinate($('#form-latitude').value);
  const longitude = finiteCoordinate($('#form-longitude').value);
  if ((latitude === null) !== (longitude === null)) {
    $('#form-message').textContent = 'Preencha latitude e longitude juntas para localizar a partida no mapa.';
    return;
  }
  const match = {
    id: `${Date.now()}`,
    game,
    date: $('#form-date').value,
    variant: game === 'Azul' ? $('#form-variant').value : $('#form-side').value,
    venue: $('#form-venue').value.trim(),
    city: $('#form-city').value.trim(),
    latitude,
    longitude,
    players
  };
  if (supabaseClient) {
    if (!adminUser || !databaseOnline) {
      $('#form-message').textContent = 'Entre na área do administrador para salvar partidas.';
      return;
    }
    const { error } = await supabaseClient.from('matches').insert({ ...match, match_date: match.date });
    if (error) {
      $('#form-message').textContent = `Não consegui salvar: ${error.message}`;
      return;
    }
    seedMatches.push(match);
    allMatches = normalizeMatches([...seedMatches, ...localMatches]);
    buildPlayerFilter();
    render();
    $('#match-dialog').close();
    showToast('Partida salva para todos os jogadores.');
  } else {
    localMatches.push(match);
    persist();
    $('#match-dialog').close();
    showToast('Partida adicionada neste navegador. Exporte o histórico para compartilhar.');
  }
});

$('#export-button').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(allMatches, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'mesa-de-jogos-partidas.json';
  link.click();
  URL.revokeObjectURL(link.href);
  showToast('Arquivo de dados exportado.');
});

$('#reset-button').addEventListener('click', async () => {
  if (!confirm('Apagar as partidas adicionais salvas neste navegador? O histórico integrado continuará disponível.')) return;
  localStorage.removeItem(STORE_KEY);
  localStorage.removeItem(LEGACY_STORE_KEY);
  location.reload();
});

start();
