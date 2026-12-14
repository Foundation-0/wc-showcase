/*
 * charts.js — dependency-free SVG chart primitives + shared DOM / format helpers.
 * This module holds no telemetry: every value it draws is passed in by app.js,
 * which reads it from ./data/metrics.json at runtime.
 */

export const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
export const MINUS = '−';
export const REDUCED_MOTION = typeof window !== 'undefined'
  && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------ DOM */

function applyAttrs(node, attrs) {
  if (!attrs) return;
  for (const [key, val] of Object.entries(attrs)) {
    if (val === null || val === undefined || val === false) continue;
    if (key === 'text') {
      node.textContent = String(val);
    } else if (key === 'style' && typeof val === 'object') {
      for (const [prop, v] of Object.entries(val)) {
        const name = prop.startsWith('--') ? prop : prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
        node.style.setProperty(name, String(v));
      }
    } else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else {
      node.setAttribute(key, val === true ? '' : String(val));
    }
  }
}

function appendKids(node, kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false || kid === '') continue;
    node.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
}

/** HTML element factory. */
export function h(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  applyAttrs(node, attrs);
  appendKids(node, kids);
  return node;
}

/** SVG element factory. */
export function sv(tag, attrs, ...kids) {
  const node = document.createElementNS(SVG_NS, tag);
  applyAttrs(node, attrs);
  appendKids(node, kids);
  return node;
}

/* ----------------------------------------------------------- formatting */

export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Number of decimals present in the source value (preserves data precision). */
export function decimalsOf(v) {
  if (!isNum(v)) return 0;
  const s = String(v);
  if (/e/i.test(s)) return 0;
  const frac = s.split('.')[1];
  return frac ? frac.length : 0;
}

export function fmt(v, d = 2, { sign = false } = {}) {
  if (!isNum(v)) return '—';
  const body = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const isZero = Number(body.replace(/,/g, '')) === 0;
  let pre = '';
  if (!isZero && v < 0) pre = MINUS;
  else if (!isZero && sign && v > 0) pre = '+';
  return pre + body;
}

export function fmtSci(v, d = 2) {
  if (!isNum(v)) return '—';
  const [mant, exp] = v.toExponential(d).split('e');
  return `${mant.replace('-', MINUS)}e${exp.replace('+', '')}`;
}

/** Format any JSON scalar faithfully: integers grouped, decimals as recorded, tiny values in sci. */
export function fmtAuto(v, maxDec = 4) {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return String(v);
  if (typeof v !== 'number') return String(v);
  if (!Number.isFinite(v)) return String(v);
  const a = Math.abs(v);
  if (a !== 0 && (a < 1e-3 || /e/i.test(String(v)))) return fmtSci(v);
  return fmt(v, Math.min(decimalsOf(v), maxDec));
}

export const fmtX = (v, d) => (isNum(v) ? `${d === undefined ? fmtAuto(v) : fmt(v, d)}x` : '—');
export const fmtPct = (v, d, sign = false) => (isNum(v)
  ? `${fmt(v, d === undefined ? Math.min(decimalsOf(v), 4) : d, { sign })}%`
  : '—');
export const fmtUsd = (v) => (isNum(v) ? `$${fmt(v, Math.max(2, Math.min(decimalsOf(v), 4)))}` : '—');
export const shortSha = (sha, n = 12) => (sha ? String(sha).slice(0, n) : '—');
export const humanKey = (k) => String(k).replace(/_/g, ' ');

export function fmtTick(t) {
  const a = Math.abs(t);
  if (a >= 1e4) return `${fmt(t / 1e3, Number.isInteger(t / 1e3) ? 0 : 1)}k`;
  if (Number.isInteger(t)) return fmt(t, 0);
  return fmt(t, Math.min(4, decimalsOf(Number(t.toPrecision(6)))));
}

export function clip(str, n) {
  const s = String(str ?? '');
  return s.length > n ? `${s.slice(0, Math.max(1, n - 1))}…` : s;
}

export function wrapText(str, maxChars, maxLines = 2) {
  const words = String(str ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (`${cur} ${w}`.length <= maxChars) cur = `${cur} ${w}`;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = clip(`${kept[maxLines - 1]} ${lines.slice(maxLines).join(' ')}`, maxChars);
    return kept;
  }
  return lines.map((l) => clip(l, maxChars));
}

/* ----------------------------------------------------------- tone logic */

/** emerald when the move is in the good direction, crimson otherwise, slate when flat. */
export function signTone(v, goodWhenNeg = false) {
  if (!isNum(v) || v === 0) return 'slate';
  return (v < 0) === goodWhenNeg ? 'emerald' : 'crimson';
}

export function trackTone(t) {
  const s = String(t ?? '').toLowerCase();
  if (s === 'bridge') return 'amber';
  if (s.includes('interp')) return 'violet';
  if (s.includes('math')) return 'gold';
  if (s === 'shared' || s.includes('frontier')) return 'amber';
  if (s === 'ft' || s.startsWith('ft-') || s.startsWith('ft_') || s.includes('spec')) return 'cyan';
  if (s === 'opt' || s.startsWith('opt-') || s.startsWith('opt_') || s.includes('opti')) return 'emerald';
  return 'slate';
}

export function edgeTone(type) {
  const s = String(type ?? '');
  if (s.includes('bridge')) return 'amber';
  if (s.startsWith('ft')) return 'cyan';
  return 'emerald';
}

/* ------------------------------------------------------------ UI atoms */

/* Short chips stay on one line; long ones wrap inside their box instead of spilling out. */
export const chip = (text, tone = 'slate', extra = '') => {
  const long = String(text ?? '').length > 16;
  return h('span', { class: `chip tone-${tone}${extra ? ` ${extra}` : ''}${long ? ' is-wrap' : ''}` }, text);
};

