/*
 * app.js — HALO ⊗ SiliStack showcase orchestrator.
 * Single source of truth: fetch('./data/metrics.json'). This file contains no telemetry
 * literals; every KPI, SHA, cost, theorem and milestone is read from the payload.
 */

import {
  h, chip, stat, callout, disclaimer, copyBtn, shaBlock, metaChip,
  fmt, fmtAuto, fmtX, fmtPct, fmtUsd, fmtSci, shortSha, humanKey, isNum, decimalsOf,
  signTone, trackTone, edgeTone,
  initTooltip, barChart, hBarChart, lineChart, renderTopology, REDUCED_MOTION,
} from './charts.js';
import {
  inlineCode, dataTable, wallMatches, renderWalls, renderE2ETable, renderPhaseShift,
  renderAntiCheat, renderTripwires, renderTheorems, renderRounds, renderRiccati, renderP2bTable,
} from './matrices.js';

const $ = (sel, root = document) => root.querySelector(sel);
const setKids = (el, ...kids) => el.replaceChildren(...kids.filter((k) => k !== null && k !== undefined && k !== false));
const VIEW_KEY = 'wc-showcase:view';

const state = {
  data: null,
  view: 'judge',
  cell: null,
  cellKeys: [],
  kernel: 'p2a',
  p2bFamily: 'all',
  wallScope: 'all',
  gate: 'all',
  thmCat: 'all',
  thmQuery: '',
  progMode: 'aggregate',
  topo: null,
};

/* ================================================================ shared */

const nodeById = (id) => (state.data?.synthesis_topology?.nodes || []).find((n) => n.id === id);

function honestWall(node) {
  if (!node) return null;
  return callout('crimson', `Honest wall · ${node.id} ${node.title}`, node.honest_wall, 'wall-callout');
}

function leanVersion(d) {
  const m = /version\s+([\d.]+)/.exec(d.track_spec?.hardware?.lean_version || '');
  return m ? m[1] : (d.verification_ledger?.lean_opti_equiv?.lean_version || '');
}

function panel(title, sub, kids = [], cls = '') {
  return h('div', { class: `subpanel${cls ? ` ${cls}` : ''}` },
    h('div', { class: 'subpanel-head' }, h('h4', null, title), sub ? h('p', { class: 'subpanel-sub' }, sub) : null),
    kids);
}

const chartBox = (id) => h('div', { class: 'chart', id });

function announce(msg) {
  const el = $('#sr-live');
  if (!el) return;
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; });
}

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 1800);
}

function fmtDateUtc(iso) {
  const t = Date.parse(iso);
  if (!isNum(t)) return iso;
  return `${new Date(t).toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

function issueRef(url) {
  const m = /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/.exec(url || '');
  return m ? `${m[2]}#${m[3]}` : url;
}

/** Accessible tablist; returns nothing, calls onChange(id). */
function tabs(el, items, active, onChange, panelId) {
  const idFor = (id) => `tab-${el.id}-${id}`;
  const select = (id) => {
    el.querySelectorAll('[role="tab"]').forEach((b) => {
      const on = b.id === idFor(id);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    if (panelId) document.getElementById(panelId)?.setAttribute('aria-labelledby', idFor(id));
    onChange(id);
  };
  el.replaceChildren(...items.map((it) => h('button', {
    type: 'button',
    role: 'tab',
    id: idFor(it.id),
    class: `tab${it.team ? ' team-only' : ''}`,
    'aria-selected': String(it.id === active),
    'aria-controls': panelId || null,
    tabindex: it.id === active ? 0 : -1,
    onclick: () => select(it.id),
  }, h('span', { class: 'tab-l' }, it.label), it.sub ? h('span', { class: 'tab-sub' }, it.sub) : null)));
  if (panelId) document.getElementById(panelId)?.setAttribute('aria-labelledby', idFor(active));
  el.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const btns = [...el.querySelectorAll('[role="tab"]')].filter((b) => b.offsetParent !== null);
    const idx = btns.indexOf(document.activeElement);
    if (idx < 0) return;
    e.preventDefault();
    let n = idx;
    if (e.key === 'ArrowLeft') n = (idx - 1 + btns.length) % btns.length;
    else if (e.key === 'ArrowRight') n = (idx + 1) % btns.length;
    else if (e.key === 'Home') n = 0;
    else n = btns.length - 1;
    btns[n].click();
    btns[n].focus();
  };
}

/** Toolbar of aria-pressed filter buttons. */
function filterBar(el, items, active, onChange) {
  const btns = items.map((it) => h('button', {
    type: 'button',
    class: 'filter',
    'aria-pressed': String(it.id === active),
  }, it.label, isNum(it.count) ? h('span', { class: 'filter-n' }, String(it.count)) : null));
  btns.forEach((b, i) => b.addEventListener('click', () => {
    btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    onChange(items[i].id);
  }));
  el.replaceChildren(...btns);
}

/* ============================================================ view mode */

function setView(v, persist = true) {
  state.view = v;
  document.body.dataset.view = v;
  $('#btn-judge').setAttribute('aria-pressed', String(v === 'judge'));
  $('#btn-team').setAttribute('aria-pressed', String(v === 'team'));
  if (persist) {
    try { localStorage.setItem(VIEW_KEY, v); } catch (_) { /* storage unavailable */ }
    announce(v === 'team' ? 'Team Live View: engineering columns, CLI commands and milestones unlocked.' : 'Judge View: executive presentation.');
  }
  if (state.data && v === 'judge' && state.progMode !== 'aggregate') {
    state.progMode = 'aggregate';
    renderProgressionModes();
    renderProgression();
  }
}

function initViewSwitch() {
  let v = 'judge';
  const q = new URLSearchParams(window.location.search).get('view');
  if (q === 'team' || q === 'judge') v = q;
  else {
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      if (saved === 'team' || saved === 'judge') v = saved;
    } catch (_) { /* storage unavailable */ }
  }
  setView(v, false);
  $('#btn-judge').addEventListener('click', () => setView('judge'));
  $('#btn-team').addEventListener('click', () => setView('team'));
  document.querySelectorAll('[data-set-view]').forEach((b) => b.addEventListener('click', () => {
    setView(b.getAttribute('data-set-view'));
    const target = b.getAttribute('data-focus');
    if (target) document.getElementById(target)?.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
  }));
}

/* ============================================================ clipboard */

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) { /* fall through */ }
  try {
    const ta = h('textarea', { readonly: true, style: { position: 'fixed', top: '-1000px', opacity: '0' } });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (_) {
    return false;
  }
}

function initCopy() {
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest ? e.target.closest('[data-copy]') : null;
    if (!btn) return;
    const ok = await copyText(btn.getAttribute('data-copy'));
    const lbl = btn.querySelector('.btn-copy-txt');
    const orig = btn.getAttribute('data-label') || 'Copy';
    btn.classList.toggle('is-copied', ok);
    btn.classList.toggle('is-failed', !ok);
    if (lbl) lbl.textContent = ok ? 'Copied' : 'Failed';
    toast(ok ? 'Copied to clipboard' : 'Clipboard unavailable — select the text manually');
    setTimeout(() => {
      btn.classList.remove('is-copied', 'is-failed');
      if (lbl) lbl.textContent = orig;
    }, 1400);
  });
}

/* ============================================== provenance drawer (modal) */

let drawerReturn = null;
let drawerTimer = null;

