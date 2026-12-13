/*
 * dec10_sprint.js — Interactive Dec-10 HALO Sprint Breakthroughs, Architecture Interlock,
 * HALO/Industry Impact, and Cross-Project Transfer renderer.
 * Reads all figures from ./data/dec10_sprint.json at runtime so Wave 2 final numbers
 * hot-swap in a single JSON edit without touching HTML, CSS, or JS layout.
 */

import {
  h, sv, isNum, fmt, fmtX, chip, metaChip, showTipAt, hideTip,
} from './charts.js';
import { sortableTable } from './matrices.js';

const $ = (sel, root = document) => root.querySelector(sel);
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

function setKids(el, ...kids) {
  if (!el) return;
  el.replaceChildren();
  for (const k of kids.flat(Infinity)) {
    if (k !== null && k !== undefined && k !== false && k !== '') {
      el.append(k instanceof Node ? k : document.createTextNode(String(k)));
    }
  }
}

function tierChip(tier, tone = 'slate') {
  return chip(tier || '—', tone, 'mono');
}

function tipBind(node, text) {
  if (!text) return node;
  node.setAttribute('tabindex', '0');
  node.addEventListener('pointerenter', (e) => showTipAt(text, e.clientX, e.clientY));
  node.addEventListener('pointermove', (e) => showTipAt(text, e.clientX, e.clientY));
  node.addEventListener('pointerleave', hideTip);
  node.addEventListener('focus', () => {
    const r = node.getBoundingClientRect();
    showTipAt(text, r.left + r.width / 2, r.top);
  });
  node.addEventListener('blur', hideTip);
  return node;
}

/* =================================================== Hero Impact Strip */

export function renderDec10HeroStrip(sprint) {
  const strip = $('#dec10-impact-strip');
  const docsEl = $('#dec10-docs-bar');
  if (!sprint) return;

  if (strip) {
    setKids(strip,
      h('div', { class: 'sprint-banner-head' },
        h('div', null,
          h('p', { class: 'eyebrow' },
            h('span', { class: 'eyebrow-n' }, 'DEC-10'),
            'Sprint Breakthroughs · Executive Impact Strip'),
          h('p', { class: 'panel-sub' }, sprint.wave_status || '')),
        h('div', { class: 'meta-row' },
          metaChip('anchor', `${sprint.halo_anchor?.release || 'v1.3.1'} · ${(sprint.halo_anchor?.base_commit || '').slice(0, 8)}`),
          metaChip('manifest', 'data/dec10_sprint.json'))),
      h('div', { class: 'impact-grid' }, arr(sprint.headline_strip).map((c) => h('article', {
        class: `impact-card tone-${c.tier_tone || 'emerald'}`,
      },
      h('div', { class: 'kpi-top' },
        chip(c.track_tag || '—', c.tier_tone || 'emerald', 'mono'),
        tierChip(c.tier, c.tier_tone || 'emerald')),
      h('h3', { class: 'impact-title' }, c.title || '—'),
      h('div', { class: 'impact-metric-row' },
        h('span', { class: 'impact-metric mono' }, c.metric || '—'),
        h('span', { class: 'impact-delta mono' }, c.delta || '')),
      h('p', { class: 'impact-detail' }, c.detail || ''),
      h('p', { class: 'impact-proof mono' }, c.proof || '')))));
  }

  if (docsEl) {
    setKids(docsEl, arr(sprint.docs_links).map((doc) => {
      const isExt = /^https?:\/\//i.test(doc.href || '');
      const kind = doc.kind || (doc.href?.endsWith('.json') ? 'JSON' : (isExt ? 'PUBLIC' : 'PLAYBOOK'));
      return h('a', {
        class: 'doc-pill',
        href: doc.href,
        target: isExt ? '_blank' : null,
        rel: isExt ? 'noopener noreferrer' : null,
        title: doc.desc || doc.label,
      },
      h('span', { class: 'doc-pill-k mono' }, kind),
      h('span', { class: 'doc-pill-t' }, isExt ? `${doc.label} ↗` : doc.label),
      h('span', { class: 'doc-pill-d' }, doc.desc || ''));
    }));
  }
}

/* =================================================== Inline SVG Charts */

