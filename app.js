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
let scoreViewMode = 'avg'; // 'avg' | 'both'
let trendWindow = '20';    // '20' | 'all'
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
    barSecondary: '#e09a24',
    barTertiary: '#1f92a8',
    barLocation: '#1b7a99',
    refLine: 'rgba(188, 52, 40, 0.72)',
    refBg: '#bc3428',
    refText: '#ffffff',
    rankColors: ['#e09a24', '#14599d', '#1f92a8', '#4f8dc2']
  } : {
    isAzul: false,
    palette: WONDERS_COLORS,
    text: '#f2e8d5',
    muted: '#b5a180',
    grid: 'rgba(217, 167, 74, 0.13)',
    surface: '#1f1913',
    tooltipBg: '#17110a',
    tooltipTitle: '#f6d98f',
    tooltipBody: '#eadbc0',
    tooltipBorder: '#c9973e',
    centerNumber: '#f4d384',
    centerLabel: '#b5a180',
    displayFont: '"Cinzel", Georgia, serif',
    barPrimary: '#8c724d',
    barSecondary: '#d9a74a',
    barTertiary: '#3b945e',
    barLocation: '#b8843b',
    refLine: 'rgba(230, 190, 103, 0.8)',
    refBg: '#c99235',
    refText: '#1a1309',
    rankColors: ['#e6be67', '#3b945e', '#347ab8', '#9e7f52']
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

  const cards = [
    { label: 'PARTIDAS', value: rounds, decimals: 0, suffix: '', detail: `${visibleRows.length} participações` },
    { label: 'VITÓRIAS', value: wins, decimals: 0, suffix: '', detail: person === 'all' ? 'somadas entre os jogadores' : `de ${escapeHtml(person)}` },
    { label: 'APROVEITAMENTO', value: winRate, decimals: 1, suffix: '%', detail: 'vitórias / participações' },
    { label: 'JOGADORES', value: uniquePlayers(matches).length, decimals: 0, suffix: '', detail: 'na seleção atual' },
    { label: 'PONTUAÇÃO MÉDIA', value: mean, decimals: 1, suffix: '', detail: 'por jogador / partida' },
    { label: 'RECORDE', value: best, decimals: 0, suffix: '', detail: person === 'all' ? 'maior pontuação' : 'recorde pessoal' },
    { label: 'MENOR PONTUAÇÃO', value: worst, decimals: 0, suffix: '', detail: person === 'all' ? 'menor resultado' : 'resultado pessoal' },
    { label: 'DISTÂNCIA MÉDIA', value: averageGap, decimals: 1, suffix: '', detail: 'pontos entre 1º e 2º' }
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
        <div class="stat-value" data-target="${card.value}" data-decimals="${card.decimals}" data-suffix="${card.suffix}">0</div>
        <div class="stat-detail">${card.detail}</div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('.stat-value').forEach((el) => {
    animateCounter(el, Number(el.dataset.target), Number(el.dataset.decimals), el.dataset.suffix || '');
  });
}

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

// Draws crisp value labels next to horizontal bars (Looker Studio style)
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

// Draws a dashed vertical reference line (e.g., table average) on horizontal bar charts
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
      if (ctx.roundRect) {
        ctx.roundRect(boxX, boxY, boxW, boxH, 4);
      } else {
        ctx.rect(boxX, boxY, boxW, boxH);
      }
      ctx.fill();

      ctx.fillStyle = opts.badgeText || '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.label, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
    }
    ctx.restore();
  }
};