export function stat(label, value, { sub, tone = 'slate', team = false, title } = {}) {
  return h('div', { class: `stat tone-${tone}${team ? ' team-only' : ''}`, title: title || null },
    h('span', { class: 'stat-l' }, label),
    h('span', { class: 'stat-v' }, value),
    sub ? h('span', { class: 'stat-s' }, sub) : null);
}

export function callout(tone, title, body, extra = '') {
  return h('div', { class: `callout tone-${tone}${extra ? ` ${extra}` : ''}`, role: 'note' },
    title ? h('p', { class: 'callout-t' }, title) : null,
    h('p', { class: 'callout-b' }, body));
}

/** Verbatim energy disclaimer, rendered next to every NVML reading. */
export function disclaimer(text) {
  return h('p', { class: 'disclaimer', role: 'note' },
    h('span', { class: 'disclaimer-k', 'aria-hidden': 'true' }, 'NVML'),
    h('span', { class: 'disclaimer-t' }, text));
}

export function copyBtn(text, label = 'Copy') {
  return h('button', {
    type: 'button',
    class: 'btn btn-copy',
    'data-copy': text,
    'data-label': label,
    'aria-label': `${label}: ${clip(text, 72)}`,
  }, h('span', { class: 'btn-copy-ico', 'aria-hidden': 'true' }, '⧉'), h('span', { class: 'btn-copy-txt' }, label));
}

/** Full SHA-256 rendered in alternating 16-char groups (selection copies contiguous hex). */
export function shaBlock(sha) {
  const groups = String(sha ?? '').match(/.{1,16}/g) || ['—'];
  return h('span', { class: 'sha-full mono', title: sha || null },
    groups.map((g, i) => h('span', { class: `sha-g${i % 2 ? ' alt' : ''}` }, g)));
}

export function metaChip(k, v, { title, team = false } = {}) {
  return h('span', { class: `meta${team ? ' team-only' : ''}`, title: title || null },
    h('span', { class: 'meta-k' }, k),
    h('span', { class: 'meta-v' }, v));
}

export function legend(items) {
  return h('div', { class: 'legend' }, items.map((s) => h('span', {
    class: `legend-i tone-${s.legendTone || (typeof s.tone === 'string' ? s.tone : 'emerald')}`,
  }, h('i', { class: 'legend-sw', 'aria-hidden': 'true' }), s.name)));
}

/* -------------------------------------------------------------- tooltip */

let tipEl = null;
let tipFrom = null;

function placeTip(x, y) {
  if (!tipEl) return;
  const r = tipEl.getBoundingClientRect();
  let left = x + 14;
  let top = y + 16;
  if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
  if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
  tipEl.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
}

export function showTipAt(text, x, y) {
  if (!tipEl) return;
  tipFrom = null;
  tipEl.textContent = text;
  tipEl.classList.add('is-on');
  placeTip(x, y);
}

export function hideTip() {
  if (!tipEl) return;
  tipFrom = null;
  tipEl.classList.remove('is-on');
}

export function initTooltip() {
  if (tipEl) return;
  tipEl = h('div', { class: 'tooltip', role: 'tooltip', 'aria-hidden': 'true' });
  document.body.appendChild(tipEl);
  const tipTarget = (e) => (e.target && e.target.closest ? e.target.closest('[data-tip]') : null);
  document.addEventListener('pointerover', (e) => {
    const el = tipTarget(e);
    if (el) {
      tipFrom = el;
      tipEl.textContent = el.getAttribute('data-tip');
      tipEl.classList.add('is-on');
      placeTip(e.clientX, e.clientY);
    } else if (tipFrom) {
      hideTip();
    }
  });
  document.addEventListener('pointermove', (e) => { if (tipFrom) placeTip(e.clientX, e.clientY); });
  document.addEventListener('focusin', (e) => {
    const el = tipTarget(e);
    if (!el) return;
    tipFrom = el;
    tipEl.textContent = el.getAttribute('data-tip');
    tipEl.classList.add('is-on');
    const b = el.getBoundingClientRect();
    placeTip(b.left + b.width / 2, b.top + b.height / 2);
  });
  document.addEventListener('focusout', () => { if (tipFrom) hideTip(); });
  window.addEventListener('scroll', () => { if (tipEl.classList.contains('is-on')) hideTip(); }, { passive: true });
}

/* --------------------------------------------------- responsive mounting */

const registry = new WeakMap();
const ro = typeof ResizeObserver === 'function'
  ? new ResizeObserver((entries) => {
    for (const entry of entries) {
      const rec = registry.get(entry.target);
      if (!rec) continue;
      const w = Math.round(entry.contentRect.width);
      if (w > 0 && Math.abs(Math.max(680, w) - rec.w) > 4) {
        rec.w = Math.max(680, w);
        rec.draw(rec.w);
      }
    }
  })
  : null;

/** Draw at the container's pixel width (crisp text) and redraw on resize. */
export function mount(container, draw) {
  const measured = Math.round(container.clientWidth || 0);
  const w = Math.max(680, measured || 640);
  registry.set(container, { w, draw });
  if (ro) ro.observe(container);
  draw(w);
}

/* --------------------------------------------------------------- scales */

export function linear(d0, d1, r0, r1) {
  const k = (r1 - r0) / ((d1 - d0) || 1);
  return (v) => r0 + (v - d0) * k;
}

function niceStep(range, count) {
  const raw = range / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
  return step * mag;
}

export function ticks(min, max, count = 5) {
  let lo = min;
  let hi = max;
  if (hi === lo) hi = lo + 1;
  const st = niceStep(hi - lo, count);
  lo = Math.floor(lo / st) * st;
  hi = Math.ceil(hi / st) * st;
  const out = [];
  for (let v = lo; v <= hi + st * 1e-9; v += st) out.push(Number(v.toFixed(10)));
  return out;
}