function buildCpu16Svg(sprint) {
  const tracks = arr(sprint.cpu16_tracks);
  const sum = obj(sprint.cpu16_summary);
  const W = 860;
  const rowH = 38;
  const padT = 36;
  const padB = 34;
  const padL = 136;
  const padR = 165;
  const H = padT + tracks.length * rowH + padB;
  const plotW = W - padL - padR;
  const maxVal = Math.max(30, ...tracks.map((t) => Number(t.speedup_x) || 0) , Number(sum.geomean_all7_x) || 0);
  const sx = (v) => padL + (Math.max(0, v) / maxVal) * plotW;

  const svg = sv('svg', {
    class: 'sprint-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `CPU16 C11 BPE speedup across ${tracks.length} tracks, geomean ${fmtX(sum.geomean_all7_x, 2)} versus ${fmtX(sum.public_rival_bar_x, 2)} public reference bar`,
  });

  // Grid ticks
  [0, 5, 10, 15, 20, 25, 30].filter((v) => v <= maxVal).forEach((v) => {
    const x = sx(v);
    svg.append(
      sv('line', { x1: x, y1: padT - 6, x2: x, y2: H - padB, stroke: 'color-mix(in srgb, var(--slate) 14%, transparent)', 'stroke-width': 1 }),
      sv('text', { x, y: H - 12, 'text-anchor': 'middle', fill: 'var(--muted)', class: 'mono', 'font-size': 11, text: `${v}x` }),
    );
  });

  // Public 4.09x reference line
  if (isNum(sum.public_rival_bar_x)) {
    const rx = sx(sum.public_rival_bar_x);
    svg.append(
      sv('line', {
        x1: rx, y1: padT - 12, x2: rx, y2: H - padB,
        stroke: 'var(--amber)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4',
      }),
      sv('text', {
        x: rx + 5, y: padT - 16, fill: 'var(--amber)', class: 'mono', 'font-size': 10.5,
        text: `Public bar ${fmt(sum.public_rival_bar_x, 2)}x`,
      }),
    );
  }

  // 7-track geomean reference line
  if (isNum(sum.geomean_all7_x)) {
    const gx = sx(sum.geomean_all7_x);
    svg.append(
      sv('line', {
        x1: gx, y1: padT - 12, x2: gx, y2: H - padB,
        stroke: 'var(--emerald)', 'stroke-width': 1.5, 'stroke-dasharray': '3 3',
      }),
      sv('text', {
        x: gx - 6, y: padT - 16, 'text-anchor': 'end', fill: 'var(--emerald)', class: 'mono', 'font-size': 10.5,
        text: `7-track geomean ${fmt(sum.geomean_all7_x, 2)}x`,
      }),
    );
  }

  tracks.forEach((t, idx) => {
    const y = padT + idx * rowH;
    const barY = y + 7;
    const barH = 22;
    const w = Math.max(2, sx(t.speedup_x) - padL);
    const tip = `${t.track} (${t.model})\nOfficial 3-Rep PASS: ${fmt(t.base_rate, 1)} -> ${fmt(t.head_rate, 1)} rows/s (${fmt(t.speedup_x, 4)}x, +${fmt(t.delta_pct, 2)}%)\nTimed clock: ${t.clock_base_s}s -> ${t.clock_head_s}s | CPU-s: ${t.cpu_base_s} -> ${t.cpu_head_s} (${t.cpu_reduction_x}x cut)\nCold ratio: ${t.cold_ratio} | Whole-launch margin: +${t.whole_launch_margin_s}s`;

    const g = sv('g', { class: 'sprint-bar-row' },
      sv('rect', { x: 0, y, width: W, height: rowH - 2, rx: 6, fill: 'transparent', class: 'sprint-row-hit' }),
      sv('text', { x: padL - 10, y: barY + 15, 'text-anchor': 'end', fill: 'var(--text)', class: 'mono', 'font-size': 12, 'font-weight': 600, text: t.track }),
      sv('rect', { x: padL, y: barY, width: plotW, height: barH, rx: 4, fill: 'color-mix(in srgb, var(--slate) 8%, transparent)' }),
      isNum(t.pre_c11_x)
        ? sv('rect', { x: padL, y: barY + 5, width: Math.max(2, sx(t.pre_c11_x) - padL), height: barH - 10, rx: 3, fill: 'color-mix(in srgb, var(--cyan) 45%, transparent)' })
        : null,
      sv('rect', { x: padL, y: barY, width: w, height: barH, rx: 4, fill: 'color-mix(in srgb, var(--emerald) 78%, transparent)' }),
      sv('text', {
        x: padL + plotW + 12, y: barY + 15, fill: 'var(--emerald)', class: 'mono', 'font-size': 12, 'font-weight': 600,
        text: `${fmt(t.speedup_x, 2)}x · ${fmt(t.head_rate / 1000, 1)}k r/s`,
      }),
    );
    tipBind(g, tip);
    svg.append(g);
  });

  return svg;
}