function playerSummary(matches) {
  const result = new Map();
  for (const match of matches) {
    for (const p of match.players) {
      const current = result.get(p.name) || { name: p.name, played: 0, wins: 0, scores: [] };
      current.played++;
      current.wins += p.won ? 1 : 0;
      current.scores.push(p.score);
      result.set(p.name, current);
    }
  }
  return [...result.values()].map((p) => {
    const sum = p.scores.reduce((a, b) => a + b, 0);
    return {
      ...p,
      winRate: p.played ? (p.wins / p.played) * 100 : 0,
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
              const pct = sum ? ((v / sum) * 100).toFixed(1).replace('.', ',') : '0,0';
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

function renderCharts(matches, person) {
  const theme = getThemeConfig();
  const styles = makeChartStyles(theme);
  const allSummaries = playerSummary(matches);
  const allRows = matches.flatMap((m) => m.players);
  const overallAvgScore = allRows.length ? allRows.reduce((s, p) => s + p.score, 0) / allRows.length : 0;
  const overallWinRate = allRows.length ? (allRows.filter((p) => p.won).length / allRows.length) * 100 : 0;

  // 1. Vitórias e partidas por jogador
  const rankingList = allSummaries
    .slice()
    .sort((a, b) => b.wins - a.wins || b.played - a.played || b.average - a.average)
    .slice(0, 12);

  drawChart(
    'ranking-chart',
    'bar',
    {
      labels: rankingList.map((p) => p.name),
      datasets: [
        { label: 'Partidas', data: rankingList.map((p) => p.played), backgroundColor: theme.barPrimary, borderRadius: 5, barPercentage: 0.82, categoryPercentage: 0.78 },
        { label: 'Vitórias', data: rankingList.map((p) => p.wins), backgroundColor: theme.barSecondary, borderRadius: 5, barPercentage: 0.82, categoryPercentage: 0.78 }
      ]
    },
    {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 34, top: 4 } },
      animation: { duration: 650 },
      plugins: {
        legend: { ...styles.legend },
        tooltip: {
          ...styles.tooltip,
          callbacks: {
            afterBody(items) {
              const idx = items[0]?.dataIndex;
              const p = rankingList[idx];
              if (!p) return '';
              return [
                `Aproveitamento: ${formatDecimal(p.winRate, 1)}%`,
                `Pontuação média: ${formatDecimal(p.average, 1)} pts (Rec: ${p.best})`
              ];
            }
          }
        },
        barValueLabel: {
          enabled: true,
          color: theme.text,
          offset: 6,
          formatter: (val) => String(val)
        }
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
  winrateList = winrateList
    .sort((a, b) => b.winRate - a.winRate || b.wins - a.wins || b.played - a.played)
    .slice(0, 12);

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
      layout: { padding: { right: 94, top: 24 } },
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
                ` Média de pontos: ${formatDecimal(p.average, 1)} pts`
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

  // 3. Ranking — Pontuação média (com alternador para Média × Recorde)
  const scoreList = allSummaries
    .slice()
    .sort((a, b) => b.average - a.average || b.best - a.best)
    .slice(0, 12);

  const scoreTitleEl = $('#score-chart-title');
  const scoreNoteEl = $('#score-note');
  if (scoreViewMode === 'avg') {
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

  // 4. Evolução das pontuações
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
  const trendSets = people
    .map((name, i) => ({
      label: name,
      data: ordered.map((m) => m.players.find((p) => p.name === name)?.score ?? null),
      borderColor: theme.palette[i % theme.palette.length],
      backgroundColor: theme.palette[i % theme.palette.length] + '22',
      pointRadius: ordered.length > 30 ? 2 : 3.2,
      pointHoverRadius: 6,
      pointBackgroundColor: theme.surface,
      pointBorderWidth: 2,
      borderWidth: 2.2,
      tension: 0.32,
      spanGaps: true
    }))
    .filter((dataset) => dataset.data.some((value) => value !== null));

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

  // 5 & 6. Rosca de vitórias + Distribuição por modo / categorias
  const winsByName = new Map();
  const winsByWonder = new Map();
  const matchesByMode = new Map();
  const categoryTotals = new Map(CATEGORY_META.map(([key]) => [key, 0]));
  const categoryCounts = new Map(CATEGORY_META.map(([key]) => [key, 0]));

  for (const match of matches) {
    matchesByMode.set(match.variant || 'Não informado', (matchesByMode.get(match.variant || 'Não informado') || 0) + 1);
    for (const p of match.players) {
      for (const [key] of CATEGORY_META) {
        if (p.categories[key] !== undefined && p.categories[key] !== null) {
          categoryTotals.set(key, categoryTotals.get(key) + number(p.categories[key]));
          categoryCounts.set(key, categoryCounts.get(key) + 1);
        }
      }
    }
    for (const winner of match.players.filter((p) => p.won)) {
      winsByName.set(winner.name, (winsByName.get(winner.name) || 0) + 1);
      const wonder = winner.wonder || 'Não informada';
      winsByWonder.set(wonder, (winsByWonder.get(wonder) || 0) + 1);
    }
  }

  const winsTotal = [...winsByName.values()].reduce((a, b) => a + b, 0);
  if (activeGame === '7 Wonders') {
    $('#share-kicker').textContent = 'MARAVILHAS CAMPEÃS';
    $('#share-title').textContent = 'Vitórias por maravilha';
    $('#breakdown-kicker').textContent = 'DNA DA CIVILIZAÇÃO';
    $('#breakdown-title').textContent = 'Pontos por categoria';

    const wonderEntries = [...winsByWonder].sort((a, b) => b[1] - a[1]);
    makeDoughnut(
      'win-share-chart',
      wonderEntries.map(([name]) => name),
      wonderEntries.map(([, count]) => count),
      wonderEntries.map((_, i) => theme.palette[i % theme.palette.length]),
      winsTotal,
      'vitórias',
      theme,
      styles
    );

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
          barValueLabel: {
            enabled: true,
            color: theme.text,
            offset: 6,
            formatter: (val) => `${val} pts`
          }
        },
        scales: {
          x: { ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
          y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
        }
      },
      [barValueLabelPlugin]
    );
  } else {
    $('#share-kicker').textContent = 'FATIAS DA VITÓRIA';
    $('#share-title').textContent = 'Vitórias por jogador';
    $('#breakdown-kicker').textContent = 'DISTRIBUIÇÃO DE PARTIDAS';
    $('#breakdown-title').textContent = 'Partidas por modo';

    const winEntries = [...winsByName].sort((a, b) => b[1] - a[1]);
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

  // 7. Partidas por local (clicável para dar zoom no mapa!)
  const places = new Map();
  for (const match of matches) {
    const name = match.venue || match.city || 'Local não informado';
    places.set(name, (places.get(name) || 0) + 1);
  }
  const placeRows = [...places].sort((a, b) => b[1] - a[1]).slice(0, 10);
  drawChart(
    'location-chart',
    'bar',
    {
      labels: placeRows.map(([name]) => name),
      datasets: [{ label: 'Partidas', data: placeRows.map(([, count]) => count), backgroundColor: theme.barLocation, borderRadius: 6, maxBarThickness: 22 }]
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
              const count = ctx.parsed.x;
              const pct = matches.length ? formatDecimal((count / matches.length) * 100, 1) : '0,0';
              return ` ${count} ${count === 1 ? 'partida' : 'partidas'} (${pct}%)`;
            }
          }
        },
        barValueLabel: {
          enabled: true,
          color: theme.text,
          offset: 7,
          formatter: (val) => `${val}`
        }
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
// INSIGHTS & FULL PAGINATED / SCROLLABLE HISTORY TABLE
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
    $('#game-insight-kicker').textContent = 'TENDÊNCIA DO TABULEIRO';
    $('#game-insight-title').textContent = 'Vitórias por modo';
    const modes = {};
    for (const m of matches) {
      const mode = m.variant || 'Padrão';
      modes[mode] ??= { played: 0, wins: 0 };
      modes[mode].played++;
      if (m.players.some((p) => p.won && (person === 'all' || p.name === person))) modes[mode].wins++;
    }
    const entries = Object.entries(modes).sort((a, b) => b[1].played - a[1].played);
    $('#category-list').innerHTML = entries.length
      ? entries.map(([label, v], i) => `
          <div class="category-item">
            <span class="category-swatch" style="background:${theme.palette[i % theme.palette.length]}"></span>
            <span>${escapeHtml(label)}</span>
            <span class="category-value">${v.played} · ${v.played ? (v.wins / v.played * 100).toFixed(0) : 0}%</span>
          </div>
        `).join('')
      : '<span class="highlight-description">Sem partidas neste filtro.</span>';
  }
}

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

  // Apply search filter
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

  // Apply sort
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

  // Bind click-to-map links in table
  body.querySelectorAll('[data-focus-venue]').forEach((btn) => {
    btn.addEventListener('click', () => focusMapLocation(btn.dataset.focusVenue, true));
  });

  // Render pagination controls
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
