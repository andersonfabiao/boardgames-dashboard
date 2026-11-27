const STORE_KEY = 'boardgames-dashboard.matches.v1';
const COLORS = ['#25869a','#d19650','#578c79','#a77891','#8397ac','#c26c52','#a5a953'];
const CATEGORY_META = [
  ['military','Militar','#bb6050'],['coins','Moedas','#d0a347'],['base','Base','#9a754a'],
  ['civilian','Civil','#5383a0'],['trade','Comércio','#d5b84d'],['guilds','Guildas','#83729f'],['science','Ciência','#5f9b73']
];
let allMatches = [];
let activeGame = 'Azul';
let trendChart, rankingChart, toastTimer;
const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const gameMatches = () => allMatches.filter((match) => match.game === activeGame);
const uniquePlayers = (matches) => [...new Set(matches.flatMap((m) => m.players.map((p) => p.name).filter(Boolean)))].sort((a,b)=>a.localeCompare(b,'pt-BR'));

async function start() {
  try {
    const stored = localStorage.getItem(STORE_KEY);
    if (stored) allMatches = JSON.parse(stored);
    else allMatches = [];
    allMatches = normalizeMatches(allMatches);
    buildPlayerFilter();
    render();
  } catch (error) {
    $('#hero-meta-text').textContent = 'Não foi possível carregar os dados';
    showToast(error.message || 'Erro ao abrir o histórico.');
  }
}

function normalizeMatches(list) {
  if (!Array.isArray(list)) throw new Error('O arquivo de dados precisa conter uma lista de partidas.');
  return list.filter((m) => m && ['Azul','7 Wonders'].includes(m.game) && Array.isArray(m.players)).map((m, i) => ({
    id: String(m.id || `${m.game}-${m.date || 'sem-data'}-${i}`), game: m.game,
    date: m.date || '', variant: m.variant || (m.game === 'Azul' ? 'Padrão' : 'A'),
    venue: m.venue || '', city: m.city || '',
    players: m.players.map((p) => ({name:String(p.name || '').trim(), score:number(p.score), rank:number(p.rank), won:Boolean(p.won), wonder:p.wonder || '', relativeScore:number(p.relativeScore), categories:p.categories || {}})).filter((p)=>p.name)
  }));
}

function persist() { localStorage.setItem(STORE_KEY, JSON.stringify(allMatches)); buildPlayerFilter(); render(); }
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
  $('#hero-meta-text').textContent=base.length?`${base.length} ${base.length===1?'partida registrada':'partidas registradas'}`:'Carregue seu JSON privado para ver o histórico';
  $('#hero-players').textContent=base.length?`${players.length} ${players.length===1?'jogador':'jogadores'}`:'os dados ficam neste navegador';
  $('#hero-seal').textContent=isAzul?'AZ':'7W';
  $('#hero-caption').textContent=isAzul?'AZULEJOS · EDIÇÃO DA CASA':'CIVILIZAÇÕES · EDIÇÃO DA CASA';
  $('#hero-eyebrow').innerHTML='CRÔNICAS DA MESA <span>•</span> DESDE '+escapeHtml(base.map((m)=>m.date.slice(0,4)).filter(Boolean).sort()[0]||'2020');
  renderStats(matches,person); renderCharts(matches,person); renderInsights(matches,person); renderHistory(matches);
}

function renderStats(matches,person) {
  const rounds=matches.length, rows=matches.flatMap((m)=>m.players), visibleRows=person==='all'?rows:rows.filter((p)=>p.name===person);
  const winners=matches.flatMap((m)=>m.players.filter((p)=>p.won));
  const wins=person==='all'?winners.length:winners.filter((p)=>p.name===person).length;
  const mean=visibleRows.length?visibleRows.reduce((s,p)=>s+p.score,0)/visibleRows.length:0;
  const best=visibleRows.length?Math.max(...visibleRows.map((p)=>p.score)):0;
  const cards=[
    ['PARTIDAS',rounds,`${matches.reduce((s,m)=>s+m.players.length,0)} participações`],
    ['VITÓRIAS',wins,person==='all'?'de todos os jogadores':`de ${escapeHtml(person)}`],
    ['PONTUAÇÃO MÉDIA',mean.toFixed(1).replace('.',','),person==='all'?'por jogador / partida':'nas partidas filtradas'],
    ['RECORDE',best,person==='all'?'maior pontuação':'recorde pessoal']
  ];
  $('#stats-grid').innerHTML=cards.map(([label,value,detail])=>`<article class="stat-card"><span class="stat-accent"></span><div class="stat-label">${label}</div><div class="stat-value">${value}</div><div class="stat-detail">${detail}</div></article>`).join('');
}

