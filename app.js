const DATA_URL = './data/partidas.json';
const SUPABASE_CONFIG = window.BOARDGAMES_SUPABASE || {};
const supabaseClient = SUPABASE_CONFIG.url && SUPABASE_CONFIG.publishableKey && window.supabase?.createClient
  ? window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.publishableKey)
  : null;
const STORE_KEY = 'boardgames-dashboard.local-matches.v2';
const LEGACY_STORE_KEY = 'boardgames-dashboard.matches.v1';
const COLORS = ['#25869a','#d19650','#578c79','#a77891','#8397ac','#c26c52','#a5a953'];
const CATEGORY_META = [
  ['military','Militar','#bb6050'],['coins','Moedas','#d0a347'],['base','Base','#9a754a'],
  ['civilian','Civil','#5383a0'],['trade','Comércio','#d5b84d'],['guilds','Guildas','#83729f'],['science','Ciência','#5f9b73']
];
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
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const gameMatches = () => allMatches.filter((match) => match.game === activeGame);
const uniquePlayers = (matches) => [...new Set(matches.flatMap((m) => m.players.map((p) => p.name).filter(Boolean)))].sort((a,b)=>a.localeCompare(b,'pt-BR'));

async function start() {
  try {
    if (supabaseClient) {
      const {data, error} = await supabaseClient.from('matches').select('id,game,match_date,variant,venue,city,latitude,longitude,players').order('match_date');
      if (error) throw error;
      seedMatches = normalizeMatches(data.map((m)=>({...m,date:m.match_date})));
      databaseOnline = true;
    } else {
      const response = await fetch(DATA_URL,{cache:'no-cache'});
      if (!response.ok) throw new Error('Não consegui abrir o histórico integrado. Atualize a página e tente novamente.');
      seedMatches = normalizeMatches(await response.json());
    }
    const baseKeys = new Set(seedMatches.map((m)=>`${m.game}:${m.id}`));
    const stored = supabaseClient ? null : localStorage.getItem(STORE_KEY);
    if (stored) {
      localMatches = normalizeMatches(JSON.parse(stored)).filter((m)=>!baseKeys.has(`${m.game}:${m.id}`));
      localStorage.setItem(STORE_KEY,JSON.stringify(localMatches));
    }
    else {
      const legacy = supabaseClient ? null : localStorage.getItem(LEGACY_STORE_KEY);
      if (legacy) {
        localMatches = normalizeMatches(JSON.parse(legacy)).filter((m)=>!baseKeys.has(`${m.game}:${m.id}`));
        if (localMatches.length) localStorage.setItem(STORE_KEY,JSON.stringify(localMatches));
      }
    }
    allMatches = normalizeMatches([...seedMatches,...localMatches]);
    $('#reset-button').classList.toggle('hidden', Boolean(supabaseClient));
    updateAdminUI(adminUser);
    if (supabaseClient) {
      const {data:{session}} = await supabaseClient.auth.getSession();
      await updateAdminUI(session?.user || null);
      supabaseClient.auth.onAuthStateChange((event, session) => {
        window.setTimeout(()=>updateAdminUI(session?.user || null,event==='SIGNED_IN'),0);
      });
    }
    buildPlayerFilter();
    render();
  } catch (error) {
    if (supabaseClient) {
      try {
        const response=await fetch(DATA_URL,{cache:'no-cache'});
        if(response.ok){seedMatches=normalizeMatches(await response.json());allMatches=seedMatches.slice();databaseOnline=false;$('#reset-button').classList.add('hidden');updateAdminUI(null);buildPlayerFilter();render();showToast('Base indisponível; exibindo o histórico público integrado.');return;}
      } catch (_) {}
    }
    $('#hero-meta-text').textContent = 'Não foi possível carregar os dados';
    showToast(error.message || 'Erro ao abrir o histórico.');
  }
}

