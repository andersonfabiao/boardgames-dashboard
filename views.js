/* ==========================================================================
   MESA DE JOGOS — Cooperative Map, Responsive Table/Cards & Bottom-Sheet Modals
   ========================================================================== */

(() => {
  const BG = window.BG;
  if (!BG) return;
  const { $, $$, escapeHtml, number, finiteCoordinate, ICONS, CATEGORY_META, state, supabaseClient } = BG;

  // ========================================================================
  // COOPERATIVE GESTURE INTERACTIVE MAP (LEAFLET)
  // ========================================================================

  let leafletMap = null;
  let mapMarkersLayer = null;
  let mapBaseLayers = null;
  let activeMapLayerKey = 'gmaps';
  let mapLocationIndex = new Map();
  let lastMapPoints = [];
  let mapUnlocked = false;

  function setMapInteraction(unlocked) {
    mapUnlocked = unlocked;
    const shield = $('#map-gesture-shield');
    const lockBtn = $('#map-lock-btn');
    shield?.classList.toggle('is-unlocked', unlocked);
    lockBtn?.classList.toggle('hidden', !unlocked);
    if (!leafletMap) return;
    if (unlocked) {
      leafletMap.dragging.enable();
      leafletMap.scrollWheelZoom.enable();
      leafletMap.touchZoom.enable();
      leafletMap.doubleClickZoom.enable();
    } else {
      leafletMap.dragging.disable();
      leafletMap.scrollWheelZoom.disable();
      leafletMap.touchZoom.disable();
      leafletMap.doubleClickZoom.disable();
    }
  }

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
      scrollWheelZoom: false,
      dragging: false,
      touchZoom: false,
      doubleClickZoom: false
    });

    const gmaps = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=pt-BR', {
      subdomains: ['0', '1', '2', '3'],
      attribution: '&copy; Google Maps',
      maxZoom: 20
    });
    const gsat = L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&hl=pt-BR', {
      subdomains: ['0', '1', '2', '3'],
      attribution: '&copy; Google Maps',
      maxZoom: 20
    });
    const gterrain = L.tileLayer('https://mt{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}&hl=pt-BR', {
      subdomains: ['0', '1', '2', '3'],
      attribution: '&copy; Google Maps',
      maxZoom: 20
    });

    mapBaseLayers = { gmaps, gsat, gterrain };
    mapBaseLayers[activeMapLayerKey].addTo(leafletMap);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(leafletMap);
    mapMarkersLayer = L.layerGroup().addTo(leafletMap);
    setMapInteraction(mapUnlocked);

    if ('ResizeObserver' in window) {
      new ResizeObserver(() => {
        if (leafletMap) leafletMap.invalidateSize();
      }).observe(container);
    }
    return leafletMap;
  }

  BG.views.setMapLayer = (layerKey) => {
    if (!mapBaseLayers || !mapBaseLayers[layerKey] || !leafletMap) return;
    Object.values(mapBaseLayers).forEach((l) => { if (leafletMap.hasLayer(l)) leafletMap.removeLayer(l); });
    activeMapLayerKey = layerKey;
    mapBaseLayers[layerKey].addTo(leafletMap);
    $$('[data-map-layer]').forEach((b) => b.classList.toggle('active', b.dataset.mapLayer === layerKey));
  };

  BG.views.fitMapToAll = () => {
    if (!leafletMap || !lastMapPoints.length) return;
    leafletMap.closePopup();
    if (lastMapPoints.length === 1) {
      leafletMap.flyTo([lastMapPoints[0].latitude, lastMapPoints[0].longitude], 15, { duration: 0.65 });
    } else {
      const bounds = L.latLngBounds(lastMapPoints.map((p) => [p.latitude, p.longitude]));
      leafletMap.flyToBounds(bounds, { padding: [44, 44], maxZoom: 14, duration: 0.65 });
    }
    $$('.map-quick-chip').forEach((c) => c.classList.toggle('active', c.dataset.venue === '__all__'));
  };

  BG.views.focusMapLocation = (name, switchToLocationsTab = false) => {
    if (switchToLocationsTab && state.activeTab !== 'locations') {
      BG.switchTab('locations');
    }
    window.setTimeout(() => {
      const entry = mapLocationIndex.get(name);
      if (!entry || !leafletMap) return;
      if (switchToLocationsTab) $('#mapa-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setMapInteraction(true);
      leafletMap.invalidateSize();
      leafletMap.flyTo([entry.point.latitude, entry.point.longitude], 16, { duration: 0.75 });
      window.setTimeout(() => entry.marker.openPopup(), 340);
      $$('.map-quick-chip').forEach((c) => c.classList.toggle('active', c.dataset.venue === name));
    }, switchToLocationsTab ? 120 : 10);
  };

  BG.views.renderMap = (matches) => {
    const locations = new Map();
    for (const m of matches) {
      if (!Number.isFinite(m.latitude) || !Number.isFinite(m.longitude)) continue;
      const name = m.venue || m.city || 'Local não informado';
      const pt = locations.get(name) || { name, city: m.city || '', count: 0, latitude: 0, longitude: 0, wins: new Map(), best: null };
      pt.count++;
      pt.latitude += m.latitude;
      pt.longitude += m.longitude;
      if (!pt.city && m.city) pt.city = m.city;
      for (const p of m.players) {
        if (p.won) pt.wins.set(p.name, (pt.wins.get(p.name) || 0) + 1);
        if (!pt.best || p.score > pt.best.score) pt.best = { name: p.name, score: p.score };
      }
      locations.set(name, pt);
    }

    const points = [...locations.values()].map((p) => ({
      ...p,
      latitude: p.latitude / p.count,
      longitude: p.longitude / p.count,
      topWinner: [...p.wins.entries()].sort((a, b) => b[1] - a[1])[0] || null
    })).sort((a, b) => b.count - a.count);

    lastMapPoints = points;
    mapLocationIndex = new Map();

    const quickBar = $('#map-quick-bar');
    const summaryEl = $('#map-summary');
    const totalMapped = points.reduce((s, p) => s + p.count, 0);

    if (!points.length) {
      if (leafletMap) { leafletMap.remove(); leafletMap = null; mapMarkersLayer = null; mapBaseLayers = null; }
      if (quickBar) quickBar.innerHTML = '';
      $('#location-map').innerHTML = '<div class="chart-empty"><strong>Sem coordenadas nesta seleção.</strong><span>Partidas com latitude e longitude aparecem marcadas no mapa.</span></div>';
      if (summaryEl) summaryEl.textContent = '0 partidas mapeadas';
      return;
    }

    if (quickBar) {
      quickBar.innerHTML =
        `<button type="button" class="map-quick-chip active" data-venue="__all__">Todos <span>${totalMapped}</span></button>` +
        points.map((p) => `<button type="button" class="map-quick-chip" data-venue="${escapeHtml(p.name)}">${escapeHtml(p.name)} <span>${p.count}</span></button>`).join('');
      quickBar.querySelectorAll('.map-quick-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          if (chip.dataset.venue === '__all__') BG.views.fitMapToAll();
          else BG.views.focusMapLocation(chip.dataset.venue, false);
        });
      });
    }

    if (summaryEl) summaryEl.textContent = `${points.length} ${points.length === 1 ? 'local' : 'locais'} · ${totalMapped} partidas`;

    const map = ensureLeafletMap();
    if (!map) {
      $('#location-map').innerHTML = '<div class="chart-empty"><strong>Mapa indisponível offline.</strong></div>';
      return;
    }

    mapMarkersLayer.clearLayers();
    const maxCount = Math.max(...points.map((p) => p.count), 1);
    points.forEach((pt) => {
      const size = Math.round(28 + (pt.count / maxCount) * 10);
      const icon = L.divIcon({
        className: 'game-map-marker-wrap',
        html: `<div class="game-map-pin" style="--pin-size:${size}px"><span>${pt.count}</span></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size],
        popupAnchor: [0, -(size + 2)]
      });
      const gmaps = `https://www.google.com/maps?q=${pt.latitude},${pt.longitude}`;
      const popupHtml = `
        <div class="map-popup-card">
          <div class="map-popup-title">${escapeHtml(pt.name)}</div>
          ${pt.city ? `<div class="map-popup-city">${escapeHtml(pt.city)}</div>` : ''}
          <div class="map-popup-stats">
            <div><strong>${pt.count}</strong> ${pt.count === 1 ? 'partida' : 'partidas'}</div>
            ${pt.topWinner ? `<div>Maior vencedor: <strong>${escapeHtml(pt.topWinner[0])}</strong> (${pt.topWinner[1]})</div>` : ''}
            ${pt.best ? `<div>Recorde: <strong>${pt.best.score} pts</strong> (${escapeHtml(pt.best.name)})</div>` : ''}
          </div>
          <a class="map-popup-link" href="${gmaps}" target="_blank" rel="noopener noreferrer">Abrir no Google Maps</a>
        </div>
      `;
      const marker = L.marker([pt.latitude, pt.longitude], { icon, title: `${pt.name} (${pt.count})` })
        .bindPopup(popupHtml, { maxWidth: 260, className: 'game-leaflet-popup' })
        .addTo(mapMarkersLayer);
      mapLocationIndex.set(pt.name, { point: pt, marker });
    });

    if (points.length === 1) map.setView([points[0].latitude, points[0].longitude], 15);
    else map.fitBounds(L.latLngBounds(points.map((p) => [p.latitude, p.longitude])), { paddingTopLeft: [44, 44], paddingBottomRight: [44, 76], maxZoom: 13 });
    window.setTimeout(() => map.invalidateSize(), 120);
  };

  // ========================================================================
  // RESPONSIVE MATCH HISTORY (MOBILE CARDS < 768px + DESKTOP ZEBRA TABLE)
  // ========================================================================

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

  BG.views.renderHistory = (matches) => {
    const body = $('#history-body');
    const mobileCards = $('#mobile-match-cards');
    const tableWrap = $('#history-table-wrap');
    const paginationEl = $('#history-pagination');
    const wonders = state.activeGame === '7 Wonders';

    const query = state.historySearch.trim().toLowerCase();
    let list = matches.slice();
    if (query) {
      list = list.filter((m) => {
        const dStr = m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR') : '';
        const hay = [m.date, dStr, m.id, m.venue, m.city, m.variant, ...m.players.map((p) => `${p.name} ${p.wonder || ''} ${p.score}`)].join(' ').toLowerCase();
        return hay.includes(query);
      });
    }

    const topScore = (m) => m.players.length ? Math.max(...m.players.map((p) => p.score)) : 0;
    list.sort((a, b) => {
      if (state.historySort === 'date-asc') return a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
      if (state.historySort === 'score-desc') return topScore(b) - topScore(a) || b.date.localeCompare(a.date);
      return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
    });

    const total = list.length;
    $('#history-count').textContent = query
      ? `${total} de ${matches.length} partidas`
      : `${total} ${total === 1 ? 'partida' : 'partidas'}`;

    $('#history-head').innerHTML = `<tr>
      <th>Data</th>
      <th>Partida</th>
      <th>Vencedor</th>
      <th>Pontuação</th>
      ${wonders ? '<th>Maravilha</th>' : '<th>Modo</th>'}
      <th>Placar dos participantes</th>
      <th>Local</th>
    </tr>`;

    const showAll = state.historyPageSize === 'all';
    const pageSize = showAll ? Math.max(total, 1) : Number(state.historyPageSize) || 20;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (state.historyPage > totalPages) state.historyPage = totalPages;
    if (state.historyPage < 1) state.historyPage = 1;

    const startIdx = showAll ? 0 : (state.historyPage - 1) * pageSize;
    const pageItems = showAll ? list : list.slice(startIdx, startIdx + pageSize);
    tableWrap?.classList.toggle('is-scrollable', showAll && total > 10);

    // Desktop table rows
    body.innerHTML = pageItems.length
      ? pageItems.map((m) => {
          const rank = m.players.slice().sort((a, b) => a.rank - b.rank || b.score - a.score);
          const winners = rank.filter((p) => p.won);
          const primary = winners[0] || rank[0];
          const winnerNames = winners.length > 1 ? winners.map((w) => w.name).join(' & ') : (primary?.name || '—');
          const dateFmt = m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
          const fifthCell = wonders
            ? `<td>${primary?.wonder ? `<span class="wonder-pill">${ICONS.landmark}${escapeHtml(primary.wonder)}</span>` : '—'}</td>`
            : `<td><span class="mode-pill">${escapeHtml(m.variant || 'Padrão')}</span></td>`;
          const venueLabel = m.venue || m.city || '—';
          const hasCoords = Number.isFinite(m.latitude) && Number.isFinite(m.longitude);
          const venueHtml = hasCoords
            ? `<button type="button" class="venue-map-link" data-focus-venue="${escapeHtml(venueLabel)}">${ICONS.pin}<span>${escapeHtml(venueLabel)}</span></button>`
            : escapeHtml(venueLabel);

          return `
            <tr>
              <td class="nowrap">${dateFmt}</td>
              <td class="muted-cell">#${escapeHtml(m.id.slice(-3))}</td>
              <td class="winner-cell">${ICONS.crown} ${escapeHtml(winnerNames)}</td>
              <td><span class="score-pill">${primary?.score ?? '—'} pts</span></td>
              ${fifthCell}
              <td class="rank-list">${rank.map((p) => `<span class="${p.won ? 'rank-winner' : ''}">${escapeHtml(p.name)} (${p.score})</span>`).join(' · ')}</td>
              <td>${venueHtml}</td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="7" class="empty-row">Nenhuma partida encontrada para os filtros escolhidos.</td></tr>';

    // Mobile stacked expandable cards (< 768px)
    if (mobileCards) {
      mobileCards.innerHTML = pageItems.length
        ? pageItems.map((m) => {
            const rank = m.players.slice().sort((a, b) => a.rank - b.rank || b.score - a.score);
            const winners = rank.filter((p) => p.won);
            const primary = winners[0] || rank[0];
            const winnerNames = winners.length > 1 ? winners.map((w) => w.name).join(' & ') : (primary?.name || '—');
            const dateFmt = m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
            const venueLabel = m.venue || m.city || 'Local não informado';
            const hasCoords = Number.isFinite(m.latitude) && Number.isFinite(m.longitude);

            return `
              <article class="match-card">
                <div class="match-card-top">
                  <span>${dateFmt} · #${escapeHtml(m.id.slice(-3))}</span>
                  <span class="${wonders ? 'wonder-pill' : 'mode-pill'}">${escapeHtml(wonders ? (primary?.wonder || `Lado ${m.variant}`) : (m.variant || 'Padrão'))}</span>
                </div>
                <div class="match-card-main">
                  <span class="match-card-winner">${ICONS.crown}<span>${escapeHtml(winnerNames)}</span></span>
                  <span class="score-pill">${primary?.score ?? '—'} pts</span>
                </div>
                <div class="match-card-meta">
                  ${hasCoords
                    ? `<button type="button" class="venue-map-link" data-focus-venue="${escapeHtml(venueLabel)}">${ICONS.pin}<span>${escapeHtml(venueLabel)}</span></button>`
                    : `<span>${escapeHtml(venueLabel)}</span>`
                  }
                  <span>· ${rank.length} jogadores</span>
                </div>
                <details class="match-card-details">
                  <summary>${ICONS.chevron}<span>Ver detalhes</span></summary>
                  <div class="match-card-scores">
                    ${rank.map((p, idx) => `
                      <div class="match-card-score-row">
                        <span class="${p.won ? 'rank-winner' : ''}">${idx + 1}º ${escapeHtml(p.name)}${p.wonder ? ` (${escapeHtml(p.wonder)})` : ''}</span>
                        <strong>${p.score} pts</strong>
                      </div>
                    `).join('')}
                  </div>
                </details>
              </article>
            `;
          }).join('')
        : '<div class="chart-empty">Nenhuma partida encontrada para os filtros escolhidos.</div>';
    }

    // Bind venue-to-map jumps on both table & mobile cards
    $$('[data-focus-venue]').forEach((btn) => {
      btn.addEventListener('click', () => BG.views.focusMapLocation(btn.dataset.focusVenue, true));
    });

    // Pagination bar
    if (!paginationEl) return;
    if (!total) { paginationEl.innerHTML = ''; return; }
    if (showAll) {
      paginationEl.innerHTML = `
        <span class="pagination-info">Exibindo todas as <strong>${total}</strong> partidas</span>
        <button type="button" class="quiet-button" id="switch-to-paged">Voltar para páginas</button>
      `;
      $('#switch-to-paged')?.addEventListener('click', () => {
        state.historyPageSize = '20';
        state.historyPage = 1;
        $('#history-page-size').value = '20';
        BG.views.renderHistory(state.currentMatches);
      });
      return;
    }

    const from = startIdx + 1;
    const to = Math.min(startIdx + pageSize, total);
    const pages = buildPageNumbers(state.historyPage, totalPages);
    paginationEl.innerHTML = `
      <span class="pagination-info">Mostrando <strong>${from}–${to}</strong> de <strong>${total}</strong></span>
      <div class="pagination-controls">
        <button type="button" class="page-btn" data-page="${state.historyPage - 1}" ${state.historyPage === 1 ? 'disabled' : ''} aria-label="Página anterior">‹</button>
        ${pages.map((p) => p === '…'
          ? '<span class="page-ellipsis">…</span>'
          : `<button type="button" class="page-btn ${p === state.historyPage ? 'active' : ''}" data-page="${p}">${p}</button>`
        ).join('')}
        <button type="button" class="page-btn" data-page="${state.historyPage + 1}" ${state.historyPage === totalPages ? 'disabled' : ''} aria-label="Próxima página">›</button>
      </div>
    `;
    paginationEl.querySelectorAll('.page-btn[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = Number(btn.dataset.page);
        if (Number.isFinite(next) && next !== state.historyPage) {
          state.historyPage = next;
          BG.views.renderHistory(state.currentMatches);
        }
      });
    });
  };

  // ========================================================================
  // MODALS (NOVA PARTIDA, ADMIN), EXPORTAR & APAGAR DADOS
  // ========================================================================

  function toggleFormGame() {
    const wonders = $('#form-game').value === '7 Wonders';
    $('#variant-label').classList.toggle('hidden', wonders);
    $('#side-label').classList.toggle('hidden', !wonders);
    $('#wonders-iconography')?.classList.toggle('hidden', !wonders);
    $('#player-entries').innerHTML = '';
    addPlayerRow();
    addPlayerRow();
  }

  function addPlayerRow() {
    const i = $('#player-entries').children.length;
    const wonders = $('#form-game').value === '7 Wonders';
    const row = document.createElement('div');
    row.className = 'player-row';
    const options = BG.uniquePlayers(state.allMatches).map((p) => `<option value="${escapeHtml(p)}">`).join('');
    row.innerHTML = `
      <input class="player-name" list="known-players-${i}" placeholder="Nome do jogador" required>
      <datalist id="known-players-${i}">${options}</datalist>
      <input class="player-score" type="number" inputmode="numeric" placeholder="Pontos" required>
      <select class="player-wonder ${wonders ? '' : 'hidden'}">
        <option value="">Maravilha</option>
        ${['Rhodos', 'Alexandria', 'Ephésios', 'Gizé', 'Halicarnassos', 'Babilônia', 'Olímpia'].map((w) => `<option>${w}</option>`).join('')}
      </select>
      <button type="button" class="remove-player" aria-label="Remover jogador">${ICONS.trash}</button>
      ${wonders ? `<details class="category-details"><summary>Detalhar categorias (total calculado automaticamente)</summary><div class="category-inputs">${CATEGORY_META.map(([k, l]) => `<label>${l}<input type="number" inputmode="numeric" min="0" step="1" data-category="${k}" placeholder="0"></label>`).join('')}</div></details>` : ''}
    `;
    const scoreInput = row.querySelector('.player-score');
    const categoryInputs = [...row.querySelectorAll('[data-category]')];
    const syncScoreFromCategories = () => {
      if (!categoryInputs.length) return;
      const hasAny = categoryInputs.some((input) => input.value !== '');
      if (!hasAny) {
        scoreInput.readOnly = false;
        scoreInput.dataset.autosum = '';
        return;
      }
      const total = categoryInputs.reduce((sum, input) => sum + (input.value === '' ? 0 : number(input.value)), 0);
      scoreInput.value = String(total);
      scoreInput.readOnly = true;
      scoreInput.dataset.autosum = '1';
    };
    categoryInputs.forEach((input) => input.addEventListener('input', syncScoreFromCategories));
    scoreInput.addEventListener('input', () => { if (!scoreInput.readOnly) scoreInput.dataset.autosum = ''; });
    row.querySelector('.remove-player').addEventListener('click', () => {
      if ($('#player-entries').children.length > 2) row.remove();
    });
    $('#player-entries').appendChild(row);
  }

  function fillDatalist(id, values) {
    const list = $(`#${id}`);
    if (list) list.innerHTML = values.map((v) => `<option value="${escapeHtml(v)}">`).join('');
  }

  function refreshFormSuggestions() {
    fillDatalist('venue-suggestions', BG.uniqueSortedValues(state.allMatches, 'venue'));
    fillDatalist('city-suggestions', BG.uniqueSortedValues(state.allMatches, 'city'));
  }

  function knownLocationForVenue(venue) {
    const needle = String(venue || '').trim().toLocaleLowerCase('pt-BR');
    if (!needle) return null;
    for (let i = state.allMatches.length - 1; i >= 0; i--) {
      const m = state.allMatches[i];
      if (String(m.venue || '').trim().toLocaleLowerCase('pt-BR') !== needle) continue;
      if (Number.isFinite(m.latitude) && Number.isFinite(m.longitude)) {
        return { latitude: m.latitude, longitude: m.longitude, city: m.city || '' };
      }
    }
    return null;
  }

  function openNewMatchPage() {
    $('#match-form').reset();
    $('#form-game').value = state.activeGame;
    $('#form-date').value = new Date().toISOString().slice(0, 10);
    $('#form-message').textContent = '';
    refreshFormSuggestions();
    toggleFormGame();
    $('#new-match-page').classList.remove('hidden');
    $('.shell').classList.add('hidden');
    $('#open-form-fab')?.classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function closeNewMatchPage() {
    $('#new-match-page').classList.add('hidden');
    $('.shell').classList.remove('hidden');
    BG.updateAdminUI?.(state.signedInUser);
  }

  BG.views.bindModalsAndActions = () => {
    // Map cooperative controls
    $('#map-unlock-btn')?.addEventListener('click', () => setMapInteraction(true));
    $('#map-lock-btn')?.addEventListener('click', () => setMapInteraction(false));
    $$('[data-map-layer]').forEach((b) => b.addEventListener('click', () => BG.views.setMapLayer(b.dataset.mapLayer)));
    $('#map-reset-btn')?.addEventListener('click', BG.views.fitMapToAll);

    // History controls
    $('#history-search')?.addEventListener('input', (e) => {
      state.historySearch = e.target.value;
      state.historyPage = 1;
      BG.views.renderHistory(state.currentMatches);
    });
    $('#history-sort')?.addEventListener('change', (e) => {
      state.historySort = e.target.value;
      state.historyPage = 1;
      BG.views.renderHistory(state.currentMatches);
    });
    $('#history-page-size')?.addEventListener('change', (e) => {
      state.historyPageSize = e.target.value;
      state.historyPage = 1;
      BG.views.renderHistory(state.currentMatches);
    });

    // New Match page (desktop button + mobile FAB)
    $('#open-form')?.addEventListener('click', openNewMatchPage);
    $('#open-form-fab')?.addEventListener('click', openNewMatchPage);
    $('#close-form')?.addEventListener('click', closeNewMatchPage);
    $('#cancel-form')?.addEventListener('click', closeNewMatchPage);
    $('#form-game')?.addEventListener('change', toggleFormGame);
    $('#add-player')?.addEventListener('click', addPlayerRow);
    $('#form-venue')?.addEventListener('input', (e) => {
      const known = knownLocationForVenue(e.target.value);
      if (!known) return;
      $('#form-latitude').value = String(known.latitude);
      $('#form-longitude').value = String(known.longitude);
      if (known.city && !$('#form-city').value.trim()) $('#form-city').value = known.city;
    });

    // Admin modal
    $('#admin-button')?.addEventListener('click', async () => {
      if (state.signedInUser) {
        await supabaseClient.auth.signOut();
        BG.showToast('Sessão encerrada.');
        return;
      }
      if (!supabaseClient || !state.databaseOnline) {
        BG.showToast('A conexão com a base ainda não está disponível.');
        return;
      }
      $('#admin-message').textContent = '';
      $('#admin-dialog').showModal();
    });
    $('#close-admin')?.addEventListener('click', () => $('#admin-dialog').close());
    $('#cancel-admin')?.addEventListener('click', () => $('#admin-dialog').close());

    $('#admin-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = $('#admin-email').value.trim().toLowerCase();
      if (!supabaseClient) {
        $('#admin-message').textContent = 'A configuração do Supabase está incompleta.';
        return;
      }
      const redirectTo = `${location.origin}${location.pathname}`;
      const { error } = await supabaseClient.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
      $('#admin-message').textContent = error
        ? `Não consegui enviar o link: ${error.message}`
        : 'Link enviado. Abra o e-mail neste dispositivo para entrar na área do administrador.';
    });

    // Save new match
    $('#match-form')?.addEventListener('submit', async (event) => {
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
        const categoryValues = row.querySelectorAll('[data-category]');
        const scoreInput = row.querySelector('.player-score');
        const hasCategories = [...categoryValues].some((input) => input.value !== '');
        const score = hasCategories
          ? [...categoryValues].reduce((sum, input) => sum + (input.value === '' ? 0 : number(input.value)), 0)
          : number(scoreInput.value);
        return {
          name: row.querySelector('.player-name').value.trim(),
          score,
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
      let prev = null, rank = 0;
      sorted.forEach((p, idx) => {
        if (p.score !== prev) rank = idx + 1;
        p.rank = rank;
        p.won = p.score === sorted[0].score;
        prev = p.score;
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
        if (!state.adminUser || !state.databaseOnline) {
          $('#form-message').textContent = 'Entre na área do administrador para salvar partidas.';
          return;
        }
        const { error } = await supabaseClient.from('matches').insert({ ...match, match_date: match.date });
        if (error) {
          $('#form-message').textContent = `Não consegui salvar: ${error.message}`;
          return;
        }
        state.seedMatches.push(match);
        state.allMatches = BG.normalizeMatches([...state.seedMatches, ...state.localMatches]);
        BG.buildFilterOptions();
        BG.render();
        closeNewMatchPage();
        BG.showToast('Partida salva para todos os jogadores.');
      } else {
        state.localMatches.push(match);
        BG.persistLocal();
        closeNewMatchPage();
        BG.showToast('Partida adicionada neste navegador. Exporte o histórico para compartilhar.');
      }
    });

    // Export JSON
    $('#export-button')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.allMatches, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'mesa-de-jogos-partidas.json';
      link.click();
      URL.revokeObjectURL(link.href);
      BG.showToast('Arquivo de dados exportado.');
    });

    // Reset local browser data
    $('#reset-button')?.addEventListener('click', () => {
      if (!confirm('Apagar as partidas adicionais salvas neste navegador? O histórico integrado continuará disponível.')) return;
      localStorage.removeItem(BG.STORE_KEY);
      localStorage.removeItem(BG.LEGACY_STORE_KEY);
      location.reload();
    });
  };
})();