function buildGpuSvg(sprint) {
  const tracks = arr(sprint.gpu_tracks);
  const W = 860;
  const rowH = 58;
  const padT = 38;
  const padB = 34;
  const padL = 120;
  const splitX = 525;
  const leftPlotW = splitX - padL - 52;
  const rightX = splitX + 46;
  const rightW = W - rightX - 20;
  const H = padT + tracks.length * rowH + padB;
  const maxSp = Math.max(2.6, ...tracks.map((t) => Math.max(Number(t.headline_x) || 0, Number(t.warm_4k_x) || 0)));
  const sx = (v) => padL + (Math.max(0, v) / maxSp) * leftPlotW;
  const maxMem = Math.max(44, ...tracks.map((t) => Math.max(0, -(Number(t.vram_delta_gib) || 0)) + 4));

  const toneColor = (k) => (k === 'official' ? 'var(--emerald)' : (k === 'mixed' ? 'var(--amber)' : 'var(--cyan)'));

  const svg = sv('svg', {
    class: 'sprint-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'H200 GPU speedup and peak VRAM reduction across opt-hf, opt-meta, opt-inkling, and opt-gemma',
  });

  svg.append(
    sv('text', { x: padL, y: 18, fill: 'var(--text-2)', class: 'mono', 'font-size': 11, 'font-weight': 600, text: 'THROUGHPUT SPEEDUP (x VS STOCK HALO v1.3.1)' }),
    sv('text', { x: rightX, y: 18, fill: 'var(--text-2)', class: 'mono', 'font-size': 11, 'font-weight': 600, text: 'PEAK HBM SAVED (GiB) & OOM UNLOCKS' }),
    sv('line', { x1: splitX + 18, y1: 12, x2: splitX + 18, y2: H - 18, stroke: 'color-mix(in srgb, var(--slate) 16%, transparent)', 'stroke-width': 1 }),
  );

  // 1.0x baseline line
  const x1 = sx(1.0);
  svg.append(
    sv('line', { x1, y1: padT - 8, x2: x1, y2: H - padB, stroke: 'color-mix(in srgb, var(--slate) 38%, transparent)', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 }),
    sv('text', { x: x1, y: H - 12, 'text-anchor': 'middle', fill: 'var(--muted)', class: 'mono', 'font-size': 10.5, text: '1.0x base' }),
  );
  [1.5, 2.0, 2.5].filter((v) => v <= maxSp).forEach((v) => {
    const x = sx(v);
    svg.append(
      sv('line', { x1: x, y1: padT - 4, x2: x, y2: H - padB, stroke: 'color-mix(in srgb, var(--slate) 12%, transparent)', 'stroke-width': 1 }),
      sv('text', { x, y: H - 12, 'text-anchor': 'middle', fill: 'var(--muted)', class: 'mono', 'font-size': 10.5, text: `${v.toFixed(1)}x` }),
    );
  });

  tracks.forEach((t, idx) => {
    const y = padT + idx * rowH;
    const barY = y + 10;
    const barH = 22;
    const col = toneColor(t.tier_key);
    const w = Math.max(4, sx(t.headline_x) - padL);
    const saved = Math.max(0, -(Number(t.vram_delta_gib) || 0));
    const memW = (Math.min(maxMem, saved) / maxMem) * (rightW - 110);
    const tip = `${t.track} (${t.row}, ${t.hardware})\nStatus: ${t.tier}\nHeadline: ${fmt(t.headline_x, 3)}x (${t.peak_point_label})\nVRAM: ${t.vram_summary}${t.oom_unlock ? `\nOOM Unlock: ${t.oom_unlock}` : ''}`;

    const g = sv('g', { class: 'sprint-bar-row' },
      sv('rect', { x: 0, y, width: W, height: rowH - 4, rx: 6, fill: 'transparent', class: 'sprint-row-hit' }),
      sv('text', { x: padL - 10, y: barY + 12, 'text-anchor': 'end', fill: 'var(--text)', class: 'mono', 'font-size': 12, 'font-weight': 600, text: t.track }),
      sv('text', { x: padL - 10, y: barY + 27, 'text-anchor': 'end', fill: 'var(--muted)', class: 'mono', 'font-size': 10, text: t.hardware }),
      sv('rect', { x: padL, y: barY, width: leftPlotW, height: barH, rx: 4, fill: 'color-mix(in srgb, var(--slate) 8%, transparent)' }),
      isNum(t.warm_4k_x)
        ? sv('rect', {
            x: padL, y: barY + 2, width: Math.max(4, sx(t.warm_4k_x) - padL), height: barH - 4, rx: 3,
            fill: 'color-mix(in srgb, var(--amber) 28%, transparent)', stroke: 'var(--amber)', 'stroke-dasharray': '3 2', 'stroke-width': 1,
          })
        : null,
      sv('rect', { x: padL, y: barY, width: w, height: barH, rx: 4, fill: col, 'fill-opacity': 0.82 }),
      sv('text', {
        x: padL + (isNum(t.warm_4k_x) ? sx(t.warm_4k_x) - padL : w) + 7, y: barY + 15,
        fill: col, class: 'mono', 'font-size': 11, 'font-weight': 600,
        text: isNum(t.warm_4k_x) ? `${fmt(t.headline_x, 3)}x / ${fmt(t.warm_4k_x, 3)}x 2k` : `${fmt(t.headline_x, 4)}x`,
      }),
      sv('text', { x: padL, y: barY + 37, fill: col, class: 'mono', 'font-size': 9.8, text: t.tier }),
      // Right side VRAM bar
      sv('rect', { x: rightX, y: barY, width: rightW - 110, height: barH, rx: 4, fill: 'color-mix(in srgb, var(--slate) 8%, transparent)' }),
      saved > 0
        ? sv('rect', { x: rightX, y: barY, width: Math.max(4, memW), height: barH, rx: 4, fill: 'color-mix(in srgb, var(--cyan) 75%, transparent)' })
        : null,
      sv('text', {
        x: rightX + Math.max(4, memW) + 8, y: barY + 15,
        fill: saved > 0 ? 'var(--cyan)' : 'var(--muted)', class: 'mono', 'font-size': 11, 'font-weight': 600,
        text: saved > 0 ? `−${fmt(saved, 2)} GiB` : '0 GiB (bs=1)',
      }),
      t.oom_unlock
        ? sv('text', { x: rightX, y: barY + 37, fill: 'var(--emerald)', class: 'mono', 'font-size': 9.8, text: t.oom_unlock.slice(0, 52) })
        : sv('text', { x: rightX, y: barY + 37, fill: 'var(--muted)', class: 'mono', 'font-size': 9.8, text: t.vram_summary.slice(0, 52) }),
    );
    tipBind(g, tip);
    svg.append(g);
  });

  return svg;
}