function normalizeMatches(list) {
  if (!Array.isArray(list)) throw new Error('O arquivo de dados precisa conter uma lista de partidas.');
  return list.filter((m) => m && ['Azul','7 Wonders'].includes(m.game) && Array.isArray(m.players)).map((m, i) => ({
    id: String(m.id || `${m.game}-${m.date || 'sem-data'}-${i}`), game: m.game,
    date: m.date || m.match_date || '', variant: m.variant || (m.game === 'Azul' ? 'Padrão' : 'A'),
    venue: m.venue || '', city: m.city || '',
    latitude: finiteCoordinate(m.latitude), longitude: finiteCoordinate(m.longitude),
    players: m.players.map((p) => ({name:String(p.name || '').trim(), score:number(p.score), rank:number(p.rank), won:Boolean(p.won), wonder:p.wonder || '', relativeScore:number(p.relativeScore), categories:p.categories || {}})).filter((p)=>p.name)
  }));
}

function finiteCoordinate(value) { return value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null; }

async function updateAdminUI(user, showDenied = false) {
  signedInUser = user || null;
  let authorized = false;
  let accessCheckFailed = false;
  if (user && supabaseClient && databaseOnline) {
    const {data,error}=await supabaseClient.rpc('is_boardgames_admin');
    authorized=!error && data===true;
    accessCheckFailed=Boolean(error);
  }
  adminUser = authorized ? user : null;
  $('#admin-button').classList.toggle('hidden', !supabaseClient);
  $('#admin-button').textContent = adminUser ? 'Sair da área admin' : signedInUser ? 'Sair da sessão' : 'Área do administrador';
  $('#open-form').classList.toggle('hidden', Boolean(supabaseClient) && (!databaseOnline || !adminUser));
  if(showDenied && signedInUser && !adminUser) showToast(accessCheckFailed?'Não consegui verificar a permissão. Tente novamente.':'Esta conta não tem acesso de administrador.');
}