/* ------------------------------------------------------ vertical bars */

/**
 * Grouped vertical bar chart.
 * cfg: { title, categories:[{label, sub, subTone}], series:[{name, values, tone|fn, legendTone}],
 *        refs:[{value, label, tone, align}], valueFmt, tip, yLabel, height, legend }
 */
export function barChart(container, cfg) {
  mount(container, (W) => {
    const cats = cfg.categories;
    const series = cfg.series;
    const H = cfg.height || 260;
    const hasSub = cats.some((c) => c.sub);
    const flags = (cfg.flags || []).filter((f) => isNum(f.index) && f.index >= 0 && f.index < cats.length);
    const m = { t: flags.length ? 46 : 24, r: 14, b: hasSub ? 60 : 46, l: cfg.left || 58 };
    const vals = [];
    series.forEach((s) => s.values.forEach((v) => { if (isNum(v)) vals.push(v); }));
    (cfg.refs || []).forEach((r) => { if (isNum(r.value)) vals.push(r.value); });
    const lo = Math.min(0, ...vals);
    const hi = Math.max(0, ...vals);
    const tk = ticks(lo, hi === lo ? lo + 1 : hi, cfg.tickCount || 4);
    const yS = linear(tk[0], tk[tk.length - 1], H - m.b, m.t);
    const iw = Math.max(10, W - m.l - m.r);
    const band = iw / Math.max(1, cats.length);
    const gap = Math.min(band * 0.26, 44);
    const bw = Math.max(3, (band - gap) / series.length);
    const valFmt = cfg.valueFmt || ((v) => fmtAuto(v));
    const charW = 6.3;

    const svg = sv('svg', {
      viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart-svg', role: 'img', 'aria-label': cfg.title || 'Bar chart',
    });

    cats.forEach((c, i) => {
      if (!c.highlight) return;
      svg.append(sv('rect', {
        x: m.l + i * band + 2, y: m.t - 8, width: Math.max(1, band - 4), height: Math.max(1, H - m.t + 6), rx: 8, class: `row-band tone-${c.highlight}`,
      }));
    });

    const grid = sv('g', { class: 'grid' });
    tk.forEach((t) => {
      const y = yS(t);
      grid.append(
        sv('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: t === 0 ? 'axis-zero' : 'grid-line' }),
        sv('text', { x: m.l - 8, y, class: 'tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, (cfg.tickFmt || fmtTick)(t)),
      );
    });
    svg.append(grid);
    if (cfg.yLabel) {
      svg.append(sv('text', {
        class: 'axis-label', 'text-anchor': 'middle', transform: `translate(13 ${(m.t + H - m.b) / 2}) rotate(-90)`,
      }, cfg.yLabel));
    }

    const y0 = yS(0);
    const bars = sv('g', { class: 'bars' });
    cats.forEach((c, i) => {
      const gx = m.l + i * band + gap / 2;
      series.forEach((s, j) => {
        const v = s.values[i];
        const x = gx + j * bw;
        const head = `${c.label}${series.length > 1 ? ` · ${s.name}` : ''}`;
        if (!isNum(v)) {
          const hh = Math.max(16, (H - m.b - m.t) * 0.16);
          bars.append(sv('rect', {
            x: x + 1, y: y0 - hh, width: Math.max(1, bw - 2), height: hh, class: 'bar-na', tabindex: 0,
            'data-tip': `${head}\nnot sampled (null in metrics.json)`, 'aria-label': `${head}: not sampled`,
          }));
          if (bw >= 18) bars.append(sv('text', { x: x + bw / 2, y: y0 - hh - 6, class: 'bar-val is-muted', 'text-anchor': 'middle' }, 'n/a'));
          return;
        }
        const y1 = yS(v);
        const tone = typeof s.tone === 'function' ? s.tone(v, i) : (s.tone || 'emerald');
        const tip = cfg.tip ? cfg.tip(i, j, v) : `${head}\n${valFmt(v, i, j)}`;
        const rect = sv('rect', {
          x: x + 1, y: Math.min(y0, y1), width: Math.max(1, bw - 2), height: Math.max(1, Math.abs(y1 - y0)), rx: 2,
          class: `bar tone-${tone}${v < 0 ? ' is-neg' : ''}`, tabindex: 0, 'data-tip': tip, 'aria-label': tip.replace(/\n/g, ' — '),
        });
        if (!REDUCED_MOTION) rect.style.animationDelay = `${(i * series.length + j) * 45}ms`;
        bars.append(rect);
        const label = valFmt(v, i, j);
        if (cfg.valueLabels !== false && label.length * charW * 0.9 <= bw + gap * 0.8) {
          bars.append(sv('text', {
            x: x + bw / 2, y: v >= 0 ? y1 - 6 : y1 + 13, class: 'bar-val', 'text-anchor': 'middle',
          }, label));
        }
      });
      const cx = m.l + i * band + band / 2;
      const maxChars = Math.max(5, Math.floor(band / charW));
      const lines = wrapText(c.label, maxChars, 2);
      const tx = sv('text', { x: cx, y: H - m.b + 18, class: 'xlabel', 'text-anchor': 'middle' });
      lines.forEach((ln, k) => tx.append(sv('tspan', { x: cx, dy: k === 0 ? 0 : 13 }, ln)));
      if (c.sub) tx.append(sv('tspan', { x: cx, dy: lines.length > 1 ? 14 : 27, class: `xsub tone-${c.subTone || 'muted'}` }, clip(c.sub, maxChars)));
      if (String(c.label).length > maxChars * 2 || (c.sub && c.sub.length > maxChars)) {
        tx.append(sv('title', null, `${c.label}${c.sub ? ` — ${c.sub}` : ''}`));
      }
      svg.append(tx);
    });
    svg.append(bars);

    (cfg.refs || []).forEach((rf) => {
      if (!isNum(rf.value)) return;
      const y = yS(rf.value);
      const start = rf.align === 'start';
      svg.append(
        sv('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: `ref-line tone-${rf.tone || 'slate'}` }),
        sv('text', {
          x: start ? m.l + 6 : W - m.r - 4, y: y - 6, class: `ref-label tone-${rf.tone || 'slate'}`, 'text-anchor': start ? 'start' : 'end',
        }, rf.label),
      );
    });

    flags.forEach((f) => {
      const cx = m.l + f.index * band + band / 2;
      const label = String(f.label ?? '');
      const tw = label.length * 6.6 + 18;
      const fx = Math.max(2, Math.min(W - tw - 2, cx - tw / 2));
      const tip = f.tip || label;
      svg.append(sv('g', {
        class: `flag tone-${f.tone || 'crimson'}`, tabindex: 0, 'data-tip': tip, 'aria-label': tip.replace(/\n/g, ' — '),
      },
      sv('line', { x1: cx, x2: cx, y1: 28, y2: m.t - 2, class: 'flag-stem' }),
      sv('rect', { x: fx, y: 6, width: tw, height: 22, rx: 11, class: 'flag-box' }),
      sv('circle', { cx: fx + 11, cy: 17, r: 3, class: 'flag-dot' }),
      sv('text', { x: fx + tw / 2 + 5, y: 17.5, class: 'flag-txt', 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, label)));
    });

    container.replaceChildren(...(cfg.legend === false ? [] : [legend(series)]), svg);
  });
}

/* ---------------------------------------------------- horizontal bars */

/**
 * Horizontal (grouped) bar chart.
 * cfg: { title, rows:[{label, sub, values, tone, highlight, labelTone, note, noteTone}],
 *        series:[{name, tone}], valueFmt, tip, labelW, noteW, rowH, legend }
 */
export function hBarChart(container, cfg) {
  mount(container, (W) => {
    const { rows, series } = cfg;
    const refs = (cfg.refs || []).filter((r) => isNum(r.value));
    const multi = series.length > 1;
    const hasSub = rows.some((r) => r.sub);
    const rowH = cfg.rowH || Math.max(hasSub ? 40 : 28, multi ? series.length * 15 + 12 : 0);
    const narrow = W < 700;
    const labelW = Math.round(Math.min(cfg.labelW || 220, W * (narrow ? 0.44 : 0.32)));
    const noteW = cfg.noteW ? Math.round(Math.min(cfg.noteW, W * (narrow ? 0.24 : 0.26))) : 0;
    const m = { t: 6 + Math.min(2, refs.length) * 15, r: 14 + noteW, b: 24, l: labelW + 12 };
    const H = m.t + rows.length * rowH + m.b;
    const xr = W - m.r;
    const vals = rows.flatMap((r) => r.values || []).filter(isNum);
    const refVals = refs.map((r) => r.value);
    const useLog = !!cfg.log;
    let tk;
    let xS;
    if (useLog) {
      const pos = [...vals, ...refVals].filter((v) => v > 0);
      const src = pos.length ? pos : [1];
      const lo = 10 ** Math.floor(Math.log10(Math.min(...src)));
      let hiL = 10 ** Math.ceil(Math.log10(Math.max(...src)));
      if (hiL <= lo) hiL = lo * 10;
      const e0 = Math.round(Math.log10(lo));
      const e1 = Math.round(Math.log10(hiL));
      tk = [];
      for (let e = e0; e <= e1; e += 1) tk.push(Number((10 ** e).toPrecision(6)));
      xS = (v) => m.l + ((Math.log10(Math.max(v, lo)) - e0) / ((e1 - e0) || 1)) * (xr - m.l);
    } else {
      const lo = Math.min(0, isNum(cfg.min) ? cfg.min : 0, ...vals, ...refVals);
      let hiV = Math.max(0, isNum(cfg.max) ? cfg.max : 0, ...vals, ...refVals);
      if (hiV === lo) hiV = lo + 1;
      tk = ticks(lo, hiV, narrow ? 3 : 5);
      xS = linear(tk[0], tk[tk.length - 1], m.l, xr);
    }
    const x0 = useLog ? m.l : xS(0);
    const valFmt = cfg.valueFmt || ((v) => fmtAuto(v));

    const svg = sv('svg', {
      viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart-svg', role: 'img', 'aria-label': cfg.title || 'Horizontal bar chart',
    });
    rows.forEach((r, i) => {
      if (r.highlight) {
        svg.append(sv('rect', { x: 2, y: m.t + i * rowH + 1, width: W - 4, height: rowH - 2, rx: 6, class: `row-band tone-${r.highlight}` }));
      }
    });
    const grid = sv('g', { class: 'grid' });
    tk.forEach((t) => {
      const x = xS(t);
      grid.append(
        sv('line', { x1: x, x2: x, y1: m.t, y2: H - m.b, class: t === 0 && !useLog ? 'axis-zero' : 'grid-line' }),
        sv('text', { x, y: H - m.b + 15, class: 'tick', 'text-anchor': 'middle' }, (cfg.tickFmt || fmtTick)(t)),
      );
    });
    if (useLog) grid.append(sv('text', { x: xr, y: H - 2, class: 'axis-label', 'text-anchor': 'end' }, 'log₁₀ scale'));
    svg.append(grid);

    rows.forEach((r, i) => {
      const top = m.t + i * rowH;
      const cy = top + rowH / 2;
      const maxChars = Math.max(6, Math.floor(labelW / 6.6));
      const lab = sv('text', {
        x: labelW, y: r.sub ? cy - 7 : cy, class: `ylabel${r.labelTone ? ` tone-${r.labelTone}` : ''}`,
        'text-anchor': 'end', 'dominant-baseline': 'middle',
      }, clip(r.label, maxChars));
      if (String(r.label).length > maxChars) lab.append(sv('title', null, r.label));
      svg.append(lab);
      if (r.sub) {
        svg.append(sv('text', {
          x: labelW, y: cy + 8, class: 'ysub', 'text-anchor': 'end', 'dominant-baseline': 'middle',
        }, clip(r.sub, Math.max(6, Math.floor(labelW / 5.8)))));
      }
      const bh = (rowH - 10) / series.length;
      series.forEach((s, j) => {
        const v = r.values[j];
        const y = top + 5 + j * bh;
        const head = `${r.label}${multi ? ` · ${s.name}` : ''}`;
        if (!isNum(v)) {
          if (bh >= 8) svg.append(sv('text', { x: x0 + 4, y: y + bh / 2, class: 'hbar-val is-muted', 'dominant-baseline': 'middle' }, cfg.naLabel || 'n/a'));
          return;
        }
        const tone = (!multi && r.tone) || (typeof s.tone === 'function' ? s.tone(v, i) : s.tone) || 'emerald';
        const xv = xS(v);
        const neg = !useLog && v < 0;
        const left = useLog ? m.l : Math.min(x0, xv);
        const w = Math.max(1.5, useLog ? xv - m.l : Math.abs(xv - x0));
        const tip = cfg.tip ? cfg.tip(i, j, v) : `${head}\n${valFmt(v, i, j)}${r.note ? `\n${r.note}` : ''}`;
        const rect = sv('rect', {
          x: left, y: y + 1, width: w, height: Math.max(2, bh - 2), rx: 2, class: `hbar tone-${tone}${neg ? ' is-neg' : ''}`, tabindex: 0,
          'data-tip': tip, 'aria-label': tip.replace(/\n/g, ' — '),
        });
        if (!REDUCED_MOTION) rect.style.animationDelay = `${(i * series.length + j) * 35}ms`;
        svg.append(rect);
        const lbl = valFmt(v, i, j);
        const lw = lbl.length * 6.2 + 10;
        const ty = y + bh / 2 + 0.5;
        if (bh >= 10) {
          if (!neg) {
            const endX = left + w;
            if (w > lw) {
              svg.append(sv('text', { x: endX - 5, y: ty, class: 'hbar-val is-in', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, lbl));
            } else if (endX + lw <= xr + 2) {
              svg.append(sv('text', { x: endX + 5, y: ty, class: 'hbar-val', 'dominant-baseline': 'middle' }, lbl));
            }
          } else if (w > lw) {
            svg.append(sv('text', { x: left + 5, y: ty, class: 'hbar-val is-in', 'dominant-baseline': 'middle' }, lbl));
          } else if (left - lw >= m.l - 2) {
            svg.append(sv('text', { x: left - 5, y: ty, class: 'hbar-val', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, lbl));
          }
        }
      });
      if (r.note && noteW) {
        const nchars = Math.max(4, Math.floor((noteW - 8) / 6.2));
        const nt = sv('text', {
          x: W - m.r + 10, y: cy, class: `hnote tone-${r.noteTone || 'muted'}`, 'dominant-baseline': 'middle',
        }, clip(r.note, nchars));
        if (r.note.length > nchars) nt.append(sv('title', null, r.note));
        svg.append(nt);
      }
    });

    refs.forEach((rf, k) => {
      const x = xS(rf.value);
      const tone = rf.tone || 'slate';
      const endSide = x > (m.l + xr) / 2;
      svg.append(
        sv('line', { x1: x, x2: x, y1: 4 + (k % 2) * 15 + 8, y2: H - m.b, class: `ref-line tone-${tone}` }),
        sv('text', {
          x: endSide ? x - 5 : x + 5, y: 10 + (k % 2) * 15, class: `ref-label tone-${tone}`, 'text-anchor': endSide ? 'end' : 'start', 'dominant-baseline': 'middle',
        }, rf.label),
      );
    });

    const showLegend = cfg.legend !== false && (multi || cfg.legendSingle);
    container.replaceChildren(...(showLegend ? [legend(series)] : []), svg);
  });
}

/* --------------------------------------------------------- line chart */

/**
 * Dual-axis line chart with keyboard + pointer crosshair.
 * cfg: { title, x:[...], series:[{name, values, tone, axis:'left'|'right'}], tip(i), xLabel, height }
 */
export function lineChart(container, cfg) {
  mount(container, (W) => {
    const H = cfg.height || 280;
    const xs = cfg.x;
    const left = cfg.series.filter((s) => s.axis !== 'right');
    const right = cfg.series.filter((s) => s.axis === 'right');
    const markers = (cfg.markers || []).filter((mk) => isNum(mk.x));
    const hRefs = (cfg.refs || []).filter((r) => isNum(r.value));
    const m = { t: markers.length ? 34 : 16, r: right.length ? 62 : 18, b: 44, l: 62 };
    const domain = (list, extra = []) => {
      const v = [...list.flatMap((s) => s.values).filter(isNum), ...extra];
      return ticks(Math.min(0, ...v), Math.max(0, ...v), 5);
    };
    const tL = domain(left, hRefs.map((r) => r.value));
    const tR = right.length ? domain(right) : null;
    const yL = linear(tL[0], tL[tL.length - 1], H - m.b, m.t);
    const yR = tR ? linear(tR[0], tR[tR.length - 1], H - m.b, m.t) : yL;
    const xS = linear(Math.min(...xs), Math.max(...xs), m.l, W - m.r);

    const svg = sv('svg', {
      viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart-svg', role: 'img', 'aria-label': cfg.title || 'Line chart',
    });
    const grid = sv('g', { class: 'grid' });
    tL.forEach((t) => {
      const y = yL(t);
      grid.append(
        sv('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: t === 0 ? 'axis-zero' : 'grid-line' }),
        sv('text', { x: m.l - 8, y, class: `tick tone-${left[0].tone}`, 'text-anchor': 'end', 'dominant-baseline': 'middle' }, fmtTick(t)),
      );
    });
    if (tR) {
      tR.forEach((t) => grid.append(sv('text', {
        x: W - m.r + 8, y: yR(t), class: `tick tone-${right[0].tone}`, 'dominant-baseline': 'middle',
      }, fmtTick(t))));
    }
    const maxLabels = Math.max(2, Math.floor((W - m.l - m.r) / 34));
    const every = Math.ceil(xs.length / maxLabels);
    xs.forEach((xv, i) => {
      if (i % every && i !== xs.length - 1) return;
      grid.append(sv('text', { x: xS(xv), y: H - m.b + 18, class: 'tick', 'text-anchor': 'middle' }, fmtTick(xv)));
    });
    if (cfg.xLabel) grid.append(sv('text', { x: (m.l + W - m.r) / 2, y: H - 8, class: 'axis-label', 'text-anchor': 'middle' }, cfg.xLabel));
    if (left.length) grid.append(sv('text', { class: `axis-label tone-${left[0].tone}`, 'text-anchor': 'middle', transform: `translate(13 ${(m.t + H - m.b) / 2}) rotate(-90)` }, left.map((s) => s.name).join(' / ')));
    if (right.length) grid.append(sv('text', { class: `axis-label tone-${right[0].tone}`, 'text-anchor': 'middle', transform: `translate(${W - 10} ${(m.t + H - m.b) / 2}) rotate(90)` }, right.map((s) => s.name).join(' / ')));
    svg.append(grid);

    hRefs.forEach((rf) => {
      const y = yL(rf.value);
      svg.append(
        sv('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: `ref-line tone-${rf.tone || 'slate'}` }),
        sv('text', { x: W - m.r - 4, y: y - 6, class: `ref-label tone-${rf.tone || 'slate'}`, 'text-anchor': 'end' }, rf.label),
      );
    });
    markers.forEach((mk) => {
      const x = xS(mk.x);
      const endSide = x > (m.l + W - m.r) * 0.62;
      svg.append(
        sv('line', { x1: x, x2: x, y1: m.t - 10, y2: H - m.b, class: `ref-line marker-line tone-${mk.tone || 'crimson'}` }),
        sv('text', {
          x: endSide ? x - 5 : x + 5, y: m.t - 16, class: `ref-label tone-${mk.tone || 'crimson'}`, 'text-anchor': endSide ? 'end' : 'start',
        }, mk.label),
      );
    });

    const ptsBySeries = [];
    cfg.series.forEach((s) => {
      const yS = s.axis === 'right' ? yR : yL;
      let started = false;
      const d = s.values.map((v, i) => {
        if (!isNum(v)) { started = false; return ''; }
        const seg = `${started ? 'L' : 'M'}${xS(xs[i]).toFixed(2)},${yS(v).toFixed(2)}`;
        started = true;
        return seg;
      }).join(' ');
      svg.append(sv('path', { d, class: `line tone-${s.tone}`, pathLength: 1 }));
      const pts = s.values.map((v, i) => (isNum(v) ? sv('circle', { cx: xS(xs[i]), cy: yS(v), r: 3.2, class: `pt tone-${s.tone}` }) : null));
      pts.forEach((p) => { if (p) svg.append(p); });
      ptsBySeries.push(pts);
    });

    const cross = sv('line', { x1: 0, x2: 0, y1: m.t, y2: H - m.b, class: 'crosshair' });
    svg.append(cross);
    const overlay = sv('rect', {
      x: m.l, y: m.t, width: Math.max(1, W - m.l - m.r), height: Math.max(1, H - m.t - m.b), class: 'overlay', tabindex: 0,
      'aria-label': `${cfg.title || 'Line chart'}. Use left and right arrow keys to step through checkpoints.`,
    });
    svg.append(overlay);

    let cur = -1;
    const show = (i, cx, cy) => {
      cur = i;
      const x = xS(xs[i]);
      cross.setAttribute('x1', x);
      cross.setAttribute('x2', x);
      cross.classList.add('is-on');
      ptsBySeries.forEach((pts) => pts.forEach((p, k) => { if (p) p.classList.toggle('is-hot', k === i); }));
      showTipAt(cfg.tip ? cfg.tip(i) : String(xs[i]), cx, cy);
    };
    const hide = () => {
      cross.classList.remove('is-on');
      ptsBySeries.forEach((pts) => pts.forEach((p) => { if (p) p.classList.remove('is-hot'); }));
      hideTip();
    };
    const nearest = (clientX) => {
      const r = svg.getBoundingClientRect();
      const px = (clientX - r.left) * (W / r.width);
      let best = 0;
      let bd = Infinity;
      xs.forEach((xv, i) => {
        const dd = Math.abs(xS(xv) - px);
        if (dd < bd) { bd = dd; best = i; }
      });
      return best;
    };
    overlay.addEventListener('pointermove', (e) => show(nearest(e.clientX), e.clientX, e.clientY));
    overlay.addEventListener('pointerleave', hide);
    overlay.addEventListener('blur', hide);
    overlay.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      let i = cur < 0 ? 0 : cur;
      if (e.key === 'ArrowLeft') i = Math.max(0, i - 1);
      else if (e.key === 'ArrowRight') i = cur < 0 ? 0 : Math.min(xs.length - 1, i + 1);
      else if (e.key === 'Home') i = 0;
      else i = xs.length - 1;
      const r = svg.getBoundingClientRect();
      const k = r.width / W;
      show(i, r.left + xS(xs[i]) * k, r.top + m.t * k);
    });

    container.replaceChildren(
      legend(cfg.series.map((s) => ({ ...s, name: `${s.name}${s.axis === 'right' ? ' (right axis)' : ' (left axis)'}` }))),
      svg,
    );
  });
}

/* -------------------------------------------------------- number line */

/**
 * Annotated number line: shaded zones, hard walls and claimed points on one axis.
 * cfg: { title, min, max, zones:[{from,to,label,tone}], marks:[{value,label,tone,kind:'wall'|'point',tip}],
 *        valueFmt, height, tickCount }
 */
export function numberLine(container, cfg) {
  mount(container, (W) => {
    const H = cfg.height || 168;
    const marks = (cfg.marks || []).filter((mk) => isNum(mk.value));
    const rowsOfLabels = Math.min(2, marks.length);
    const m = { t: 18 + rowsOfLabels * 16, r: 26, b: 34, l: 26 };
    const lo = isNum(cfg.min) ? cfg.min : Math.min(...marks.map((mk) => mk.value));
    let hi = isNum(cfg.max) ? cfg.max : Math.max(...marks.map((mk) => mk.value));
    if (!(hi > lo)) hi = lo + 1;
    const xS = linear(lo, hi, m.l, W - m.r);
    const clampX = (v) => Math.max(m.l, Math.min(W - m.r, xS(v)));
    const axisY = H - m.b;
    const valFmt = cfg.valueFmt || ((v) => fmtAuto(v));
    const svg = sv('svg', {
      viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart-svg nl-svg', role: 'img', 'aria-label': cfg.title || 'Number line',
    });

    (cfg.zones || []).forEach((z) => {
      if (!isNum(z.from) || !isNum(z.to)) return;
      const x1 = clampX(Math.min(z.from, z.to));
      const x2 = clampX(Math.max(z.from, z.to));
      svg.append(sv('rect', {
        x: x1, y: m.t, width: Math.max(1, x2 - x1), height: Math.max(1, axisY - m.t), class: `nl-zone tone-${z.tone || 'slate'}`,
      }));
      if (z.label && x2 - x1 > 60) {
        svg.append(sv('text', {
          x: (x1 + x2) / 2, y: axisY - 10, class: `nl-zone-label tone-${z.tone || 'slate'}`, 'text-anchor': 'middle',
        }, clip(z.label, Math.max(6, Math.floor((x2 - x1) / 6.4)))));
      }
    });

    const grid = sv('g', { class: 'grid' });
    ticks(lo, hi, cfg.tickCount || (W < 560 ? 4 : 8)).filter((t) => t >= lo - 1e-9 && t <= hi + 1e-9).forEach((t) => {
      const x = xS(t);
      grid.append(
        sv('line', { x1: x, x2: x, y1: axisY, y2: axisY + 5, class: 'axis-zero' }),
        sv('text', { x, y: axisY + 18, class: 'tick', 'text-anchor': 'middle' }, (cfg.tickFmt || fmtTick)(t)),
      );
    });
    grid.append(sv('line', { x1: m.l, x2: W - m.r, y1: axisY, y2: axisY, class: 'axis-zero' }));
    svg.append(grid);

    marks.forEach((mk, k) => {
      const x = clampX(mk.value);
      const tone = mk.tone || 'slate';
      const ly = 12 + (k % 2) * 16;
      const endSide = x > (m.l + W - m.r) * 0.6;
      const tip = mk.tip || `${mk.label}\n${valFmt(mk.value)}`;
      const g = sv('g', { class: `nl-mark tone-${tone}`, tabindex: 0, 'data-tip': tip, 'aria-label': tip.replace(/\n/g, ' — ') });
      if (mk.kind === 'wall') {
        g.append(
          sv('rect', { x: x - 2, y: ly + 6, width: 4, height: Math.max(1, axisY - ly - 6), rx: 1, class: 'nl-wall' }),
        );
      } else {
        const cy = (m.t + axisY) / 2;
        g.append(
          sv('line', { x1: x, x2: x, y1: ly + 6, y2: axisY, class: 'nl-stem' }),
          sv('path', { d: `M${x},${cy - 8} L${x + 8},${cy} L${x},${cy + 8} L${x - 8},${cy} Z`, class: 'nl-point' }),
        );
      }
      g.append(sv('text', {
        x: endSide ? x - 6 : x + 6, y: ly, class: `ref-label tone-${tone}`, 'text-anchor': endSide ? 'end' : 'start', 'dominant-baseline': 'middle',
      }, mk.label));
      svg.append(g);
    });

    container.replaceChildren(svg);
  });
}

/* --------------------------------------------------- synthesis topology */

/**
 * Directed operator graph laid out by longest-path depth (x) and track lane (y).
 * Returns { select(id) }.
 */
export function renderTopology(container, topo, { onSelect } = {}) {
  const { nodes, edges } = topo;
  const ids = new Set(nodes.map((n) => n.id));
  const depth = Object.fromEntries(nodes.map((n) => [n.id, 0]));
  for (let pass = 0; pass < nodes.length; pass += 1) {
    edges.forEach((e) => {
      if (ids.has(e.from) && ids.has(e.to)) depth[e.to] = Math.max(depth[e.to], depth[e.from] + 1);
    });
  }
  const lanes = [...new Set(nodes.map((n) => n.track))];
  const maxD = Math.max(1, ...Object.values(depth));
  const W = 1180;
  const NW = 168;
  const NH = 76;
  const TOP = 92;
  const GAP = 142;
  const lowY = TOP + (lanes.length - 1) * GAP;
  const H = lowY + NH / 2 + 104;
  const x0 = NW / 2 + 26;
  const step = (W - 2 * x0) / maxD;
  const P = {};
  nodes.forEach((n) => { P[n.id] = { x: x0 + depth[n.id] * step, y: TOP + lanes.indexOf(n.track) * GAP }; });

  const kindOf = (type) => (String(type).includes('bridge') ? 'bridge' : String(type).startsWith('ft') ? 'ft' : 'opt');

  const pathFor = (e) => {
    const a = P[e.from];
    const b = P[e.to];
    const skip = depth[e.to] - depth[e.from] > 1;
    if (skip) {
      const down = b.y >= a.y;
      const detour = down ? Math.max(a.y, b.y) + NH / 2 + 60 : Math.min(a.y, b.y) - NH / 2 - 60;
      const sx = a.x - NW / 4;
      const sy = a.y + (down ? NH / 2 : -NH / 2);
      const ty = b.y + (down ? NH / 2 : -NH / 2);
      return `M${sx},${sy} C${sx},${detour} ${b.x},${detour} ${b.x},${ty}`;
    }
    if (a.y === b.y) return `M${a.x + NW / 2},${a.y} L${b.x - NW / 2},${b.y}`;
    const down = b.y > a.y;
    const sy = a.y + (down ? NH / 2 : -NH / 2);
    const tx = b.x - NW / 2;
    return `M${a.x},${sy} C${a.x},${b.y} ${tx - 40},${b.y} ${tx},${b.y}`;
  };

  const svg = sv('svg', {
    viewBox: `0 0 ${W} ${H}`, class: 'topo-svg', role: 'group', 'aria-label': 'Synthesis topology: operators and directed signals',
  });
  svg.append(sv('defs', null, ['opt', 'ft', 'bridge'].map((k) => sv('marker', {
    id: `topo-arrow-${k}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse',
  }, sv('path', { d: 'M0,0 L10,5 L0,10 z', class: `arrow-head edge-${k}` })))));

  lanes.forEach((lane, i) => {
    const y = TOP + i * GAP;
    svg.append(
      sv('line', { x1: 10, x2: W - 10, y1: y, y2: y, class: `lane-line track-${lane}` }),
      sv('text', { x: 12, y: y - NH / 2 - 12, class: `lane-label track-${lane}` }, `${lane} lane`),
    );
  });

  const edgeEls = edges.filter((e) => ids.has(e.from) && ids.has(e.to)).map((e, i) => {
    const kind = kindOf(e.type);
    const d = pathFor(e);
    const pid = `topo-edge-${i}`;
    const g = sv('g', { class: 'edge-g', 'data-from': e.from, 'data-to': e.to },
      sv('path', { id: pid, d, class: `edge edge-${kind}`, 'marker-end': `url(#topo-arrow-${kind})` }),
      sv('path', { d, class: 'edge-hit', 'data-tip': `${e.from} → ${e.to} · ${e.type}\n${e.label}` }));
    if (!REDUCED_MOTION) {
      const mp = sv('mpath', { href: `#${pid}` });
      mp.setAttributeNS(XLINK_NS, 'xlink:href', `#${pid}`);
      g.append(sv('circle', { r: 3.4, class: `pulse edge-${kind}` },
        sv('animateMotion', { dur: `${(2.2 + (i % 3) * 0.45).toFixed(2)}s`, repeatCount: 'indefinite', rotate: 'auto' }, mp)));
    }
    return g;
  });
  edgeEls.forEach((g) => svg.append(g));

  const nodeEls = [];
  nodes.forEach((n, i) => {
    const { x, y } = P[n.id];
    const g = sv('g', {
      class: `topo-node track-${n.track}`, transform: `translate(${x} ${y})`, tabindex: 0, role: 'button',
      'aria-pressed': 'false', 'aria-label': `${n.id}: ${n.title}. ${n.headline}`, 'data-id': n.id,
    },
    sv('rect', { x: -NW / 2, y: -NH / 2, width: NW, height: NH, rx: 10, class: 'node-box' }),
    sv('rect', { x: -NW / 2, y: -NH / 2 + 10, width: 3, height: NH - 20, rx: 1.5, class: 'node-rail' }),
    sv('text', { x: -NW / 2 + 14, y: -NH / 2 + 22, class: 'node-id' }, n.id),
    sv('text', { x: NW / 2 - 12, y: -NH / 2 + 21, class: 'node-smith', 'text-anchor': 'end' }, `smith ${fmtAuto(n.smith_ratio)}`),
    sv('text', { x: -NW / 2 + 14, y: 7, class: 'node-title' }, clip(n.title, 22)),
    sv('text', { x: -NW / 2 + 14, y: 25, class: 'node-head' }, clip(n.headline, 24)));
    g.addEventListener('click', () => { if (onSelect) onSelect(n.id); });
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (onSelect) onSelect(n.id);
      } else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
        nodeEls[(i + dir + nodeEls.length) % nodeEls.length].focus();
      }
    });
    nodeEls.push(g);
    svg.append(g);
  });

  container.replaceChildren(svg);

  return {
    select(id) {
      nodeEls.forEach((g) => {
        const on = g.getAttribute('data-id') === id;
        g.classList.toggle('is-selected', on);
        g.setAttribute('aria-pressed', String(on));
      });
      edgeEls.forEach((g) => {
        const hot = g.getAttribute('data-from') === id || g.getAttribute('data-to') === id;
        g.classList.toggle('is-hot', hot);
        g.classList.toggle('is-dim', !hot);
      });
    },
  };
}
