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
    const austria = state.activeGame === 'Grand Austria Hotel';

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

    const shareSvg = '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';
    const editSvg = '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>';
    const canEdit = canEditMatches();

    $('#history-head').innerHTML = `<tr>
      <th>Data</th>
      <th>Partida</th>
      <th>Vencedor</th>
      <th>Pontuação</th>
      ${wonders ? '<th>Maravilha</th>' : austria ? '<th>Edição</th>' : '<th>Modo</th>'}
      <th>Placar dos participantes</th>
      <th>Local</th>
      <th class="col-share${canEdit ? ' has-edit' : ''}">${canEdit ? 'Ações' : 'Card'}</th>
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
            : `<td><span class="mode-pill">${escapeHtml(m.variant || (austria ? 'Base' : 'Padrão'))}</span></td>`;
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
              <td class="col-share${canEdit ? ' has-edit' : ''}">
                <div class="history-row-actions">
                  ${canEdit ? `<button type="button" class="edit-row-btn" data-edit-match="${escapeHtml(m.id)}" title="Editar esta partida" aria-label="Editar partida ${escapeHtml(m.id)}">${editSvg}</button>` : ''}
                  <button type="button" class="share-row-btn" data-share-match="${escapeHtml(m.id)}" title="Compartilhar placar desta partida" aria-label="Compartilhar placar da partida ${escapeHtml(m.id)}">${shareSvg}</button>
                </div>
              </td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="8" class="empty-row">Nenhuma partida encontrada para os filtros escolhidos.</td></tr>';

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
                  <span class="${wonders ? 'wonder-pill' : 'mode-pill'}">${escapeHtml(wonders ? (primary?.wonder || `Lado ${m.variant}`) : (m.variant || (austria ? 'Base' : 'Padrão')))}</span>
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
                  <div class="match-card-actions">
                    ${canEdit ? `<button type="button" class="match-card-edit-btn" data-edit-match="${escapeHtml(m.id)}" aria-label="Editar partida">${editSvg}<span>Editar</span></button>` : ''}
                    <button type="button" class="match-card-share-btn" data-share-match="${escapeHtml(m.id)}" aria-label="Compartilhar placar">
                      ${shareSvg}<span>Compartilhar</span>
                    </button>
                  </div>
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

    // Bind venue-to-map jumps & share match card buttons on both table & mobile cards
    $$('[data-focus-venue]').forEach((btn) => {
      btn.addEventListener('click', () => BG.views.focusMapLocation(btn.dataset.focusVenue, true));
    });
    const pageById = new Map(pageItems.map((m) => [String(m.id), m]));
    $$('[data-share-match]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const match = pageById.get(btn.dataset.shareMatch);
        if (match) BG.views.openShareMatchDialog?.(match);
      });
    });
    $$('[data-edit-match]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const match = pageById.get(btn.dataset.editMatch);
        if (match) openEditMatchPage(match);
      });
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

  const makeCardIcon = (fill) => `
    <svg class="vp-ico vp-ico-card" viewBox="0 0 20 26" aria-hidden="true">
      <rect x="2" y="1.5" width="16" height="23" rx="2.6" fill="${fill}" stroke="#18120c" stroke-width="1.8"/>
      <rect x="4" y="3.5" width="12" height="19" rx="1.4" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
    </svg>`;

  const VP_ICONS = {
    wreath: `
      <svg class="vp-ico vp-ico-wreath" viewBox="0 0 28 24" aria-hidden="true">
        <path d="M10.5 20.5C5.2 18.2 3.2 12.2 5.4 6.5c.8-2 2.2-3.6 3.8-4.5" fill="none" stroke="#4ea832" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M17.5 20.5c5.3-2.3 7.3-8.3 5.1-14-.8-2-2.2-3.6-3.8-4.5" fill="none" stroke="#4ea832" stroke-width="1.8" stroke-linecap="round"/>
        <g fill="#69c441" stroke="#2c631a" stroke-width="0.6">
          <ellipse cx="6.2" cy="16.8" rx="2.6" ry="1.3" transform="rotate(-32 6.2 16.8)"/>
          <ellipse cx="4.8" cy="12.5" rx="2.6" ry="1.3" transform="rotate(-12 4.8 12.5)"/>
          <ellipse cx="5.5" cy="8.1" rx="2.5" ry="1.3" transform="rotate(14 5.5 8.1)"/>
          <ellipse cx="8" cy="4.6" rx="2.3" ry="1.2" transform="rotate(36 8 4.6)"/>
          <ellipse cx="21.8" cy="16.8" rx="2.6" ry="1.3" transform="rotate(32 21.8 16.8)"/>
          <ellipse cx="23.2" cy="12.5" rx="2.6" ry="1.3" transform="rotate(12 23.2 12.5)"/>
          <ellipse cx="22.5" cy="8.1" rx="2.5" ry="1.3" transform="rotate(-14 22.5 8.1)"/>
          <ellipse cx="20" cy="4.6" rx="2.3" ry="1.2" transform="rotate(-36 20 4.6)"/>
        </g>
      </svg>`,
    military: makeCardIcon('#d91e23'),
    coins: `
      <svg class="vp-ico vp-ico-coin" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="#e6d64a" stroke="#4f4311" stroke-width="1.6"/>
        <circle cx="12" cy="12" r="7.4" fill="#d9c63b" stroke="#8c7a1a" stroke-width="1.1"/>
        <path d="M8.5 8.5a5.5 5.5 0 0 1 7.2-0.4" fill="none" stroke="rgba(255,255,255,0.58)" stroke-width="1.3" stroke-linecap="round"/>
      </svg>`,
    base: `
      <svg class="vp-ico vp-ico-pyramid" viewBox="0 0 32 24" aria-hidden="true">
        <polygon points="6.5,14.5 2.5,18.5 16,22.5 16,17.8" fill="#f5df38" stroke="#18120c" stroke-width="1.1" stroke-linejoin="round"/>
        <polygon points="25.5,14.5 29.5,18.5 16,22.5 16,17.8" fill="#c6ae22" stroke="#18120c" stroke-width="1.1" stroke-linejoin="round"/>
        <polygon points="10.8,9.2 7.2,13 16,16 16,11.6" fill="#f7e446" stroke="#18120c" stroke-width="1.1" stroke-linejoin="round"/>
        <polygon points="21.2,9.2 24.8,13 16,16 16,11.6" fill="#c9b124" stroke="#18120c" stroke-width="1.1" stroke-linejoin="round"/>
        <polygon points="16,2 11.2,8 16,9.8" fill="#fcf064" stroke="#18120c" stroke-width="1.1" stroke-linejoin="round"/>
        <polygon points="16,2 20.8,8 16,9.8" fill="#cfb728" stroke="#18120c" stroke-width="1.1" stroke-linejoin="round"/>
      </svg>`,
    civilian: makeCardIcon('#1477bc'),
    trade: makeCardIcon('#ed7518'),
    science: makeCardIcon('#0d8c3a'),
    guilds: makeCardIcon('#6d2b85')
  };

  // Official 7 Wonders scorepad order matching assets/VictoryPoints7wonders.jpg
  const WONDERS_SCORE_CATEGORIES = [
    { key: 'military', label: 'Militar',  accent: '#d91e23', icon: VP_ICONS.military },
    { key: 'coins',    label: 'Moedas',   accent: '#e6d64a', icon: VP_ICONS.coins },
    { key: 'base',     label: 'Base',     accent: '#f5df38', icon: VP_ICONS.base },
    { key: 'civilian', label: 'Civil',    accent: '#1477bc', icon: VP_ICONS.civilian },
    { key: 'trade',    label: 'Comércio', accent: '#ed7518', icon: VP_ICONS.trade },
    { key: 'science',  label: 'Ciência',  accent: '#0d8c3a', icon: VP_ICONS.science },
    { key: 'guilds',   label: 'Guildas',  accent: '#6d2b85', icon: VP_ICONS.guilds }
  ];

  // Official Grand Austria Hotel scoring icons & categories (matching assets/Grand_Austria_Hotel_-_Scoresheets.png & assets/imperador.png)
  const AUSTRIA_VP_ICONS = {
    total: `
      <svg class="vp-ico vp-ico-sigma" viewBox="0 0 26 28" aria-hidden="true">
        <rect x="3" y="3" width="20" height="22" rx="3.2" fill="#f3c838" stroke="#9e6b12" stroke-width="1.6"/>
        <rect x="5.5" y="5.5" width="15" height="17" rx="1.6" fill="none" stroke="#fff3b8" stroke-width="0.9" opacity="0.8"/>
        <circle cx="13" cy="2.6" r="1.8" fill="#f5d158" stroke="#9e6b12" stroke-width="0.8"/>
        <path d="M17.2 9.2H9.2l4.4 4.8-4.4 4.8h8" fill="none" stroke="#422606" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
    emperor: `<img class="vp-ico vp-ico-emperor" src="./assets/imperador.png" alt="" aria-hidden="true">`,
    politics: `
      <svg class="vp-ico vp-ico-politics" viewBox="0 0 64 36" aria-hidden="true">
        <path d="M9 12.5h46l4 18a2.5 2.5 0 0 1-2.4 3H7.4A2.5 2.5 0 0 1 5 30.5Z" fill="#f6f3ee" stroke="#8f8880" stroke-width="1.3" stroke-linejoin="round"/>
        <ellipse cx="32" cy="11.8" rx="7.6" ry="3.4" fill="#a8a5a0" stroke="#66625c" stroke-width="1.1"/>
        <path d="M24.4 7.5v4.3c0 1.9 3.4 3.4 7.6 3.4s7.6-1.5 7.6-3.4V7.5Z" fill="#bab7b2" stroke="#66625c" stroke-width="1.1"/>
        <ellipse cx="32" cy="7.5" rx="7.6" ry="3.2" fill="#d8d6d2" stroke="#66625c" stroke-width="1.1"/>
        <g>
          <rect x="12" y="19" width="11" height="11" rx="2.2" fill="#f0c43d" stroke="#9e6e15" stroke-width="1"/>
          <text x="17.5" y="27.2" text-anchor="middle" font-size="7.2" font-weight="800" fill="#5b3907">15</text>
          <rect x="26.5" y="19" width="11" height="11" rx="2.2" fill="#f0c43d" stroke="#9e6e15" stroke-width="1"/>
          <text x="32" y="27.2" text-anchor="middle" font-size="7.2" font-weight="800" fill="#5b3907">10</text>
          <rect x="41" y="19" width="11" height="11" rx="2.2" fill="#f0c43d" stroke="#9e6e15" stroke-width="1"/>
          <text x="46.5" y="27.2" text-anchor="middle" font-size="7.5" font-weight="800" fill="#5b3907">5</text>
        </g>
      </svg>`,
    track: `
      <svg class="vp-ico vp-ico-track" viewBox="0 0 68 34" aria-hidden="true">
        <rect x="2" y="12" width="13" height="18" rx="1.5" fill="#f5cc20" opacity="0.32"/>
        <rect x="15" y="12" width="12.5" height="18" fill="#f5cc20" opacity="0.88" stroke="#b98614" stroke-width="1"/>
        <rect x="27.5" y="11" width="13" height="19" rx="1.2" fill="#ffe148" stroke="#b98614" stroke-width="1.25"/>
        <rect x="40.5" y="12" width="12.5" height="18" fill="#f5cc20" opacity="0.88" stroke="#b98614" stroke-width="1"/>
        <rect x="53" y="12" width="13" height="18" rx="1.5" fill="#f5cc20" opacity="0.32"/>
        <path d="M27.2 11c1.3-2.6 3.5-3.4 4.8-1.4.7-2.6 1.5-4.1 2-4.1s1.3 1.5 2 4.1c1.3-2 3.5-1.2 4.8 1.4Z" fill="#f7cf3a" stroke="#9c6a0c" stroke-width="1.1" stroke-linejoin="round"/>
        <circle cx="34" cy="7.5" r="1.2" fill="#fff6c2"/>
      </svg>`,
    staff: `
      <svg class="vp-ico vp-ico-staff" viewBox="0 0 36 40" aria-hidden="true">
        <g transform="rotate(-7 18 20)">
          <rect x="6" y="7" width="24" height="29" rx="2.6" fill="#a87346" stroke="#533217" stroke-width="1.4"/>
          <rect x="8.8" y="10.2" width="18.4" height="23" rx="1.2" fill="#f7edd5" stroke="#855a36" stroke-width="0.9"/>
          <rect x="13.2" y="4.8" width="9.6" height="4.8" rx="1.4" fill="#6f665e" stroke="#37312c" stroke-width="1.1"/>
          <circle cx="18" cy="6.4" r="1.1" fill="#d9d1c7"/>
          <path d="M11.6 15.2h12.8M11.6 19.2h12.8M11.6 23.2h10.4M11.6 27.2h12.2M11.6 30.2h8.2" stroke="#9a7d5e" stroke-width="1.25" stroke-linecap="round"/>
        </g>
      </svg>`,
    rooms: `
      <svg class="vp-ico vp-ico-rooms" viewBox="0 0 32 38" aria-hidden="true">
        <rect x="4.5" y="2.5" width="23" height="33" rx="2" fill="#5e5764" stroke="#2c2730" stroke-width="1.5"/>
        <path d="M10.5 2.5v33M21.5 2.5v33" stroke="#453f4a" stroke-width="1.1"/>
        <rect x="11.5" y="4" width="9" height="30" fill="#6c6472"/>
        <path d="M13 13.5c0-1.6 1.3-2.9 3-2.9s3 1.3 3 2.9v12.8a1.2 1.2 0 0 1-1.2 1.2h-3.6a1.2 1.2 0 0 1-1.2-1.2Z" fill="#47414d" stroke="#c8c2ce" stroke-width="0.85"/>
        <circle cx="16" cy="13.5" r="2.6" fill="#2e2933" stroke="#9d95a4" stroke-width="0.9"/>
        <circle cx="15.2" cy="12.7" r="0.8" fill="rgba(255,255,255,0.45)"/>
        <path d="M14.2 19.6h3.6M14.5 22h3M15.1 24.4h1.8" stroke="#d9d4df" stroke-width="1" stroke-linecap="round"/>
      </svg>`,
    leftovers: `
      <svg class="vp-ico vp-ico-leftovers" viewBox="0 0 88 34" aria-hidden="true">
        <g>
          <path d="M3 10.5c5-2.6 10.5 2 15.5-.6l5.5 1.8v11.6c-5 2.6-10.5-2-15.5.6L3 22.1Z" fill="#78cb35" stroke="#2f6b12" stroke-width="1.3" stroke-linejoin="round"/>
          <path d="M6.2 12.8c3.6-1.3 7.6 1.1 11.4-.3l3.2 1v7.2c-3.6 1.3-7.6-1.1-11.4.3l-3.2-1Z" fill="#9ee459" opacity="0.65"/>
          <circle cx="13.5" cy="16.8" r="2.6" fill="#4f991d" stroke="#d8f9a4" stroke-width="0.8"/>
        </g>
        <path d="M31.5 9.5 26.8 25" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
        <g>
          <polygon points="35.5,11 43,7 50.5,11 50.5,23 43,27 35.5,23" fill="#2b2320" stroke="#181210" stroke-width="1.2" stroke-linejoin="round"/>
          <polygon points="35.5,11 40.5,8.3 40.5,25.7 35.5,23" fill="#2e231e"/>
          <polygon points="40.5,8.3 43,7 43,27 40.5,25.7" fill="#c9312e"/>
          <polygon points="43,7 47,9.1 47,24.9 43,27" fill="#f7f1e5"/>
          <polygon points="47,9.1 50.5,11 50.5,23 47,24.9" fill="#b87735"/>
          <polygon points="35.5,11 43,7 50.5,11 50.5,23 43,27 35.5,23" fill="none" stroke="#1a1210" stroke-width="1.2" stroke-linejoin="round"/>
        </g>
        <circle cx="56.5" cy="14" r="1.45" fill="currentColor" opacity="0.9"/>
        <circle cx="56.5" cy="20.5" r="1.45" fill="currentColor" opacity="0.9"/>
        <g>
          <rect x="63" y="6.5" width="20" height="21" rx="2.8" fill="#f5cc38" stroke="#9e6b12" stroke-width="1.4"/>
          <rect x="65.5" y="9" width="15" height="16" rx="1.4" fill="none" stroke="#fff3b5" stroke-width="0.85" opacity="0.8"/>
          <text x="73" y="21.5" text-anchor="middle" font-size="12.5" font-weight="800" fill="#4c2c06">1</text>
        </g>
      </svg>`,
    cafe: `
      <svg class="vp-ico vp-ico-cafe" viewBox="0 0 84 36" aria-hidden="true">
        <path d="M4 18h7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
        <g>
          <rect x="14.5" y="7" width="20" height="22" rx="2.8" fill="#f5cc38" stroke="#9e6b12" stroke-width="1.4"/>
          <rect x="17" y="9.5" width="15" height="17" rx="1.4" fill="none" stroke="#fff3b5" stroke-width="0.85" opacity="0.8"/>
          <text x="24.5" y="22.5" text-anchor="middle" font-size="13" font-weight="800" fill="#4c2c06">5</text>
        </g>
        <path d="M40 15l5.2 5.2M45.2 15 40 20.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.9"/>
        <g>
          <path d="M51 11.5v15.8c0 2.6 6.7 4.7 15 4.7s15-2.1 15-4.7V11.5Z" fill="#efe3e5" stroke="#9b8387" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M55 14v16.4M59.5 14.8v16.8M64 15.2v16.8M68.5 15.2v16.8M73 14.8v16.6M77 14v16.2" stroke="#cdb6ba" stroke-width="1.2" stroke-linecap="round"/>
          <ellipse cx="66" cy="11.5" rx="15" ry="4.4" fill="#fbf5f6" stroke="#9b8387" stroke-width="1.2"/>
        </g>
      </svg>`
  };

  const AUSTRIA_SCORE_CATEGORIES = [
    {
      key: 'emperor',
      label: 'Imperador',
      accent: '#c9a24b',
      icon: AUSTRIA_VP_ICONS.emperor,
      optional: true,
      hint: 'Imperador — Pontos da Trilha do Imperador (rodadas 3, 5 e 7). Deixe 0 se já foram somados na Trilha de PV.'
    },
    {
      key: 'politics',
      label: 'Política',
      accent: '#7b9bb8',
      icon: AUSTRIA_VP_ICONS.politics,
      optional: true,
      hint: 'Política — Cartas de Política (15 / 10 / 5 PV). Deixe 0 se já foram somados na Trilha de PV.'
    },
    {
      key: 'track',
      label: 'Trilha (PV)',
      accent: '#e5a93c',
      icon: AUSTRIA_VP_ICONS.track,
      hint: 'Trilha de PV — Posição final na trilha de pontos de vitória do tabuleiro.'
    },
    {
      key: 'staff',
      label: 'Funcionários',
      accent: '#b8834b',
      icon: AUSTRIA_VP_ICONS.staff,
      hint: 'Funcionários — Pontos de fim de jogo das cartas de Funcionários.'
    },
    {
      key: 'rooms',
      label: 'Quartos',
      accent: '#8f8596',
      icon: AUSTRIA_VP_ICONS.rooms,
      hint: 'Quartos ocupados — 1 / 2 / 3 / 4 PV por quarto ocupado no 1º / 2º / 3º / 4º andar.'
    },
    {
      key: 'leftovers',
      label: 'Coroas/Coz.',
      accent: '#49a868',
      icon: AUSTRIA_VP_ICONS.leftovers,
      hint: 'Coroas e Cozinha — 1 PV por cada Coroa restante e cada prato/bebida restante na Cozinha (1:1).'
    },
    {
      key: 'cafe',
      label: 'Café (-5)',
      accent: '#c94038',
      icon: AUSTRIA_VP_ICONS.cafe,
      hint: 'Café (-5) — Perca 5 PV por cada hóspede restante no Café (digite negativo, ex.: -5, -10).'
    }
  ];

  function buildPlayerOptionsHtml(selected = '') {
    const players = BG.allKnownPlayers ? BG.allKnownPlayers() : BG.uniquePlayers(state.allMatches);
    return '<option value="">Selecione o jogador…</option>' + players.map((p) => {
      const isSelected = selected && p.toLocaleLowerCase('pt-BR') === selected.toLocaleLowerCase('pt-BR');
      return `<option value="${escapeHtml(p)}"${isSelected ? ' selected' : ''}>${escapeHtml(p)}</option>`;
    }).join('');
  }

  function refreshPlayerSelects(autoSelectName = '') {
    let assigned = false;
    $$('#player-entries .player-name').forEach((sel) => {
      const cur = sel.value;
      let target = cur;
      if (!cur && autoSelectName && !assigned) {
        target = autoSelectName;
        assigned = true;
      }
      sel.innerHTML = buildPlayerOptionsHtml(target);
      if (target) sel.value = target;
    });
  }

  let editingMatch = null;
  const canEditMatches = () => !supabaseClient || Boolean(state.adminUser && state.databaseOnline);

  function toggleFormGame(skipDefaultRows = false) {
    const game = $('#form-game').value;
    const isAzul = game === 'Azul';
    const wonders = game === '7 Wonders';
    const austria = game === 'Grand Austria Hotel';
    $('#variant-label').classList.toggle('hidden', !isAzul);
    $('#side-label').classList.toggle('hidden', !wonders);
    $('#austria-mode-label')?.classList.toggle('hidden', !austria);
    $('#wonders-score-hint')?.classList.toggle('hidden', !(wonders || austria));
    $('#player-entries').innerHTML = '';
    if (!skipDefaultRows) {
      addPlayerRow();
      addPlayerRow();
    }
  }

  function addPlayerRow(prefill = null) {
    const data = prefill && typeof prefill === 'object' && !(prefill instanceof Event) ? prefill : null;
    const game = $('#form-game').value;
    const wonders = game === '7 Wonders';
    const austria = game === 'Grand Austria Hotel';
    const hasCategories = wonders || austria;
    const row = document.createElement('div');
    row.className = `player-row${wonders ? ' is-wonders' : austria ? ' is-austria' : ''}`;
    const playerOptions = buildPlayerOptionsHtml(data?.name || '');

    if (wonders) {
      const baseWonders = ['Rhodos', 'Alexandria', 'Ephésios', 'Gizé', 'Halicarnassos', 'Babilônia', 'Olímpia'];
      const wonderList = data?.wonder && !baseWonders.includes(data.wonder) ? [...baseWonders, data.wonder] : baseWonders;
      row.innerHTML = `
        <div class="player-row-top">
          <select class="player-name" aria-label="Jogador" required>${playerOptions}</select>
          <select class="player-wonder" aria-label="Maravilha">
            <option value="">Maravilha</option>
            ${wonderList.map((w) => `<option value="${escapeHtml(w)}"${data?.wonder === w ? ' selected' : ''}>${escapeHtml(w)}</option>`).join('')}
          </select>
          <div class="player-total-box" title="Total calculado automaticamente pela soma das categorias">
            ${VP_ICONS.wreath}
            <input class="player-score" type="number" readonly tabindex="-1" value="0" aria-label="Pontuação total calculada">
            <span class="player-total-unit">pts</span>
          </div>
          <button type="button" class="remove-player" aria-label="Remover jogador">${ICONS.trash}</button>
        </div>
        <div class="category-inputs">
          ${WONDERS_SCORE_CATEGORIES.map(({ key, label, accent, icon }) => `
            <label class="category-chip" style="--cat-accent:${accent}">
              <span class="category-chip-head">${icon}<span>${label}</span></span>
              <input type="number" step="1" data-category="${key}" placeholder="0" aria-label="${label}">
            </label>
          `).join('')}
        </div>
      `;
    } else if (austria) {
      row.innerHTML = `
        <div class="player-row-top">
          <select class="player-name" aria-label="Jogador" required>${playerOptions}</select>
          <div class="player-total-box" title="Total calculado automaticamente pela soma das 7 categorias (aceita valores negativos no Café)">
            ${AUSTRIA_VP_ICONS.total}
            <input class="player-score" type="number" readonly tabindex="-1" value="0" aria-label="Pontuação total calculada">
            <span class="player-total-unit">pts</span>
          </div>
          <button type="button" class="remove-player" aria-label="Remover jogador">${ICONS.trash}</button>
        </div>
        <div class="category-inputs">
          ${AUSTRIA_SCORE_CATEGORIES.map(({ key, label, accent, icon, optional, hint }) => `
            <label class="category-chip${optional ? ' is-breakdown-soft' : ''}" style="--cat-accent:${accent}" title="${escapeHtml(hint || label)}">
              <span class="category-chip-head">${icon}<span>${label}</span></span>
              <input type="number" step="1" data-category="${key}" placeholder="0" aria-label="${label}">
            </label>
          `).join('')}
        </div>
      `;
    } else {
      row.innerHTML = `
        <select class="player-name" aria-label="Jogador" required>${playerOptions}</select>
        <input class="player-score" type="number" step="1" placeholder="Pontos" aria-label="Pontos" required>
        <button type="button" class="remove-player" aria-label="Remover jogador">${ICONS.trash}</button>
      `;
    }

    const scoreInput = row.querySelector('.player-score');
    const totalBox = row.querySelector('.player-total-box');
    const categoryInputs = [...row.querySelectorAll('[data-category]')];
    const syncScoreFromCategories = () => {
      if (!categoryInputs.length) return;
      const total = categoryInputs.reduce((sum, input) => {
        const raw = input.value.trim();
        return sum + (raw === '' ? 0 : number(raw));
      }, 0);
      scoreInput.value = String(total);
      totalBox?.classList.toggle('is-negative', total < 0);
    };
    categoryInputs.forEach((input) => {
      input.addEventListener('input', syncScoreFromCategories);
      input.addEventListener('change', syncScoreFromCategories);
    });

    if (data) {
      if (hasCategories && categoryInputs.length) {
        const cats = data.categories || {};
        categoryInputs.forEach((input) => {
          const val = cats[input.dataset.category];
          if (val !== undefined && val !== null && val !== '') {
            input.value = String(number(val));
          }
        });
        syncScoreFromCategories();
      } else if (scoreInput && data.score !== undefined && data.score !== null) {
        scoreInput.value = String(number(data.score));
      }
    } else if (hasCategories) {
      syncScoreFromCategories();
    }

    row.querySelector('.remove-player').addEventListener('click', () => {
      if ($('#player-entries').children.length > 2) row.remove();
    });
    $('#player-entries').appendChild(row);
  }

  function fillDatalist(id, values) {
    const list = $(`#${id}`);
    if (list) list.innerHTML = values.map((v) => `<option value="${escapeHtml(v)}">`).join('');
  }

  function knownVenuesCatalog() {
    const map = new Map();
    for (const m of state.allMatches) {
      const venue = String(m.venue || '').trim();
      if (!venue) continue;
      const key = venue.toLocaleLowerCase('pt-BR');
      const prev = map.get(key) || { venue, city: '', latitude: null, longitude: null };
      if (m.city) prev.city = String(m.city).trim();
      if (Number.isFinite(m.latitude) && Number.isFinite(m.longitude)) {
        prev.latitude = m.latitude;
        prev.longitude = m.longitude;
      }
      map.set(key, prev);
    }
    return [...map.values()].sort((a, b) => a.venue.localeCompare(b.venue, 'pt-BR'));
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
    for (let i = state.allMatches.length - 1; i >= 0; i--) {
      const m = state.allMatches[i];
      if (String(m.venue || '').trim().toLocaleLowerCase('pt-BR') === needle) {
        return { latitude: null, longitude: null, city: m.city || '' };
      }
    }
    return null;
  }

  function pulseAutofilled(ids) {
    ids.forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.classList.remove('is-autofilled');
      void el.offsetWidth;
      el.classList.add('is-autofilled');
    });
  }

  function applyKnownLocation(venueName, forceCity = false) {
    const known = knownLocationForVenue(venueName);
    if (!known) return false;
    const filled = [];
    if (known.latitude !== null && known.longitude !== null) {
      $('#form-latitude').value = String(known.latitude);
      $('#form-longitude').value = String(known.longitude);
      filled.push('#form-latitude', '#form-longitude');
    }
    if (known.city && (forceCity || !$('#form-city').value.trim())) {
      $('#form-city').value = known.city;
      filled.push('#form-city');
    }
    if (filled.length) pulseAutofilled(filled);
    return true;
  }

  function refreshFormSuggestions() {
    const venueSelect = $('#form-venue-select');
    if (venueSelect) {
      const cur = venueSelect.value;
      const venues = knownVenuesCatalog();
      venueSelect.innerHTML =
        '<option value="">Selecione um local…</option>' +
        venues.map((v) => {
          const label = v.city ? `${v.venue} (${v.city})` : v.venue;
          return `<option value="${escapeHtml(v.venue)}">${escapeHtml(label)}</option>`;
        }).join('') +
        '<option value="__custom__">+ Outro local (digitar novo)…</option>';
      if (cur && [...venueSelect.options].some((o) => o.value === cur)) venueSelect.value = cur;
    }
    fillDatalist('city-suggestions', BG.uniqueSortedValues(state.allMatches, 'city'));
  }

  function handleVenueSelectChange() {
    const select = $('#form-venue-select');
    const customInput = $('#form-venue');
    if (!select || !customInput) return;
    const val = select.value;
    if (val === '__custom__') {
      customInput.classList.remove('hidden');
      customInput.value = '';
      $('#form-city').value = '';
      $('#form-latitude').value = '';
      $('#form-longitude').value = '';
      customInput.focus();
      return;
    }
    customInput.classList.add('hidden');
    customInput.value = val;
    if (!val) {
      $('#form-city').value = '';
      $('#form-latitude').value = '';
      $('#form-longitude').value = '';
      return;
    }
    applyKnownLocation(val, true);
  }

  async function registerNewPlayer() {
    const input = $('#new-player-name');
    const msg = $('#new-player-message');
    const btn = $('#register-player-btn');
    if (!input || !msg) return;
    const rawName = input.value.trim().replace(/\s+/g, ' ');
    msg.classList.remove('is-success', 'is-error');
    if (!rawName) {
      msg.textContent = 'Informe o nome do novo jogador.';
      msg.classList.add('is-error');
      input.focus();
      return;
    }
    const existing = (BG.allKnownPlayers ? BG.allKnownPlayers() : BG.uniquePlayers(state.allMatches))
      .find((n) => n.toLocaleLowerCase('pt-BR') === rawName.toLocaleLowerCase('pt-BR'));
    if (existing) {
      msg.textContent = `O jogador "${existing}" já está cadastrado na base.`;
      msg.classList.add('is-error');
      refreshPlayerSelects(existing);
      return;
    }

    if (btn) btn.disabled = true;
    try {
      if (supabaseClient && state.databaseOnline) {
        if (!state.adminUser) {
          msg.textContent = 'Entre na área do administrador para cadastrar novos jogadores na base.';
          msg.classList.add('is-error');
          return;
        }
        const { error } = await supabaseClient.from('players').insert({ name: rawName });
        if (error) {
          const isDuplicate = error.code === '23505';
          const isMissingTable =
            error.code === '42P01' ||
            error.code === 'PGRST205' ||
            /relation .*players.* does not exist|could not find the table .*players/i.test(error.message || '');
          if (isDuplicate) {
            state.registeredPlayers.push(rawName);
            input.value = '';
            refreshPlayerSelects(rawName);
            msg.textContent = `Jogador "${rawName}" já estava na base e foi liberado para seleção.`;
            msg.classList.add('is-success');
            return;
          }
          if (isMissingTable) {
            state.localPlayers.push(rawName);
            BG.persistLocalPlayers?.();
            input.value = '';
            refreshPlayerSelects(rawName);
            msg.textContent = `Jogador "${rawName}" adicionado para seleção. Aplique a migração SQL da tabela players no Supabase para persistir permanentemente.`;
            msg.classList.add('is-success');
            BG.showToast(`Jogador "${rawName}" liberado para seleção.`);
            return;
          }
          msg.textContent = `Não consegui cadastrar: ${error.message}`;
          msg.classList.add('is-error');
          return;
        }
        state.registeredPlayers.push(rawName);
        state.playersTableAvailable = true;
        input.value = '';
        refreshPlayerSelects(rawName);
        msg.textContent = `Jogador "${rawName}" cadastrado na base de dados!`;
        msg.classList.add('is-success');
        BG.showToast(`Jogador "${rawName}" cadastrado na base.`);
      } else {
        state.localPlayers.push(rawName);
        BG.persistLocalPlayers?.();
        input.value = '';
        refreshPlayerSelects(rawName);
        msg.textContent = `Jogador "${rawName}" adicionado neste navegador!`;
        msg.classList.add('is-success');
        BG.showToast(`Jogador "${rawName}" adicionado.`);
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function setSelectValueWithFallback(selectEl, value) {
    if (!selectEl || !value) return;
    if (![...selectEl.options].some((o) => o.value === value)) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = value;
      selectEl.appendChild(opt);
    }
    selectEl.value = value;
  }

  function resetMatchFormHeader(match = null) {
    const eyebrow = $('#match-page-eyebrow');
    const title = $('#match-page-title');
    const submitBtn = $('#submit-match-btn');
    const gameSelect = $('#form-game');
    if (match) {
      if (eyebrow) eyebrow.textContent = 'EDITAR REGISTRO';
      if (title) title.textContent = `Editar partida #${String(match.id).slice(-3)}`;
      if (submitBtn) submitBtn.textContent = 'Salvar alterações';
      if (gameSelect) {
        gameSelect.disabled = true;
        gameSelect.title = 'O jogo da partida não pode ser alterado durante a edição.';
      }
    } else {
      if (eyebrow) eyebrow.textContent = 'NOVO REGISTRO';
      if (title) title.textContent = 'Nova partida';
      if (submitBtn) submitBtn.textContent = 'Salvar partida';
      if (gameSelect) {
        gameSelect.disabled = false;
        gameSelect.removeAttribute('title');
      }
    }
  }

  function openNewMatchPage() {
    editingMatch = null;
    $('#match-form').reset();
    resetMatchFormHeader(null);
    $('#form-game').value = state.activeGame;
    $('#form-date').value = new Date().toISOString().slice(0, 10);
    $('#form-message').textContent = '';
    const newPlayerMsg = $('#new-player-message');
    if (newPlayerMsg) {
      newPlayerMsg.textContent = '';
      newPlayerMsg.classList.remove('is-success', 'is-error');
    }
    $('#form-venue')?.classList.add('hidden');
    refreshFormSuggestions();
    toggleFormGame(false);
    $('#new-match-page').classList.remove('hidden');
    $('.shell').classList.add('hidden');
    $('#open-form-fab')?.classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openEditMatchPage(match) {
    if (!match) return;
    if (!canEditMatches()) {
      BG.showToast('Entre na área do administrador para editar partidas.');
      return;
    }
    editingMatch = { id: String(match.id), game: match.game };
    $('#match-form').reset();
    resetMatchFormHeader(match);
    $('#form-message').textContent = '';
    const newPlayerMsg = $('#new-player-message');
    if (newPlayerMsg) {
      newPlayerMsg.textContent = '';
      newPlayerMsg.classList.remove('is-success', 'is-error');
    }

    $('#form-game').value = match.game;
    $('#form-date').value = match.date || '';
    refreshFormSuggestions();
    toggleFormGame(true);

    if (match.game === 'Azul') {
      setSelectValueWithFallback($('#form-variant'), match.variant || 'Padrão');
    } else if (match.game === 'Grand Austria Hotel') {
      setSelectValueWithFallback($('#form-austria-mode'), match.variant || 'Base');
    } else {
      setSelectValueWithFallback($('#form-side'), match.variant || 'A');
    }

    const venueSelect = $('#form-venue-select');
    const customVenue = $('#form-venue');
    const venueVal = String(match.venue || '').trim();
    if (venueSelect && customVenue) {
      const hasOption = venueVal && [...venueSelect.options].some((o) => o.value === venueVal);
      if (hasOption) {
        venueSelect.value = venueVal;
        customVenue.classList.add('hidden');
        customVenue.value = venueVal;
      } else if (venueVal) {
        venueSelect.value = '__custom__';
        customVenue.classList.remove('hidden');
        customVenue.value = venueVal;
      } else {
        venueSelect.value = '';
        customVenue.classList.add('hidden');
        customVenue.value = '';
      }
    }
    $('#form-city').value = match.city || '';
    $('#form-latitude').value = Number.isFinite(match.latitude) ? String(match.latitude) : '';
    $('#form-longitude').value = Number.isFinite(match.longitude) ? String(match.longitude) : '';

    const orderedPlayers = (match.players || []).slice().sort((a, b) => (a.rank || 99) - (b.rank || 99) || b.score - a.score);
    if (orderedPlayers.length) {
      orderedPlayers.forEach((p) => addPlayerRow(p));
    } else {
      addPlayerRow();
      addPlayerRow();
    }

    $('#new-match-page').classList.remove('hidden');
    $('.shell').classList.add('hidden');
    $('#open-form-fab')?.classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function closeNewMatchPage() {
    editingMatch = null;
    resetMatchFormHeader(null);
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
    $('#form-game')?.addEventListener('change', () => toggleFormGame(false));
    $('#add-player')?.addEventListener('click', () => addPlayerRow());
    $('#form-venue-select')?.addEventListener('change', handleVenueSelectChange);
    $('#form-venue')?.addEventListener('input', (e) => applyKnownLocation(e.target.value, false));
    $('#form-venue')?.addEventListener('change', (e) => applyKnownLocation(e.target.value, false));
    $('#register-player-btn')?.addEventListener('click', registerNewPlayer);
    $('#new-player-name')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        registerNewPlayer();
      }
    });

    // Admin modal
    BG.views.syncAdminDialog = () => {
      const signedIn = Boolean(state.signedInUser);
      const isAdmin = Boolean(state.adminUser);
      $('#admin-login-view')?.classList.toggle('hidden', signedIn);
      $('#admin-session-view')?.classList.toggle('hidden', !signedIn);
      if (signedIn) {
        const badge = $('#admin-session-badge');
        const emailEl = $('#admin-session-email');
        if (badge) {
          badge.textContent = isAdmin ? 'Administrador ativo' : 'Conta sem acesso de administrador';
          badge.classList.toggle('is-denied', !isAdmin);
        }
        if (emailEl) emailEl.textContent = state.signedInUser.email || '';
        $('#admin-action-new-match')?.classList.toggle('hidden', !isAdmin);
        $('#admin-action-import')?.classList.toggle('hidden', !isAdmin);
      }
    };

    $('#admin-button')?.addEventListener('click', () => {
      if (!supabaseClient || !state.databaseOnline) {
        BG.showToast('A conexão com a base ainda não está disponível.');
        return;
      }
      $('#admin-message').textContent = '';
      if ($('#admin-password')) $('#admin-password').value = '';
      BG.views.syncAdminDialog();
      $('#admin-dialog').showModal();
    });
    $('#close-admin')?.addEventListener('click', () => $('#admin-dialog').close());
    $('#cancel-admin')?.addEventListener('click', () => $('#admin-dialog').close());

    $('#toggle-admin-password')?.addEventListener('click', () => {
      const input = $('#admin-password');
      const btn = $('#toggle-admin-password');
      if (!input || !btn) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.setAttribute('aria-pressed', String(!showing));
      btn.setAttribute('aria-label', showing ? 'Mostrar senha' : 'Ocultar senha');
      btn.setAttribute('title', showing ? 'Mostrar senha' : 'Ocultar senha');
    });

    $('#admin-action-new-match')?.addEventListener('click', () => {
      $('#admin-dialog')?.close();
      openNewMatchPage();
    });
    $('#admin-action-import')?.addEventListener('click', () => {
      if (supabaseClient) {
        if (!state.databaseOnline) {
          BG.showToast('A conexão com a base ainda não está disponível.');
          return;
        }
        if (!state.adminUser) {
          BG.showToast('Apenas administradores podem importar partidas.');
          return;
        }
      }
      $('#admin-dialog')?.close();
      const fileInput = $('#import-file-input');
      if (fileInput) {
        fileInput.value = '';
        fileInput.click();
      }
    });
    $('#admin-action-signout')?.addEventListener('click', async () => {
      await supabaseClient.auth.signOut();
      $('#admin-dialog')?.close();
      BG.showToast('Sessão encerrada.');
    });

    $('#admin-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = $('#admin-email').value.trim().toLowerCase();
      const password = $('#admin-password')?.value || '';
      const msg = $('#admin-message');
      if (!email || !password) {
        msg.textContent = 'Informe seu e-mail e sua senha.';
        return;
      }
      if (!supabaseClient) {
        msg.textContent = 'A configuração do Supabase está incompleta.';
        return;
      }
      const submitBtn = $('#admin-login-submit');
      const prevLabel = submitBtn?.textContent || 'Entrar';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Entrando…';
      }
      msg.textContent = '';
      try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) {
          if (/invalid login credentials/i.test(error.message || '')) {
            msg.textContent = 'E-mail ou senha incorretos.';
          } else if (/email not confirmed/i.test(error.message || '')) {
            msg.textContent = 'Este e-mail ainda não está confirmado no Supabase Auth.';
          } else {
            msg.textContent = `Não consegui entrar: ${error.message}`;
          }
          return;
        }
        if ($('#admin-password')) $('#admin-password').value = '';
        await BG.updateAdminUI(data?.user || data?.session?.user || null, { showFeedback: true });
        if (state.adminUser) {
          $('#admin-dialog')?.close();
        } else {
          BG.views.syncAdminDialog();
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = prevLabel;
        }
      }
    });

    // Save new or edited match
    $('#match-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      $('#form-message').textContent = '';
      const isEditing = Boolean(editingMatch);
      const game = isEditing ? editingMatch.game : $('#form-game').value;
      const hasCategoryScorepad = game === '7 Wonders' || game === 'Grand Austria Hotel';
      const rows = [...$('#player-entries').querySelectorAll('.player-row')];
      if (rows.length < 2) {
        $('#form-message').textContent = 'Inclua ao menos dois jogadores.';
        return;
      }
      if (!$('#form-date').value) {
        $('#form-message').textContent = 'Informe a data da partida.';
        return;
      }
      let missingManualScore = false;
      const players = rows.map((row) => {
        const categories = {};
        const categoryInputs = [...row.querySelectorAll('[data-category]')];
        const scoreInput = row.querySelector('.player-score');
        let score = 0;
        if (hasCategoryScorepad && categoryInputs.length) {
          categoryInputs.forEach((input) => {
            const raw = input.value.trim();
            const val = raw === '' ? 0 : number(raw);
            categories[input.dataset.category] = val;
            score += val;
          });
        } else {
          if (scoreInput.value.trim() === '') missingManualScore = true;
          score = number(scoreInput.value);
        }
        return {
          name: row.querySelector('.player-name').value.trim(),
          score,
          wonder: row.querySelector('.player-wonder')?.value || '',
          rank: 0,
          won: false,
          categories
        };
      });
      if (players.some((p) => !p.name)) {
        $('#form-message').textContent = 'Selecione o nome de todos os jogadores.';
        return;
      }
      const uniqueNames = new Set(players.map((p) => p.name.toLocaleLowerCase('pt-BR')));
      if (uniqueNames.size !== players.length) {
        $('#form-message').textContent = 'Cada jogador pode aparecer apenas uma vez na mesma partida.';
        return;
      }
      if (missingManualScore) {
        $('#form-message').textContent = 'Preencha a pontuação de todos os jogadores.';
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
      const latitude = finiteCoordinate($('#form-latitude').value);
      const longitude = finiteCoordinate($('#form-longitude').value);
      if ((latitude === null) !== (longitude === null)) {
        $('#form-message').textContent = 'Preencha latitude e longitude juntas para localizar a partida no mapa.';
        return;
      }
      const venueSelectVal = $('#form-venue-select')?.value || '';
      const venue = venueSelectVal === '__custom__'
        ? $('#form-venue').value.trim()
        : (venueSelectVal || $('#form-venue').value).trim();
      const match = {
        id: isEditing ? editingMatch.id : `${Date.now()}`,
        game,
        date: $('#form-date').value,
        variant: game === 'Azul'
          ? $('#form-variant').value
          : game === 'Grand Austria Hotel'
            ? ($('#form-austria-mode')?.value || 'Base')
            : $('#form-side').value,
        venue,
        city: $('#form-city').value.trim(),
        latitude,
        longitude,
        players
      };

      const submitBtn = $('#submit-match-btn');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = isEditing ? 'Salvando alterações…' : 'Salvando…';
      }

      try {
        if (supabaseClient) {
          if (!state.adminUser || !state.databaseOnline) {
            $('#form-message').textContent = 'Entre na área do administrador para salvar partidas.';
            return;
          }
          if (isEditing) {
            const { data: updatedRows, error } = await supabaseClient
              .from('matches')
              .update({
                match_date: match.date,
                variant: match.variant,
                venue: match.venue,
                city: match.city,
                latitude: match.latitude,
                longitude: match.longitude,
                players: match.players
              })
              .eq('game', editingMatch.game)
              .eq('id', editingMatch.id)
              .select('id');
            if (error) {
              const isPerm = error.code === '42501' || /permission denied|row-level security/i.test(error.message || '');
              $('#form-message').textContent = isPerm
                ? 'Sem permissão de UPDATE no Supabase. Aplique a migração SQL de edição de partidas (20261210150000_admin_update_matches.sql).'
                : `Não consegui atualizar: ${error.message}`;
              return;
            }
            if (!updatedRows || !updatedRows.length) {
              $('#form-message').textContent = 'Nenhuma linha atualizada no Supabase. Verifique se a política de UPDATE do admin foi aplicada.';
              return;
            }
            const idx = state.seedMatches.findIndex((m) => m.game === editingMatch.game && String(m.id) === editingMatch.id);
            if (idx >= 0) state.seedMatches[idx] = match;
            else state.seedMatches.push(match);
            state.allMatches = BG.normalizeMatches([...state.seedMatches, ...state.localMatches]);
            BG.buildFilterOptions();
            BG.render();
            closeNewMatchPage();
            BG.showToast('Partida atualizada para todos os jogadores.');
          } else {
            const { date, ...dbMatch } = match;
            const { error } = await supabaseClient.from('matches').insert({ ...dbMatch, match_date: date });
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
          }
        } else {
          if (isEditing) {
            const localIdx = state.localMatches.findIndex((m) => m.game === editingMatch.game && String(m.id) === editingMatch.id);
            if (localIdx >= 0) {
              state.localMatches[localIdx] = match;
            } else {
              const seedIdx = state.seedMatches.findIndex((m) => m.game === editingMatch.game && String(m.id) === editingMatch.id);
              if (seedIdx >= 0) state.seedMatches[seedIdx] = match;
              state.localMatches.push(match);
            }
            BG.persistLocal();
            closeNewMatchPage();
            BG.showToast('Partida atualizada neste navegador.');
          } else {
            state.localMatches.push(match);
            BG.persistLocal();
            closeNewMatchPage();
            BG.showToast('Partida adicionada neste navegador. Exporte o histórico para compartilhar.');
          }
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = editingMatch ? 'Salvar alterações' : 'Salvar partida';
        }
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

    // Import JSON (restricted to Admin area)
    $('#import-file-input')?.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      if (supabaseClient && (!state.databaseOnline || !state.adminUser)) {
        BG.showToast('Entre na área do administrador para importar partidas.');
        return;
      }

      let imported;
      try {
        const text = await file.text();
        const raw = JSON.parse(text);
        const list = Array.isArray(raw)
          ? raw
          : (raw && typeof raw === 'object' && Array.isArray(raw.matches) ? raw.matches : [raw]);
        imported = BG.normalizeMatches(list);
      } catch (err) {
        BG.showToast(`Arquivo JSON inválido: ${err.message || 'verifique o formato.'}`);
        return;
      }

      if (!imported.length) {
        BG.showToast('Nenhuma partida válida encontrada no arquivo JSON.');
        return;
      }

      const existingKeys = new Set(state.allMatches.map((m) => `${m.game}:${m.id}`));
      const seenInFile = new Set();
      const newMatches = [];
      for (const m of imported) {
        const key = `${m.game}:${m.id}`;
        if (existingKeys.has(key) || seenInFile.has(key)) continue;
        seenInFile.add(key);
        const hasCoords = m.latitude !== null && m.longitude !== null;
        newMatches.push({
          ...m,
          latitude: hasCoords ? m.latitude : null,
          longitude: hasCoords ? m.longitude : null
        });
      }

      const skipped = imported.length - newMatches.length;
      if (!newMatches.length) {
        BG.showToast(`Nenhuma partida nova — todas as ${imported.length} partidas do arquivo já estão registradas.`);
        return;
      }

      const targetLabel = supabaseClient ? 'na base de dados' : 'neste navegador';
      const skipNote = skipped ? ` (${skipped} já existente${skipped === 1 ? '' : 's'} serão ignorada${skipped === 1 ? '' : 's'})` : '';
      if (!confirm(`Importar ${newMatches.length} nova${newMatches.length === 1 ? '' : 's'} partida${newMatches.length === 1 ? '' : 's'} ${targetLabel}?${skipNote}`)) {
        return;
      }

      if (supabaseClient) {
        if (!state.adminUser || !state.databaseOnline) {
          BG.showToast('Entre na área do administrador para importar partidas.');
          return;
        }
        const rows = newMatches.map(({ date, ...rest }) => ({ ...rest, match_date: date || '' }));
        const chunkSize = 50;
        let insertedCount = 0;
        for (let i = 0; i < rows.length; i += chunkSize) {
          const batch = rows.slice(i, i + chunkSize);
          const { error } = await supabaseClient.from('matches').insert(batch);
          if (error) {
            BG.showToast(`Erro ao importar (${insertedCount}/${rows.length} salvas): ${error.message}`);
            if (insertedCount > 0) {
              state.seedMatches.push(...newMatches.slice(0, insertedCount));
              state.allMatches = BG.normalizeMatches([...state.seedMatches, ...state.localMatches]);
              BG.buildFilterOptions();
              BG.render();
            }
            return;
          }
          insertedCount += batch.length;
        }

        // Also register any new player names in public.players if available
        if (state.playersTableAvailable) {
          const knownSet = new Set((BG.allKnownPlayers?.() || []).map((n) => n.toLocaleLowerCase('pt-BR')));
          const newPlayerNames = [...new Set(newMatches.flatMap((m) => m.players.map((p) => p.name.trim())).filter(Boolean))]
            .filter((name) => !knownSet.has(name.toLocaleLowerCase('pt-BR')));
          for (const name of newPlayerNames) {
            const { error: pErr } = await supabaseClient.from('players').insert({ name });
            if (!pErr || pErr.code === '23505') state.registeredPlayers.push(name);
          }
        }

        state.seedMatches.push(...newMatches);
        state.allMatches = BG.normalizeMatches([...state.seedMatches, ...state.localMatches]);
        BG.buildFilterOptions();
        BG.render();
        BG.showToast(`${newMatches.length} partida${newMatches.length === 1 ? '' : 's'} importada${newMatches.length === 1 ? '' : 's'} para a base de dados!`);
      } else {
        state.localMatches.push(...newMatches);
        BG.persistLocal();
        BG.showToast(`${newMatches.length} partida${newMatches.length === 1 ? '' : 's'} importada${newMatches.length === 1 ? '' : 's'} neste navegador!`);
      }
    });

    // Reset local browser data
    $('#reset-button')?.addEventListener('click', () => {
      if (!confirm('Apagar as partidas adicionais salvas neste navegador? O histórico integrado continuará disponível.')) return;
      localStorage.removeItem(BG.STORE_KEY);
      localStorage.removeItem(BG.LEGACY_STORE_KEY);
      location.reload();
    });

    // ======================================================================
    // SHARE MATCH CARD (PNG Canvas Generator + Native Share / WhatsApp)
    // ======================================================================
    let currentShareMatch = null;
    const shareDialog = $('#share-match-dialog');
    const shareCanvas = $('#share-match-canvas');

    function drawRoundRect(ctx, x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    function buildWhatsAppText(match) {
      const rank = match.players.slice().sort((a, b) => a.rank - b.rank || b.score - a.score);
      const dateFmt = match.date
        ? new Date(`${match.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
        : 'Sem data';
      const venue = [match.venue, match.city].filter(Boolean).join(' · ');
      const medals = ['🥇', '🥈', '🥉'];
      const variantPrefix = match.game === '7 Wonders' ? `Lado ${match.variant || 'A'}` : (match.variant || (match.game === 'Grand Austria Hotel' ? 'Base' : 'Padrão'));
      const lines = [
        `🎲 *MESA DE JOGOS — ${match.game}*`,
        `📅 ${dateFmt} · ${variantPrefix}`,
        ...(venue ? [`📍 ${venue}`] : []),
        '',
        ...rank.map((p, i) => {
          const badge = medals[i] || `${i + 1}º`;
          const extra = p.wonder ? ` _(${p.wonder})_` : '';
          return `${badge} ${p.won ? `*${p.name}*` : p.name}${extra} — *${p.score} pts*`;
        }),
        '',
        '📊 https://andersonfabiao.github.io/boardgames-dashboard'
      ];
      return lines.join('\n');
    }

    function renderMatchShareCanvas(match) {
      if (!shareCanvas) return;
      const rank = match.players.slice().sort((a, b) => a.rank - b.rank || b.score - a.score);
      const winners = rank.filter((p) => p.won);
      const primary = winners[0] || rank[0];
      const winnerNames = winners.length > 1 ? winners.map((w) => w.name).join(' & ') : (primary?.name || '—');

      const W = 1080;
      const rowH = 92;
      const rowGap = 16;
      const listStartY = 548;
      const listHeight = Math.max(1, rank.length) * (rowH + rowGap) - rowGap;
      const H = Math.max(1080, listStartY + listHeight + 132);
      shareCanvas.width = W;
      shareCanvas.height = H;

      const ctx = shareCanvas.getContext('2d');
      if (!ctx) return;

      const isWonders = match.game === '7 Wonders';
      const isAustria = match.game === 'Grand Austria Hotel';
      const palette = isWonders
        ? { bg1: '#261d12', bg2: '#110d09', accent: '#e0af52', accent2: '#f7db94', soft: 'rgba(224, 175, 82, 0.14)', border: 'rgba(224, 175, 82, 0.4)', ink: '#fff6e5', muted: '#c6b28e' }
        : isAustria
          ? { bg1: '#3a1417', bg2: '#150a0b', accent: '#e5a93c', accent2: '#d64541', soft: 'rgba(214, 69, 65, 0.18)', border: 'rgba(229, 169, 60, 0.42)', ink: '#fff8ee', muted: '#d2b79e' }
          : { bg1: '#143356', bg2: '#091321', accent: '#4aa3e3', accent2: '#2dd4bf', soft: 'rgba(74, 163, 227, 0.16)', border: 'rgba(125, 196, 232, 0.36)', ink: '#f8fbff', muted: '#9eb6ce' };

      // 1. Background radial gradient
      const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.18, 60, W * 0.5, H * 0.45, Math.max(W, H) * 0.8);
      bgGrad.addColorStop(0, palette.bg1);
      bgGrad.addColorStop(1, palette.bg2);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle top radial glow
      const halo = ctx.createRadialGradient(W * 0.5, 290, 20, W * 0.5, 290, 420);
      halo.addColorStop(0, palette.soft);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      // 2. Ornate outer frame
      drawRoundRect(ctx, 42, 42, W - 84, H - 84, 38);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 3. Header (Kicker + Game Title + Variant Pill)
      ctx.fillStyle = palette.accent;
      ctx.font = '700 24px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('MESA DE JOGOS  ·  PLACAR OFICIAL', 88, 120);

      ctx.fillStyle = palette.ink;
      const titleFont = (isWonders || isAustria) ? 'Cinzel, Georgia, serif' : '"Plus Jakarta Sans", -apple-system, sans-serif';
      const titleSize = match.game.length > 14 ? 54 : 66;
      ctx.font = `800 ${titleSize}px ${titleFont}`;
      ctx.fillText(match.game, 88, 192);

      // Variant pill top-right
      const variantText = isWonders ? `LADO ${match.variant || 'A'}` : (match.variant || (isAustria ? 'Base' : 'Padrão')).toUpperCase();
      ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, sans-serif';
      const pillW = Math.max(120, ctx.measureText(variantText).width + 44);
      const pillX = W - 88 - pillW;
      drawRoundRect(ctx, pillX, 92, pillW, 46, 23);
      ctx.fillStyle = palette.soft;
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = palette.accent2;
      ctx.textAlign = 'center';
      ctx.fillText(variantText, pillX + pillW / 2, 123);

      // Date & Venue line
      const dateFmt = match.date
        ? new Date(`${match.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
        : 'Sem data';
      const venueStr = [match.venue, match.city].filter(Boolean).join(', ');
      ctx.textAlign = 'left';
      ctx.fillStyle = palette.muted;
      ctx.font = '500 25px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(`${dateFmt}${venueStr ? `  ·  ${venueStr}` : ''}`, 88, 240);

      // 4. Winner Spotlight Card
      const heroY = 282;
      const heroH = 216;
      drawRoundRect(ctx, 84, heroY, W - 168, heroH, 28);
      const cardGrad = ctx.createLinearGradient(84, heroY, W - 84, heroY + heroH);
      cardGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      cardGrad.addColorStop(1, palette.soft);
      ctx.fillStyle = cardGrad;
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Crown glyph + winner label
      ctx.fillStyle = palette.accent;
      ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(winners.length > 1 ? '★  EMPATE NA LIDERANÇA' : '★  VENCEDOR DA PARTIDA', 124, heroY + 56);

      ctx.fillStyle = palette.ink;
      const wNameSize = winnerNames.length > 18 ? 42 : 54;
      ctx.font = `800 ${wNameSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
      ctx.fillText(winnerNames, 124, heroY + 128);

      const subLine = primary?.wonder
        ? `Maravilha: ${primary.wonder}  ·  ${rank.length} jogadores na mesa`
        : `${rank.length} jogadores na mesa`;
      ctx.fillStyle = palette.muted;
      ctx.font = '500 24px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(subLine, 124, heroY + 176);

      // Giant Score on right of spotlight box
      ctx.textAlign = 'right';
      ctx.fillStyle = palette.accent2;
      ctx.font = '800 92px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(String(primary?.score ?? 0), W - 124, heroY + 132);
      ctx.fillStyle = palette.muted;
      ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('PONTOS', W - 124, heroY + 172);

      // 5. Ranked Scoreboard List
      const maxScore = Math.max(...rank.map((p) => Math.max(1, p.score)), 1);
      rank.forEach((p, idx) => {
        const y = listStartY + idx * (rowH + rowGap);
        drawRoundRect(ctx, 84, y, W - 168, rowH, 20);
        ctx.fillStyle = p.won ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.04)';
        ctx.fill();
        ctx.strokeStyle = p.won ? palette.border : 'rgba(255, 255, 255, 0.09)';
        ctx.lineWidth = p.won ? 2 : 1;
        ctx.stroke();

        // Rank number
        ctx.textAlign = 'center';
        ctx.fillStyle = p.won ? palette.accent2 : palette.muted;
        ctx.font = '800 28px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(`${idx + 1}º`, 132, y + 56);

        // Player color dot/avatar
        const pColor = BG.getPlayerColor ? BG.getPlayerColor(p.name) : palette.accent;
        ctx.beginPath();
        ctx.arc(194, y + 46, 24, 0, Math.PI * 2);
        ctx.fillStyle = pColor;
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 23px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(p.name.charAt(0).toUpperCase(), 194, y + 54);

        // Name + Wonder
        ctx.textAlign = 'left';
        ctx.fillStyle = palette.ink;
        ctx.font = `${p.won ? '800' : '600'} 28px "Plus Jakarta Sans", -apple-system, sans-serif`;
        const label = p.wonder ? `${p.name}  ·  ${p.wonder}` : p.name;
        ctx.fillText(label, 238, y + 42);

        // Score bar
        const barX = 238;
        const barY = y + 58;
        const barMaxW = 540;
        drawRoundRect(ctx, barX, barY, barMaxW, 12, 6);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fill();
        const barW = Math.max(18, Math.round((Math.max(0, p.score) / maxScore) * barMaxW));
        drawRoundRect(ctx, barX, barY, barW, 12, 6);
        ctx.fillStyle = p.won ? palette.accent : pColor;
        ctx.fill();

        // Score readout right
        ctx.textAlign = 'right';
        ctx.fillStyle = p.won ? palette.accent2 : palette.ink;
        ctx.font = '800 32px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(`${p.score} pts`, W - 118, y + 57);
      });

      // 6. Footer watermark
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(84, H - 96);
      ctx.lineTo(W - 84, H - 96);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = palette.muted;
      ctx.font = '600 20px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('andersonfabiao.github.io/boardgames-dashboard', 88, H - 62);
      ctx.textAlign = 'right';
      ctx.fillStyle = palette.accent;
      ctx.font = '700 20px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('CADA JOGATINA VIRA HISTÓRIA!', W - 88, H - 62);
    }

    function canvasToPngBlob() {
      return new Promise((resolve) => {
        if (!shareCanvas) return resolve(null);
        shareCanvas.toBlob((blob) => resolve(blob), 'image/png', 1);
      });
    }

    function shareFileName(match) {
      const slug = String(match?.game || 'partida').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const d = match?.date || 'placar';
      return `placar-${slug}-${d}.png`;
    }

    async function downloadCurrentSharePng() {
      if (!currentShareMatch) return;
      const blob = await canvasToPngBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = shareFileName(currentShareMatch);
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      BG.showToast('Imagem PNG do placar salva!');
    }

    BG.views.openShareMatchDialog = (match) => {
      if (!shareDialog || !match) return;
      currentShareMatch = match;
      renderMatchShareCanvas(match);
      if (shareDialog.open) shareDialog.close();
      shareDialog.showModal();
    };

    $('#close-share-dialog')?.addEventListener('click', () => shareDialog?.close());
    shareDialog?.addEventListener('click', (event) => {
      if (event.target === shareDialog) shareDialog.close();
    });

    $('#share-native-btn')?.addEventListener('click', async () => {
      if (!currentShareMatch) return;
      const blob = await canvasToPngBlob();
      if (!blob) return;
      const file = new File([blob], shareFileName(currentShareMatch), { type: 'image/png' });
      const text = buildWhatsAppText(currentShareMatch);
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `Placar — ${currentShareMatch.game}`,
            text
          });
          BG.showToast('Placar compartilhado!');
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
      await downloadCurrentSharePng();
    });

    $('#share-download-btn')?.addEventListener('click', downloadCurrentSharePng);

    $('#share-whatsapp-btn')?.addEventListener('click', async () => {
      if (!currentShareMatch) return;
      const text = buildWhatsAppText(currentShareMatch);
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch (_) {}
      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.open(waUrl, '_blank', 'noopener');
      BG.showToast(copied ? 'Texto copiado e aberto para o WhatsApp!' : 'Resumo aberto para o WhatsApp!');
    });
  };
})();