function persist() { localStorage.setItem(STORE_KEY, JSON.stringify(localMatches)); allMatches=normalizeMatches([...seedMatches,...localMatches]); buildPlayerFilter(); render(); }
function buildPlayerFilter() {
  const select = $('#player-filter'); const current = select.value;
  select.innerHTML = '<option value="all">Todos os jogadores</option>' + uniquePlayers(gameMatches()).map((p)=>`<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');
  if ([...select.options].some((o)=>o.value===current)) select.value=current;
}
function filteredMatches() {
  let matches = gameMatches().slice().sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  const period=$('#period-filter').value, person=$('#player-filter').value;
  if (period==='year') matches=matches.filter((m)=>m.date.startsWith(String(new Date().getFullYear())));
  if (person!=='all') matches=matches.filter((m)=>m.players.some((p)=>p.name===person));
  if (period==='recent') matches=matches.slice(-10);
  return {matches,person};
}
function render() {
  const base=gameMatches(), {matches,person}=filteredMatches(), players=uniquePlayers(base);
  const isAzul=activeGame==='Azul';
  $('#hero').classList.toggle('seven-theme',!isAzul);
  $('#hero-title').textContent=activeGame;
  $('#hero-subtitle').textContent=isAzul?'Cada partida deixa sua marca.':'Uma era de cada vez, uma lenda de cada vez.';
  $('#hero-meta-text').textContent=base.length?`${base.length} ${base.length===1?'partida registrada':'partidas registradas'}`:'Histórico integrado indisponível';
  $('#hero-players').textContent=base.length?`${players.length} ${players.length===1?'jogador':'jogadores'}`:'os dados ficam neste navegador';
  $('#hero-seal').textContent=isAzul?'AZ':'7W';
  $('#hero-caption').textContent=isAzul?'AZULEJOS · EDIÇÃO DA CASA':'CIVILIZAÇÕES · EDIÇÃO DA CASA';
  $('#hero-eyebrow').innerHTML='CRÔNICAS DA MESA <span>•</span> DESDE '+escapeHtml(base.map((m)=>m.date.slice(0,4)).filter(Boolean).sort()[0]||'2020');
  renderStats(matches,person); renderCharts(matches,person); renderMap(matches); renderInsights(matches,person); renderHistory(matches);
}

function renderStats(matches,person) {
  const rounds=matches.length, rows=matches.flatMap((m)=>m.players), visibleRows=person==='all'?rows:rows.filter((p)=>p.name===person);
  const winners=visibleRows.filter((p)=>p.won);
  const wins=winners.length;
  const mean=visibleRows.length?visibleRows.reduce((s,p)=>s+p.score,0)/visibleRows.length:0;
  const best=visibleRows.length?Math.max(...visibleRows.map((p)=>p.score)):0;
  const worst=visibleRows.length?Math.min(...visibleRows.map((p)=>p.score)):0;
  const winRate=visibleRows.length?wins/visibleRows.length*100:0;
  const gaps=matches.map((m)=>m.players.map((p)=>p.score).sort((a,b)=>b-a)).filter((scores)=>scores.length>1).map((scores)=>scores[0]-scores[1]);
  const averageGap=gaps.length?gaps.reduce((a,b)=>a+b,0)/gaps.length:0;
  const cards=[
    ['PARTIDAS',rounds,`${visibleRows.length} participações`],
    ['VITÓRIAS',wins,person==='all'?'somadas entre os jogadores':`de ${escapeHtml(person)}`],
    ['APROVEITAMENTO',`${winRate.toFixed(1).replace('.',',')}%`,'vitórias / participações'],
    ['JOGADORES',uniquePlayers(matches).length,'na seleção atual'],
    ['PONTUAÇÃO MÉDIA',mean.toFixed(1).replace('.',','),'por jogador / partida'],
    ['RECORDE',best,person==='all'?'maior pontuação':'recorde pessoal'],
    ['MENOR PONTUAÇÃO',worst,person==='all'?'menor resultado':'resultado pessoal'],
    ['DISTÂNCIA MÉDIA',averageGap.toFixed(1).replace('.',','),'pontos entre 1º e 2º']
  ];
  $('#stats-grid').innerHTML=cards.map(([label,value,detail])=>`<article class="stat-card"><span class="stat-accent"></span><div class="stat-label">${label}</div><div class="stat-value">${value}</div><div class="stat-detail">${detail}</div></article>`).join('');
}

function drawChart(id,type,data,options,plugins=[]) {
  if(chartInstances[id]) chartInstances[id].destroy();
  chartInstances[id]=new Chart($(`#${id}`),{type,data,options,plugins});
}
const chartTooltip={backgroundColor:'#1d3335',padding:10,titleFont:{family:'DM Sans'},bodyFont:{family:'DM Sans',size:10}};
const chartLegend={position:'bottom',labels:{usePointStyle:true,boxWidth:7,boxHeight:7,padding:15,color:'#73807d',font:{family:'DM Sans',size:9}}};
const centerLabelPlugin={id:'centerLabel',afterDraw(chart,args,opts){if(!opts?.value)return;const {ctx,chartArea}=chart;if(!chartArea)return;const x=(chartArea.left+chartArea.right)/2,y=(chartArea.top+chartArea.bottom)/2;ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#263e3f';ctx.font='600 22px "Playfair Display", Georgia, serif';ctx.fillText(String(opts.value),x,y-5);ctx.fillStyle='#86918d';ctx.font='9px "DM Sans", sans-serif';ctx.fillText(opts.label||'',x,y+13);ctx.restore();}};
function playerSummary(matches) {
  const result=new Map();
  for(const match of matches) for(const p of match.players) {
    const current=result.get(p.name)||{name:p.name,played:0,wins:0,scores:[]};
    current.played++; current.wins+=p.won?1:0; current.scores.push(p.score); result.set(p.name,current);
  }
  return [...result.values()].map((p)=>({...p,average:p.scores.reduce((a,b)=>a+b,0)/p.scores.length,best:Math.max(...p.scores)}));
}
function makeDoughnut(id,labels,values,colors,total,label) {
  const show=values.some((value)=>value>0);
  drawChart(id,'doughnut',{labels:show?labels:[],datasets:[{data:show?values:[],backgroundColor:colors,borderColor:'#fffdf9',borderWidth:3,hoverOffset:7}]},{responsive:true,maintainAspectRatio:false,cutout:'65%',plugins:{legend:{...chartLegend},tooltip:{...chartTooltip},centerLabel:{value:total,label}}},[centerLabelPlugin]);
}

function renderCharts(matches,person) {
  const ordered=matches.slice(-20), people=person==='all'?uniquePlayers(matches).slice(0,7):[person];
  const labels=ordered.map((m)=>m.date?new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}):'—');
  const trendSets=people.map((name,i)=>({label:name,data:ordered.map((m)=>m.players.find((p)=>p.name===name)?.score??null),borderColor:COLORS[i%COLORS.length],backgroundColor:COLORS[i%COLORS.length]+'19',pointRadius:2.5,pointHoverRadius:5,borderWidth:2,tension:.34,spanGaps:false})).filter((dataset)=>dataset.data.some((value)=>value!==null));
  drawChart('trend-chart','line',{labels,datasets:trendSets},{responsive:true,maintainAspectRatio:false,plugins:{legend:{...chartLegend,display:trendSets.length>1},tooltip:{...chartTooltip}},scales:{x:{ticks:{color:'#9aa29e',font:{family:'DM Sans',size:9},maxTicksLimit:7},grid:{display:false},border:{display:false}},y:{ticks:{color:'#9aa29e',font:{family:'DM Sans',size:9},maxTicksLimit:5},grid:{color:'#eeece6'},border:{display:false}}}});

  const summaries=playerSummary(matches).sort((a,b)=>b.played-a.played||b.wins-a.wins).slice(0,9);
  drawChart('ranking-chart','bar',{labels:summaries.map((p)=>p.name),datasets:[{label:'Partidas',data:summaries.map((p)=>p.played),backgroundColor:'#b8cbc4',borderRadius:4,barThickness:10},{label:'Vitórias',data:summaries.map((p)=>p.wins),backgroundColor:'#c99550',borderRadius:4,barThickness:10}]},{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{...chartLegend,position:'bottom'},tooltip:{...chartTooltip}},scales:{x:{beginAtZero:true,ticks:{precision:0,color:'#9aa29e',font:{family:'DM Sans',size:9}},grid:{color:'#eeece6'},border:{display:false}},y:{ticks:{color:'#63716e',font:{family:'DM Sans',size:9}},grid:{display:false},border:{display:false}}}});

  const winsByName=new Map(),winsByWonder=new Map(),matchesByMode=new Map(),categoryTotals=new Map(CATEGORY_META.map(([key])=>[key,0]));
  for(const match of matches) {
    matchesByMode.set(match.variant||'Não informado',(matchesByMode.get(match.variant||'Não informado')||0)+1);
    for(const p of match.players) for(const [key] of CATEGORY_META) categoryTotals.set(key,categoryTotals.get(key)+number(p.categories[key]));
    for(const winner of match.players.filter((p)=>p.won)) {
      winsByName.set(winner.name,(winsByName.get(winner.name)||0)+1);
      const wonder=winner.wonder||'Não informada'; winsByWonder.set(wonder,(winsByWonder.get(wonder)||0)+1);
    }
  }
  const winsTotal=[...winsByName.values()].reduce((a,b)=>a+b,0);
  if(activeGame==='7 Wonders') {
    $('#share-kicker').textContent='MARAVILHAS CAMPEÃS'; $('#share-title').textContent='Vitórias por maravilha';
    $('#breakdown-kicker').textContent='DNA DA CIVILIZAÇÃO'; $('#breakdown-title').textContent='Pontos por categoria';
    const wonderEntries=[...winsByWonder].sort((a,b)=>b[1]-a[1]);
    makeDoughnut('win-share-chart',wonderEntries.map(([name])=>name),wonderEntries.map(([,count])=>count),wonderEntries.map((_,i)=>COLORS[i%COLORS.length]),winsTotal,'vitórias');
    const categoryRows=CATEGORY_META.map(([key,label,color])=>({label,color,value:categoryTotals.get(key)}));
    drawChart('score-share-chart','bar',{labels:categoryRows.map((c)=>c.label),datasets:[{label:'Pontos',data:categoryRows.map((c)=>c.value),backgroundColor:categoryRows.map((c)=>c.color),borderRadius:4,barThickness:14}]},{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{...chartTooltip}},scales:{x:{ticks:{color:'#9aa29e',font:{family:'DM Sans',size:9}},grid:{color:'#eeece6'},border:{display:false}},y:{ticks:{color:'#63716e',font:{family:'DM Sans',size:9}},grid:{display:false},border:{display:false}}}});
  } else {
    $('#share-kicker').textContent='FATIAS DA VITÓRIA'; $('#share-title').textContent='Vitórias por jogador';
    $('#breakdown-kicker').textContent='DISTRIBUIÇÃO DE PARTIDAS'; $('#breakdown-title').textContent='Partidas por modo';
    const winEntries=[...winsByName].sort((a,b)=>b[1]-a[1]);
    makeDoughnut('win-share-chart',winEntries.map(([name])=>name),winEntries.map(([,count])=>count),winEntries.map((_,i)=>COLORS[i%COLORS.length]),winsTotal,'vitórias');
    const modes=[...matchesByMode].sort((a,b)=>b[1]-a[1]);
    makeDoughnut('score-share-chart',modes.map(([name])=>name),modes.map(([,count])=>count),modes.map((_,i)=>COLORS[i%COLORS.length]),matches.length,'partidas');
  }

  const scoring=summaries.slice().sort((a,b)=>b.average-a.average).slice(0,8);
  drawChart('score-chart','bar',{labels:scoring.map((p)=>p.name),datasets:[{label:'Média',data:scoring.map((p)=>Number(p.average.toFixed(1))),backgroundColor:'#83aaa0',borderRadius:4,barThickness:11},{label:'Recorde',data:scoring.map((p)=>p.best),backgroundColor:'#d4a45d',borderRadius:4,barThickness:11}]},{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{...chartLegend},tooltip:{...chartTooltip}},scales:{x:{beginAtZero:true,ticks:{color:'#9aa29e',font:{family:'DM Sans',size:9}},grid:{color:'#eeece6'},border:{display:false}},y:{ticks:{color:'#63716e',font:{family:'DM Sans',size:9}},grid:{display:false},border:{display:false}}}});

  const places=new Map();
  for(const match of matches) {const name=match.venue||match.city||'Local não informado';places.set(name,(places.get(name)||0)+1);}
  const placeRows=[...places].sort((a,b)=>b[1]-a[1]).slice(0,8);
  drawChart('location-chart','bar',{labels:placeRows.map(([name])=>name),datasets:[{label:'Partidas',data:placeRows.map(([,count])=>count),backgroundColor:'#9bb9b0',borderRadius:4,barThickness:12}]},{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{...chartTooltip}},scales:{x:{beginAtZero:true,ticks:{precision:0,color:'#9aa29e',font:{family:'DM Sans',size:9}},grid:{color:'#eeece6'},border:{display:false}},y:{ticks:{color:'#63716e',font:{family:'DM Sans',size:9}},grid:{display:false},border:{display:false}}}});
}