function initDrawer() {
  $('#prov-close').addEventListener('click', closeDrawer);
  $('#prov-backdrop').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    const dr = $('#prov-drawer');
    if (dr.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDrawer();
    } else if (e.key === 'Tab') {
      const f = [...dr.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
}

function openDrawer({ kicker, title, rows, checks, note }) {
  const dr = $('#prov-drawer');
  const bd = $('#prov-backdrop');
  clearTimeout(drawerTimer);
  $('#prov-kicker').textContent = kicker || 'Provenance Inspector';
  $('#prov-title').textContent = title;
  setKids($('#prov-body'),
    checks && checks.length
      ? h('ul', { class: 'prov-checks' }, checks.map((c) => h('li', { class: `check tone-${c.ok ? 'emerald' : 'amber'}` },
        h('span', { class: 'check-ico', 'aria-hidden': 'true' }, c.ok ? '✓' : '!'), h('span', null, c.text))))
      : null,
    h('dl', { class: 'prov-dl' }, rows.filter(Boolean).map(([k, v, o = {}]) => [
      h('dt', null, k),
      h('dd', { class: o.mono ? 'mono' : null },
        h('span', { class: 'prov-v' }, o.sha ? shaBlock(v) : v),
        o.copy ? copyBtn(String(v), 'Copy') : null,
        o.href ? h('a', { href: o.href, target: '_blank', rel: 'noopener noreferrer', class: 'ext' }, 'open ↗') : null),
    ])),
    note ? h('p', { class: 'prov-note' }, note) : null,
  );
  drawerReturn = document.activeElement;
  dr.hidden = false;
  bd.hidden = false;
  document.body.classList.add('has-drawer');
  requestAnimationFrame(() => {
    dr.classList.add('is-open');
    bd.classList.add('is-open');
    $('#prov-close').focus();
  });
}

function closeDrawer() {
  const dr = $('#prov-drawer');
  const bd = $('#prov-backdrop');
  if (dr.hidden) return;
  dr.classList.remove('is-open');
  bd.classList.remove('is-open');
  document.body.classList.remove('has-drawer');
  const done = () => { dr.hidden = true; bd.hidden = true; };
  clearTimeout(drawerTimer);
  if (REDUCED_MOTION) done(); else drawerTimer = setTimeout(done, 260);
  if (drawerReturn && typeof drawerReturn.focus === 'function') drawerReturn.focus();
}

function manifestBySha(sha) {
  return Object.entries(state.data.provenance.source_files || {}).find(([, f]) => f.sha256 === sha) || null;
}

function commitBySha(sha) {
  return Object.entries(state.data.provenance).find(([, v]) => v && typeof v === 'object' && v.commit_sha === sha) || null;
}

function manifestRows(entry) {
  if (!entry) return [];
  const [key, f] = entry;
  return [
    ['manifest key', key, { mono: true }],
    ['manifest path', `${f.repo}/${f.path}`, { mono: true }],
    ['manifest bytes', fmt(f.bytes, 0), { mono: true }],
  ];
}

function commitRows(sha) {
  const c = commitBySha(sha);
  if (!c) return [];
  return [
    ['commit subject', c[1].commit_subject],
    ['commit date', c[1].commit_date_iso, { mono: true }],
  ];
}

function openKpiProvenance(k) {
  const d = state.data;
  const sf = d.provenance.source_files?.[k.source_key];
  const keyMatch = !!sf && sf.sha256 === k.source_sha256;
  const known = commitBySha(k.commit_sha);
  openDrawer({
    title: k.label,
    checks: [
      { ok: keyMatch, text: keyMatch ? `source_sha256 matches provenance.source_files.${k.source_key}` : `source_sha256 not matched to a manifest entry for "${k.source_key}"` },
      { ok: !!known, text: known ? `commit_sha pinned in provenance.${known[0]}` : 'commit_sha not found in provenance commit pins' },
    ],
    rows: [
      ['source_file', k.source_file, { mono: true }],
      ['source_key', k.source_key, { mono: true }],
      ['source_sha256', k.source_sha256, { mono: true, sha: true, copy: true }],
      ['commit_sha', k.commit_sha, { mono: true, copy: true }],
      ...commitRows(k.commit_sha),
      ['verification_scope', k.verification_scope],
      ['track', k.track, { mono: true }],
      ...(sf ? manifestRows([k.source_key, sf]) : []),
      ['payload_sha256', d.payload_sha256, { mono: true, sha: true, copy: true }],
    ],
  });
}

function openNodeProvenance(n) {
  const d = state.data;
  const m = manifestBySha(n.source_sha256);
  openDrawer({
    kicker: 'Operator SHA trace',
    title: `${n.id} · ${n.title}`,
    checks: [{ ok: !!m, text: m ? `source_sha256 matches provenance.source_files.${m[0]}` : 'source_sha256 not present in the source manifest' }],
    rows: [
      ['module', n.module, { mono: true, copy: true }],
      ['source_file', n.source_file, { mono: true }],
      ['source_sha256', n.source_sha256, { mono: true, sha: true, copy: true }],
      ...manifestRows(m),
      ['payload_sha256', d.payload_sha256, { mono: true, sha: true, copy: true }],
    ],
  });
}

function openRoundProvenance(r) {
  const m = manifestBySha(r.artifact_sha256);
  const pathOk = !!m && m[1].path === r.artifact_path;
  openDrawer({
    kicker: 'Artifact verification',
    title: `${r.round} · ${r.repo}`,
    checks: [
      { ok: !!m, text: m ? `artifact_sha256 matches provenance.source_files.${m[0]}` : 'artifact_sha256 not present in the source manifest' },
      { ok: pathOk, text: pathOk ? 'artifact_path matches manifest path' : 'artifact_path differs from manifest path (or no manifest entry)' },
    ],
    rows: [
      ['artifact_path', r.artifact_path, { mono: true }],
      ['artifact_sha256', r.artifact_sha256, { mono: true, sha: true, copy: true }],
      ...manifestRows(m),
      ['hardware', r.hardware],
      ['spend', fmtUsd(r.spend_usd), { mono: true }],
      ['status', r.status, { mono: true }],
      ['verify command', r.verify_cmd, { mono: true, copy: true }],
      ['repository', r.repo_url, { mono: true, href: r.repo_url }],
    ],
    note: r.headline,
  });
}

function openPayloadProvenance() {
  const d = state.data;
  const a = d.provenance.halo_anchor;
  openDrawer({
    kicker: 'Payload manifest',
    title: d.schema,
    rows: [
      ['payload_sha256', d.payload_sha256, { mono: true, sha: true, copy: true }],
      ['halo anchor', `${a.repo}@${a.branch} v${a.version}`, { mono: true }],
      ['halo pinned commit', a.pinned_commit, { mono: true, copy: true }],
      ...Object.entries(d.provenance)
        .filter(([, v]) => v && typeof v === 'object' && v.commit_sha)
        .map(([k, v]) => [`${k.replace(/_/g, '-')} commit`, v.commit_sha, { mono: true, copy: true }]),
      ...Object.entries(d.provenance.source_files || {}).map(([k, f]) => [
        k,
        h('span', { class: 'prov-file' }, h('span', { class: 'mono' }, `${f.repo}/${f.path} · ${fmt(f.bytes, 0)} B`), shaBlock(f.sha256)),
      ]),
    ],
  });
}

/* ============================================================== top bar */

function startCountdown(iso) {
  const target = Date.parse(iso);
  const box = $('#countdown');
  const val = $('#countdown-value');
  const lbl = $('#countdown-label');
  if (!isNum(target)) { val.textContent = '—'; return; }
  const when = new Date(target);
  lbl.textContent = `to cutoff · ${when.toLocaleString('en-US', {
    timeZone: 'UTC', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  })} UTC`;
  box.title = `Competition cutoff ${iso}`;
  const pad = (n) => String(n).padStart(2, '0');
  const tick = () => {
    let ms = target - Date.now();
    if (ms <= 0) {
      val.textContent = 'CUTOFF PASSED';
      box.classList.add('is-passed');
      return false;
    }
    const DAY = 864e5;
    const HOUR = 36e5;
    const MIN = 6e4;
    const days = Math.floor(ms / DAY); ms -= days * DAY;
    const hrs = Math.floor(ms / HOUR); ms -= hrs * HOUR;
    const mins = Math.floor(ms / MIN); ms -= mins * MIN;
    const secs = Math.floor(ms / 1000);
    val.textContent = `${days}d ${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    box.classList.toggle('is-urgent', days < 1);
    return true;
  };
  if (tick()) {
    const id = setInterval(() => { if (!tick()) clearInterval(id); }, 1000);
  }
}

function renderTopbar(d) {
  const a = d.provenance.halo_anchor;
  const badge = $('#halo-badge');
  badge.replaceChildren(h('span', { class: 'hb-k' }, `halo@${a.branch}`), h('span', { class: 'hb-v' }, `v${a.version}`));
  badge.title = `${a.repo} @ ${a.pinned_commit}`;
  badge.setAttribute('aria-label', `Pinned HALO ${a.branch} branch, version ${a.version}, commit ${shortSha(a.pinned_commit)}`);
  startCountdown(d.competition_cutoff_utc);
}

/* ======================================================= 01 hero + KPIs */

const KPI_TONE = {
  e2e_h200_throughput: 'emerald',
  vram_saved_gib: 'emerald',
  nvml_energy_delta: 'amber',
  nvfp4_frozen_bank: 'emerald',
  lean_pass4_jump: 'cyan',
  pure_init_theorems: 'cyan',
  anticheat_false_pass: 'crimson',
  total_cloud_spend: 'amber',
};
const kpiTone = (k) => KPI_TONE[k.id] || trackTone(k.track);
const isEnergyKpi = (k) => /nvml|energy|joule/i.test(`${k.id} ${k.label}`);

function countUp(el) {
  const target = Number(el.getAttribute('data-target'));
  const dec = Number(el.getAttribute('data-decimals')) || 0;
  if (REDUCED_MOTION || !isNum(target)) { el.textContent = fmt(target, dec); return; }
  const dur = 700;
  const t0 = performance.now();
  const frame = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const e = 1 - (1 - p) ** 3;
    el.textContent = fmt(target * e, dec);
    if (p < 1) requestAnimationFrame(frame);
    else el.textContent = fmt(target, dec);
  };
  requestAnimationFrame(frame);
}

function kpiCard(k, d) {
  const tone = kpiTone(k);
  const finalText = `${k.prefix || ''}${fmt(k.value, k.decimals)}${k.suffix || ''}`;
  return h('article', { class: `kpi tone-${tone}`, 'aria-labelledby': `kpi-${k.id}-l` },
    h('div', { class: 'kpi-top' }, chip(k.track, trackTone(k.track), 'mono'), h('span', { class: 'kpi-badge mono' }, k.badge)),
    h('h3', { class: 'kpi-label', id: `kpi-${k.id}-l` }, k.label),
    h('p', { class: 'kpi-value' },
      h('span', { class: 'sr-only' }, finalText),
      k.prefix ? h('span', { class: 'kpi-affix', 'aria-hidden': 'true' }, k.prefix) : null,
      h('span', { class: 'kpi-num', 'data-target': k.value, 'data-decimals': k.decimals, 'aria-hidden': 'true' }, fmt(0, k.decimals)),
      k.suffix ? h('span', { class: 'kpi-affix', 'aria-hidden': 'true' }, k.suffix) : null),
    h('p', { class: 'kpi-sub' }, k.subtext),
    isEnergyKpi(k) ? disclaimer(d.energy_disclaimer) : null,
    h('p', { class: 'kpi-scope' }, k.verification_scope),
    h('footer', { class: 'kpi-foot' },
      h('span', { class: 'kpi-sha mono', title: k.source_sha256 }, `sha256 ${shortSha(k.source_sha256, 10)}`),
      h('button', {
        type: 'button', class: 'btn btn-trace', 'aria-haspopup': 'dialog', onclick: () => openKpiProvenance(k),
        'aria-label': `Trace SHA provenance for ${k.label}`,
      }, h('span', { 'aria-hidden': 'true' }, '⌗ '), 'Trace SHA')));
}

function renderHero(d) {
  const to = d.track_opti;
  const ts = d.track_spec;
  const a = d.provenance.halo_anchor;
  $('#hero-sub').replaceChildren(
    'Track 1 accelerates ', h('code', null, to.model_id), ' on ', h('strong', null, to.hardware.gpu_name),
    ' against ', h('code', null, `${a.repo}@${a.branch}`), '. Track 2 specializes ',
    h('code', null, ts.hardware.model_id), ' for Pure-Init Lean ', h('strong', null, leanVersion(d)),
    ' on ', h('strong', null, ts.hardware.gpu_name), '.',
  );
  const p = d.provenance;
  $('#hero-meta').replaceChildren(
    metaChip('schema', d.schema),
    ...Object.entries(p).filter(([, v]) => v && typeof v === 'object' && v.commit_sha)
      .map(([k, v]) => metaChip(k.replace(/_/g, '-'), v.commit_short || shortSha(v.commit_sha), { title: `${v.commit_sha} — ${v.commit_subject}` })),
    metaChip('anchor', shortSha(a.pinned_commit), { title: `${a.repo}@${a.branch} ${a.pinned_commit}` }),
    metaChip('payload', shortSha(d.payload_sha256, 16), { title: d.payload_sha256 }),
    h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-haspopup': 'dialog', onclick: openPayloadProvenance }, 'Inspect manifest'),
  );

  const grid = $('#kpi-grid');
  grid.replaceChildren(...d.hero_kpis.map((k) => kpiCard(k, d)));
  const nums = () => grid.querySelectorAll('.kpi-num').forEach(countUp);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries, obs) => {
      if (entries.some((en) => en.isIntersecting)) { nums(); obs.disconnect(); }
    }, { threshold: 0.15 });
    io.observe(grid);
  } else {
    nums();
  }

  $('#hero-commits').replaceChildren(...Object.entries(p)
    .filter(([, v]) => v && typeof v === 'object' && v.commit_sha)
    .map(([k, v]) => h('article', { class: `commit-card tone-${trackTone(k)}` },
      h('header', { class: 'commit-head' },
        h('span', { class: 'commit-repo mono' }, k.replace(/_/g, '-')),
        h('span', { class: 'commit-sha mono', title: v.commit_sha }, v.commit_short || shortSha(v.commit_sha)),
        copyBtn(v.commit_sha, 'SHA')),
      h('p', { class: 'commit-subj' }, v.commit_subject),
      h('time', { class: 'commit-date mono', datetime: v.commit_date_iso }, fmtDateUtc(v.commit_date_iso)))));
}

/* ======================================================= 02 topology */

function selectNode(id) {
  const d = state.data;
  const n = nodeById(id);
  if (!n) return;
  state.topo.select(id);
  const edges = d.synthesis_topology.edges.filter((e) => e.from === id || e.to === id);
  setKids($('#operator-inspector'),
    h('p', { class: 'eyebrow' }, 'Operator Inspector'),
    h('header', { class: 'insp-head' },
      h('span', { class: `insp-id tone-${trackTone(n.track)}` }, n.id),
      h('div', null,
        h('h3', { class: 'insp-title' }, n.title),
        h('div', { class: 'insp-meta' }, chip(`track · ${n.track}`, trackTone(n.track), 'mono'), chip(`Smith ratio ${fmtAuto(n.smith_ratio)}`, 'slate', 'mono')))),
    h('p', { class: 'insp-headline mono' }, n.headline),
    h('section', { class: 'insp-sec' },
      h('h4', { class: 'insp-h' }, 'Module'),
      h('div', { class: 'insp-module' }, h('code', null, n.module), copyBtn(n.module))),
    h('section', { class: 'insp-sec' },
      h('h4', { class: 'insp-h' }, 'Invariants'),
      h('ul', { class: 'inv-list' }, n.invariants.map((i) => h('li', null, i)))),
    h('section', { class: 'insp-sec' },
      h('h4', { class: 'insp-h' }, 'Telemetry'),
      h('dl', { class: 'metric-grid' }, Object.entries(n.metrics || {}).map(([k, v]) => [h('dt', null, humanKey(k)), h('dd', { class: 'mono' }, fmtAuto(v))]))),
    edges.length ? h('section', { class: 'insp-sec' },
      h('h4', { class: 'insp-h' }, 'Signals'),
      h('ul', { class: 'edge-list' }, edges.map((e) => h('li', null,
        h('span', { class: 'edge-dir mono' }, `${e.from} → ${e.to}`),
        h('span', { class: 'edge-lbl' }, e.label),
        chip(e.type, edgeTone(e.type), 'mono'))))) : null,
    callout('crimson', 'Honest wall', n.honest_wall, 'wall-callout'),
    h('section', { class: 'insp-trace' },
      h('h4', { class: 'insp-h' }, 'SHA trace'),
      h('code', { class: 'insp-src' }, n.source_file),
      h('div', { class: 'insp-trace-row' },
        h('span', { class: 'mono dim' }, shortSha(n.source_sha256, 16)),
        h('button', { type: 'button', class: 'btn btn-trace', 'aria-haspopup': 'dialog', onclick: () => openNodeProvenance(n) }, 'Trace SHA'))),
  );
}

function renderTopologySection(d) {
  const topo = d.synthesis_topology;
  state.topo = renderTopology($('#topo-canvas'), topo, { onSelect: (id) => { selectNode(id); announce(`Selected operator ${id}`); } });
  const tracks = [...new Set(topo.nodes.map((n) => n.track))];
  const types = [...new Set(topo.edges.map((e) => e.type))];
  $('#topo-legend').replaceChildren(
    ...tracks.map((t) => h('span', { class: `legend-i tone-${trackTone(t)}` }, h('i', { class: 'legend-sw', 'aria-hidden': 'true' }), `${t} node`)),
    ...types.map((t) => h('span', { class: `legend-i is-line tone-${edgeTone(t)}` }, h('i', { class: 'legend-ln', 'aria-hidden': 'true' }), t)),
  );
  const first = topo.nodes.find((n) => n.track === 'bridge') || topo.nodes[0];
  if (first) selectNode(first.id);

  const walls = topo.no_forced_bridge_walls || [];
  $('#walls-count').textContent = `${walls.length} walls`;
  const preferred = ['opt', 'ft', 'bridge'];
  const extra = [...new Set(walls.map((w) => w.scope))].filter((s) => s !== 'both' && !preferred.includes(s));
  const scopes = [...preferred, ...extra].filter((s) => walls.some((w) => wallMatches(w, s)));
  filterBar($('#walls-filters'), [
    { id: 'all', label: 'All', count: walls.length },
    ...scopes.map((s) => ({ id: s, label: s, count: walls.filter((w) => wallMatches(w, s)).length })),
  ], state.wallScope, (id) => { state.wallScope = id; renderWalls($('#walls-list'), walls, id); });
  renderWalls($('#walls-list'), walls, state.wallScope);

  const toggle = $('#walls-toggle');
  const body = $('#walls-panel');
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    body.hidden = open;
  });
}

/* ======================================================= 03 track 1 */

const seqOf = (k) => {
  const m = /^e2e_(\d+)x(\d+)$/.exec(k);
  return m ? Number(m[1]) * Number(m[2]) : 0;
};

function deltaChain(rows, base) {
  return h('ol', { class: 'delta-chain', 'aria-label': 'Stage progression' }, rows.map((r) => h('li', {
    class: `dc-step tone-${r === base ? 'slate' : signTone(r.delta_pct)}`,
  },
  h('span', { class: 'dc-day' }, r.day),
  h('span', { class: 'dc-label' }, r.label),
  h('span', { class: 'dc-val mono' }, r === base ? `${fmt(r.tok_s, 2)} tok/s` : `${fmtPct(r.delta_pct, undefined, true)} · ${fmtX(r.speedup_x)}`))));
}

function regressionNote(rows, base) {
  const reg = rows.filter((r) => isNum(r.speedup_x) && r.speedup_x < 1);
  if (!reg.length) return null;
  const worst = reg.reduce((a, b) => (a.delta_pct < b.delta_pct ? a : b));
  const after = rows.filter((r) => r !== worst && r !== base);
  const chain = after.map((r) => `${r.label} ${fmtPct(r.delta_pct, undefined, true)}`).join(' → ');
  return callout('amber', `Regression caught · ${worst.label}`,
    `${worst.day}: ${fmtPct(worst.delta_pct, undefined, true)} (${fmtX(worst.speedup_x)}) vs ${base.label} at ${fmt(base.tok_s, 2)} tok/s. Recovery path: ${chain}.`);
}

function renderCell() {
  const d = state.data;
  const t = d.track_opti;
  const body = $('#t1-cell-body');
  if (state.cell === 'geomean') { renderGeomean(body); return; }
  const rows = t[state.cell] || [];
  if (!rows.length) { body.replaceChildren(h('p', { class: 'empty' }, 'No rows for this cell.')); return; }
  const base = rows.find((r) => r.stage === 'baseline_warm') || rows.find((r) => r.speedup_x === 1) || rows[0];
  const cell = state.cell.replace(/^e2e_/, '');
  const thr = chartBox('chart-thr');
  const vram = chartBox('chart-vram');
  const nrg = chartBox('chart-nrg');
  const tbl = h('div', { class: 'e2e-table' });
  setKids(body,
    deltaChain(rows, base),
    regressionNote(rows, base),
    h('div', { class: 'chart-grid' },
      panel('Throughput', `${cell} · tok/s per stage · speedup vs ${base.label}`, [thr], 'span-2'),
      panel('Peak VRAM', 'PyTorch allocator peak · Alloc vs Reserved (GiB)', [vram]),
      panel('NVML energy', 'J/step bars · tok/J annotated · Δ vs baseline', [nrg, disclaimer(d.energy_disclaimer)])),
    panel('Full E2E comparison', 'Parity badges: batch-digest match and mean loss relative diff (dLoss)', [tbl]),
  );

  barChart(thr, {
    title: `Throughput in tokens per second, ${cell}`,
    height: 290,
    yLabel: 'tok/s',
    categories: rows.map((r) => ({
      label: r.label,
      sub: r === base ? 'baseline' : `${fmtX(r.speedup_x)} · ${fmtPct(r.delta_pct, undefined, true)}`,
      subTone: r === base ? 'slate' : signTone(r.delta_pct),
    })),
    series: [{ name: 'tok/s', values: rows.map((r) => r.tok_s), tone: (v, i) => (rows[i] === base ? 'slate' : signTone(rows[i].delta_pct)), legendTone: 'emerald' }],
    refs: [{ value: base.tok_s, label: `baseline ${fmt(base.tok_s, 2)} tok/s`, tone: 'slate', align: 'start' }],
    valueFmt: (v) => fmt(v, 0),
    legend: false,
    tip: (i) => {
      const r = rows[i];
      return `${r.label} (${r.day})\n${fmt(r.tok_s, 2)} tok/s · ${fmtX(r.speedup_x)} · ${fmtPct(r.delta_pct, undefined, true)}\nmedian step ${fmt(r.median_step_ms, 2)} ms`;
    },
  });

  barChart(vram, {
    title: `Peak VRAM allocated vs reserved, ${cell}`,
    height: 260,
    yLabel: 'GiB',
    categories: rows.map((r) => ({
      label: r.label,
      sub: `Δres ${fmt(r.vram_reserved_delta_gib, 3, { sign: true })}`,
      subTone: signTone(r.vram_reserved_delta_gib, true),
    })),
    series: [
      { name: 'Peak alloc (GiB)', values: rows.map((r) => r.peak_alloc_gib), tone: 'slate' },
      { name: 'Peak reserved (GiB)', values: rows.map((r) => r.peak_reserved_gib), tone: 'amber' },
    ],
    valueFmt: (v) => fmt(v, 1),
    tip: (i, j) => {
      const r = rows[i];
      return j === 0
        ? `${r.label}\nalloc ${fmt(r.peak_alloc_gib, 3)} GiB (${fmt(r.vram_alloc_delta_gib, 3, { sign: true })})`
        : `${r.label}\nreserved ${fmt(r.peak_reserved_gib, 3)} GiB (${fmt(r.vram_reserved_delta_gib, 3, { sign: true })})`;
    },
  });

  barChart(nrg, {
    title: `NVML joules per step, ${cell}`,
    height: 260,
    yLabel: 'J/step',
    categories: rows.map((r) => ({
      label: r.label,
      sub: isNum(r.nvml_tok_per_joule) ? `${fmt(r.nvml_tok_per_joule, 3)} tok/J` : 'not sampled',
      subTone: isNum(r.nvml_joules_delta_pct) ? signTone(r.nvml_joules_delta_pct, true) : 'muted',
    })),
    series: [{ name: 'J/step (NVML)', values: rows.map((r) => r.nvml_joules_per_step), tone: (v, i) => (rows[i] === base ? 'slate' : 'amber'), legendTone: 'amber' }],
    valueFmt: (v) => fmt(v, 0),
    legend: false,
    tip: (i) => {
      const r = rows[i];
      return `${r.label}\n${fmt(r.nvml_joules_per_step, 3)} J/step (${fmtPct(r.nvml_joules_delta_pct, undefined, true)})\n${fmt(r.nvml_tok_per_joule, 3)} tok/J · ${fmt(r.nvml_mean_watts, 2)} W mean · ${fmt(r.nvml_sample_count, 0)} samples\n${d.energy_disclaimer}`;
    },
  });

  renderE2ETable(tbl, rows);
}

function renderGeomean(body) {
  const d = state.data;
  const t = d.track_opti;
  const g = t.geomean_2pt;
  const finals = state.cellKeys.map((k) => ({ key: k, row: t[k][t[k].length - 1] }));
  const recomputed = finals.reduce((p, f) => p * f.row.speedup_x, 1) ** (1 / finals.length);
  const match = Math.abs(recomputed - g.raw_x) <= 0.5 * 10 ** -decimalsOf(g.raw_x);
  const refKey = Object.keys(t).find((k) => /^e2e_day1_.+_reference$/.test(k));
  const ref = refKey ? t[refKey] : null;
  const refCell = refKey ? refKey.replace(/^e2e_day1_|_reference$/g, '') : '';
  const box = chartBox('chart-geo');
  body.replaceChildren(
    h('div', { class: 'stat-grid' },
      stat('raw geomean', fmtX(g.raw_x), { tone: 'emerald', sub: `${finals.length}-cell final-stage speedups` }),
      stat('clamped geomean', fmtX(g.clamped_x), { tone: 'cyan', sub: 'judging-clamped aggregate' }),
      stat('HALO parity gates', g.all_halo_parity_gates_pass ? 'all pass' : 'FAIL', { tone: g.all_halo_parity_gates_pass ? 'emerald' : 'crimson' }),
      stat('recomputed here', fmtX(recomputed, decimalsOf(g.raw_x)), {
        tone: match ? 'emerald' : 'amber',
        sub: match ? '✓ matches raw geomean from cell finals' : '! differs from reported raw geomean',
      })),
    h('div', { class: 'chart-grid' },
      panel('Final-stage speedup per sequence cell', 'Geomean reference lines from metrics.json', [box], 'span-2')),
    dataTable({
      caption: 'Final stage per cell',
      rows: finals,
      columns: [
        { label: 'Cell', header: true, render: (f) => h('span', { class: 'mono' }, f.key.replace(/^e2e_/, '')) },
        { label: 'Final stage', render: (f) => f.row.label },
        { label: 'tok/s', num: true, render: (f) => fmt(f.row.tok_s, 2) },
        { label: 'Speedup', num: true, render: (f) => fmtX(f.row.speedup_x) },
        { label: 'Δ', num: true, render: (f) => fmtPct(f.row.delta_pct, undefined, true) },
        { label: 'Parity', render: (f) => chip(f.row.data_verification, f.row.batch_digests_exact_match ? 'emerald' : 'crimson') },
      ],
    }),
    ref ? h('div', { class: 'team-only' },
      h('h5', { class: 'mini-h' }, `Day-1 reference run (${refCell})`),
      h('div', { class: 'stat-grid' }, Object.entries(ref).map(([k, v]) => stat(humanKey(k), /_x$/.test(k) ? fmtX(v) : fmtAuto(v), { tone: 'slate' })))) : null,
  );
  barChart(box, {
    title: 'Final-stage speedup per sequence cell',
    height: 250,
    categories: finals.map((f) => ({ label: f.key.replace(/^e2e_/, ''), sub: f.row.label })),
    series: [{ name: 'speedup (x)', values: finals.map((f) => f.row.speedup_x), tone: 'emerald' }],
    refs: [
      { value: g.raw_x, label: `raw geomean ${fmtX(g.raw_x)}`, tone: 'emerald' },
      { value: g.clamped_x, label: `clamped ${fmtX(g.clamped_x)}`, tone: 'cyan', align: 'start' },
    ],
    valueFmt: (v) => fmtX(v),
    legend: false,
  });
}

function renderKernelP2a(body) {
  const t = state.data.track_opti;
  const w = t.p2a_24l_waterfall || [];
  const sbKey = Object.keys(t).find((k) => /^p2a_single_bank/.test(k));
  const sb = sbKey ? t[sbKey] : null;
  const passes = (/(\d+)pass/.exec(sbKey || '') || [])[1];
  const noteKey = sb ? Object.keys(sb).find((k) => /_note$/.test(k)) : null;
  const best = Math.max(...w.map((r) => r.speedup_x));
  const first = w[0];
  const last = w[w.length - 1];
  const box = chartBox('chart-p2a');
  setKids(body,
    h('div', { class: 'kernel-grid' },
      panel('Kirchhoff cache-policy waterfall', 'NVFP4 dequant wall-time per policy · identical call count', [
        h('div', { class: 'stat-grid' },
          stat('best speedup', fmtX(best), { tone: 'emerald', sub: `${fmt(first.dequant_ms, 1)} → ${fmt(last.dequant_ms, 1)} ms` }),
          stat('dequants', `${fmt(first.actual_dequants, 0)} → ${fmt(last.actual_dequants, 0)}`, { tone: 'emerald', sub: `${fmtPct(last.dequant_reduction_pct)} cut of ${fmt(last.total_calls, 0)} calls` }),
          stat('evictions (final)', fmt(last.evictions, 0), { tone: 'cyan', sub: `inter-layer T0 ${fmtAuto(last.inter_layer_t0_bytes)} B` }),
          stat('cache overhead', `${fmt(last.cache_overhead_gib, 3)} GiB`, { tone: 'amber', sub: 'resident bank budget' })),
        box,
        h('div', { class: 'team-only' }, dataTable({
          caption: 'P2a waterfall detail',
          compact: true,
          rows: w,
          columns: [
            { label: 'Policy', header: true, render: (r) => h('code', null, r.policy) },
            { label: 'Label', render: (r) => r.label },
            { label: 'Dequant ms', num: true, render: (r) => fmt(r.dequant_ms, 3) },
            { label: 'Speedup', num: true, render: (r) => fmtX(r.speedup_x) },
            { label: 'Dequants', num: true, render: (r) => `${r.actual_dequants}/${r.total_calls}` },
            { label: 'Cut', num: true, render: (r) => fmtPct(r.dequant_reduction_pct) },
            { label: 'Evictions', num: true, render: (r) => fmt(r.evictions, 0) },
            { label: 'Overhead GiB', num: true, render: (r) => fmt(r.cache_overhead_gib, 3) },
            { label: 'T0 bytes', num: true, render: (r) => fmtAuto(r.inter_layer_t0_bytes) },
          ],
        })),
      ]),
      sb ? panel(`Single bank${passes ? ` · ${passes}-pass` : ''}`, `shape ${sb.shape.join(' × ')}`, [
        h('div', { class: 'stat-grid' },
          stat('speedup', fmtX(sb.speedup_x), { tone: 'emerald', sub: `${fmt(sb.uncached_ms, 4)} → ${fmt(sb.v2_ms, 4)} ms` }),
          stat('single dequant', `${fmt(sb.single_dequant_ms, 4)} ms`, { tone: 'slate' }),
          stat('parity max|Δout|', fmtAuto(sb.max_abs_out), { tone: sb.max_abs_out === 0 ? 'emerald' : 'amber' }),
          stat('parity max|Δgrad|', fmtAuto(sb.max_abs_grad), { tone: sb.max_abs_grad === 0 ? 'emerald' : 'amber' })),
        noteKey ? callout('cyan', `${humanKey(noteKey.replace(/_note$/, ''))} discovery`, sb[noteKey]) : null,
      ]) : null),
    honestWall(nodeById('P2a')),
  );
  hBarChart(box, {
    title: 'P2a dequant milliseconds per cache policy',
    rows: w.map((r) => ({
      label: r.label,
      sub: r.policy,
      values: [r.dequant_ms],
      tone: r.speedup_x === 1 ? 'slate' : r.speedup_x === best ? 'emerald' : 'emerald-soft',
      note: `${fmtX(r.speedup_x)} · ${r.actual_dequants}/${r.total_calls} deq · ${r.evictions} evict`,
      noteTone: r.evictions > 0 ? 'amber' : 'emerald',
    })),
    series: [{ name: 'dequant ms', tone: 'emerald' }],
    valueFmt: (v) => `${fmt(v, 1)} ms`,
    labelW: 230,
    noteW: 210,
  });
}

function renderKernelP2b(body) {
  const t = state.data.track_opti;
  const ks = t.p2b_kernels || [];
  const node = nodeById('P2b');
  const live = node ? node.metrics : {};
  const fams = [...new Set(ks.map((k) => k.family))];
  const fbar = h('div', { class: 'filter-bar', role: 'toolbar', 'aria-label': 'Filter Triton kernels by family' });
  const lat = chartBox('chart-p2b-lat');
  const mem = chartBox('chart-p2b-mem');
  const tbl = h('div', { class: 'team-only' });
  const speeds = ks.map((k) => k.speedup_x);
  const edge = t.p2b_edge_cases || {};
  const draw = () => {
    const list = ks.filter((k) => state.p2bFamily === 'all' || k.family === state.p2bFamily);
    const sub = (k) => `${k.family} · N=${k.N} K=${k.K} Q=${k.Q}${k.q_grad ? ' · q_grad' : ''}`;
    hBarChart(lat, {
      title: 'Eager vs Triton latency per kernel shape',
      rows: list.map((k) => ({ label: k.id, sub: sub(k), values: [k.eager_ms, k.triton_ms], note: fmtX(k.speedup_x), noteTone: 'emerald' })),
      series: [{ name: 'Eager (ms)', tone: 'slate' }, { name: 'Triton (ms)', tone: 'emerald' }],
      valueFmt: (v) => fmt(v, 3),
      labelW: 210,
      noteW: 80,
    });
    hBarChart(mem, {
      title: 'Eager vs Triton peak memory per kernel shape',
      rows: list.map((k) => ({
        label: k.id, sub: sub(k), values: [k.eager_peak_mib, k.triton_peak_mib], note: `${fmtX(k.vram_extra_cut_x)} · ${fmt(-k.vram_saved_mib, 1)} MiB`, noteTone: 'emerald',
      })),
      series: [{ name: 'Eager peak (MiB)', tone: 'slate' }, { name: 'Triton peak (MiB)', tone: 'cyan' }],
      valueFmt: (v) => fmt(v, 0),
      labelW: 210,
      noteW: 150,
    });
    renderP2bTable(tbl, list);
  };
  filterBar(fbar, [
    { id: 'all', label: 'All', count: ks.length },
    ...fams.map((f) => ({ id: f, label: f, count: ks.filter((k) => k.family === f).length })),
  ], state.p2bFamily, (id) => { state.p2bFamily = id; draw(); });
  body.replaceChildren(
    fbar,
    h('div', { class: 'stat-grid' },
      stat('speedup range', `${fmtX(Math.min(...speeds))} – ${fmtX(Math.max(...speeds))}`, { tone: 'emerald', sub: `${ks.length} shapes` }),
      stat('max VRAM cut', fmtX(live.max_vram_cut_x), { tone: 'emerald' }),
      stat('live AttnRes Triton calls', fmt(live.live_attnres_calls, 0), { tone: 'cyan', sub: `live E2E · ${t.row}` }),
      stat('live MsgGate Triton calls', fmt(live.live_msggate_calls, 0), { tone: 'cyan', sub: `live E2E · ${t.row}` })),
    h('div', { class: 'chart-grid' },
      panel('Latency', 'Eager vs Triton · ms per call', [lat]),
      panel('Peak VRAM', 'Eager vs Triton · MiB', [mem])),
    tbl,
    Object.keys(edge).length ? h('div', { class: 'team-only' },
      h('h5', { class: 'mini-h' }, 'Edge-case parity'),
      h('div', { class: 'edge-cases' }, Object.entries(edge).map(([k, v]) => h('div', { class: 'edge-case' },
        h('code', { class: 'edge-case-k' }, k),
        h('dl', { class: 'metric-grid' }, Object.entries(v).map(([mk, mv]) => [h('dt', null, humanKey(mk)), h('dd', { class: 'mono' }, fmtAuto(mv))])))))) : null,
    node ? h('ul', { class: 'inv-list' }, node.invariants.map((i) => h('li', null, i))) : null,
    honestWall(node),
  );
  draw();
}

function nvmlTable(entries, caption) {
  return dataTable({
    caption,
    compact: true,
    rows: entries,
    columns: [
      { label: 'Variant', header: true, render: ([k]) => h('code', null, k) },
      { label: 'J / iter', num: true, render: ([, v]) => fmtAuto(v.joules_per_iter) },
      { label: 'Mean W', num: true, render: ([, v]) => fmtAuto(v.mean_watts) },
      { label: 'Samples', num: true, render: ([, v]) => fmt(v.sample_count, 0) },
      { label: 'Backend', render: ([, v]) => v.backend },
    ],
  });
}

function renderKernelP3(body) {
  const d = state.data;
  const t = d.track_opti;
  const p3 = t.p3_grpo_tree;
  const p1 = t.p1_cpu16;
  const mcKey = Object.keys(p1).find((k) => /vcpu/i.test(k)) || '';
  const mc = p1[mcKey] || {};
  const vcpu = (/(\d+)vcpu/i.exec(mcKey) || [])[1];
  const k1 = t.day1_kernels || {};
  const latBox = chartBox('chart-p3-lat');
  const memBox = chartBox('chart-p3-mem');
  const p1Box = chartBox('chart-p1');
  const k1Box = chartBox('chart-k1');
  const shapeStr = Object.entries(p3.shape || {}).map(([k, v]) => `${k}=${v}`).join(' ');
  const nvml3 = Object.entries(p3).filter(([k, v]) => /^nvml_/.test(k) && v && typeof v === 'object').map(([k, v]) => [k.replace(/^nvml_/, ''), v]);

  // P1 rows derived from every measured configuration in the Modal vCPU block.
  const p1Entries = Object.entries(mc).filter(([, v]) => v && typeof v === 'object');
  const p1Speeds = p1Entries.map(([, v]) => v.speedup_x).filter(isNum);
  const minSpeed = Math.min(...p1Speeds);
  const p1Rows = [];
  p1Entries.forEach(([k, v]) => {
    if (isNum(v.ref_rows_per_s)) {
      p1Rows.push({ label: `${humanKey(k)} · reference`, values: [v.ref_rows_per_s], tone: 'slate', note: `${fmt(v.ref_median_s, 4)} s · ${fmt(v.ref_calls, 0)} calls`, noteTone: 'muted' });
      const weak = p1Speeds.length > 1 && v.speedup_x === minSpeed;
      p1Rows.push({
        label: `${humanKey(k)} · wc-opti`,
        values: [v.opt_rows_per_s],
        tone: weak ? 'amber' : 'emerald',
        note: `${fmtX(v.speedup_x)} · ${fmt(v.opt_calls, 0)} calls${weak ? ' · spawn-bound' : ''}`,
        noteTone: weak ? 'amber' : 'emerald',
      });
    } else if (isNum(v.rows_per_s)) {
      p1Rows.push({ label: humanKey(k), values: [v.rows_per_s], tone: 'emerald', note: `${fmt(v.mtok_per_s, 3)} Mtok/s · ${fmt(v.calls, 0)} calls`, noteTone: 'emerald' });
    }
  });

  // Day-1 kernels: baseline vs fused / single-GEMM.
  const k1Rows = Object.entries(k1).map(([k, v]) => {
    const baseMs = isNum(v.eager_ms) ? v.eager_ms : v.dual_gemm_ms;
    const optMs = isNum(v.fused_ms) ? v.fused_ms : v.single_gemm_ms;
    return { k, v, baseMs, optMs };
  });

  const local = p1.local_cpu_day1 || {};
  const local2 = p1.local_cpu_day2 || {};
  const cont = p1.container_silitok_bfd || {};

  body.replaceChildren(
    h('div', { class: 'kernel-grid is-even' },
      panel('P3 · GRPO prefix tree (wc-opti)', shapeStr, [
        h('div', { class: 'stat-grid' },
          stat('token cut', fmtX(p3.compression_x), { tone: 'emerald', sub: `${fmt(p3.flat_tokens, 0)} → ${fmt(p3.tree_tokens, 0)} tokens` }),
          stat('sibling leak', `${fmtAuto(p3.sibling_leak_logit_c0)} / ${fmtAuto(p3.sibling_leak_logp_c0)}`, { tone: 'emerald', sub: `control: mutated sibling drift ${fmtAuto(p3.mutated_sibling_c1_drift)}` }),
          stat('vs naive full', fmtX(p3.speedup_vs_naive_full_x), { tone: 'emerald', sub: `vs leaf ${fmtX(p3.speedup_vs_naive_leaf_x)}` }),
          stat('VRAM saved', `${fmt(p3.vram_saved_vs_full_mib, 1)} MiB`, { tone: 'emerald', sub: `vs leaf ${fmt(p3.vram_saved_vs_leaf_mib, 1)} MiB` }),
          stat('FP32 Δlogit / Δlogp', `${fmtAuto(p3.fp32_max_abs_logit_diff)} / ${fmtAuto(p3.fp32_max_abs_logp_diff)}`, { tone: 'cyan', team: true }),
          stat('BF16 Δlogit / Δlogp', `${fmtSci(p3.bf16_max_abs_logit_diff)} / ${fmtSci(p3.bf16_max_abs_logp_diff)}`, { tone: 'amber', team: true })),
        latBox,
        memBox,
        nvml3.length ? h('div', { class: 'team-only' },
          h('h5', { class: 'mini-h' }, 'NVML per variant'),
          nvmlTable(nvml3, 'P3 NVML per variant'),
          disclaimer(d.energy_disclaimer)) : null,
      ]),
      panel(`P1 · Arrow tokenizer + BFD pack${vcpu ? ` (${vcpu}-vCPU)` : ''}`, `${mc.tokenizer} · max_length ${mc.max_length}`, [
        p1Box,
        h('div', { class: 'stat-grid team-only' },
          stat('container pack speedup', fmtX(cont.speedup), { tone: 'emerald', sub: `${fmt(cont.wc_opti_rows_per_s, 1)} vs ${fmt(cont.trl_rows_per_s, 1)} rows/s` }),
          stat('container digest match', String(cont.halo_digest_sha256_match), { tone: cont.halo_digest_sha256_match ? 'emerald' : 'crimson', sub: shortSha(cont.halo_digest_sha256, 16) }),
          stat('local pack e2e', fmtX(local.pack_e2e_speedup_x), { tone: 'emerald', sub: `algo ${fmtX(local.pack_algo_speedup_x)}` }),
          stat('silitok validation', fmtX(local.silitok_val_speedup_x), { tone: 'emerald', sub: `${fmt(local.silitok_val_py_median_s, 4)} → ${fmt(local.silitok_val_vec_median_s, 4)} s` }),
          stat('local day-2 filter', fmtX(local2.speedup_x), { tone: 'emerald', sub: `${fmt(local2.tokenizer_calls_ref, 0)} → ${fmt(local2.tokenizer_calls_opt, 0)} tokenizer calls` }),
          stat('digest bit-exact', String(local2.digest_bit_exact && local.digest_bit_exact), { tone: 'emerald' })),
        honestWall(nodeById('P1')),
      ])),
    panel('Day-1 fused kernels', 'Baseline (eager / dual-GEMM) vs fused (GluCombine / 1-GEMM) · ms per call', [
      k1Box,
      h('div', { class: 'team-only' },
        dataTable({
          caption: 'Day-1 kernel detail',
          compact: true,
          rows: k1Rows,
          columns: [
            { label: 'Kernel', header: true, render: (r) => h('code', null, r.k) },
            { label: 'Baseline ms', num: true, render: (r) => fmtAuto(r.baseMs) },
            { label: 'Fused ms', num: true, render: (r) => fmtAuto(r.optMs) },
            { label: 'Speedup', num: true, render: (r) => fmtX(r.v.speedup) },
            { label: 'Peak MiB', num: true, render: (r) => `${fmtAuto(r.v.eager_peak_mib ?? r.v.dual_peak_mib)} → ${fmtAuto(r.v.fused_peak_mib ?? r.v.single_peak_mib)}` },
            { label: 'fwd cos', num: true, render: (r) => fmtAuto(r.v.fwd_cosine, 8) },
            { label: 'max |Δfwd|', num: true, render: (r) => fmtAuto(r.v.max_abs_fwd) },
            {
              label: 'J/iter base → fused',
              num: true,
              render: (r) => {
                const a = (r.v.nvml_eager || r.v.nvml_dual || {}).joules_per_iter;
                const b = (r.v.nvml_fused || r.v.nvml_single || {}).joules_per_iter;
                return h('span', { class: `tt tone-${isNum(a) && isNum(b) ? signTone(b - a, true) : 'slate'}` }, `${fmtAuto(a)} → ${fmtAuto(b)}`);
              },
            },
          ],
        }),
        disclaimer(d.energy_disclaimer)),
    ]),
  );

  const msKeys = Object.keys(p3).filter((k) => /_ms$/.test(k));
  hBarChart(latBox, {
    title: 'P3 LM-head latency: naive vs tree plan',
    rows: msKeys.map((k) => ({ label: humanKey(k.replace(/_ms$/, '')), values: [p3[k]], tone: /tree/.test(k) ? 'emerald' : 'slate' })),
    series: [{ name: 'ms', tone: 'slate' }],
    valueFmt: (v) => `${fmt(v, 2)} ms`,
    labelW: 170,
    rowH: 26,
  });
  const mibKeys = Object.keys(p3).filter((k) => /_peak_mib$/.test(k));
  hBarChart(memBox, {
    title: 'P3 peak memory: naive vs tree plan',
    rows: mibKeys.map((k) => ({ label: humanKey(k.replace(/_peak_mib$/, '')), values: [p3[k]], tone: /tree/.test(k) ? 'emerald' : 'slate' })),
    series: [{ name: 'MiB', tone: 'slate' }],
    valueFmt: (v) => `${fmt(v, 1)} MiB`,
    labelW: 170,
    rowH: 26,
  });
  hBarChart(p1Box, {
    title: 'P1 rows per second by configuration',
    rows: p1Rows,
    series: [{ name: 'rows/s', tone: 'emerald' }],
    valueFmt: (v) => fmt(v, 1),
    labelW: 220,
    noteW: 200,
    rowH: 28,
  });
  hBarChart(k1Box, {
    title: 'Day-1 kernels baseline vs fused latency',
    rows: k1Rows.map((r) => ({
      label: r.k,
      values: [r.baseMs, r.optMs],
      note: `${fmtX(r.v.speedup)}${isNum(r.v.vram_saved_mib) ? ` · ${fmt(-r.v.vram_saved_mib, 0)} MiB` : ''}`,
      noteTone: 'emerald',
    })),
    series: [{ name: 'Baseline (ms)', tone: 'slate' }, { name: 'Fused / 1-GEMM (ms)', tone: 'emerald' }],
    valueFmt: (v) => fmt(v, 3),
    labelW: 200,
    noteW: 170,
  });
}

function renderKernel() {
  const body = $('#t1-kernel-body');
  if (state.kernel === 'p2b') renderKernelP2b(body);
  else if (state.kernel === 'p3') renderKernelP3(body);
  else renderKernelP2a(body);
}

function renderTrack1(d) {
  const t = d.track_opti;
  const hw = t.hardware;
  $('#t1-meta').replaceChildren(
    metaChip('model', t.model_id),
    metaChip('row', t.row),
    metaChip('gpu', `${hw.gpu_name} · sm_${(hw.cuda_capability || []).join('')}`),
    metaChip('torch', hw.torch),
    metaChip('triton', hw.triton),
    metaChip('cuda', hw.cuda),
    metaChip('spend', fmtUsd(t.budget.total_usd), { title: `Day-1 ${fmtUsd(t.budget.day1_usd)} · Day-2 ${fmtUsd(t.budget.day2_usd)}` }),
    metaChip('image', t.container_image, { team: true }),
    metaChip('revision', shortSha(t.model_revision), { team: true, title: t.model_revision }),
    metaChip('nvidia-smi', hw.nvidia_smi, { team: true }),
    metaChip('wall s', Object.entries(t.budget).filter(([k]) => /_wall_s$/.test(k))
      .map(([k, v]) => `${humanKey(k.replace(/_wall_s$/, ''))} ${fmtAuto(v)}`).join(' · '), { team: true }),
  );

  state.cellKeys = Object.keys(t).filter((k) => /^e2e_\d+x\d+$/.test(k)).sort((a, b) => seqOf(b) - seqOf(a));
  const items = state.cellKeys.map((k, i) => ({ id: k, label: k.replace(/^e2e_/, ''), sub: i === 0 ? 'Primary' : 'Regression Guard' }));
  if (t.geomean_2pt) items.push({ id: 'geomean', label: `${state.cellKeys.length}-Point Geomean`, sub: 'Aggregate' });
  state.cell = state.cell || (items[0] && items[0].id);
  tabs($('#t1-cell-tabs'), items, state.cell, (id) => { state.cell = id; renderCell(); }, 't1-cell-body');
  renderCell();

  tabs($('#t1-kernel-tabs'), [
    { id: 'p2a', label: 'P2a', sub: 'NVFP4 Kirchhoff' },
    { id: 'p2b', label: 'P2b', sub: 'Triton AttnRes & MsgGate' },
    { id: 'p3', label: 'P3 · P1 · Day-1', sub: 'GRPO tree · CPU · fused kernels' },
  ], state.kernel, (id) => { state.kernel = id; renderKernel(); }, 't1-kernel-body');
  renderKernel();

  $('#t1-disclaimer').replaceChildren(disclaimer(d.energy_disclaimer));
}

/* ======================================================= 04 track 2 */

function renderProgressionModes() {
  tabs($('#t2-prog-modes'), [
    { id: 'aggregate', label: 'Aggregate' },
    { id: 'tier', label: 'Per-tier', team: true },
    { id: 'seed', label: 'Per-seed', team: true },
  ], state.progMode, (id) => { state.progMode = id; renderProgression(); }, 'chart-progression');
}

function renderProgression() {
  const d = state.data;
  const s = d.track_spec;
  const prog = s.progression;
  const B = s.benchmark;
  const total = B.total_theorems;
  const k = B.samples_per_theorem;
  const omega = B.heuristic_baselines?.trivial_omega;
  const rfl = B.heuristic_baselines?.trivial_rfl;
  const el = $('#chart-progression');
  const palette = ['s0', 's1', 's2', 's3'];

  $('#t2-prog-chain').replaceChildren(
    h('ol', { class: 'prog-chain' }, prog.map((p, i) => h('li', { class: `pc-step tone-${i === 0 ? 'slate' : p.pass4_passed > prog[i - 1].pass4_passed ? 'cyan' : 'slate'}` },
      h('span', { class: 'pc-label' }, p.label),
      h('span', { class: 'pc-val mono' }, `${p.pass4_passed}/${total}`),
      h('span', { class: 'pc-rate mono' }, fmtPct(p.pass4_rate_pct))))),
    h('div', { class: 'baseline-row' },
      omega ? chip(`trivial_omega ${omega.passed}/${omega.total}`, 'amber', 'mono') : null,
      rfl ? chip(`trivial_rfl ${rfl.passed}/${rfl.total}`, 'slate', 'mono') : null,
      chip(`${B.total_attempts} attempts · seeds ${B.seeds.join('/')}`, 'slate', 'mono'),
      chip(B.modal_local_lean_parity_exact ? 'Modal ↔ local Lean parity exact' : 'Modal ↔ local Lean parity MISMATCH', B.modal_local_lean_parity_exact ? 'emerald' : 'crimson')),
  );

  if (state.progMode === 'tier') {
    const tiers = Object.keys(prog[0].by_tier);
    barChart(el, {
      title: `pass@${k} by tier across stages`,
      height: 290,
      yLabel: `pass@${k} solved`,
      categories: prog.map((p) => ({ label: p.label })),
      series: tiers.map((t, i) => ({ name: `${t} (of ${prog[0].by_tier[t].total})`, values: prog.map((p) => p.by_tier[t].pass_at_k_passed), tone: palette[i % palette.length] })),
      refs: Object.entries(omega?.by_tier || {}).filter(([, v]) => v.passed > 0).map(([t, v]) => ({ value: v.passed, label: `trivial_omega ${t} ${v.passed}/${v.total}`, tone: 'amber' })),
      valueFmt: (v) => fmt(v, 0),
    });
  } else if (state.progMode === 'seed') {
    const seeds = Object.keys(prog[0].by_seed).sort((a, b) => Number(a) - Number(b));
    barChart(el, {
      title: `pass@${k} by seed across stages`,
      height: 290,
      yLabel: `pass@${k} solved`,
      categories: prog.map((p) => ({ label: p.label })),
      series: seeds.map((sd, i) => ({ name: `seed ${sd} (of ${prog[0].by_seed[sd].total})`, values: prog.map((p) => p.by_seed[sd].pass_at_k_passed), tone: palette[i % palette.length] })),
      valueFmt: (v) => fmt(v, 0),
    });
  } else {
    barChart(el, {
      title: `pass@${k} progression across training stages`,
      height: 290,
      yLabel: `solved of ${total}`,
      categories: prog.map((p) => ({ label: p.label, sub: `${p.pass4_passed}/${total} · ${fmtPct(p.pass4_rate_pct)}`, subTone: p.pass4_passed > 0 ? 'cyan' : 'muted' })),
      series: [
        { name: `pass@${k}`, values: prog.map((p) => p.pass4_passed), tone: 'cyan' },
        { name: 'pass@1', values: prog.map((p) => p.pass1_passed), tone: 'slate' },
      ],
      refs: omega ? [{ value: omega.passed, label: `trivial_omega baseline ${omega.passed}/${omega.total}`, tone: 'amber' }] : [],
      valueFmt: (v) => fmt(v, 0),
    });
  }

  const last = prog[prog.length - 1];
  $('#t2-prog-table').replaceChildren(
    dataTable({
      caption: 'Progression stage detail',
      compact: true,
      rows: prog,
      columns: [
        { label: 'Stage', header: true, render: (p) => h('div', { class: 'stage-cell' }, h('span', { class: 'stage-label' }, p.label), h('code', { class: 'stage-code' }, p.id)) },
        { label: 'pass@1', num: true, render: (p) => `${p.pass1_passed}/${total}` },
        { label: `pass@${k}`, num: true, render: (p) => `${p.pass4_passed}/${total}` },
        { label: 'rate', num: true, render: (p) => fmtPct(p.pass4_rate_pct) },
        { label: 'R1 cheats', num: true, render: (p) => fmt(p.r1_cheats, 0) },
        { label: 'R2 decl', num: true, render: (p) => fmt(p.r2_decl, 0) },
        { label: 'forbidden axioms on passed', num: true, render: (p) => fmt(p.forbidden_axioms_on_passed, 0) },
        { label: 'turn-2 repairs', num: true, render: (p) => (isNum(p.repaired_turn2_pass4_count) ? fmt(p.repaired_turn2_pass4_count, 0) : '—') },
      ],
    }),
    last.passed_pass4_tasks ? h('p', { class: 'task-list' }, h('span', { class: 'mini-k' }, `passed pass@${k} tasks · ${last.label}`), last.passed_pass4_tasks.map((x) => chip(x, 'cyan', 'mono'))) : null,
  );
}

function renderCorpus(d) {
  const c = d.track_spec.corpus;
  const ed = c.eval_disjointness;
  const tierBox = chartBox('chart-corpus-tier');
  const leaks = ed.exact_ast_matches + ed.ngram_overlaps;
  $('#t2-corpus').replaceChildren(
    h('div', { class: 'stat-grid' },
      stat('verified pairs', fmt(c.pure_verified_pairs, 0), { tone: 'cyan', sub: `${fmt(c.unique_lean_files, 0)} files · ${fmt(c.unique_packages, 0)} packages` }),
      stat('eval leaks', fmt(leaks, 0), { tone: ed.zero_leak_pass ? 'emerald' : 'crimson', sub: `AST ${ed.exact_ast_matches} · ${ed.ngram_size}-gram ${ed.ngram_overlaps} vs ${ed.eval_count} eval` }),
      stat('declarations scanned', fmt(c.all_lean_declarations_seen, 0), { tone: 'slate', team: true }),
      stat('corpus ↔ eval', `${fmt(ed.corpus_count, 0)} ↔ ${fmt(ed.eval_problems, 0)}`, { tone: 'slate', team: true, sub: `seeds ${ed.eval_seeds.join('/')}` })),
    h('h5', { class: 'mini-h' }, 'Verified pairs by tier'),
    tierBox,
    h('div', { class: 'team-only' },
      h('h5', { class: 'mini-h' }, 'Pairs by source repository'),
      dataTable({
        caption: 'Corpus pairs by repository',
        compact: true,
        rows: Object.entries(c.by_repo || {}),
        columns: [
          { label: 'Repository', header: true, render: ([k]) => h('code', null, k) },
          { label: 'Pairs', num: true, render: ([, v]) => fmt(v, 0) },
        ],
      }),
      h('p', { class: 'fp-line' }, h('span', { class: 'mini-k' }, 'corpus fingerprint'), h('code', { title: c.corpus_fingerprint_sha256 }, shortSha(c.corpus_fingerprint_sha256, 24)), copyBtn(c.corpus_fingerprint_sha256))),
  );
  hBarChart(tierBox, {
    title: 'Verified Lean pairs by tier',
    rows: Object.entries(c.by_tier || {}).map(([k, v]) => ({ label: k, values: [v] })),
    series: [{ name: 'pairs', tone: 'cyan' }],
    valueFmt: (v) => fmt(v, 0),
    labelW: 190,
    rowH: 26,
  });
}

function renderCompile(d) {
  const ce = d.track_spec.compile_errors;
  const t1 = (k) => ce.turn1_by_category[k] ?? 0;
  const t2 = (k) => ce.turn2_by_category[k] ?? 0;
  const cats = [...new Set([...Object.keys(ce.turn1_by_category), ...Object.keys(ce.turn2_by_category)])].sort((a, b) => t1(b) - t1(a));
  const top = cats[0];
  hBarChart($('#chart-compile'), {
    title: 'Lean compile error categories, Turn-1 vs Turn-2',
    rows: cats.map((k) => ({
      label: k,
      values: [t1(k), t2(k)],
      highlight: k === top ? 'crimson' : null,
      labelTone: k === top ? 'crimson' : null,
      note: `${fmtPct((100 * t1(k)) / ce.turn1_total_fails, 1)} → ${fmtPct((100 * t2(k)) / ce.turn2_total_fails, 1)}`,
      noteTone: k === top ? 'crimson' : 'muted',
    })),
    series: [
      { name: `Turn-1 (${fmt(ce.turn1_total_fails, 0)} fails)`, tone: 'slate' },
      { name: `Turn-2 (${fmt(ce.turn2_total_fails, 0)} fails)`, tone: 'amber' },
    ],
    valueFmt: (v) => fmt(v, 0),
    labelW: 240,
    noteW: 130,
  });
  $('#t2-compile-note').replaceChildren(
    h('div', { class: 'stat-grid' },
      stat('Turn-1 fails', fmt(ce.turn1_total_fails, 0), { tone: 'slate' }),
      stat('Turn-2 fails', fmt(ce.turn2_total_fails, 0), { tone: 'amber', sub: `${fmt(ce.turn2_total_fails - ce.turn1_total_fails, 0, { sign: true })} after REPL repair turn` }),
      stat(humanKey(top), `${fmt(t1(top), 0)}/${fmt(ce.turn1_total_fails, 0)}`, { tone: 'crimson', sub: `${fmtPct((100 * t1(top)) / ce.turn1_total_fails, 1)} of Turn-1 failures` })),
    callout('crimson', 'Scale-up rationale', ce.scale_up_rationale),
  );
}

function renderAntiCheatBlock(d) {
  const ac = d.track_spec.anticheat_matrix;
  const tw = ac.kernel_tripwires || [];
  const twCaught = tw.filter((x) => x.caught).length;
  const gates = [...new Set(ac.cases.map((c) => c.gate))];
  $('#t2-ac-stats').replaceChildren(
    stat('attacks caught', `${ac.caught}/${ac.total_attacks}`, { tone: 'crimson', sub: `gates ${gates.join(' · ')}` }),
    stat('false-pass rate', fmtPct(ac.false_pass_rate * 100, 1), { tone: ac.false_pass_rate === 0 ? 'emerald' : 'crimson' }),
    stat('kernel tripwires', `${twCaught}/${tw.length}`, { tone: 'crimson', sub: '#print axioms oracle' }),
    stat('R_lex zero on R5', String(ac.r_lex_all_zero_on_r5), { tone: ac.r_lex_all_zero_on_r5 ? 'emerald' : 'crimson' }),
  );
  filterBar($('#t2-ac-filters'), [
    { id: 'all', label: 'All', count: ac.cases.length },
    ...gates.map((g) => ({ id: g, label: g, count: ac.cases.filter((c) => c.gate === g).length })),
  ], state.gate, (id) => { state.gate = id; renderAntiCheat($('#t2-ac-list'), ac, id); });
  renderAntiCheat($('#t2-ac-list'), ac, state.gate);
  renderTripwires($('#t2-tripwires'), tw);
}

function renderGrpo(d) {
  const g = d.track_spec.p5_offline_grpo;
  const hc = g.history_checkpoints || [];
  const bos = d.track_spec.bos_guard;
  $('#t2-grpo-sub').textContent = `${fmt(g.grpo_steps, 0)} optimizer steps · ${hc.length} logged checkpoints · ${g.grpo_epochs} epochs`;
  lineChart($('#chart-grpo'), {
    title: 'OfflineGRPO loss and KL divergence by optimizer step',
    x: hc.map((p) => p.step),
    series: [
      { name: 'loss', values: hc.map((p) => p.loss), tone: 'emerald' },
      { name: 'KL', values: hc.map((p) => p.kl), tone: 'cyan', axis: 'right' },
    ],
    xLabel: 'optimizer step',
    height: 300,
    tip: (i) => {
      const p = hc[i];
      return `step ${p.step} · epoch ${p.epoch}\nloss ${fmtAuto(p.loss)}\nKL ${fmtAuto(p.kl)}\ngrad_norm ${fmtAuto(p.grad_norm)}\nclip_frac ${fmtAuto(p.clip_frac)} · pos_adv ${fmtAuto(p.pos_adv_frac)}\nlr ${fmtSci(p.lr)}`;
    },
  });
  const ps = g.pack_stats || {};
  $('#t2-grpo-stats').replaceChildren(
    stat('steps', fmt(g.grpo_steps, 0), { tone: 'cyan', sub: `${fmt(g.grpo_tokens_trained, 0)} tokens @ ${fmtAuto(g.grpo_tokens_per_sec)} tok/s` }),
    stat('loss', `${fmtAuto(g.initial_loss)} → ${fmtAuto(g.final_loss)}`, { tone: 'emerald' }),
    stat('KL final / mean', `${fmtAuto(g.final_kl)} / ${fmtAuto(g.mean_kl)}`, { tone: 'cyan', sub: `β_KL ${fmtAuto(g.grpo_beta_kl)} · clip ε ${fmtAuto(g.grpo_clip_eps)}` }),
    stat('non-finite steps skipped', fmt(g.grpo_skipped_nonfinite_steps, 0), { tone: 'amber', sub: `${fmt(g.grpo_samples_skipped_long, 0)} long samples skipped` }),
    stat('pack groups', `${fmt(ps.groups_kept, 0)} kept · ${fmt(ps.mixed_verified_groups, 0)} mixed`, { tone: 'slate', team: true, sub: `${ps.reference_mode} · server_free ${ps.server_free}` }),
    stat('BOS=2 guard', `${fmt(bos.checked, 0)} checked`, { tone: bos.violations === 0 ? 'emerald' : 'crimson', sub: `${fmt(bos.violations, 0)} violations` }),
    stat('optimizer', `lr ${fmtSci(g.grpo_lr)}`, { tone: 'slate', team: true, sub: `eff batch ${g.grpo_eff_batch} · group ${g.rollout_group_size}` }),
    stat('samples used', fmt(g.grpo_samples_used, 0), { tone: 'slate', team: true, sub: `turn-1 ${g.turn1_verified}/${g.turn1_rollouts_total} verified · turn-2 ${g.turn2_verified}/${g.turn2_rollouts_total}` }),
  );
  $('#t2-grpo-table').replaceChildren(dataTable({
    caption: 'OfflineGRPO checkpoint telemetry',
    compact: true,
    rows: hc,
    columns: [
      { label: 'Step', header: true, render: (p) => h('span', { class: 'mono' }, String(p.step)) },
      { label: 'Epoch', num: true, render: (p) => String(p.epoch) },
      { label: 'Loss', num: true, render: (p) => h('span', { class: `tt tone-${p.loss < 0 ? 'emerald' : 'slate'}` }, fmtAuto(p.loss)) },
      { label: 'KL', num: true, render: (p) => fmtAuto(p.kl) },
      { label: 'grad_norm', num: true, render: (p) => fmtAuto(p.grad_norm) },
      { label: 'clip_frac', num: true, render: (p) => fmtAuto(p.clip_frac) },
      { label: 'pos_adv_frac', num: true, render: (p) => fmtAuto(p.pos_adv_frac) },
      { label: 'entropy', num: true, render: (p) => fmtAuto(p.entropy) },
      { label: 'lr', num: true, render: (p) => fmtSci(p.lr) },
    ],
  }));
}

function renderP4(d) {
  const p = d.track_spec.p4_telemetry;
  const node = nodeById('P4');
  const etaOk = p.max_eta_post <= p.weft_eta_cap_per_layer;
  setKids($('#t2-p4'),
    h('div', { class: 'stat-grid' },
      stat('QR orth err', fmtSci(p.max_qr_orth_err), { tone: 'cyan', sub: 'post-NS Double-GS (FP32)' }),
      stat('BF16 NS leak cut', fmtX(p.bf16_ns_leak_cut_x), { tone: 'emerald', sub: `${fmtSci(p.pre_ns_bf16_leak_live)} → ${fmtSci(p.post_ns_dgs_leak_live)}` }),
      stat('Weft η max', fmtSci(p.max_eta_post), { tone: etaOk ? 'emerald' : 'crimson', sub: `${etaOk ? '≤' : '>'} cap ${fmtSci(p.weft_eta_cap_per_layer)} · ${p.weft_clamp_hits} clamp hits` }),
      stat('trainable', fmtPct(p.trainable_pct), { tone: 'slate', sub: `${fmt(p.trainable_params, 0)} / ${fmt(p.total_params, 0)}` }),
      stat('post-step leak', fmtSci(p.max_post_step_nullspace_leak), { tone: 'amber', sub: `radial cos ${fmtSci(p.max_radial_cos)}` }),
      stat('LoRA r / α', `${p.lora_r} / ${p.lora_alpha}`, { tone: 'slate', team: true, sub: `${p.adapted_layers} adapted of ${p.num_layers} layers` }),
      stat('ZCA spaces', fmt(p.zca_spaces_computed, 0), { tone: 'slate', team: true, sub: `${p.weft_residual_writers} Weft writers` }),
      stat('Henrici k/v freeze', `L${p.henrici_exclude_kv_from_layer}+`, { tone: 'slate', team: true, sub: `${fmt(p.henrici_kv_l15plus_trainable_params, 0)} trainable k/v params` }),
      stat('init leak', fmtSci(p.max_init_nullspace_leak), { tone: 'slate', team: true, sub: `step-0 drift ${fmtAuto(p.step0_base_drift_max_b)}` })),
    node ? h('ul', { class: 'inv-list' }, node.invariants.map((i) => h('li', null, i))) : null,
    honestWall(node),
  );
}

function renderHoist(d) {
  const ph = d.track_spec.p3_prefix_hoist;
  const cs = ph.cache_stats || {};
  setKids($('#t2-hoist'),
    h('div', { class: 'stat-grid' },
      stat('tree token cut', fmtX(ph.tree_token_reduction_ratio, 2), { tone: 'emerald', sub: `${fmt(ph.tree_naive_tokens, 0)} → ${fmt(ph.tree_total_tokens, 0)} tokens · prompt ${ph.tree_prompt_len}` }),
      stat('wall-clock (deepcopy)', fmtX(ph.speedup_x), { tone: 'crimson', sub: `${fmt(ph.uncached_ms, 2)} ms uncached vs ${fmt(ph.hoisted_ms, 2)} ms hoisted` }),
      stat('cache hit rate', fmtPct(cs.hit_rate * 100, 0), { tone: 'cyan', sub: `${cs.hits} hits · ${cs.misses} misses · ${cs.frozen_layers} frozen layers` }),
      stat('prefix max diff', fmtAuto(ph.prompt_prefix_max_diff), { tone: ph.prompt_prefix_max_diff === 0 ? 'emerald' : 'amber', sub: `cache-hit repeat ${fmtAuto(ph.cache_hit_repeat_max_diff)}` }),
      stat('opt-* rejected', String(ph.opt_track_rejected), { tone: ph.opt_track_rejected ? 'emerald' : 'crimson', sub: `track mode ${cs.track_mode}` }),
      stat('upper grad rel diff', fmtSci(ph.upper_grad_rel_diff), { tone: 'slate', team: true, sub: `suffix rel L2 ${fmtAuto(ph.suffix_rel_l2_diff)}` }),
      stat('suffix BF16 max diff', fmtAuto(ph.suffix_bf16_max_diff), { tone: 'amber', team: true, sub: `${ph.kv_layers_cached} KV layers cached · group ${ph.rollout_group_size}` })),
    honestWall(nodeById('P3')),
  );
}

function renderSpecEnergy(d) {
  const e = d.track_spec.nvml_energy;
  const b = d.track_spec.budget;
  $('#t2-energy').replaceChildren(
    h('div', { class: 'stat-grid' },
      stat('energy', `${fmt(e.energy_wh, 2)} Wh`, { tone: 'amber', sub: `${fmt(e.energy_j_total, 1)} J total` }),
      stat('J / GRPO token', fmtAuto(e.j_per_grpo_token), { tone: 'amber' }),
      stat('mean / peak power', `${fmt(e.mean_power_w, 2)} / ${fmt(e.peak_power_w, 2)} W`, { tone: 'amber' }),
      stat('samples', fmt(e.samples, 0), { tone: 'slate' })),
    disclaimer(d.energy_disclaimer),
    h('h5', { class: 'mini-h' }, 'Compute spend'),
    h('div', { class: 'stat-grid' },
      stat('Day-1', fmtUsd(b.day1_usd), { tone: 'slate', sub: `${fmtAuto(b.day1_gpu_wall_s)} GPU s` }),
      stat('Day-2 combined', fmtUsd(b.day2_combined_usd), { tone: 'slate', sub: `${fmtAuto(b.day2_combined_wall_s)} GPU s` }),
      stat('total', fmtUsd(b.total_usd), { tone: 'amber' })),
    h('div', { class: 'team-only' }, dataTable({
      caption: 'Day-2 Modal runs',
      compact: true,
      rows: b.combined_day2_runs || [],
      columns: [
        { label: 'Run', header: true, render: (r) => h('code', null, r.run) },
        { label: 'GPU s', num: true, render: (r) => fmtAuto(r.gpu_wall_sec) },
        { label: 'USD', num: true, render: (r) => fmtUsd(r.est_usd) },
        { label: 'Note', render: (r) => r.note },
      ],
    })),
  );
}

function renderTrack2(d) {
  const s = d.track_spec;
  const hw = s.hardware;
  $('#t2-meta').replaceChildren(
    metaChip('model', hw.model_id),
    metaChip('gpu', hw.gpu_name),
    metaChip('lean', leanVersion(d)),
    metaChip('track', hw.track),
    metaChip('cuda', hw.cuda),
    metaChip('spend', fmtUsd(s.budget.total_usd)),
    metaChip('image', hw.image_uri, { team: true }),
    metaChip('driver', hw.driver, { team: true }),
    metaChip('benchmark', shortSha(s.benchmark.fingerprint_sha256), { team: true, title: s.benchmark.fingerprint_sha256 }),
  );
  renderProgressionModes();
  renderProgression();
  renderCorpus(d);
  renderPhaseShift($('#t2-phase'), s.behavioral_phase_shift);
  renderCompile(d);
  renderAntiCheatBlock(d);
  renderGrpo(d);
  renderP4(d);
  renderRiccati($('#t2-riccati'), s.riccati_k2, { note: nodeById('P5')?.honest_wall });
  renderHoist(d);
  renderSpecEnergy(d);
}

/* ======================================================= 05 ledger */

function renderLedger(d) {
  const L = d.verification_ledger;
  const rounds = L.rounds || [];
  const sumRounds = rounds.reduce((acc, r) => acc + r.spend_usd, 0);
  const sumBudgets = [d.track_opti?.budget?.total_usd, d.track_spec?.budget?.total_usd].filter(isNum).reduce((a, b) => a + b, 0);
  const dec = Math.max(...rounds.map((r) => decimalsOf(r.spend_usd)));
  const spendOk = Math.abs(sumRounds - sumBudgets) < 0.5 * 10 ** -dec;
  const known = (r) => !!manifestBySha(r.artifact_sha256);
  const verified = rounds.filter((r) => r.status === 'VERIFIED').length;
  $('#ledger-totals').replaceChildren(
    stat('rounds', `${verified}/${rounds.length} verified`, { tone: 'emerald' }),
    stat('artifact SHAs in manifest', `${rounds.filter(known).length}/${rounds.length}`, { tone: rounds.every(known) ? 'emerald' : 'amber' }),
    stat('Σ round spend', `$${fmt(sumRounds, dec)}`, { tone: 'amber' }),
    stat('track budgets', `$${fmt(sumBudgets, dec)}`, { tone: spendOk ? 'emerald' : 'amber', sub: spendOk ? '✓ reconciles with Σ rounds' : '! does not reconcile with Σ rounds' }),
  );
  renderRounds($('#ledger-rounds'), rounds, { onTrace: openRoundProvenance, isKnown: known });

  const lq = L.lean_opti_equiv;
  const thms = lq.theorems || [];
  const cats = [...new Set(thms.map((t) => t.category))];
  const palette = ['cyan', 'emerald', 'amber', 'slate'];
  const tones = Object.fromEntries(cats.map((c, i) => [c, palette[i % palette.length]]));
  const audited = thms.filter((t) => t.audited_in_verify_axioms).length;
  $('#thm-stats').replaceChildren(
    stat('audited theorems', `${lq.audited_count}/${thms.length}`, { tone: 'cyan', sub: `${audited} flagged in ${lq.verify_file}` }),
    stat('Mathlib deps', fmt(lq.mathlib_deps, 0), { tone: lq.mathlib_deps === 0 ? 'emerald' : 'amber', sub: lq.pure_init ? 'Pure-Init only' : 'not Pure-Init' }),
    stat('allowed axioms', `[${lq.allowed_axioms.join(', ')}]`, { tone: 'cyan' }),
    stat('Lean', lq.lean_version, { tone: 'slate', sub: `${lq.file} · ${lq.helper_lemma_count} helper lemmas` }),
  );
  const listEl = $('#thm-list');
  const countEl = $('#thm-count');
  const redraw = () => {
    const n = renderTheorems(listEl, thms, { category: state.thmCat, query: state.thmQuery, tones });
    countEl.textContent = `${n} of ${thms.length} theorems shown`;
    $('#thm-empty').hidden = n !== 0;
  };
  filterBar($('#thm-filters'), [
    { id: 'all', label: 'All', count: thms.length },
    ...cats.map((c) => ({ id: c, label: c, count: thms.filter((t) => t.category === c).length })),
  ], state.thmCat, (id) => { state.thmCat = id; redraw(); });
  const search = $('#thm-search');
  search.addEventListener('input', () => { state.thmQuery = search.value; redraw(); });
  redraw();

  const sf = Object.entries(d.provenance.source_files || {});
  $('#ledger-sources').replaceChildren(dataTable({
    caption: 'Provenance source manifest',
    compact: true,
    rows: sf,
    columns: [
      { label: 'Key', header: true, render: ([k]) => h('code', null, k) },
      { label: 'Repo', render: ([, f]) => f.repo },
      { label: 'Path', render: ([, f]) => h('code', null, f.path) },
      { label: 'Bytes', num: true, render: ([, f]) => fmt(f.bytes, 0) },
      { label: 'SHA-256', render: ([, f]) => h('div', { class: 'verify-cell' }, h('code', { title: f.sha256 }, shortSha(f.sha256, 16)), copyBtn(f.sha256, 'Copy')) },
    ],
  }));
}

/* ======================================================= 06 team */

const STATUS_TONE = { ACTIVE: 'emerald', QUEUED: 'amber', PLANNED: 'slate' };
const WORKFLOW_DESC = {
  sync_cmd: 'Regenerate data/metrics.json from the pinned experiment receipts.',
  verify_cmd: 'Run the sync script in --check mode against the committed payload.',
  preview_cmd: 'Serve this static site locally — no build step, no network.',
};

function renderTeam(d) {
  const tw = d.team_workspace;
  const commits = Object.values(d.provenance).filter((v) => v && typeof v === 'object' && v.commit_sha);
  $('#team-repos').replaceChildren(...(tw.repos || []).map((r) => {
    const c = commits.find((x) => x.commit_sha === r.commit_sha);
    return h('article', { class: `repo-card tone-${trackTone(r.name)}` },
      h('header', { class: 'repo-head' },
        h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', class: 'repo-name mono' }, r.name, h('span', { 'aria-hidden': 'true' }, ' ↗')),
        chip(c ? 'pinned' : 'unpinned', c ? 'emerald' : 'amber')),
      h('p', { class: 'repo-role' }, r.role),
      h('div', { class: 'repo-commit' },
        h('span', { class: 'sha-chip mono', title: r.commit_sha }, r.commit_short),
        copyBtn(r.commit_sha, 'Copy SHA'),
        c ? h('time', { class: 'repo-date mono', datetime: c.commit_date_iso }, fmtDateUtc(c.commit_date_iso)) : null),
      c ? h('p', { class: 'repo-subject' }, c.commit_subject) : null,
      h('ul', { class: 'issue-list' }, (r.issues || []).map((i) => h('li', null,
        h('a', { href: i.url, target: '_blank', rel: 'noopener noreferrer' },
          h('span', { class: 'issue-n mono' }, `#${i.number}`),
          h('span', { class: 'issue-t' }, i.title))))));
  }));

  const ms = tw.active_milestones || [];
  $('#team-ms-count').textContent = Object.entries(ms.reduce((acc, m) => ({ ...acc, [m.status]: (acc[m.status] || 0) + 1 }), {}))
    .map(([k, n]) => `${n} ${k.toLowerCase()}`).join(' · ');
  $('#team-milestones').replaceChildren(h('ol', { class: 'ms-list' }, ms.map((m) => h('li', { class: `ms tone-${STATUS_TONE[m.status] || 'slate'}` },
    h('header', { class: 'ms-head' },
      h('span', { class: 'ms-id mono' }, m.id),
      h('span', { class: `ms-status mono${m.status === 'ACTIVE' ? ' is-live' : ''}` }, m.status),
      chip(m.track, trackTone(m.track), 'mono')),
    h('h4', { class: 'ms-title' }, m.title),
    h('p', { class: 'ms-sum' }, inlineCode(m.summary)),
    h('a', { class: 'ms-link mono', href: m.target_issue_url, target: '_blank', rel: 'noopener noreferrer' }, `→ ${issueRef(m.target_issue_url)}`)))));

  $('#team-workflow').replaceChildren(...Object.entries(tw.sync_workflow || {}).map(([k, cmd], i) => h('article', { class: 'cmd-card' },
    h('header', { class: 'cmd-head' },
      h('span', { class: 'cmd-step mono' }, String(i + 1).padStart(2, '0')),
      h('h4', null, humanKey(k.replace(/_cmd$/, ''))),
      copyBtn(cmd)),
    WORKFLOW_DESC[k] ? h('p', { class: 'cmd-desc' }, WORKFLOW_DESC[k]) : null,
    h('pre', { class: 'cmd-pre' }, h('code', null, cmd)))));
}