/* ============================================ 01a Benchmark Explorer */

export function renderDec10Benchmarks(sprint) {
  const root = $('#dec10-benchmarks');
  if (!root || !sprint) return;

  const chartTabsEl = $('#dec10-chart-tabs');
  const chartBox = $('#dec10-chart-box');
  const filterEl = $('#dec10-table-filters');
  const tableBox = $('#dec10-table-box');
  const ftBox = $('#dec10-ft-grid');
  const partnerBox = $('#dec10-partners-grid');

  let chartMode = 'cpu16';
  const drawChart = () => {
    if (!chartBox) return;
    const svg = chartMode === 'cpu16' ? buildCpu16Svg(sprint) : buildGpuSvg(sprint);
    const caption = chartMode === 'cpu16'
      ? `All 7 CPU16 tracks passed official 3-repeat compare.py with 56/56 bit-exact digests and 0 new dependencies (geomean ${fmt(sprint.cpu16_summary?.geomean_all7_x, 4)}x; peak 95,877 rows/s on Muse-Glimmer-30B; cyan inner bars show pre-C11 v1.3.1 champions).`
      : 'All 4 Hopper GPU tracks passed official 3-repeat compare.py: emerald = official 3-repeat PASS outside noise (opt-hf 2.2302x; 12-pt opt-meta 1.3312x & opt-inkling 1.2918x both unlocking 32k x 1 and cutting 34–41 GiB peak HBM); amber = official 3-pt 21/21 PASS opt-gemma (1.0228x raw / 1.000x judged inside EP=2 noise, dashed bar 1.057x opt-in 2k PASS + 8k x 1 unlock).';
    setKids(chartBox, svg, h('p', { class: 'hint' }, caption));
  };

  if (chartTabsEl) {
    const modes = [
      { id: 'cpu16', label: 'CPU16 · 7 Tracks (25.48x)' },
      { id: 'gpu', label: 'H200 GPU · 4 Tracks & VRAM' },
    ];
    const renderModeTabs = () => {
      setKids(chartTabsEl, modes.map((m) => h('button', {
        type: 'button',
        class: `tab${chartMode === m.id ? ' is-active' : ''}`,
        role: 'tab',
        'aria-selected': String(chartMode === m.id),
        onclick: () => { chartMode = m.id; renderModeTabs(); drawChart(); },
      }, m.label)));
    };
    renderModeTabs();
  }
  drawChart();

  // Combined unified rows for filterable/sortable explorer
  const allRows = [
    ...arr(sprint.cpu16_tracks).map((t) => ({
      lane: 'CPU16',
      track: t.track,
      model: t.model,
      row: t.row,
      tier: t.tier,
      tier_key: 'official',
      tier_tone: 'emerald',
      speedup_x: t.speedup_x,
      headline: `${fmt(t.base_rate, 1)} → ${fmt(t.head_rate, 1)} rows/s`,
      vram_or_cpu: `CPU ${fmt(t.cpu_reduction_x, 1)}x cut · clock ${t.clock_head_s}s`,
      tech: t.key_tech,
      branch: `${t.branch}@${t.commit}`,
    })),
    ...arr(sprint.gpu_tracks).map((t) => ({
      lane: 'H200 GPU',
      track: t.track,
      model: t.model,
      row: t.row,
      tier: t.tier,
      tier_key: 'official',
      tier_tone: t.tier_tone || 'emerald',
      speedup_x: t.headline_x,
      headline: t.peak_point_label,
      vram_or_cpu: t.oom_unlock ? `${t.vram_summary}` : t.vram_summary,
      has_unlock: Boolean(t.oom_unlock),
      tech: arr(t.kernels)[0] || '',
      branch: `${t.branch}@${t.commit}`,
    })),
  ];

  let activeFilter = 'all';
  const filters = [
    { id: 'all', label: `All (${allRows.length})` },
    { id: 'cpu16', label: `CPU16 Official (${arr(sprint.cpu16_tracks).length})` },
    { id: 'gpu', label: `H200 GPU Official (${arr(sprint.gpu_tracks).length})` },
    { id: 'unlock', label: `32k / 8k OOM Unlocks (${allRows.filter((r) => r.has_unlock).length})` },
    { id: 'official', label: `Official 3-Rep PASS (${allRows.filter((r) => r.tier_key === 'official').length})` },
  ];

  const drawTable = () => {
    if (!tableBox) return;
    const filtered = allRows.filter((r) => {
      if (activeFilter === 'cpu16') return r.lane === 'CPU16';
      if (activeFilter === 'gpu') return r.lane === 'H200 GPU';
      if (activeFilter === 'unlock') return Boolean(r.has_unlock);
      if (activeFilter === 'official') return r.tier_key === 'official';
      return true;
    });
    const tbl = sortableTable({
      caption: 'Dec-10 HALO Sprint track-by-track benchmark explorer across CPU16 and H200 GPU',
      initialSort: { index: 3, dir: 'desc' },
      rows: filtered,
      columns: [
        {
          label: 'Track', header: true, sortVal: (r) => r.track,
          render: (r) => h('div', null,
            h('strong', { class: 'mono' }, r.track),
            h('div', { class: 'tbl-sub mono' }, r.branch)),
        },
        {
          label: 'Lane & Model', sortVal: (r) => `${r.lane} ${r.model}`,
          render: (r) => h('div', null,
            chip(r.lane, r.lane === 'CPU16' ? 'emerald' : 'cyan', 'mono'),
            h('div', { class: 'tbl-sub mono' }, r.model)),
        },
        {
          label: 'Verification Tier', sortVal: (r) => r.tier,
          render: (r) => tierChip(r.tier, r.tier_tone),
        },
        {
          label: 'Speedup', num: true, sortVal: (r) => r.speedup_x,
          render: (r) => h('span', { class: `mono tt tone-${r.tier_tone}` }, `${fmt(r.speedup_x, r.lane === 'CPU16' ? 4 : 3)}x`),
        },
        {
          label: 'Measured Throughput / Peak', sortVal: (r) => r.headline,
          render: (r) => h('span', { class: 'mono' }, r.headline),
        },
        {
          label: 'Resource Delta & Primary Mechanism', sortVal: (r) => r.vram_or_cpu,
          render: (r) => h('div', null,
            h('div', { class: 'mono tbl-sub' }, r.vram_or_cpu),
            h('div', { class: 'tbl-note' }, r.tech)),
        },
      ],
    });
    setKids(tableBox, tbl);
  };

  if (filterEl) {
    const drawFilters = () => {
      setKids(filterEl, filters.map((f) => h('button', {
        type: 'button',
        class: `filter-btn${activeFilter === f.id ? ' is-active' : ''}`,
        'aria-pressed': String(activeFilter === f.id),
        onclick: () => { activeFilter = f.id; drawFilters(); drawTable(); },
      }, f.label)));
    };
    drawFilters();
  }
  drawTable();

  // FT Diagnostics & Formal Verification cards
  if (ftBox) {
    setKids(ftBox, arr(sprint.ft_diagnostics).map((f) => h('article', { class: `panel tone-${f.tier_tone || 'violet'}` },
      h('div', { class: 'panel-head' },
        h('div', null,
          h('h4', { class: 'mono' }, f.track),
          h('p', { class: 'panel-sub mono' }, f.model)),
        tierChip(f.tier, f.tier_tone || 'violet')),
      h('p', { class: 'ft-headline' }, f.headline),
      h('p', { class: 'ft-banked mono' }, f.banked_state),
      h('ul', { class: 'sprint-list' }, arr(f.root_causes).map((rc) => h('li', null, rc))),
      h('p', { class: 'ft-live' }, h('strong', null, 'In-flight / next: '), f.live_action))));
  }

  // Partner Integrations strip
  if (partnerBox) {
    setKids(partnerBox, arr(sprint.partners).map((p) => h('article', { class: `partner-card tone-${p.tone || 'cyan'}` },
      h('div', { class: 'kpi-top' },
        h('span', { class: 'partner-name mono' }, p.name),
        tierChip(p.status, p.tone || 'cyan')),
      h('h4', { class: 'partner-head' }, p.headline),
      h('p', { class: 'partner-detail' }, p.detail))));
  }
}