function renderMap(matches) {
  const locations=new Map();
  for(const match of matches) {
    if(!Number.isFinite(match.latitude)||!Number.isFinite(match.longitude)) continue;
    const name=match.venue||match.city||'Local não informado';
    const point=locations.get(name)||{name,count:0,latitude:0,longitude:0};
    point.count++;point.latitude+=match.latitude;point.longitude+=match.longitude;locations.set(name,point);
  }
  const points=[...locations.values()].map((p)=>({...p,latitude:p.latitude/p.count,longitude:p.longitude/p.count}));
  if(!points.length) {
    $('#location-map').innerHTML='<div class="map-empty"><span class="map-empty-icon">⌖</span><strong>As localizações ficam no arquivo original da planilha.</strong><span>Carregue o XLSX privado para desenhar o mapa. A leitura é feita localmente, sem envio do arquivo.</span></div>';
    $('#map-summary').textContent='Planilha necessária para coordenadas';
    return;
  }
  const width=620,height=360;
  const plot=(point)=>({x:10+(point.longitude+40.5)*60,y:25+(-4.5-point.latitude)*60});
  const markers=points.map((point,i)=>{const base=plot(point),p={x:base.x+(i%2?5:-5),y:base.y+((i%3)-1)*10},labelY=Math.max(18,Math.min(height-12,p.y+(i%2?18:-12))),labelX=p.x>420?p.x-12:p.x+12,anchor=p.x>420?'end':'start';return `<g class="map-point"><title>${escapeHtml(point.name)}: ${point.count} partidas</title><circle class="map-halo" cx="${p.x}" cy="${p.y}" r="13"/><circle class="map-dot" cx="${p.x}" cy="${p.y}" r="5"/><text x="${labelX}" y="${labelY}" text-anchor="${anchor}" class="map-place-label">${escapeHtml(point.name)} · ${point.count}</text></g>`;}).join('');
  $('#location-map').innerHTML=`<svg viewBox="0 0 ${width} ${height}" class="map-svg" aria-hidden="true"><image href="./assets/paraiba-base.svg" x="0" y="0" width="${width}" height="${height}"/>${markers}</svg>`;
  $('#map-summary').textContent=`${points.length} locais · ${points.reduce((sum,p)=>sum+p.count,0)} partidas mapeadas`;
}

