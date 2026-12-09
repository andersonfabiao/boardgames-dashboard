/* ==========================================================================
   MESA DE JOGOS — Modern Infographic Charts (Consistent Player Palette)
   ========================================================================== */

(() => {
  const BG = window.BG;
  if (!BG) return;
  const { $, $$, escapeHtml, number, formatDecimal, isCompactViewport, ICONS, CATEGORY_META, state } = BG;

  function makeHorizontalGradient(startColor, endColor) {
    return (context) => {
      const { ctx, chartArea } = context.chart;
      if (!chartArea) return startColor;
      const g = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
      g.addColorStop(0, startColor);
      g.addColorStop(1, endColor);
      return g;
    };
  }

  function makeVerticalGradient(topColor, bottomColor) {
    return (context) => {
      const { ctx, chartArea } = context.chart;
      if (!chartArea) return topColor;
      const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
      g.addColorStop(0, topColor);
      g.addColorStop(1, bottomColor);
      return g;
    };
  }

  function hexAlpha(hex, alphaHex) {
    if (!hex || !hex.startsWith('#') || hex.length !== 7) return hex;
    return `${hex}${alphaHex}`;
  }

  function median(values) {
    if (!values.length) return 0;
    const s = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function destroyChart(id) {
    if (state.chartInstances[id]) {
      state.chartInstances[id].destroy();
      delete state.chartInstances[id];
    }
  }

  function buildAnimationForType(type) {
    const pace = window.innerWidth < 768 ? 1.7 : 1;
    const tuned = (anim) => {
      if (pace === 1 || !anim) return anim;
      const out = { ...anim };
      if (Number.isFinite(anim.duration)) out.duration = Math.round(anim.duration * pace);
      if (typeof anim.delay === 'function') {
        const delay = anim.delay;
        out.delay = (ctx) => {
          const base = delay(ctx);
          return Number.isFinite(base) ? Math.round(base * pace) : 0;
        };
      }
      return out;
    };
    if (type === 'bar') {
      return tuned({
        duration: 640,
        easing: 'easeOutQuart',
        delay(ctx) {
          if (ctx.type !== 'data' || ctx.mode !== 'default') return 0;
          return Math.min(420, ctx.dataIndex * 42 + ctx.datasetIndex * 85);
        }
      });
    }
    if (type === 'line') {
      return tuned({
        duration: 720,
        easing: 'easeOutCubic',
        delay(ctx) {
          if (ctx.type !== 'data' || ctx.mode !== 'default') return 0;
          return Math.min(460, ctx.dataIndex * 22 + ctx.datasetIndex * 70);
        }
      });
    }
    if (type === 'doughnut' || type === 'polarArea') {
      return tuned({
        animateRotate: true,
        animateScale: true,
        duration: 700,
        easing: 'easeOutQuart'
      });
    }
    if (type === 'radar') {
      return tuned({
        duration: 680,
        easing: 'easeOutQuart'
      });
    }
    if (type === 'bubble') {
      return tuned({
        duration: 640,
        easing: 'easeOutBack',
        delay(ctx) {
          if (ctx.type !== 'data' || ctx.mode !== 'default') return 0;
          return Math.min(450, ctx.dataIndex * 55);
        }
      });
    }
    return tuned({ duration: 540, easing: 'easeOutQuart' });
  }

  function drawChart(id, type, data, options, plugins = [], ariaSummary = '') {
    const canvas = $(`#${id}`);
    if (!canvas || typeof Chart === 'undefined') return null;
    if (ariaSummary) canvas.setAttribute('aria-label', ariaSummary);
    destroyChart(id);
    const finalOpts = {
      ...options,
      animation: options.animation ?? buildAnimationForType(type),
      transitions: {
        active: { animation: { duration: 220 } },
        ...(options.transitions || {})
      }
    };
    state.chartInstances[id] = new Chart(canvas, { type, data, options: finalOpts, plugins });
    return state.chartInstances[id];
  }

  function makeChartStyles(theme) {
    const compact = isCompactViewport();
    return {
      tooltip: {
        backgroundColor: theme.tooltipBg,
        titleColor: theme.tooltipTitle,
        bodyColor: theme.tooltipBody,
        borderColor: theme.tooltipBorder,
        borderWidth: 1,
        padding: 11,
        cornerRadius: 10,
        displayColors: true,
        boxPadding: 4,
        titleFont: { family: 'Plus Jakarta Sans', weight: '700', size: 11.5 },
        bodyFont: { family: 'Plus Jakarta Sans', size: 11 }
      },
      xTicks: {
        color: theme.muted,
        font: { family: 'Plus Jakarta Sans', size: compact ? 9.5 : 10.5 },
        maxTicksLimit: compact ? 4 : 7
      },
      yTicks: {
        color: theme.text,
        font: { family: 'Plus Jakarta Sans', size: compact ? 10 : 11, weight: '600' }
      }
    };
  }

  function dimColor(color) {
    if (typeof color !== 'string') return color;
    if (color.startsWith('#') && color.length === 7) return hexAlpha(color, '33');
    if (color.startsWith('rgba(')) return color.replace(/[\d.]+\)$/, '0.2)');
    if (color.startsWith('rgb(')) return color.replace('rgb(', 'rgba(').replace(')', ', 0.2)');
    return color;
  }

  // Clickable chip legend synced with a Chart.js instance (+ interactive hover highlight)
  function buildChipLegend(containerId, items, chartInstance, mode = 'dataset') {
    const box = $(`#${containerId}`);
    if (!box) return;
    box.innerHTML = items.map((item, idx) => `
      <button type="button" class="legend-chip" data-idx="${idx}" aria-pressed="true">
        <span class="legend-swatch" style="background:${item.color}"></span>
        <span>${escapeHtml(item.label)}</span>
      </button>
    `).join('');

    const restoreDatasetFocus = () => {
      if (!chartInstance || !chartInstance.canvas?.isConnected) return;
      chartInstance.data.datasets.forEach((ds) => {
        if (ds._origBorderColor !== undefined) ds.borderColor = ds._origBorderColor;
        if (ds._origBorderWidth !== undefined) ds.borderWidth = ds._origBorderWidth;
      });
      chartInstance.update('none');
    };

    box.querySelectorAll('.legend-chip').forEach((btn) => {
      const idx = Number(btn.dataset.idx);

      btn.addEventListener('pointerenter', () => {
        if (!chartInstance || !chartInstance.canvas?.isConnected) return;
        if (mode === 'dataset') {
          if (!chartInstance.isDatasetVisible(idx)) return;
          chartInstance.data.datasets.forEach((ds, i) => {
            if (ds._origBorderColor === undefined) ds._origBorderColor = ds.borderColor;
            if (ds._origBorderWidth === undefined) ds._origBorderWidth = ds.borderWidth ?? 2;
            if (i === idx) {
              ds.borderColor = ds._origBorderColor;
              ds.borderWidth = Math.max(3.4, ds._origBorderWidth + 1.2);
            } else {
              ds.borderColor = dimColor(ds._origBorderColor);
              ds.borderWidth = Math.max(1.2, ds._origBorderWidth - 0.5);
            }
          });
          chartInstance.update('none');
        } else {
          if (!chartInstance.getDataVisibility(idx)) return;
          chartInstance.setActiveElements([{ datasetIndex: 0, index: idx }]);
          chartInstance.tooltip?.setActiveElements([{ datasetIndex: 0, index: idx }], { x: 0, y: 0 });
          chartInstance.update();
        }
      });

      btn.addEventListener('pointerleave', () => {
        if (!chartInstance || !chartInstance.canvas?.isConnected) return;
        if (mode === 'dataset') {
          restoreDatasetFocus();
        } else {
          chartInstance.setActiveElements([]);
          chartInstance.tooltip?.setActiveElements([], { x: 0, y: 0 });
          chartInstance.update();
        }
      });

      btn.addEventListener('click', () => {
        if (!chartInstance || !chartInstance.canvas?.isConnected) return;
        if (mode === 'dataset') {
          restoreDatasetFocus();
          const vis = chartInstance.isDatasetVisible(idx);
          chartInstance.setDatasetVisibility(idx, !vis);
          btn.classList.toggle('is-muted', vis);
          btn.setAttribute('aria-pressed', String(!vis));
        } else {
          chartInstance.toggleDataVisibility(idx);
          const nowVis = chartInstance.getDataVisibility(idx);
          btn.classList.toggle('is-muted', !nowVis);
          btn.setAttribute('aria-pressed', String(nowVis));
        }
        chartInstance.update();
      });
    });
  }

  // ========================================================================
  // CHART.JS PLUGINS
  // ========================================================================

  const centerLabelPlugin = {
    id: 'centerLabel',
    afterDraw(chart, args, opts) {
      if (opts?.value === undefined || opts?.value === null) return;
      const { ctx, chartArea } = chart;
      if (!chartArea) return;
      const x = (chartArea.left + chartArea.right) / 2;
      const y = (chartArea.top + chartArea.bottom) / 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = opts.numberColor || '#0f4c81';
      ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(String(opts.value), x, y - 7);
      ctx.fillStyle = opts.labelColor || '#64748b';
      ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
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
        if (opts.datasetIndex !== undefined && opts.datasetIndex !== null && Number(opts.datasetIndex) !== datasetIndex) return;
        const meta = chart.getDatasetMeta(datasetIndex);
        if (meta.hidden) return;
        meta.data.forEach((bar, dataIndex) => {
          const raw = dataset.data[dataIndex];
          if (raw === null || raw === undefined) return;
          const label = typeof opts.formatter === 'function'
            ? opts.formatter(raw, { datasetIndex, dataIndex })
            : String(raw);
          if (!label) return;
          ctx.fillStyle = opts.color || '#1e293b';
          ctx.fillText(label, Math.max(bar.x, chartArea.left) + (opts.offset ?? 6), bar.y);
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
      ctx.fillStyle = opts.color || '#1e293b';
      meta.data.forEach((bar, idx) => {
        const val = chart.data.datasets[opts.datasetIndex ?? 0].data[idx];
        if (val === null || val === undefined) return;
        ctx.fillText(String(val), bar.x, bar.y - 5);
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
      ctx.strokeStyle = opts.lineColor || 'rgba(213, 94, 0, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, chartArea.top);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();
      ctx.setLineDash([]);

      if (opts.label) {
        ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(opts.label).width;
        const bw = tw + 12;
        const bh = 18;
        const bx = Math.max(chartArea.left, Math.min(chartArea.right - bw, x - bw / 2));
        const by = Math.max(2, chartArea.top - bh - 4);
        ctx.fillStyle = opts.badgeBg || '#d55e00';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 5);
        else ctx.rect(bx, by, bw, bh);
        ctx.fill();
        ctx.fillStyle = opts.badgeText || '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(opts.label, bx + bw / 2, by + bh / 2 + 0.5);
      }
      ctx.restore();
    }
  };

  const dumbbellDotsPlugin = {
    id: 'dumbbellDots',
    afterDatasetsDraw(chart, args, opts) {
      if (!opts?.enabled || !Array.isArray(opts.items)) return;
      const { ctx, scales } = chart;
      const xScale = scales.x;
      const meta = chart.getDatasetMeta(0);
      if (!xScale || !meta) return;
      const compact = isCompactViewport();
      ctx.save();
      opts.items.forEach((p, idx) => {
        const bar = meta.data[idx];
        if (!bar) return;
        const y = bar.y;
        const xMin = xScale.getPixelForValue(p.worst);
        const xAvg = xScale.getPixelForValue(p.average);
        const xMax = xScale.getPixelForValue(p.best);
        const playerColor = BG.getPlayerColor(p.name);

        // Min hollow dot
        ctx.beginPath();
        ctx.arc(xMin, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = opts.surface;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = opts.minColor;
        ctx.stroke();

        // Max dot
        ctx.beginPath();
        ctx.arc(xMax, y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = opts.maxColor;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = opts.surface;
        ctx.stroke();

        // Avg prominent dot in player's signature color
        ctx.beginPath();
        ctx.arc(xAvg, y, 6.2, 0, Math.PI * 2);
        ctx.fillStyle = playerColor;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = opts.surface;
        ctx.stroke();

        if (!compact) {
          ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
          ctx.fillStyle = opts.textColor;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(formatDecimal(p.average, 1), xMax + 8, y);
        }
      });
      ctx.restore();
    }
  };

  const quadrantBubblePlugin = {
    id: 'quadrantBubble',
    beforeDatasetsDraw(chart, args, opts) {
      if (!opts?.enabled) return;
      const { ctx, chartArea, scales } = chart;
      if (!chartArea || !scales.x || !scales.y) return;
      const cx = scales.x.getPixelForValue(opts.midX);
      const cy = scales.y.getPixelForValue(opts.midY);
      ctx.save();
      ctx.strokeStyle = opts.lineColor;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      if (cx >= chartArea.left && cx <= chartArea.right) {
        ctx.beginPath(); ctx.moveTo(cx, chartArea.top); ctx.lineTo(cx, chartArea.bottom); ctx.stroke();
      }
      if (cy >= chartArea.top && cy <= chartArea.bottom) {
        ctx.beginPath(); ctx.moveTo(chartArea.left, cy); ctx.lineTo(chartArea.right, cy); ctx.stroke();
      }
      ctx.setLineDash([]);
      if (!isCompactViewport()) {
        ctx.font = '700 8.5px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = opts.labelColor;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'right';
        ctx.fillText('VETERANOS DOMINANTES', chartArea.right - 6, chartArea.top + 6);
        ctx.textAlign = 'left';
        ctx.fillText('ALTA EFICIÊNCIA', chartArea.left + 6, chartArea.top + 6);
        ctx.textBaseline = 'bottom';
        ctx.fillText('ESPORÁDICOS', chartArea.left + 6, chartArea.bottom - 6);
        ctx.textAlign = 'right';
        ctx.fillText('FREQUENTES', chartArea.right - 6, chartArea.bottom - 6);
      }
      ctx.restore();
    },
    afterDatasetsDraw(chart, args, opts) {
      if (!opts?.enabled || !Array.isArray(opts.items)) return;
      const { ctx, chartArea } = chart;
      const meta = chart.getDatasetMeta(0);
      if (!meta || !chartArea) return;
      const compact = isCompactViewport();
      // On compact screens label top 5 key players to avoid clutter
      const maxLabels = compact ? 5 : opts.items.length;
      ctx.save();
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const placed = [];

      meta.data.forEach((pt, idx) => {
        if (idx >= maxLabels) return;
        const item = opts.items[idx];
        if (!item) return;
        const r = pt.options?.radius || 10;
        const textW = ctx.measureText(item.name).width + 6;
        const textH = 13;
        const candidates = [
          [pt.x, pt.y - r - 9],
          [pt.x, pt.y + r + 9],
          [pt.x + r + textW / 2 + 4, pt.y],
          [pt.x - r - textW / 2 - 4, pt.y]
        ];
        let chosen = candidates[0];
        for (const [cx, cy] of candidates) {
          const lx = Math.max(chartArea.left + textW / 2 + 2, Math.min(chartArea.right - textW / 2 - 2, cx));
          const ly = Math.max(chartArea.top + 8, Math.min(chartArea.bottom - 8, cy));
          const overlaps = placed.some((b) => Math.abs(b.x - lx) < (b.w + textW) / 2 && Math.abs(b.y - ly) < (b.h + textH) / 2);
          if (!overlaps) { chosen = [lx, ly]; break; }
        }
        const lx = Math.max(chartArea.left + textW / 2 + 2, Math.min(chartArea.right - textW / 2 - 2, chosen[0]));
        const ly = Math.max(chartArea.top + 8, Math.min(chartArea.bottom - 8, chosen[1]));
        placed.push({ x: lx, y: ly, w: textW, h: textH });
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = opts.surface;
        ctx.lineJoin = 'round';
        ctx.strokeText(item.name, lx, ly);
        ctx.fillStyle = opts.textColor;
        ctx.fillText(item.name, lx, ly);
      });
      ctx.restore();
    }
  };

  function makeDoughnut(id, labels, values, colors, total, centerLabel, theme, styles, legendId, ariaSummary) {
    const sum = values.reduce((a, b) => a + b, 0);
    const chart = drawChart(
      id,
      'doughnut',
      {
        labels,
        datasets: [{
          data: values,
          backgroundColor: colors,
          borderColor: theme.surface,
          borderWidth: 3,
          hoverOffset: 8
        }]
      },
      {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '70%',
        plugins: {
          legend: { display: false },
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
            label: centerLabel,
            numberColor: theme.centerNumber,
            labelColor: theme.centerLabel
          }
        }
      },
      [centerLabelPlugin],
      ariaSummary
    );
    if (legendId) {
      buildChipLegend(legendId, labels.map((l, i) => ({ label: `${l} (${values[i]})`, color: colors[i] })), chart, 'index');
    }
    return chart;
  }

  // ========================================================================
  // TAB 1: VISÃO GERAL
  // ========================================================================

  BG.charts.renderOverviewTab = (matches, person) => {
    const theme = BG.getThemeConfig();
    const styles = makeChartStyles(theme);
    const compact = isCompactViewport();
    const summaries = BG.playerSummary(matches);
    const allRows = matches.flatMap((m) => m.players);
    const overallWinRate = allRows.length ? (allRows.filter((p) => p.won).length / allRows.length) * 100 : 0;

    destroyChart('ranking-chart');
    destroyChart('trend-chart');
    destroyChart('win-share-chart');
    destroyChart('bubble-chart');

    // 1. Vitórias e partidas por jogador (consistent player color on wins bar + leader badge)
    const rankingList = summaries.slice().sort((a, b) => b.wins - a.wins || b.played - a.played || b.average - a.average);
    const rankLeader = rankingList[0];
    const badgeEl = $('#wins-leader-badge');
    if (badgeEl) {
      badgeEl.innerHTML = rankLeader
        ? `${ICONS.crown}<span>1º ${escapeHtml(rankLeader.name)} (${rankLeader.wins})</span>`
        : 'Sem dados';
    }
    const rankCanvas = $('#ranking-chart');
    if (rankCanvas?.parentElement) {
      rankCanvas.parentElement.style.height = `${Math.max(250, rankingList.length * 32)}px`;
    }

    const drawRanking = () => drawChart(
      'ranking-chart',
      'bar',
      {
        labels: rankingList.map((p, i) => `${i === 0 ? '1º ' : ''}${p.name}`),
        datasets: [
          {
            label: 'Vitórias',
            data: rankingList.map((p) => p.wins),
            backgroundColor: rankingList.map((p) => BG.getPlayerColor(p.name)),
            borderRadius: 99,
            barPercentage: 0.78,
            categoryPercentage: 0.78
          },
          {
            label: 'Partidas',
            data: rankingList.map((p) => p.played),
            backgroundColor: theme.track,
            borderRadius: 99,
            barPercentage: 0.78,
            categoryPercentage: 0.78
          }
        ]
      },
      {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: compact ? 28 : 42 } },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { usePointStyle: true, boxWidth: 8, color: theme.muted, font: { family: 'Plus Jakarta Sans', size: 10.5, weight: '600' } }
          },
          tooltip: {
            ...styles.tooltip,
            callbacks: {
              afterBody(items) {
                const p = rankingList[items[0]?.dataIndex];
                if (!p) return '';
                return [`Aproveitamento: ${formatDecimal(p.winRate, 1)}%`, `Média: ${formatDecimal(p.average, 1)} pts (Rec: ${p.best})`];
              }
            }
          },
          barValueLabel: {
            enabled: true,
            datasetIndex: 0,
            color: theme.text,
            font: compact ? '700 9px "Plus Jakarta Sans", sans-serif' : '700 10.5px "Plus Jakarta Sans", sans-serif',
            offset: compact ? 4 : 6,
            formatter: (v) => String(v)
          }
        },
        scales: {
          x: { beginAtZero: true, ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
          y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
        }
      },
      [barValueLabelPlugin],
      rankLeader ? `Vitórias por jogador: ${rankLeader.name} lidera com ${rankLeader.wins} vitórias em ${rankLeader.played} partidas.` : 'Sem dados de vitórias.'
    );

    // 2. Taxa de aproveitamento (barras com trilho de fundo; padrão >= 5 jogos + selo "mín. 5 jogos")
    let winrateList = summaries.filter((p) => p.played >= state.winrateMinGames);
    const fellBack = winrateList.length === 0 && summaries.length > 0;
    if (fellBack) winrateList = summaries.slice();
    winrateList.sort((a, b) => b.winRate - a.winRate || b.wins - a.wins);

    const minBadge = $('#winrate-min-badge');
    if (minBadge) {
      minBadge.classList.toggle('hidden', state.winrateMinGames <= 1 || fellBack);
      minBadge.textContent = `mín. ${state.winrateMinGames} jogos`;
    }
    const winrateBars = $('#winrate-bars');
    if (winrateBars) {
      winrateBars.innerHTML = winrateList.length
        ? winrateList.map((p, i) => {
            const color = BG.getPlayerColor(p.name);
            return `
              <div class="metric-row">
                <div class="metric-row-head">
                  <span class="metric-name">
                    ${i === 0 ? `<span style="color:${color}">${ICONS.crown}</span>` : `<span>${i + 1}º</span>`}
                    <span>${escapeHtml(p.name)}</span>
                    <small>(${p.wins}/${p.played})</small>
                  </span>
                  <span class="metric-val"><strong data-count-up="${p.winRate.toFixed(1)}" data-decimals="1" data-suffix="%" data-duration="1450" data-delay="${i * 60}">${formatDecimal(p.winRate, 1)}%</strong></span>
                </div>
                <div class="meter-track" role="progressbar" aria-valuenow="${p.winRate.toFixed(1)}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(p.name)}: ${formatDecimal(p.winRate, 1)}% de aproveitamento">
                  <div class="meter-fill" style="--target-w:${Math.min(100, p.winRate).toFixed(1)}%;--row-i:${i};background:${color}"></div>
                </div>
              </div>
            `;
          }).join('')
        : '<div class="chart-empty">Sem partidas suficientes neste filtro.</div>';
    }
    const winrateNote = $('#winrate-note');
    if (winrateNote) {
      winrateNote.textContent = `Média geral da mesa: ${formatDecimal(overallWinRate, 1)}% de aproveitamento.`;
    }

    // 3. Evolução das pontuações (linhas suaves, área em gradiente, pontos só no hover, chips clicáveis)
    const ordered = state.trendWindow === 'all' ? matches.slice() : matches.slice(-20);
    const activeByGames = summaries.slice().sort((a, b) => b.played - a.played).map((p) => p.name);
    const people = person === 'all' ? activeByGames.slice(0, 6) : [person];
    const singlePlayer = people.length === 1;
    const labels = ordered.map((m) => m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '—');

    const trendSets = people.map((name) => {
      const color = BG.getPlayerColor(name);
      return {
        label: name,
        data: ordered.map((m) => m.players.find((p) => p.name === name)?.score ?? null),
        borderColor: color,
        backgroundColor: singlePlayer ? makeVerticalGradient(hexAlpha(color, '38'), hexAlpha(color, '00')) : 'transparent',
        fill: singlePlayer ? 'origin' : false,
        pointRadius: 0,
        pointHoverRadius: 6,
        pointHitRadius: 16,
        pointBackgroundColor: theme.surface,
        pointBorderWidth: 2.5,
        borderWidth: singlePlayer ? 2.8 : 2.1,
        tension: 0.36,
        spanGaps: true
      };
    }).filter((ds) => ds.data.some((v) => v !== null));

    if (ordered.length > 0) {
      const avgSeries = ordered.map((m, i) => {
        const win = ordered.slice(Math.max(0, i - 4), i + 1);
        const sc = win.flatMap((x) => x.players.map((p) => p.score));
        return sc.length ? Number((sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(1)) : null;
      });
      trendSets.push({
        label: 'Média móvel (5 jogos)',
        data: avgSeries,
        borderColor: theme.text,
        backgroundColor: singlePlayer ? 'transparent' : makeVerticalGradient(theme.areaTop, theme.areaBottom),
        fill: singlePlayer ? false : 'origin',
        borderWidth: 2.2,
        borderDash: [5, 4],
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHitRadius: 14,
        tension: 0.36,
        spanGaps: true
      });
    }

    const drawTrend = () => {
      const trendChart = drawChart(
        'trend-chart',
        'line',
        { labels, datasets: trendSets },
        {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              ...styles.tooltip,
              callbacks: {
                title(items) {
                  const m = ordered[items[0]?.dataIndex];
                  if (!m) return '';
                  const d = m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Sem data';
                  return `${d}${m.venue ? ' · ' + m.venue : ''}`;
                }
              }
            }
          },
          scales: {
            x: { ticks: { ...styles.xTicks, maxTicksLimit: compact ? 5 : 8 }, grid: { display: false }, border: { display: false } },
            y: { ticks: { ...styles.xTicks, maxTicksLimit: 5 }, grid: { color: theme.grid }, border: { display: false } }
          }
        },
        [],
        `Evolução das pontuações nas ${ordered.length} partidas exibidas.`
      );
      buildChipLegend('trend-legend', trendSets.map((ds) => ({ label: ds.label, color: ds.borderColor })), trendChart, 'dataset');
    };

    // 4. Fatias da vitória (Donut fino com total no centro + alternância Total / Eficiência)
    const isWonders = state.activeGame === '7 Wonders';
    const sharePrimaryBtn = $('#share-btn-primary');
    const shareSecondaryBtn = $('#share-btn-secondary');
    if (sharePrimaryBtn) sharePrimaryBtn.textContent = isWonders ? 'Eficiência (%)' : 'Total';
    if (shareSecondaryBtn) shareSecondaryBtn.textContent = isWonders ? 'Total' : 'Eficiência (%)';

    let drawShare = () => {};

    if (isWonders) {
      const wMap = new Map();
      for (const m of matches) {
        for (const p of m.players) {
          if (!p.wonder) continue;
          const w = wMap.get(p.wonder) || { name: p.wonder, played: 0, wins: 0, sum: 0 };
          w.played++; if (p.won) w.wins++; w.sum += p.score;
          wMap.set(p.wonder, w);
        }
      }
      const wList = [...wMap.values()].map((w) => ({ ...w, wr: w.played ? (w.wins / w.played) * 100 : 0, avg: w.played ? w.sum / w.played : 0 }));
      if (state.shareViewMode === 'primary') {
        wList.sort((a, b) => b.wr - a.wr);
        $('#share-kicker').textContent = 'MARAVILHAS CAMPEÃS';
        $('#share-title').textContent = 'Eficiência das maravilhas (%)';
        $('#share-subtitle').textContent = 'Taxa de vitória real de cada maravilha';
        const colors = wList.map((_, i) => theme.palette[i % theme.palette.length]);
        drawShare = () => {
          const chart = drawChart(
            'win-share-chart',
            'polarArea',
            {
              labels: wList.map((w) => w.name),
              datasets: [{ data: wList.map((w) => Number(w.wr.toFixed(1))), backgroundColor: colors.map((c) => hexAlpha(c, 'cc')), borderColor: theme.surface, borderWidth: 2, hoverOffset: 7 }]
            },
            {
              responsive: true,
              maintainAspectRatio: false,
              scales: { r: { beginAtZero: true, grid: { color: theme.grid }, angleLines: { color: theme.grid }, ticks: { display: false } } },
              plugins: {
                legend: { display: false },
                tooltip: { ...styles.tooltip, callbacks: { label: (ctx) => { const w = wList[ctx.dataIndex]; return [` ${formatDecimal(w.wr, 1)}% (${w.wins}/${w.played})`, ` Média: ${formatDecimal(w.avg, 1)} pts`]; } } }
              }
            },
            [],
            wList[0] ? `Eficiência das maravilhas: ${wList[0].name} lidera com ${formatDecimal(wList[0].wr, 1)}%.` : 'Eficiência das maravilhas.'
          );
          buildChipLegend('share-legend', wList.map((w, i) => ({ label: `${w.name} ${formatDecimal(w.wr, 0)}%`, color: colors[i] })), chart, 'index');
        };
      } else {
        wList.sort((a, b) => b.wins - a.wins);
        $('#share-kicker').textContent = 'MARAVILHAS CAMPEÃS';
        $('#share-title').textContent = 'Total de vitórias por maravilha';
        $('#share-subtitle').textContent = 'Vitórias absolutas por monumento';
        const totalW = wList.reduce((s, w) => s + w.wins, 0);
        const colors = wList.map((_, i) => theme.palette[i % theme.palette.length]);
        drawShare = () => makeDoughnut('win-share-chart', wList.map((w) => w.name), wList.map((w) => w.wins), colors, totalW, 'vitórias', theme, styles, 'share-legend', `Total de vitórias por maravilha: ${totalW} vitórias.`);
      }
    } else {
      const winners = summaries.filter((p) => p.wins > 0).sort((a, b) => b.wins - a.wins);
      const colors = winners.map((p) => BG.getPlayerColor(p.name));
      if (state.shareViewMode === 'primary') {
        $('#share-kicker').textContent = 'FATIAS DA VITÓRIA';
        $('#share-title').textContent = 'Vitórias por jogador';
        $('#share-subtitle').textContent = 'Participação de cada jogador no total de vitórias';
        const totalW = winners.reduce((s, p) => s + p.wins, 0);
        drawShare = () => makeDoughnut('win-share-chart', winners.map((p) => p.name), winners.map((p) => p.wins), colors, totalW, 'vitórias', theme, styles, 'share-legend', `Vitórias por jogador: ${totalW} vitórias distribuídas.`);
      } else {
        const eff = summaries.filter((p) => p.played >= 5).sort((a, b) => b.winRate - a.winRate);
        const list = eff.length ? eff : winners;
        const effColors = list.map((p) => BG.getPlayerColor(p.name));
        $('#share-kicker').textContent = 'EFICIÊNCIA RELATIVA';
        $('#share-title').textContent = 'Aproveitamento por jogador (%)';
        $('#share-subtitle').textContent = 'Área polar proporcional à taxa de vitória (mín. 5 jogos)';
        drawShare = () => {
          const chart = drawChart(
            'win-share-chart',
            'polarArea',
            {
              labels: list.map((p) => p.name),
              datasets: [{ data: list.map((p) => Number(p.winRate.toFixed(1))), backgroundColor: effColors.map((c) => hexAlpha(c, 'cc')), borderColor: theme.surface, borderWidth: 2, hoverOffset: 7 }]
            },
            {
              responsive: true,
              maintainAspectRatio: false,
              scales: { r: { beginAtZero: true, grid: { color: theme.grid }, angleLines: { color: theme.grid }, ticks: { display: false } } },
              plugins: { legend: { display: false }, tooltip: { ...styles.tooltip, callbacks: { label: (ctx) => ` ${list[ctx.dataIndex].name}: ${formatDecimal(ctx.parsed.r, 1)}%` } } }
            },
            [],
            list[0] ? `Eficiência: ${list[0].name} lidera com ${formatDecimal(list[0].winRate, 1)}%.` : 'Eficiência por jogador.'
          );
          buildChipLegend('share-legend', list.map((p, i) => ({ label: `${p.name} ${formatDecimal(p.winRate, 0)}%`, color: effColors[i] })), chart, 'index');
        };
      }
    }

    // 5. Quadrante Volume × Eficiência (bolhas com medianas pontilhadas)
    const bubbleItems = summaries.slice().sort((a, b) => b.played - a.played);
    const medX = median(bubbleItems.map((p) => p.played));
    const medY = median(bubbleItems.map((p) => p.winRate));
    const minAvg = bubbleItems.length ? Math.min(...bubbleItems.map((p) => p.average)) : 0;
    const maxAvg = bubbleItems.length ? Math.max(...bubbleItems.map((p) => p.average)) : 1;
    const avgSpan = maxAvg - minAvg || 1;
    const maxX = bubbleItems.length ? Math.max(...bubbleItems.map((p) => p.played)) : 10;
    const maxY = bubbleItems.length ? Math.max(45, ...bubbleItems.map((p) => p.winRate)) : 50;

    const drawBubble = () => drawChart(
      'bubble-chart',
      'bubble',
      {
        datasets: [{
          label: 'Jogadores',
          data: bubbleItems.map((p) => ({
            x: p.played,
            y: Number(p.winRate.toFixed(1)),
            r: Math.round((compact ? 7 : 9) + ((p.average - minAvg) / avgSpan) * (compact ? 9 : 12))
          })),
          backgroundColor: bubbleItems.map((p) => hexAlpha(BG.getPlayerColor(p.name), 'cc')),
          hoverBackgroundColor: bubbleItems.map((p) => BG.getPlayerColor(p.name)),
          borderColor: theme.surface,
          borderWidth: 2,
          hoverRadius: 5
        }]
      },
      {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 18, right: 16 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...styles.tooltip,
            callbacks: {
              title: (items) => bubbleItems[items[0]?.dataIndex]?.name || '',
              label: (ctx) => {
                const p = bubbleItems[ctx.dataIndex];
                return [` Partidas: ${p.played} · Vitórias: ${p.wins}`, ` Aproveitamento: ${formatDecimal(p.winRate, 1)}%`, ` Média: ${formatDecimal(p.average, 1)} pts`];
              }
            }
          },
          quadrantBubble: {
            enabled: bubbleItems.length > 0,
            midX: medX,
            midY: medY,
            items: bubbleItems,
            surface: theme.surface,
            lineColor: theme.grid.replace('0.08', '0.32').replace('0.12', '0.34'),
            labelColor: theme.muted,
            textColor: theme.text
          }
        },
        scales: {
          x: { beginAtZero: true, suggestedMax: Math.ceil((maxX + 5) / 5) * 5, title: { display: true, text: 'Partidas', color: theme.muted, font: { size: 10, weight: '600' } }, ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
          y: { beginAtZero: true, suggestedMax: Math.min(100, Math.ceil((maxY + 10) / 10) * 10), title: { display: true, text: 'Aproveitamento (%)', color: theme.muted, font: { size: 10, weight: '600' } }, ticks: { ...styles.xTicks, callback: (v) => `${v}%` }, grid: { color: theme.grid }, border: { display: false } }
        }
      },
      [quadrantBubblePlugin],
      `Quadrante volume por eficiência com medianas em ${formatDecimal(medX, 0)} partidas e ${formatDecimal(medY, 1)}% de aproveitamento.`
    );

    BG.schedulePanelReveals('overview', [
      ['ranking-chart', drawRanking],
      ['trend-chart', drawTrend],
      ['win-share-chart', drawShare],
      ['bubble-chart', drawBubble]
    ]);
  };

  // ========================================================================
  // TAB 2: DESEMPENHO
  // ========================================================================

  BG.charts.renderPerformanceTab = (matches, person) => {
    const theme = BG.getThemeConfig();
    const styles = makeChartStyles(theme);
    const compact = isCompactViewport();
    const summaries = BG.playerSummary(matches);
    const allRows = matches.flatMap((m) => m.players);
    const overallAvg = allRows.length ? allRows.reduce((s, p) => s + p.score, 0) / allRows.length : 0;

    destroyChart('score-chart');
    destroyChart('score-share-chart');

    // 1. Faixa de pontuação (Dumbbell / Média)
    const scoreList = summaries.slice().sort((a, b) => b.average - a.average || b.best - a.best);
    const scoreCanvas = $('#score-chart');
    if (scoreCanvas?.parentElement) scoreCanvas.parentElement.style.height = `${Math.max(250, scoreList.length * 32)}px`;
    const scoreNote = $('#score-note');
    let drawScore = () => {};

    if (state.scoreViewMode === 'dumbbell') {
      if (scoreNote) scoreNote.textContent = `Círculo vazio: mínima · Ponto colorido: média · Ponta: recorde · Tracejado: média geral (${formatDecimal(overallAvg, 1)} pts).`;
      const minFloor = scoreList.length ? Math.max(0, Math.floor((Math.min(...scoreList.map((p) => p.worst)) - 6) / 10) * 10) : 0;
      const maxCeil = scoreList.length ? Math.ceil((Math.max(...scoreList.map((p) => p.best)) + 10) / 10) * 10 : 100;

      drawScore = () => drawChart(
        'score-chart',
        'bar',
        {
          labels: scoreList.map((p, i) => `${i + 1}º ${p.name}`),
          datasets: [{
            label: 'Amplitude',
            data: scoreList.map((p) => [p.worst, p.best]),
            backgroundColor: theme.dumbbellTrack,
            borderRadius: 99,
            borderSkipped: false,
            barThickness: 5
          }]
        },
        {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { right: compact ? 16 : 46, top: 24 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              ...styles.tooltip,
              callbacks: {
                label: (ctx) => ` Média: ${formatDecimal(scoreList[ctx.dataIndex].average, 1)} pts`,
                afterLabel: (ctx) => {
                  const p = scoreList[ctx.dataIndex];
                  return [` Mínima: ${p.worst} · Recorde: ${p.best}`, ` Amplitude: ${p.best - p.worst} pts (${p.played} jogos)`];
                }
              }
            },
            dumbbellDots: { enabled: true, items: scoreList, surface: theme.surface, minColor: theme.dumbbellMin, maxColor: theme.dumbbellMax, textColor: theme.text },
            referenceLine: { enabled: allRows.length > 0, value: overallAvg, label: `Média ${formatDecimal(overallAvg, 1)}`, lineColor: theme.refLine, badgeBg: theme.refBg, badgeText: theme.refText }
          },
          scales: {
            x: { min: minFloor, suggestedMax: maxCeil, ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
            y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
          }
        },
        [dumbbellDotsPlugin, referenceLinePlugin],
        scoreList[0] ? `Faixa de pontuação: ${scoreList[0].name} tem a maior média com ${formatDecimal(scoreList[0].average, 1)} pontos.` : 'Faixa de pontuação.'
      );
    } else {
      if (scoreNote) scoreNote.textContent = `Média de pontos por jogador · Linha tracejada: média geral (${formatDecimal(overallAvg, 1)} pts).`;
      drawScore = () => drawChart(
        'score-chart',
        'bar',
        {
          labels: scoreList.map((p, i) => `${i + 1}º ${p.name}`),
          datasets: [{
            label: 'Média',
            data: scoreList.map((p) => Number(p.average.toFixed(1))),
            backgroundColor: scoreList.map((p) => BG.getPlayerColor(p.name)),
            borderRadius: 99,
            maxBarThickness: 18
          }]
        },
        {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { right: compact ? 18 : 54, top: 24 } },
          plugins: {
            legend: { display: false },
            tooltip: { ...styles.tooltip, callbacks: { afterLabel: (ctx) => { const p = scoreList[ctx.dataIndex]; return ` Mín: ${p.worst} · Máx: ${p.best} (${p.played} jogos)`; } } },
            barValueLabel: { enabled: !compact, color: theme.text, offset: 6, formatter: (v) => formatDecimal(v, 1) },
            referenceLine: { enabled: allRows.length > 0, value: overallAvg, label: `Média ${formatDecimal(overallAvg, 1)}`, lineColor: theme.refLine, badgeBg: theme.refBg, badgeText: theme.refText }
          },
          scales: {
            x: { beginAtZero: true, ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
            y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
          }
        },
        [barValueLabelPlugin, referenceLinePlugin],
        scoreList[0] ? `Ranking de pontuação média: ${scoreList[0].name} lidera com ${formatDecimal(scoreList[0].average, 1)} pontos.` : 'Pontuação média.'
      );
    }

    // 2. Regularidade (desvio-padrão com gradiente verde = estável)
    const pScores = new Map();
    for (const m of matches) {
      for (const p of m.players) {
        if (person !== 'all' && p.name !== person) continue;
        if (!pScores.has(p.name)) pScores.set(p.name, []);
        pScores.get(p.name).push(p.score);
      }
    }
    const allCons = [...pScores].map(([name, vals]) => {
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const dev = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
      return { name, count: vals.length, mean, dev };
    });
    let cons = allCons.filter((r) => r.count >= 5);
    let minUsed = 5;
    if (!cons.length) { cons = allCons.filter((r) => r.count >= 2); minUsed = 2; }
    cons.sort((a, b) => a.dev - b.dev || b.mean - a.mean);

    const minBadge = $('#consistency-min-badge');
    if (minBadge) minBadge.textContent = `mín. ${minUsed} jogos`;

    const maxDev = cons.length ? Math.max(...cons.map((r) => r.dev)) : 1;
    const minDev = cons.length ? Math.min(...cons.map((r) => r.dev)) : 0;
    const devSpan = maxDev - minDev || 1;

    $('#consistency-list').innerHTML = cons.length
      ? cons.slice(0, 7).map((r, i) => {
          const stability = Math.max(24, Math.round((1 - (r.dev - minDev) / (devSpan * 1.35)) * 100));
          const grad = stability >= 72
            ? 'linear-gradient(90deg, #16a34a, #22c55e)'
            : stability >= 48
              ? 'linear-gradient(90deg, #0ea5a4, #eab308)'
              : 'linear-gradient(90deg, #f59e0b, #ef4444)';
          return `
            <div class="metric-row">
              <div class="metric-row-head">
                <span class="metric-name"><span>${i + 1}º</span> ${escapeHtml(r.name)} <small>(${r.count} jogos)</small></span>
                <span class="metric-val">Méd <span data-count-up="${r.mean.toFixed(1)}" data-decimals="1" data-duration="1400" data-delay="${i * 60}">${formatDecimal(r.mean, 1)}</span> · <strong data-count-up="${r.dev.toFixed(1)}" data-decimals="1" data-prefix="±" data-duration="1400" data-delay="${i * 60 + 80}">±${formatDecimal(r.dev, 1)}</strong></span>
              </div>
              <div class="meter-track"><div class="meter-fill" style="--target-w:${stability}%;--row-i:${i};background:${grad}"></div></div>
            </div>
          `;
        }).join('')
      : '<div class="chart-empty">São necessárias pelo menos 2 partidas por jogador.</div>';

    // 3. Pontuação por categoria (7 Wonders / Grand Austria Hotel Radar/Barras) ou Comparativo Padrão × Aleatório (Azul)
    const radarToggle = $('#wonders-radar-toggle');
    const breakdownLegend = $('#breakdown-legend');
    let drawBreakdown = () => {};

    if (state.activeGame === '7 Wonders' || state.activeGame === 'Grand Austria Hotel') {
      const isAustria = state.activeGame === 'Grand Austria Hotel';
      const activeCatMeta = isAustria ? (BG.AUSTRIA_CATEGORY_META || CATEGORY_META) : CATEGORY_META;
      radarToggle?.classList.remove('hidden');
      const catTot = new Map(activeCatMeta.map(([k]) => [k, 0]));
      const catCnt = new Map(activeCatMeta.map(([k]) => [k, 0]));
      const winTot = new Map(activeCatMeta.map(([k]) => [k, 0]));
      const winCnt = new Map(activeCatMeta.map(([k]) => [k, 0]));
      const perTot = new Map(activeCatMeta.map(([k]) => [k, 0]));
      const perCnt = new Map(activeCatMeta.map(([k]) => [k, 0]));
      for (const m of matches) {
        for (const p of m.players) {
          for (const [k] of activeCatMeta) {
            if (p.categories[k] !== undefined && p.categories[k] !== null) {
              const v = number(p.categories[k]);
              catTot.set(k, catTot.get(k) + v); catCnt.set(k, catCnt.get(k) + 1);
              if (p.won) { winTot.set(k, winTot.get(k) + v); winCnt.set(k, winCnt.get(k) + 1); }
              if (person !== 'all' && p.name === person) { perTot.set(k, perTot.get(k) + v); perCnt.set(k, perCnt.get(k) + 1); }
            }
          }
        }
      }

      $('#breakdown-kicker').textContent = isAustria ? 'DNA DO HOTEL' : 'DNA DA CIVILIZAÇÃO';
      if (state.wondersRadarMode === 'radar') {
        $('#breakdown-title').textContent = person === 'all' ? 'Perfil — Vencedores × Mesa' : `Perfil — ${person} × Mesa`;
        $('#breakdown-subtitle').textContent = `Média de pontos nas ${activeCatMeta.length} categorias do jogo`;
        const tableAvg = activeCatMeta.map(([k]) => catCnt.get(k) ? Number((catTot.get(k) / catCnt.get(k)).toFixed(1)) : 0);
        const focusAvg = person === 'all'
          ? activeCatMeta.map(([k]) => winCnt.get(k) ? Number((winTot.get(k) / winCnt.get(k)).toFixed(1)) : 0)
          : activeCatMeta.map(([k]) => perCnt.get(k) ? Number((perTot.get(k) / perCnt.get(k)).toFixed(1)) : 0);
        const datasets = [
          { label: person === 'all' ? 'Vencedores' : person, data: focusAvg, borderColor: theme.radarPrimary, backgroundColor: theme.radarPrimaryFill, borderWidth: 2.2, pointRadius: 3 },
          { label: 'Média da mesa', data: tableAvg, borderColor: theme.radarSecondary, backgroundColor: theme.radarSecondaryFill, borderWidth: 1.8, borderDash: [4, 4], pointRadius: 2.5 }
        ];
        drawBreakdown = () => {
          const chart = drawChart(
            'score-share-chart',
            'radar',
            { labels: activeCatMeta.map(([, l]) => l), datasets },
            {
              responsive: true,
              maintainAspectRatio: false,
              scales: {
                r: {
                  beginAtZero: true,
                  grid: { color: theme.grid },
                  angleLines: { color: theme.grid },
                  pointLabels: { color: theme.text, font: { family: 'Plus Jakarta Sans', size: 10.5, weight: '600' } },
                  ticks: { display: false }
                }
              },
              plugins: { legend: { display: false }, tooltip: { ...styles.tooltip, callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${formatDecimal(ctx.parsed.r, 1)} pts/jogo` } } }
            },
            [],
            `Radar das ${activeCatMeta.length} categorias de pontuação no ${state.activeGame}.`
          );
          buildChipLegend('breakdown-legend', datasets.map((d) => ({ label: d.label, color: d.borderColor })), chart, 'dataset');
        };
      } else {
        $('#breakdown-title').textContent = 'Pontos totais por categoria';
        $('#breakdown-subtitle').textContent = `Soma acumulada nas ${activeCatMeta.length} categorias`;
        if (breakdownLegend) breakdownLegend.innerHTML = '';
        const rows = activeCatMeta.map(([k, label, color]) => ({
          label, color, value: catTot.get(k), avg: catCnt.get(k) ? catTot.get(k) / catCnt.get(k) : 0
        })).sort((a, b) => b.value - a.value);
        drawBreakdown = () => drawChart(
          'score-share-chart',
          'bar',
          { labels: rows.map((r) => r.label), datasets: [{ label: 'Pontos', data: rows.map((r) => r.value), backgroundColor: rows.map((r) => r.color), borderRadius: 99, barThickness: 15 }] },
          {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { right: compact ? 16 : 56 } },
            plugins: {
              legend: { display: false },
              tooltip: { ...styles.tooltip, callbacks: { label: (ctx) => ` Total: ${rows[ctx.dataIndex].value} pts (méd ${formatDecimal(rows[ctx.dataIndex].avg, 1)})` } },
              barValueLabel: { enabled: !compact, color: theme.text, offset: 6, formatter: (v) => `${v} pts` }
            },
            scales: {
              x: { ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
              y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
            }
          },
          [barValueLabelPlugin],
          rows[0] ? `Pontos por categoria: ${rows[0].label} acumula ${rows[0].value} pontos.` : 'Pontos por categoria.'
        );
      }
    } else {
      // Azul: Pontuação média por modo (Padrão vs Aleatório)
      radarToggle?.classList.add('hidden');
      if (breakdownLegend) breakdownLegend.innerHTML = '';
      $('#breakdown-kicker').textContent = 'MODOS DE TABULEIRO';
      $('#breakdown-title').textContent = 'Pontuação média — Padrão × Aleatório';
      $('#breakdown-subtitle').textContent = 'Compara média de pontos e margem de vitória por modo';
      const modes = new Map();
      for (const m of matches) {
        const key = m.variant || 'Padrão';
        const row = modes.get(key) || { name: key, games: 0, sum: 0, cnt: 0, gapSum: 0, gapCnt: 0 };
        row.games++;
        const list = person === 'all' ? m.players : m.players.filter((p) => p.name === person);
        for (const p of list) { row.sum += p.score; row.cnt++; }
        const sc = m.players.map((p) => p.score).sort((a, b) => b - a);
        if (sc.length > 1) { row.gapSum += sc[0] - sc[1]; row.gapCnt++; }
        modes.set(key, row);
      }
      const modeRows = [...modes.values()].sort((a, b) => b.games - a.games);
      drawBreakdown = () => drawChart(
        'score-share-chart',
        'bar',
        {
          labels: modeRows.map((r) => `${r.name} (${r.games})`),
          datasets: [
            { label: 'Pontuação média', data: modeRows.map((r) => r.cnt ? Number((r.sum / r.cnt).toFixed(1)) : 0), backgroundColor: theme.palette[0], borderRadius: 8, maxBarThickness: 44 },
            { label: 'Distância 1º–2º', data: modeRows.map((r) => r.gapCnt ? Number((r.gapSum / r.gapCnt).toFixed(1)) : 0), backgroundColor: theme.palette[1], borderRadius: 8, maxBarThickness: 44 }
          ]
        },
        {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { usePointStyle: true, color: theme.muted, font: { size: 10.5, weight: '600' } } },
            tooltip: { ...styles.tooltip }
          },
          scales: {
            x: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } },
            y: { beginAtZero: true, ticks: { ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } }
          }
        },
        [],
        'Comparativo de pontuação média entre os modos Padrão e Aleatório.'
      );
    }

    // 4. Recorde pessoal + breakdown list
    const scopedScores = matches.flatMap((m) => m.players.map((p) => ({ ...p, match: m }))).filter((p) => person === 'all' || p.name === person);
    const best = scopedScores.reduce((top, cur) => (!top || cur.score > top.score ? cur : top), null);
    $('#highlight-title').textContent = state.activeGame === 'Azul'
      ? 'Mestre dos azulejos'
      : state.activeGame === 'Grand Austria Hotel'
        ? 'Mestre hoteleiro'
        : 'Pontuação lendária';
    $('#highlight-content').innerHTML = best
      ? `
        <div class="avatar" style="background:${BG.getPlayerColor(best.name)}">${escapeHtml(best.name.charAt(0).toUpperCase())}</div>
        <div>
          <div class="highlight-name">${escapeHtml(best.name)}</div>
          <div class="highlight-description">
            ${best.match.date ? new Date(`${best.match.date}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sem data'}
            ${best.wonder ? ' · ' + escapeHtml(best.wonder) : ''}
            ${best.match.venue ? ' · ' + escapeHtml(best.match.venue) : ''}
          </div>
        </div>
        <div class="highlight-number" data-count-up="${best.score}" data-decimals="0" data-duration="1850">${best.score}</div>
      `
      : '<span class="highlight-description">Sem partidas neste filtro.</span>';

    // Category avg mini-rows (7 Wonders / Grand Austria Hotel) or Top 4 personal records (Azul)
    if (state.activeGame === '7 Wonders' || state.activeGame === 'Grand Austria Hotel') {
      const activeCatMeta = state.activeGame === 'Grand Austria Hotel'
        ? (BG.AUSTRIA_CATEGORY_META || CATEGORY_META)
        : CATEGORY_META;
      const catList = activeCatMeta.map(([k, label, color]) => {
        const vals = scopedScores.map((p) => p.categories[k]).filter((v) => v !== undefined && v !== null).map(number);
        return { label, color, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0 };
      }).sort((a, b) => b.avg - a.avg);
      const maxC = Math.max(...catList.map((c) => Math.abs(c.avg)), 1);
      $('#category-list').innerHTML = catList.map((c, i) => `
        <div class="metric-row">
          <div class="metric-row-head"><span class="metric-name"><span class="legend-swatch" style="background:${c.color}"></span>${c.label}</span><span class="metric-val"><strong data-count-up="${c.avg.toFixed(1)}" data-decimals="1" data-duration="1400" data-delay="${i * 60}">${formatDecimal(c.avg, 1)}</strong> pts/jogo</span></div>
          <div class="meter-track"><div class="meter-fill" style="--target-w:${((Math.max(0, c.avg) / maxC) * 100).toFixed(1)}%;--row-i:${i};background:${c.color}"></div></div>
        </div>
      `).join('');
    } else {
      const top5 = scopedScores.slice().sort((a, b) => b.score - a.score).slice(0, 4);
      const maxS = top5[0]?.score || 1;
      $('#category-list').innerHTML = top5.map((s, i) => `
        <div class="metric-row">
          <div class="metric-row-head">
            <span class="metric-name"><span>${i + 1}º</span> ${escapeHtml(s.name)} <small>${s.match.date ? new Date(`${s.match.date}T12:00:00`).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }) : ''}</small></span>
            <span class="metric-val"><strong data-count-up="${s.score}" data-decimals="0" data-suffix=" pts" data-duration="1450" data-delay="${i * 70}">${s.score} pts</strong></span>
          </div>
          <div class="meter-track"><div class="meter-fill" style="--target-w:${((s.score / maxS) * 100).toFixed(1)}%;--row-i:${i};background:${BG.getPlayerColor(s.name)}"></div></div>
        </div>
      `).join('');
    }

    BG.schedulePanelReveals('performance', [
      ['score-chart', drawScore],
      ['score-share-chart', drawBreakdown]
    ]);
  };

  // ========================================================================
  // TAB 3: MESA (Modo, Nº de Jogadores, Temporada, Sequências & Pódio 1º/2º)
  // ========================================================================

  BG.charts.renderTableTab = (matches, person) => {
    const theme = BG.getThemeConfig();
    const styles = makeChartStyles(theme);

    destroyChart('mode-chart');
    destroyChart('table-size-chart');
    destroyChart('timeline-chart');

    // 1. Partidas por modo / lado / edição
    const isAzul = state.activeGame === 'Azul';
    const isAustria = state.activeGame === 'Grand Austria Hotel';
    $('#mode-chart-title').textContent = isAzul
      ? 'Partidas por modo (Padrão × Aleatório)'
      : isAustria
        ? "Partidas por edição (Base × Let's Waltz!)"
        : 'Partidas por lado do tabuleiro (A × B)';
    const modeMap = new Map();
    for (const m of matches) {
      const k = m.variant || (isAzul ? 'Padrão' : isAustria ? 'Base' : 'A');
      modeMap.set(k, (modeMap.get(k) || 0) + 1);
    }
    const modeEntries = [...modeMap].sort((a, b) => b[1] - a[1]);
    const modeColors = modeEntries.map((_, i) => theme.palette[i % theme.palette.length]);
    const drawMode = () => makeDoughnut(
      'mode-chart',
      modeEntries.map(([k]) => isAzul ? k : `Lado ${k}`),
      modeEntries.map(([, v]) => v),
      modeColors,
      matches.length,
      'partidas',
      theme,
      styles,
      'mode-legend',
      `Distribuição de ${matches.length} partidas por modo.`
    );

    // 2. Desempenho por nº de jogadores
    const sizeMap = new Map();
    for (const m of matches) {
      const n = m.players.length;
      if (!n) continue;
      const r = sizeMap.get(n) || { size: n, count: 0, sum: 0, cnt: 0, winSum: 0 };
      r.count++;
      const sc = m.players.map((p) => p.score);
      r.winSum += Math.max(...sc);
      sc.forEach((v) => { r.sum += v; r.cnt++; });
      sizeMap.set(n, r);
    }
    const sizeRows = [...sizeMap.values()].sort((a, b) => a.size - b.size);
    const drawTableSize = () => drawChart(
      'table-size-chart',
      'bar',
      {
        labels: sizeRows.map((r) => `${r.size} jog.`),
        datasets: [
          { type: 'bar', label: 'Partidas', data: sizeRows.map((r) => r.count), backgroundColor: makeVerticalGradient(theme.barPrimary, theme.barPrimaryEnd), borderRadius: 8, maxBarThickness: 44, yAxisID: 'y' },
          { type: 'line', label: 'Média', data: sizeRows.map((r) => r.cnt ? Number((r.sum / r.cnt).toFixed(1)) : null), borderColor: theme.barSecondary, backgroundColor: theme.barSecondary, pointRadius: 4, pointBackgroundColor: theme.surface, pointBorderWidth: 2, borderWidth: 2.4, tension: 0.3, yAxisID: 'y1' }
        ]
      },
      {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 14 } },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, color: theme.muted, font: { size: 10.5, weight: '600' } } },
          tooltip: { ...styles.tooltip, callbacks: { afterBody: (items) => { const r = sizeRows[items[0]?.dataIndex]; return r ? `Média do vencedor: ${formatDecimal(r.winSum / r.count, 1)} pts` : ''; } } },
          verticalBarValue: { enabled: true, datasetIndex: 0, color: theme.text }
        },
        scales: {
          x: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } },
          y: { beginAtZero: true, grace: '36%', position: 'left', ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
          y1: { beginAtZero: true, grace: '16%', position: 'right', ticks: { ...styles.xTicks }, grid: { drawOnChartArea: false }, border: { display: false } }
        }
      },
      [verticalBarValuePlugin],
      'Desempenho e volume de partidas por número de jogadores na mesa.'
    );

    // 3. Atividade por temporada (ano ou mês)
    const years = new Set(matches.map((m) => (m.date || '').slice(0, 4)).filter(Boolean));
    const useMonthly = years.size <= 1;
    const buckets = new Map();
    for (const m of matches) {
      if (!m.date) continue;
      const key = useMonthly ? m.date.slice(0, 7) : m.date.slice(0, 4);
      const b = buckets.get(key) || { key, count: 0, sum: 0, cnt: 0 };
      b.count++;
      const list = person === 'all' ? m.players : m.players.filter((p) => p.name === person);
      list.forEach((p) => { b.sum += p.score; b.cnt++; });
      buckets.set(key, b);
    }
    const tRows = [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
    const tLabels = tRows.map((r) => useMonthly ? new Date(`${r.key}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }) : r.key);
    $('#timeline-title').textContent = useMonthly ? 'Atividade por mês' : 'Atividade por temporada';

    const drawTimeline = () => drawChart(
      'timeline-chart',
      'bar',
      {
        labels: tLabels,
        datasets: [
          { type: 'bar', label: 'Partidas', data: tRows.map((r) => r.count), backgroundColor: makeVerticalGradient(theme.barPrimary, theme.barPrimaryEnd), borderRadius: 8, maxBarThickness: 38, yAxisID: 'y' },
          { type: 'line', label: 'Média', data: tRows.map((r) => r.cnt ? Number((r.sum / r.cnt).toFixed(1)) : null), borderColor: theme.barSecondary, backgroundColor: theme.barSecondary, pointRadius: 4, pointBackgroundColor: theme.surface, pointBorderWidth: 2, borderWidth: 2.4, tension: 0.34, yAxisID: 'y1' }
        ]
      },
      {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 14 } },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, color: theme.muted, font: { size: 10.5, weight: '600' } } },
          tooltip: { ...styles.tooltip },
          verticalBarValue: { enabled: true, datasetIndex: 0, color: theme.text }
        },
        scales: {
          x: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } },
          y: { beginAtZero: true, grace: '36%', position: 'left', ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
          y1: { beginAtZero: true, grace: '16%', position: 'right', ticks: { ...styles.xTicks }, grid: { drawOnChartArea: false }, border: { display: false } }
        }
      },
      [verticalBarValuePlugin],
      'Volume de partidas e pontuação média por temporada.'
    );

    // 4. Sequências & Barras Empilhadas de Pódio (1º lugar + 2º lugar)
    const chrono = matches.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const sMap = new Map();
    for (const m of chrono) {
      for (const p of m.players) {
        const s = sMap.get(p.name) || { name: p.name, played: 0, wins: 0, seconds: 0, cur: 0, best: 0 };
        s.played++;
        if (p.won) { s.wins++; s.cur++; if (s.cur > s.best) s.best = s.cur; }
        else { s.cur = 0; if (p.rank === 2) s.seconds++; }
        sMap.set(p.name, s);
      }
    }
    const allS = [...sMap.values()].map((s) => ({
      ...s,
      firstPct: s.played ? (s.wins / s.played) * 100 : 0,
      secondPct: s.played ? (s.seconds / s.played) * 100 : 0,
      podiumPct: s.played ? ((s.wins + s.seconds) / s.played) * 100 : 0
    }));
    const scoped = person === 'all' ? allS : allS.filter((s) => s.name === person);
    const bestStreak = scoped.slice().sort((a, b) => b.best - a.best || b.wins - a.wins)[0];
    const latestWinner = chrono[chrono.length - 1]?.players.find((p) => p.won)?.name || '';
    const activeS = latestWinner ? sMap.get(latestWinner) : null;
    const topPodium = (scoped.filter((s) => s.played >= 5).length ? scoped.filter((s) => s.played >= 5) : scoped)
      .slice().sort((a, b) => b.podiumPct - a.podiumPct)[0];

    $('#streak-highlights').innerHTML = `
      <div class="streak-chip"><span class="streak-chip-label">Maior sequência</span><strong>${bestStreak ? `${escapeHtml(bestStreak.name)} · <span data-count-up="${bestStreak.best}" data-decimals="0" data-suffix="×" data-duration="1400">${bestStreak.best}×</span>` : '—'}</strong></div>
      <div class="streak-chip"><span class="streak-chip-label">Sequência atual</span><strong>${activeS ? `${escapeHtml(activeS.name)} · <span data-count-up="${activeS.cur}" data-decimals="0" data-suffix="×" data-duration="1400" data-delay="90">${activeS.cur}×</span>` : '—'}</strong></div>
      <div class="streak-chip"><span class="streak-chip-label">Líder de pódio</span><strong>${topPodium ? `${escapeHtml(topPodium.name)} · <span data-count-up="${topPodium.podiumPct.toFixed(0)}" data-decimals="0" data-suffix="%" data-duration="1500" data-delay="180">${formatDecimal(topPodium.podiumPct, 0)}%</span>` : '—'}</strong></div>
    `;

    const display = (scoped.filter((s) => s.played >= 3).length ? scoped.filter((s) => s.played >= 3) : scoped)
      .slice().sort((a, b) => b.podiumPct - a.podiumPct).slice(0, 6);

    $('#podium-bars').innerHTML = display.length
      ? display.map((s, i) => {
          const color = BG.getPlayerColor(s.name);
          return `
            <div class="metric-row">
              <div class="metric-row-head">
                <span class="metric-name">${escapeHtml(s.name)} <small>(1º: ${s.wins} · 2º: ${s.seconds})</small></span>
                <span class="metric-val">
                  ${s.best > 1 ? `<span class="streak-pill" title="Maior sequência">${ICONS.flame}${s.best}×</span>` : ''}
                  <strong data-count-up="${s.podiumPct.toFixed(1)}" data-decimals="1" data-suffix="%" data-duration="1450" data-delay="${i * 65}">${formatDecimal(s.podiumPct, 1)}%</strong>
                </span>
              </div>
              <div class="meter-track" title="1º lugar: ${formatDecimal(s.firstPct, 1)}% · 2º lugar: ${formatDecimal(s.secondPct, 1)}%">
                <div class="meter-seg-1" style="--target-w:${s.firstPct.toFixed(1)}%;--row-i:${i};background:${color}"></div>
                <div class="meter-seg-2" style="--target-w:${s.secondPct.toFixed(1)}%;--row-i:${i};background:${color}"></div>
              </div>
            </div>
          `;
        }).join('')
      : '<div class="chart-empty">Sem partidas suficientes neste filtro.</div>';

    BG.schedulePanelReveals('table', [
      ['mode-chart', drawMode],
      ['table-size-chart', drawTableSize],
      ['timeline-chart', drawTimeline]
    ]);
  };

  // ========================================================================
  // TAB 4: CONFRONTOS (Barras Divergentes + Matriz Head-to-Head)
  // ========================================================================

  BG.charts.renderDuelsTab = (matches, person) => {
    const duels = new Map();
    const matrix = new Map();
    const counts = new Map();

    for (const m of matches) {
      const ps = m.players;
      ps.forEach((p) => counts.set(p.name, (counts.get(p.name) || 0) + 1));
      for (let i = 0; i < ps.length; i++) {
        for (let j = i + 1; j < ps.length; j++) {
          const a = ps[i], b = ps[j];
          // Directed matrix
          const kAB = `${a.name}|||${b.name}`;
          const kBA = `${b.name}|||${a.name}`;
          const mAB = matrix.get(kAB) || { w: 0, l: 0, t: 0 };
          const mBA = matrix.get(kBA) || { w: 0, l: 0, t: 0 };
          if (a.score > b.score) { mAB.w++; mBA.l++; }
          else if (b.score > a.score) { mAB.l++; mBA.w++; }
          else { mAB.t++; mBA.t++; }
          matrix.set(kAB, mAB);
          matrix.set(kBA, mBA);

          if (person !== 'all' && a.name !== person && b.name !== person) continue;
          const pair = person !== 'all'
            ? (a.name === person ? [a.name, b.name] : [b.name, a.name])
            : [a.name, b.name].sort((x, y) => x.localeCompare(y, 'pt-BR'));
          const key = `${pair[0]}|||${pair[1]}`;
          const d = duels.get(key) || { a: pair[0], b: pair[1], games: 0, winsA: 0, winsB: 0, ties: 0 };
          d.games++;
          if (a.score > b.score) d[a.name === d.a ? 'winsA' : 'winsB']++;
          else if (b.score > a.score) d[b.name === d.a ? 'winsA' : 'winsB']++;
          else d.ties++;
          duels.set(key, d);
        }
      }
    }

    const topDuels = [...duels.values()]
      .filter((d) => d.games >= 2)
      .sort((a, b) => b.games - a.games || Math.abs(b.winsA - b.winsB) - Math.abs(a.winsA - a.winsB))
      .slice(0, 8);

    $('#duel-list').innerHTML = topDuels.length
      ? topDuels.map((d, i) => {
          const pA = (d.winsA / d.games) * 100;
          const pT = (d.ties / d.games) * 100;
          const pB = (d.winsB / d.games) * 100;
          const cA = BG.getPlayerColor(d.a);
          const cB = BG.getPlayerColor(d.b);
          return `
            <div class="metric-row">
              <div class="duel-row-head">
                <span class="duel-side ${d.winsA > d.winsB ? 'is-leading' : ''}">${escapeHtml(d.a)} <strong>${d.winsA}</strong></span>
                <span class="duel-center">${d.ties ? `${d.ties}E · ` : ''}${d.games} jogos</span>
                <span class="duel-side ${d.winsB > d.winsA ? 'is-leading' : ''}"><strong>${d.winsB}</strong> ${escapeHtml(d.b)}</span>
              </div>
              <div class="tug-bar" role="img" aria-label="${escapeHtml(d.a)} ${d.winsA} a ${d.winsB} contra ${escapeHtml(d.b)}">
                <span class="tug-a" style="--target-w:${pA.toFixed(1)}%;--row-i:${i};background:${cA}"></span>
                ${d.ties ? `<span class="tug-tie" style="--target-w:${pT.toFixed(1)}%;--row-i:${i}"></span>` : ''}
                <span class="tug-b" style="--target-w:${pB.toFixed(1)}%;--row-i:${i};background:${cB}"></span>
              </div>
            </div>
          `;
        }).join('')
      : '<div class="chart-empty">Ainda não há confrontos repetidos neste filtro.</div>';

    // Head-to-Head Matrix (top 7 players by volume)
    const shortHeader = (name) => name.replace(/^Jogador\s+/i, 'Jog. ').slice(0, 10);
    const topPlayers = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([n]) => n);
    const wrap = $('#h2h-matrix-wrap');
    if (wrap) {
      wrap.innerHTML = topPlayers.length >= 2
        ? `
          <table class="h2h-matrix" aria-label="Matriz de confrontos diretos">
            <thead><tr><th>Jogador</th>${topPlayers.map((p) => `<th title="${escapeHtml(p)}">${escapeHtml(shortHeader(p))}</th>`).join('')}</tr></thead>
            <tbody>
              ${topPlayers.map((rowP) => `
                <tr>
                  <td>${escapeHtml(rowP)}</td>
                  ${topPlayers.map((colP) => {
                    if (rowP === colP) return '<td class="h2h-self">—</td>';
                    const cell = matrix.get(`${rowP}|||${colP}`);
                    if (!cell || (cell.w + cell.l + cell.t) === 0) return '<td class="h2h-self">·</td>';
                    const cls = cell.w > cell.l ? 'h2h-pos' : cell.w < cell.l ? 'h2h-neg' : 'h2h-even';
                    return `<td class="${cls}" title="${escapeHtml(rowP)} ${cell.w} × ${cell.l} ${escapeHtml(colP)}${cell.t ? ` (${cell.t} empates)` : ''}">${cell.w}–${cell.l}</td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        `
        : '<div class="chart-empty">Dados insuficientes para montar a matriz.</div>';
    }

    BG.schedulePanelReveals('duels', []);
  };

  // ========================================================================
  // TAB 5: PARTIDAS POR LOCAL
  // ========================================================================

  BG.charts.renderLocationChart = (matches) => {
    const theme = BG.getThemeConfig();
    const styles = makeChartStyles(theme);
    const compact = isCompactViewport();
    destroyChart('location-chart');

    const places = new Map();
    for (const m of matches) {
      const name = m.venue || m.city || 'Local não informado';
      const r = places.get(name) || { count: 0, wins: new Map(), sum: 0, cnt: 0 };
      r.count++;
      for (const p of m.players) {
        r.sum += p.score; r.cnt++;
        if (p.won) r.wins.set(p.name, (r.wins.get(p.name) || 0) + 1);
      }
      places.set(name, r);
    }
    const rows = [...places].sort((a, b) => b[1].count - a[1].count);
    const canvas = $('#location-chart');
    if (canvas?.parentElement) canvas.parentElement.style.height = `${Math.max(240, rows.length * 44)}px`;

    const drawLocation = () => drawChart(
      'location-chart',
      'bar',
      {
        labels: rows.map(([name]) => name),
        datasets: [{
          label: 'Partidas',
          data: rows.map(([, r]) => r.count),
          backgroundColor: makeHorizontalGradient(theme.barLocation, theme.barPrimaryEnd),
          borderRadius: 99,
          maxBarThickness: 22
        }]
      },
      {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: compact ? 22 : 42 } },
        onHover(evt, el) {
          if (evt?.native?.target) evt.native.target.style.cursor = el.length ? 'pointer' : 'default';
        },
        onClick(evt, el) {
          if (!el.length) return;
          const name = rows[el[0].index]?.[0];
          if (name) BG.views.focusMapLocation?.(name, false);
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...styles.tooltip,
            callbacks: {
              label(ctx) {
                const [, r] = rows[ctx.dataIndex];
                const pct = matches.length ? formatDecimal((r.count / matches.length) * 100, 1) : '0,0';
                const fav = [...r.wins].sort((a, b) => b[1] - a[1])[0];
                return [
                  ` ${r.count} ${r.count === 1 ? 'partida' : 'partidas'} (${pct}%)`,
                  ` Média: ${formatDecimal(r.cnt ? r.sum / r.cnt : 0, 1)} pts`,
                  fav ? ` Mais vitórias: ${fav[0]} (${fav[1]})` : ''
                ].filter(Boolean);
              }
            }
          },
          barValueLabel: { enabled: !compact, color: theme.text, offset: 6, formatter: (v) => String(v) }
        },
        scales: {
          x: { beginAtZero: true, ticks: { precision: 0, ...styles.xTicks }, grid: { color: theme.grid }, border: { display: false } },
          y: { ticks: { ...styles.yTicks }, grid: { display: false }, border: { display: false } }
        }
      },
      [barValueLabelPlugin],
      rows[0] ? `Partidas por local: ${rows[0][0]} concentra ${rows[0][1].count} partidas.` : 'Partidas por local.'
    );

    BG.schedulePanelReveals('locations', [
      ['location-chart', drawLocation]
    ]);
  };

  // Segmented chart control bindings
  function bindChartControls() {
    $$('[data-winrate-min]').forEach((btn) => btn.addEventListener('click', () => {
      state.winrateMinGames = Number(btn.dataset.winrateMin) || 1;
      $$('[data-winrate-min]').forEach((b) => b.classList.toggle('active', b === btn));
      BG.renderActiveTab();
    }));

    $$('[data-score-mode]').forEach((btn) => btn.addEventListener('click', () => {
      state.scoreViewMode = btn.dataset.scoreMode;
      $$('[data-score-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      BG.renderActiveTab();
    }));

    $$('[data-trend-window]').forEach((btn) => btn.addEventListener('click', () => {
      state.trendWindow = btn.dataset.trendWindow;
      $$('[data-trend-window]').forEach((b) => b.classList.toggle('active', b === btn));
      BG.renderActiveTab();
    }));

    $$('[data-share-mode]').forEach((btn) => btn.addEventListener('click', () => {
      state.shareViewMode = btn.dataset.shareMode;
      $$('[data-share-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      BG.renderActiveTab();
    }));

    $$('[data-radar-mode]').forEach((btn) => btn.addEventListener('click', () => {
      state.wondersRadarMode = btn.dataset.radarMode;
      $$('[data-radar-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      BG.renderActiveTab();
    }));
  }

  window.addEventListener('DOMContentLoaded', bindChartControls);
})();
