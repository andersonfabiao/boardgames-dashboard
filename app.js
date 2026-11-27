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

const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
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
    barLocation: '#1b7a99'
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
    barPrimary: '#7d6847',
    barSecondary: '#d9a74a',
    barTertiary: '#3b945e',
    barLocation: '#b8843b'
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
  if (chartInstances[id]) chartInstances[id].destroy();
  chartInstances[id] = new Chart($(`#${id}`), { type, data, options, plugins });
}

function makeChartStyles(theme) {
  return {
    tooltip: {
      backgroundColor: theme.tooltipBg,
      titleColor: theme.tooltipTitle,
      bodyColor: theme.tooltipBody,
      borderColor: theme.tooltipBorder,
      borderWidth: 1,
      padding: 11,
      cornerRadius: 8,
      titleFont: { family: 'Plus Jakarta Sans', weight: '700', size: 11 },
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
        font: { family: 'Plus Jakarta Sans', size: 10, weight: '600' }
      }
    },
    xTicks: { color: theme.muted, font: { family: 'Plus Jakarta Sans', size: 10 } },
    yTicks: { color: theme.text, font: { family: 'Plus Jakarta Sans', size: 10.5, weight: '500' } }
  };
}

const centerLabelPlugin = {
  id: 'centerLabel',
  afterDraw(chart, args, opts) {
    if (!opts?.value) return;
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
  return [...result.values()].map((p) => ({
    ...p,
    average: p.scores.reduce((a, b) => a + b, 0) / p.scores.length,
    best: Math.max(...p.scores)
  }));
}

function makeDoughnut(id, labels, values, colors, total, label, theme, styles) {
  const show = values.some((value) => value > 0);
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
      animation: { duration: 750, easing: 'easeOutQuart' },
      plugins: {
        legend: { ...styles.legend },
        tooltip: { ...styles.tooltip },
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

  const ordered = matches.slice(-20);
  const people = person === 'all' ? uniquePlayers(matches).slice(0, 7) : [person];
  const labels = ordered.map((m) => m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '—');
  const trendSets = people
    .map((name, i) => ({
      label: name,
      data: ordered.map((m) => m.players.find((p) => p.name === name)?.score ?? null),
      borderColor: theme.palette[i % theme.palette.length],
      backgroundColor: theme.palette[i % theme.palette.length] + '22',
      pointRadius: 3,
      pointHoverRadius: 6,
      pointBackgroundColor: theme.surface,
      pointBorderWidth: 2,
      borderWidth: 2.3,
      tension: 0.34,
      spanGaps: false
    }))
    .filter((dataset) => dataset.data.some((value) => value !== null));

  drawChart('trend-chart', 'line', { labels, datasets: trendSets }, {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 700, easing: 'easeOutQuart' },
    plugins: { legend: { ...styles.legend, display: trendSets.length > 1 }, tooltip: { ...styles.tooltip } },
    scales: {
      x: { ticks: { ...styles.xTicks, maxTicksLimit: 7 }, grid: { display: false }, border: { display: false } },
      y: { ticks: { ...styles.xTicks, maxTicksLimit: 5 }, grid: { color: theme.grid }, border: { display: false } }
    }
  });

  const summaries = playerSummary(matches).sort((a, b) => b.played - a.played || b.wins - a.wins).slice(0, 9);
  drawChart('ranking-chart', 'bar', {
    labels: summaries.map((p) => p.name),
    datasets: [
      { label: 'Partidas', data: summaries.map((p) => p.played), backgroundColor: theme.barPrimary, borderRadius: 5, barThickness: 11 },
      { label: 'Vitórias', data: summaries.map((p) => p.wins), backgroundColor: theme.barSecondary, borderRadius: 5, barThickness: 11 }
    ]
  }, {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 700 },
    plugins: { legend: { ...styles.legend }, tooltip: { ...styles.tooltip } },
    scales: {
      x: { beginAtZero: true, ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
      y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
    }
  });

  const winsByName = new Map();
  const winsByWonder = new Map();
  const matchesByMode = new Map();
  const categoryTotals = new Map(CATEGORY_META.map(([key]) => [key, 0]));

  for (const match of matches) {
    matchesByMode.set(match.variant || 'Não informado', (matchesByMode.get(match.variant || 'Não informado') || 0) + 1);
    for (const p of match.players) {
      for (const [key] of CATEGORY_META) categoryTotals.set(key, categoryTotals.get(key) + number(p.categories[key]));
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

    const categoryRows = CATEGORY_META.map(([key, label, color]) => ({ label, color, value: categoryTotals.get(key) }));
    drawChart('score-share-chart', 'bar', {
      labels: categoryRows.map((c) => c.label),
      datasets: [{ label: 'Pontos', data: categoryRows.map((c) => c.value), backgroundColor: categoryRows.map((c) => c.color), borderRadius: 5, barThickness: 15 }]
    }, {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 700 },
      plugins: { legend: { display: false }, tooltip: { ...styles.tooltip } },
      scales: {
        x: { ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
        y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
      }
    });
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

  const scoring = summaries.slice().sort((a, b) => b.average - a.average).slice(0, 8);
  drawChart('score-chart', 'bar', {
    labels: scoring.map((p) => p.name),
    datasets: [
      { label: 'Média', data: scoring.map((p) => Number(p.average.toFixed(1))), backgroundColor: theme.barTertiary, borderRadius: 5, barThickness: 11 },
      { label: 'Recorde', data: scoring.map((p) => p.best), backgroundColor: theme.barSecondary, borderRadius: 5, barThickness: 11 }
    ]
  }, {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 700 },
    plugins: { legend: { ...styles.legend }, tooltip: { ...styles.tooltip } },
    scales: {
      x: { beginAtZero: true, ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
      y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
    }
  });

  const places = new Map();
  for (const match of matches) {
    const name = match.venue || match.city || 'Local não informado';
    places.set(name, (places.get(name) || 0) + 1);
  }
  const placeRows = [...places].sort((a, b) => b[1] - a[1]).slice(0, 8);
  drawChart('location-chart', 'bar', {
    labels: placeRows.map(([name]) => name),
    datasets: [{ label: 'Partidas', data: placeRows.map(([, count]) => count), backgroundColor: theme.barLocation, borderRadius: 5, barThickness: 13 }]
  }, {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 700 },
    plugins: { legend: { display: false }, tooltip: { ...styles.tooltip } },
    scales: {
      x: { beginAtZero: true, ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
      y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
    }
  });
}

function renderMap(matches) {
  const locations = new Map();
  for (const match of matches) {
    if (!Number.isFinite(match.latitude) || !Number.isFinite(match.longitude)) continue;
    const name = match.venue || match.city || 'Local não informado';
    const point = locations.get(name) || { name, count: 0, latitude: 0, longitude: 0 };
    point.count++;
    point.latitude += match.latitude;
    point.longitude += match.longitude;
    locations.set(name, point);
  }
  const points = [...locations.values()].map((p) => ({ ...p, latitude: p.latitude / p.count, longitude: p.longitude / p.count }));
  if (!points.length) {
    $('#location-map').innerHTML = '<div class="map-empty"><span class="map-empty-icon">⌖</span><strong>Sem coordenadas nesta seleção.</strong><span>Partidas com latitude e longitude preenchidas aparecem marcadas no mapa.</span></div>';
    $('#map-summary').textContent = '0 partidas mapeadas';
    return;
  }
  const width = 620;
  const height = 360;
  const plot = (point) => ({ x: 10 + (point.longitude + 40.5) * 60, y: 25 + (-4.5 - point.latitude) * 60 });
  const markers = points.map((point, i) => {
    const base = plot(point);
    const p = { x: base.x + (i % 2 ? 5 : -5), y: base.y + ((i % 3) - 1) * 10 };
    const labelY = Math.max(18, Math.min(height - 12, p.y + (i % 2 ? 18 : -12)));
    const labelX = p.x > 420 ? p.x - 12 : p.x + 12;
    const anchor = p.x > 420 ? 'end' : 'start';
    const delay = (i * 0.45).toFixed(2);
    return `
      <g class="map-point">
        <title>${escapeHtml(point.name)}: ${point.count} partidas</title>
        <circle class="map-halo" cx="${p.x}" cy="${p.y}" r="14" style="animation-delay:${delay}s"/>
        <circle class="map-dot" cx="${p.x}" cy="${p.y}" r="5.2"/>
        <text x="${labelX}" y="${labelY}" text-anchor="${anchor}" class="map-place-label">${escapeHtml(point.name)} · ${point.count}</text>
      </g>
    `;
  }).join('');
  $('#location-map').innerHTML = `<svg viewBox="0 0 ${width} ${height}" class="map-svg" aria-hidden="true"><image href="./assets/paraiba-base.svg" class="map-base-image" x="0" y="0" width="${width}" height="${height}"/>${markers}</svg>`;
  $('#map-summary').textContent = `${points.length} locais · ${points.reduce((sum, p) => sum + p.count, 0)} partidas mapeadas`;
}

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
        <span class="category-value">${c.count ? (c.value / c.count).toFixed(1).replace('.', ',') : '—'}</span>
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

function renderHistory(matches) {
  const body = $('#history-body');
  $('#history-count').textContent = `${matches.length} ${matches.length === 1 ? 'partida' : 'partidas'} no filtro`;
  const wonders = activeGame === '7 Wonders';
  $('#history-head').innerHTML = `<tr><th>Data</th><th>Partida</th><th>Vencedor</th><th>Pontuação</th>${wonders ? '<th>Maravilha</th>' : ''}<th>Participantes</th><th>Local</th></tr>`;
  const recent = matches.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, 8);
  body.innerHTML = recent.length
    ? recent.map((m) => {
        const rank = m.players.slice().sort((a, b) => a.rank - b.rank || b.score - a.score);
        const winner = rank.find((p) => p.won) || rank[0];
        const wonderCell = wonders
          ? `<td>${winner?.wonder ? `<span class="wonder-pill">🏛 ${escapeHtml(winner.wonder)}</span>` : '—'}</td>`
          : '';
        return `
          <tr>
            <td>${m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</td>
            <td>#${escapeHtml(m.id.slice(-3))}</td>
            <td class="winner-cell"><span class="winner-crown" aria-hidden="true">${wonders ? '♛' : '❖'}</span>${escapeHtml(winner?.name || '—')}</td>
            <td><span class="score-pill">${winner?.score ?? '—'} pts</span></td>
            ${wonderCell}
            <td class="rank-list">${rank.map((p) => escapeHtml(p.name)).join(' · ')}</td>
            <td>${escapeHtml(m.venue || m.city || '—')}</td>
          </tr>
        `;
      }).join('')
    : `<tr><td colspan="${wonders ? 7 : 6}" class="empty-row">Nenhuma partida para os filtros escolhidos.</td></tr>`;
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
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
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

document.querySelectorAll('.nav-game').forEach((button) => button.addEventListener('click', () => {
  if (activeGame === button.dataset.game) return;
  activeGame = button.dataset.game;
  document.querySelectorAll('.nav-game').forEach((b) => b.classList.toggle('active', b === button));
  applyTheme(true);
  buildPlayerFilter();
  render();
}));

$('#player-filter').addEventListener('change', render);
$('#period-filter').addEventListener('change', render);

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