function renderInsights(matches,person) {
  const scores=matches.flatMap((m)=>m.players.map((p)=>({...p,match:m}))).filter((p)=>person==='all'||p.name===person);
  const best=scores.reduce((winner,p)=>!winner||p.score>winner.score?p:winner,null);
  $('#highlight-title').textContent=activeGame==='Azul'?'Maior pontuação':'Pontuação lendária';
  $('#highlight-content').innerHTML=best?`<div class="avatar">${escapeHtml(best.name.charAt(0).toUpperCase())}</div><div><div class="highlight-name">${escapeHtml(best.name)}</div><div class="highlight-description">${best.match.date?new Date(`${best.match.date}T12:00:00`).toLocaleDateString('pt-BR',{day:'numeric',month:'short',year:'numeric'}):'Data não informada'}${best.wonder?' · '+escapeHtml(best.wonder):''}</div></div><div class="highlight-number">${best.score}</div>`:'<span class="highlight-description">Sem partidas neste filtro.</span>';
  if(activeGame==='7 Wonders') {
    $('#game-insight-kicker').textContent='DNA DA CIVILIZAÇÃO'; $('#game-insight-title').textContent='Pontos por categoria';
    const sums=CATEGORY_META.map(([key,label,color])=>({label,color,value:scores.reduce((s,p)=>s+number(p.categories[key]),0),count:scores.filter((p)=>p.categories[key]!==undefined&&p.categories[key]!==null).length}));
    $('#category-list').innerHTML=sums.map((c)=>`<div class="category-item"><span class="category-swatch" style="background:${c.color}"></span><span>${c.label}</span><span class="category-value">${c.count?(c.value/c.count).toFixed(1).replace('.',','):'—'}</span></div>`).join('');
  } else {
    $('#game-insight-kicker').textContent='TENDÊNCIA DO TABULEIRO'; $('#game-insight-title').textContent='Vitórias por modo';
    const modes={}; for(const m of matches){const mode=m.variant||'Padrão';modes[mode]??={played:0,wins:0};modes[mode].played++; if(m.players.some((p)=>p.won&&(person==='all'||p.name===person)))modes[mode].wins++;}
    const entries=Object.entries(modes).sort((a,b)=>b[1].played-a[1].played);
    $('#category-list').innerHTML=entries.length?entries.map(([label,v],i)=>`<div class="category-item"><span class="category-swatch" style="background:${COLORS[i%COLORS.length]}"></span><span>${escapeHtml(label)}</span><span class="category-value">${v.played} · ${v.played?(v.wins/v.played*100).toFixed(0):0}%</span></div>`).join(''):'<span class="highlight-description">Sem partidas neste filtro.</span>';
  }
}