function renderCharts(matches,person) {
  const ordered=matches.slice(-20), trendSets=[];
  const people=person==='all'?uniquePlayers(matches).slice(0,5):[person];
  for(const [i,name] of people.entries()) {
    const points=ordered.map((m)=>{const p=m.players.find((x)=>x.name===name); return p?{x:m.date,y:p.score}:null;}).filter(Boolean);
    if(points.length) trendSets.push({label:name,data:points,borderColor:COLORS[i%COLORS.length],backgroundColor:COLORS[i%COLORS.length]+'19',pointRadius:2.5,pointHoverRadius:5,borderWidth:2,tension:.34,spanGaps:false});
  }
  const baseOpts={responsive:true,maintainAspectRatio:false,plugins:{legend:{display:trendSets.length>1,position:'bottom',labels:{usePointStyle:true,boxWidth:6,boxHeight:6,padding:15,color:'#73807d',font:{family:'DM Sans',size:9}}},tooltip:{backgroundColor:'#1d3335',padding:10,titleFont:{family:'DM Sans'},bodyFont:{family:'DM Sans',size:10}}},scales:{x:{type:'category',ticks:{color:'#9aa29e',font:{family:'DM Sans',size:9},maxTicksLimit:6},grid:{display:false},border:{display:false}},y:{ticks:{color:'#9aa29e',font:{family:'DM Sans',size:9},maxTicksLimit:5},grid:{color:'#eeece6'},border:{display:false}}}};
  if(trendChart)trendChart.destroy();
  trendChart=new Chart($('#trend-chart'),{type:'line',data:{datasets:trendSets},options:baseOpts});
  const wins={};
  for(const m of matches)for(const p of m.players)wins[p.name]=(wins[p.name]||0)+(p.won?1:0);
  const ranked=Object.entries(wins).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR')).slice(0,7);
  if(rankingChart)rankingChart.destroy();
  rankingChart=new Chart($('#ranking-chart'),{type:'bar',data:{labels:ranked.map(([n])=>n),datasets:[{data:ranked.map(([,n])=>n),backgroundColor:ranked.map((_,i)=>i===0?'#c99550':'#9cbab1'),borderRadius:4,barThickness:14}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{backgroundColor:'#1d3335',padding:9,displayColors:false}},scales:{x:{beginAtZero:true,ticks:{precision:0,color:'#9aa29e',font:{family:'DM Sans',size:9}},grid:{color:'#eeece6'},border:{display:false}},y:{ticks:{color:'#63716e',font:{family:'DM Sans',size:10}},grid:{display:false},border:{display:false}}}}});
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
$('#match-form').addEventListener('submit',(event)=>{event.preventDefault();const rows=[...$('#player-entries').querySelectorAll('.player-row')];if(rows.length<2){$('#form-message').textContent='Inclua ao menos dois jogadores.';return;}
  const players=rows.map((row)=>{const categories={};row.querySelectorAll('[data-category]').forEach((input)=>{if(input.value!=='')categories[input.dataset.category]=number(input.value);});return{name:row.querySelector('.player-name').value.trim(),score:number(row.querySelector('.player-score').value),wonder:row.querySelector('.player-wonder').value,rank:0,won:false,categories};});
  if(players.some((p)=>!p.name)){ $('#form-message').textContent='Preencha o nome de todos os jogadores.';return; }
  const sorted=players.slice().sort((a,b)=>b.score-a.score);let previous=null,rank=0;sorted.forEach((p,i)=>{if(p.score!==previous)rank=i+1;p.rank=rank;p.won=p.score===sorted[0].score;previous=p.score;});
  const game=$('#form-game').value;const match={id:`${Date.now()}`,game,date:$('#form-date').value,variant:game==='Azul'?$('#form-variant').value:$('#form-side').value,venue:$('#form-venue').value.trim(),city:'',players};allMatches.push(match);persist();$('#match-dialog').close();showToast('Partida registrada neste navegador.');
});
$('#export-button').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(allMatches,null,2)],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='mesa-de-jogos-partidas.json';link.click();URL.revokeObjectURL(link.href);showToast('Arquivo de dados exportado.');});
$('#import-file').addEventListener('change',async(event)=>{const file=event.target.files[0];if(!file)return;try{const parsed=JSON.parse(await file.text());const normalized=normalizeMatches(parsed);if(!normalized.length)throw new Error('Nenhuma partida válida foi encontrada.');if(allMatches.length&&!confirm('Substituir os dados salvos neste navegador pelo arquivo importado?'))return;allMatches=normalized;persist();showToast(`${normalized.length} partidas carregadas neste navegador.`);}catch(error){showToast(error.message||'Não foi possível importar o arquivo.');}finally{event.target.value='';}});
$('#reset-button').addEventListener('click',async()=>{if(!confirm('Apagar o histórico importado e as partidas salvas neste navegador?'))return;localStorage.removeItem(STORE_KEY);location.reload();});
start();