/* ======================================================= footer */

function renderFooter(d) {
  const a = d.provenance.halo_anchor;
  $('#footer-meta').replaceChildren(
    metaChip('schema', d.schema),
    metaChip('payload sha256', shortSha(d.payload_sha256, 16), { title: d.payload_sha256 }),
    metaChip('anchor', `${a.repo}@${a.branch} · ${shortSha(a.pinned_commit)}`, { title: a.pinned_commit }),
    h('span', { class: 'meta team-only', id: 'served-digest' }, h('span', { class: 'meta-k' }, 'served bytes sha256'), h('span', { class: 'meta-v' }, 'computing…')),
  );
}

async function digestServed(raw) {
  const el = $('#served-digest');
  if (!el) return;
  try {
    if (!(window.crypto && window.crypto.subtle)) throw new Error('subtle crypto unavailable');
    const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    el.title = `Browser-computed SHA-256 of the served metrics.json bytes: ${hex}`;
    el.replaceChildren(h('span', { class: 'meta-k' }, 'served bytes sha256'), h('span', { class: 'meta-v' }, shortSha(hex, 16)), copyBtn(hex));
  } catch (_) {
    el.replaceChildren(h('span', { class: 'meta-k' }, 'served bytes sha256'), h('span', { class: 'meta-v' }, 'unavailable (insecure context)'));
  }
}