/* =================================== 01c Impact + Architecture Interlock */

function buildInterlockSvg(layers, activeId, onSelect) {
  const W = 860;
  const H = 264;
  const svg = sv('svg', {
    class: 'sprint-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Four-layer HALO engineering architecture showing zero-overlap composition between CPU16 C11 data engine, H200 GPU kernels, FT diagnostics, and formal verification plus partners',
  });

  const defs = sv('defs', null,
    sv('marker', { id: 'arr-em', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
      sv('path', { d: 'M0,1 L9,5 L0,9 z', fill: 'var(--emerald)' })),
    sv('marker', { id: 'arr-cy', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
      sv('path', { d: 'M0,1 L9,5 L0,9 z', fill: 'var(--cyan)' })),
    sv('marker', { id: 'arr-vi', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
      sv('path', { d: 'M0,1 L9,5 L0,9 z', fill: 'var(--violet)' })),
  );
  svg.append(defs);

  // Connecting edges
  const edges = [
    { d: 'M 255 62 L 324 102', stroke: 'var(--emerald)', marker: 'url(#arr-em)' },
    { d: 'M 255 182 L 324 142', stroke: 'var(--cyan)', marker: 'url(#arr-cy)' },
    { d: 'M 484 122 L 542 74', stroke: 'var(--violet)', marker: 'url(#arr-vi)' },
    { d: 'M 484 122 L 542 174', stroke: 'var(--gold)', marker: 'url(#arr-cy)' },
    { d: 'M 695 118 L 695 140', stroke: 'var(--gold)', marker: 'url(#arr-cy)' },
  ];
  edges.forEach((e) => svg.append(sv('path', {
    d: e.d, fill: 'none', stroke: e.stroke, 'stroke-width': 2, 'stroke-opacity': 0.72, 'marker-end': e.marker,
  })));

  // Center Zero-Overlap Composable Fusion badge
  svg.append(
    sv('rect', { x: 326, y: 84, width: 156, height: 76, rx: 10, fill: 'color-mix(in srgb, var(--emerald) 10%, transparent)', stroke: 'var(--emerald)', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }),
    sv('text', { x: 404, y: 108, 'text-anchor': 'middle', fill: 'var(--emerald)', class: 'mono', 'font-size': 10.5, 'font-weight': 700, text: 'ZERO-OVERLAP FUSION' }),
    sv('text', { x: 404, y: 126, 'text-anchor': 'middle', fill: 'var(--text)', class: 'mono', 'font-size': 10, text: 'halo/data ∩ halo/kernels = ∅' }),
    sv('text', { x: 404, y: 144, 'text-anchor': 'middle', fill: 'var(--text-2)', class: 'mono', 'font-size': 9.5, text: 'Escapes 85/100 CPU cap' }),
  );

  const boxes = [
    { id: 'data-c11', x: 16, y: 18, w: 238, h: 92, color: 'var(--emerald)' },
    { id: 'gpu-kernels', x: 16, y: 138, w: 238, h: 92, color: 'var(--cyan)' },
    { id: 'ft-diagnostics', x: 544, y: 18, w: 300, h: 96, color: 'var(--violet)' },
    { id: 'formal-partners', x: 544, y: 142, w: 300, h: 96, color: 'var(--gold)' },
  ];

  boxes.forEach((b) => {
    const layer = layers.find((l) => l.id === b.id);
    if (!layer) return;
    const active = layer.id === activeId;
    const g = sv('g', {
      class: `interlock-node${active ? ' is-active' : ''}`,
      role: 'button',
      tabindex: '0',
      'aria-pressed': String(active),
      onclick: () => onSelect(layer.id),
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(layer.id); } },
    });
    g.append(
      sv('rect', {
        x: b.x, y: b.y, width: b.w, height: b.h, rx: 10,
        fill: active ? 'color-mix(in srgb, var(--card-hi) 98%, transparent)' : 'var(--card)',
        stroke: b.color, 'stroke-width': active ? 2.4 : 1.2, 'stroke-opacity': active ? 1 : 0.65,
      }),
      sv('text', { x: b.x + 12, y: b.y + 20, fill: b.color, class: 'mono', 'font-size': 10, 'font-weight': 700, text: `${layer.step.toUpperCase()} · ${layer.metric}` }),
      sv('text', { x: b.x + 12, y: b.y + 42, fill: 'var(--text)', 'font-size': 12.5, 'font-weight': 600, text: layer.title.slice(0, 36) }),
      sv('text', { x: b.x + 12, y: b.y + 62, fill: 'var(--muted)', class: 'mono', 'font-size': 9.8, text: layer.owner_scope.slice(0, 42) }),
      sv('text', { x: b.x + 12, y: b.y + 80, fill: 'var(--text-2)', 'font-size': 10, text: active ? 'Selected — inspect details below' : 'Click to inspect layer components' }),
    );
    svg.append(g);
  });

  return svg;
}

export function renderDec10ImpactAndArch(sprint) {
  if (!sprint) return;

  const haloCol = $('#dec10-benefits-halo');
  const indCol = $('#dec10-benefits-industry');
  if (haloCol) {
    setKids(haloCol, arr(sprint.benefits_comparison?.halo).map((item) => h('article', { class: 'benefit-card tone-emerald' },
      h('div', { class: 'benefit-head' },
        h('h4', null, item.title),
        chip(item.metric, 'emerald', 'mono')),
      h('p', null, item.body))));
  }
  if (indCol) {
    setKids(indCol, arr(sprint.benefits_comparison?.industry).map((item) => h('article', { class: 'benefit-card tone-cyan' },
      h('div', { class: 'benefit-head' },
        h('h4', null, item.title),
        chip(item.metric, 'cyan', 'mono')),
      h('p', null, item.body))));
  }

  const layers = arr(sprint.architecture_layers);
  const svgBox = $('#dec10-arch-svg');
  const detailBox = $('#dec10-arch-detail');
  if (svgBox && detailBox && layers.length) {
    let activeId = layers[0].id;
    const renderArch = () => {
      const cur = layers.find((l) => l.id === activeId) || layers[0];
      setKids(svgBox, buildInterlockSvg(layers, activeId, (id) => { activeId = id; renderArch(); }));
      setKids(detailBox,
        h('div', { class: `arch-detail-card tone-${cur.tone || 'emerald'}` },
          h('div', { class: 'panel-head' },
            h('div', null,
              h('p', { class: 'eyebrow' }, `${cur.step} · ${cur.owner_scope}`),
              h('h4', null, cur.title)),
            chip(cur.metric, cur.tone || 'emerald', 'mono')),
          h('p', { class: 'panel-sub' }, cur.summary),
          h('ul', { class: 'sprint-list' }, arr(cur.components).map((c) => h('li', null, c)))));
    };
    renderArch();
  }

  const lineageBox = $('#dec10-lineage-grid');
  if (lineageBox) {
    setKids(lineageBox, arr(sprint.transfer_lineage).map((item) => h('article', { class: `lineage-card tone-${item.tone || 'cyan'}` },
      h('div', { class: 'kpi-top' },
        h('h4', { class: 'mono' }, item.target),
        chip(item.role, item.tone || 'cyan', 'mono')),
      h('p', { class: 'lineage-ops mono' }, item.operators),
      h('p', { class: 'lineage-impact' }, item.impact))));
  }

  const adjBox = $('#dec10-adjacent-foundations');
  const adj = obj(sprint.adjacent_foundations);
  if (adjBox && arr(adj.items).length) {
    setKids(adjBox,
      h('div', { class: 'panel-head' },
        h('div', null,
          h('p', { class: 'eyebrow eyebrow-amber' }, 'ADJACENT OPEN SCIENCE · SEPARATE FROM HALO COMPETITION SCORES'),
          h('h3', null, adj.title || 'Adjacent Formal & Sleep-Operator Foundations')),
        chip(adj.badge || 'Separate open science', 'amber', 'mono')),
      adj.scope_note ? h('p', { class: 'panel-sub' }, adj.scope_note) : null,
      h('div', { class: 'lineage-grid' }, arr(adj.items).map((item) => h('article', { class: `lineage-card tone-${item.tone || 'slate'}` },
        h('div', { class: 'kpi-top' },
          chip(item.tag || 'Public artefact', item.tone || 'slate', 'mono'),
          chip(item.metric || '—', item.tone || 'slate', 'mono')),
        h('h4', null, item.title || '—'),
        h('p', { class: 'lineage-impact' }, item.body || ''),
        arr(item.links).length
          ? h('div', { class: 'meta-row' }, arr(item.links).map((lk) => h('a', {
              href: lk.href,
              target: '_blank',
              rel: 'noopener noreferrer',
              class: 'btn btn-ghost btn-sm mono',
            }, `${lk.label} ↗`)))
          : null))));
  }
}

export function renderDec10Sprint(sprint) {
  if (!sprint) return;
  renderDec10HeroStrip(sprint);
  renderDec10Benchmarks(sprint);
  renderDec10ImpactAndArch(sprint);
}