function renderHistory(matches) {
  const body=$('#history-body'); $('#history-count').textContent=`${matches.length} ${matches.length===1?'partida':'partidas'} no filtro`;
  const wonders=activeGame==='7 Wonders';
  $('#history-head').innerHTML=`<tr><th>Data</th><th>Partida</th><th>Vencedor</th><th>Pontuação</th>${wonders?'<th>Maravilha</th>':''}<th>Participantes</th><th>Local</th></tr>`;
  const recent=matches.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)).slice(0,8);
  body.innerHTML=recent.length?recent.map((m)=>{const rank=m.players.slice().sort((a,b)=>a.rank-b.rank||b.score-a.score);const winner=rank.find((p)=>p.won)||rank[0];return `<tr><td>${m.date?new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'}):'—'}</td><td>#${escapeHtml(m.id.slice(-3))}</td><td class="winner-cell">${escapeHtml(winner?.name||'—')}</td><td><span class="score-pill">${winner?.score??'—'} pts</span></td>${wonders?`<td>${escapeHtml(winner?.wonder||'—')}</td>`:''}<td class="rank-list">${rank.map((p)=>escapeHtml(p.name)).join(' · ')}</td><td>${escapeHtml(m.venue||m.city||'—')}</td></tr>`;}).join(''):`<tr><td colspan="${wonders?7:6}" class="empty-row">Nenhuma partida para os filtros escolhidos.</td></tr>`;
}