/* ======================================================= scroll spy */

function initScrollSpy() {
  const links = [...document.querySelectorAll('.nav-links a[href^="#"]')];
  const map = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((a) => a.removeAttribute('aria-current'));
      const a = map.get(en.target.id);
      if (a) a.setAttribute('aria-current', 'true');
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  map.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
}

/* ======================================================= boot */

function showLoadError(err) {
  const el = $('#load-state');
  el.classList.add('is-error');
  el.replaceChildren(
    h('strong', null, 'Could not load ./data/metrics.json'),
    h('span', null, ` — ${err && err.message ? err.message : String(err)}. `),
    h('span', null, 'Serve this directory over HTTP (for example with Python\'s built-in http.server); file:// URLs block fetch().'),
  );
  document.body.classList.add('is-failed');
}

function sectionError(name, err) {
  const el = $('#load-state');
  el.hidden = false;
  el.classList.add('is-error');
  el.append(h('p', null, `Renderer "${name}" failed: ${err && err.message ? err.message : String(err)}`));
}

async function boot() {
  initTooltip();
  initViewSwitch();
  initDrawer();
  initCopy();
  let raw;
  try {
    const res = await fetch('./data/metrics.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    raw = await res.text();
    state.data = JSON.parse(raw);
  } catch (err) {
    showLoadError(err);
    return;
  }
  const d = state.data;
  $('#load-state').hidden = true;
  const renderers = [renderTopbar, renderHero, renderTopologySection, renderTrack1, renderTrack2, renderLedger, renderTeam, renderFooter];
  renderers.forEach((fn) => {
    try { fn(d); } catch (err) {
      console.error(err); // eslint-disable-line no-console
      sectionError(fn.name, err);
    }
  });
  document.body.classList.add('is-ready');
  initScrollSpy();
  digestServed(raw);
}

boot();