function showToast(message) { const node=$('#toast');node.textContent=message;node.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('show'),2700); }
function toggleFormGame() {
  const wonders=$('#form-game').value==='7 Wonders'; $('#variant-label').classList.toggle('hidden',wonders); $('#side-label').classList.toggle('hidden',!wonders);
  $('#player-entries').innerHTML=''; addPlayerRow(); addPlayerRow();
}
function addPlayerRow() {
  const i=$('#player-entries').children.length; const row=document.createElement('div');row.className='player-row';
  const options=uniquePlayers(allMatches).map((p)=>`<option value="${escapeHtml(p)}">`).join('');
  row.innerHTML=`<input class="player-name" list="known-players-${i}" placeholder="Nome do jogador" required><datalist id="known-players-${i}">${options}</datalist><input class="player-score" type="number" placeholder="Pontos" required><select class="player-wonder ${$('#form-game').value==='7 Wonders'?'':'hidden'}"><option value="">Maravilha</option>${['Rhodos','Alexandria','Ephésios','Gizé','Halicarnassos','Babilônia','Olímpia'].map((w)=>`<option>${w}</option>`).join('')}</select><button type="button" class="remove-player" aria-label="Remover jogador">×</button>${$('#form-game').value==='7 Wonders'?`<details class="category-details"><summary>Detalhar categorias (opcional)</summary><div class="category-inputs">${CATEGORY_META.map(([key,label])=>`<label>${label}<input type="number" min="0" step="1" data-category="${key}" placeholder="0"></label>`).join('')}</div></details>`:''}`;
  row.querySelector('.remove-player').addEventListener('click',()=>{if($('#player-entries').children.length>2)row.remove();});
  $('#player-entries').appendChild(row);
}

document.querySelectorAll('.nav-game').forEach((button)=>button.addEventListener('click',()=>{activeGame=button.dataset.game;document.querySelectorAll('.nav-game').forEach((b)=>b.classList.toggle('active',b===button));buildPlayerFilter();render();}));
$('#player-filter').addEventListener('change',render); $('#period-filter').addEventListener('change',render);
$('#open-form').addEventListener('click',()=>{$('#form-game').value=activeGame;$('#form-date').value=new Date().toISOString().slice(0,10);$('#match-form').reset();$('#form-game').value=activeGame;$('#form-date').value=new Date().toISOString().slice(0,10);toggleFormGame();$('#match-dialog').showModal();});
$('#close-form').addEventListener('click',()=>$('#match-dialog').close()); $('#cancel-form').addEventListener('click',()=>$('#match-dialog').close());
$('#form-game').addEventListener('change',toggleFormGame); $('#add-player').addEventListener('click',addPlayerRow);
$('#admin-button').addEventListener('click',async()=>{
  if(signedInUser){await supabaseClient.auth.signOut();showToast('Sessão encerrada.');return;}
  if(!supabaseClient||!databaseOnline){showToast('A conexão com a base ainda não está disponível.');return;}
  $('#admin-message').textContent='';$('#admin-dialog').showModal();
});
$('#close-admin').addEventListener('click',()=>$('#admin-dialog').close()); $('#cancel-admin').addEventListener('click',()=>$('#admin-dialog').close());
$('#admin-form').addEventListener('submit',async(event)=>{
  event.preventDefault();const email=$('#admin-email').value.trim().toLowerCase();
  if(!supabaseClient){$('#admin-message').textContent='A configuração do Supabase está incompleta.';return;}
  const {error}=await supabaseClient.auth.signInWithOtp({email,options:{emailRedirectTo:location.href}});
  $('#admin-message').textContent=error?`Não consegui enviar o link: ${error.message}`:'Link enviado. Abra o e-mail neste dispositivo para entrar na área do administrador.';
});
$('#match-form').addEventListener('submit',async(event)=>{event.preventDefault();const rows=[...$('#player-entries').querySelectorAll('.player-row')];if(rows.length<2){$('#form-message').textContent='Inclua ao menos dois jogadores.';return;}
  const players=rows.map((row)=>{const categories={};row.querySelectorAll('[data-category]').forEach((input)=>{if(input.value!=='')categories[input.dataset.category]=number(input.value);});return{name:row.querySelector('.player-name').value.trim(),score:number(row.querySelector('.player-score').value),wonder:row.querySelector('.player-wonder').value,rank:0,won:false,categories};});
  if(players.some((p)=>!p.name)){ $('#form-message').textContent='Preencha o nome de todos os jogadores.';return; }
  const sorted=players.slice().sort((a,b)=>b.score-a.score);let previous=null,rank=0;sorted.forEach((p,i)=>{if(p.score!==previous)rank=i+1;p.rank=rank;p.won=p.score===sorted[0].score;previous=p.score;});
  const game=$('#form-game').value,latitude=finiteCoordinate($('#form-latitude').value),longitude=finiteCoordinate($('#form-longitude').value);
  if((latitude===null)!==(longitude===null)){$('#form-message').textContent='Preencha latitude e longitude juntas para localizar a partida no mapa.';return;}
  const match={id:`${Date.now()}`,game,date:$('#form-date').value,variant:game==='Azul'?$('#form-variant').value:$('#form-side').value,venue:$('#form-venue').value.trim(),city:$('#form-city').value.trim(),latitude,longitude,players};
  if(supabaseClient){
    if(!adminUser||!databaseOnline){$('#form-message').textContent='Entre na área do administrador para salvar partidas.';return;}
    const {error}=await supabaseClient.from('matches').insert({...match,match_date:match.date});
    if(error){$('#form-message').textContent=`Não consegui salvar: ${error.message}`;return;}
    seedMatches.push(match);allMatches=normalizeMatches([...seedMatches,...localMatches]);buildPlayerFilter();render();
    $('#match-dialog').close();showToast('Partida salva para todos os jogadores.');
  } else {
    localMatches.push(match);persist();$('#match-dialog').close();showToast('Partida adicionada neste navegador. Exporte o histórico para compartilhar.');
  }
});
$('#export-button').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(allMatches,null,2)],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='mesa-de-jogos-partidas.json';link.click();URL.revokeObjectURL(link.href);showToast('Arquivo de dados exportado.');});
$('#reset-button').addEventListener('click',async()=>{if(!confirm('Apagar as partidas adicionais salvas neste navegador? O histórico integrado continuará disponível.'))return;localStorage.removeItem(STORE_KEY);localStorage.removeItem(LEGACY_STORE_KEY);location.reload();});
start();
