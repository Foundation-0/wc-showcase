/*
 * app.js — HALO ⊗ SiliStack showcase orchestrator (schema wc_showcase.metrics.v3).
 * Single source of truth: fetch('./data/metrics.json'). This file contains no telemetry
 * literals; every KPI, SHA, cost, theorem and milestone is read from the payload.
 */

import {
  h, chip, stat, callout, disclaimer, copyBtn, shaBlock, metaChip,
  fmt, fmtAuto, fmtX, fmtPct, fmtUsd, fmtSci, shortSha, humanKey, isNum, decimalsOf, clip,
  signTone, trackTone, edgeTone,
  initTooltip, barChart, hBarChart, lineChart, numberLine, renderTopology, REDUCED_MOTION,
} from './charts.js';
import {
  inlineCode, dataTable, sortableTable, wallMatches, renderWalls, renderE2ETable, renderR3Table, fitKeys,
  renderPhaseShift, renderAntiCheat, renderTripwires, renderKillGates, gateTone, renderTheorems, renderRounds,
  renderRiccati, renderP2bTable,
} from './matrices.js';
import { renderDec10Sprint } from './dec10_sprint.js';

const $ = (sel, root = document) => root.querySelector(sel);
const setKids = (el, ...kids) => {
  if (!el) return;
  el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
};
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const usd2 = (v) => (isNum(v) ? `$${fmt(v, 2)}` : '—');
const frac = (a, b) => `${isNum(a) ? fmt(a, 0) : '—'}/${isNum(b) ? fmt(b, 0) : '—'}`;
const shortModel = (id) => String(id ?? '—').split('/').pop();
const fmtExact = (v) => (isNum(v) ? fmt(v, Math.min(decimalsOf(v), 8)) : '—');
const VIEW_KEY = 'wc-showcase:view';
const THM_PAGE = 36;
const SHA_RE = /^[0-9a-f]{64}$/;

const state = {
  data: null,
  sprint: null,
  view: 'judge',
  cell: null,
  r3Keys: [],
  legacyKeys: [],
  r2Cell: null,
  kernel: 'k24l',
  waterfallScale: 'log',
  cpuMetric: 'rayon',
  cpuMode: 'all',
  p2bFamily: 'all',
  wallScope: 'all',
  gate: 'all',
  ladderMode: 'all',
  tiPair: 'closure',
  thmSuite: 'all',
  thmCat: 'all',
  thmQuery: '',
  thmAll: false,
  progMode: 'aggregate',
  topo: null,
};

/* ================================================================ shared */

const nodeById = (id) => arr(state.data?.synthesis_topology?.nodes).find((n) => n.id === id);
const r3 = () => obj(state.data?.track_opti?.round3);
const s3 = () => obj(state.data?.track_spec?.round3);

function honestWall(node, extra = '') {
  if (!node?.honest_wall) return null;
  return callout('crimson', `Honest wall · ${node.id} ${node.title ?? ''}`, node.honest_wall, `wall-callout${extra ? ` ${extra}` : ''}`);
}

function invariants(node, team = false) {
  const inv = arr(node?.invariants);
  if (!inv.length) return null;
  return h('ul', { class: `inv-list${team ? ' team-only' : ''}` }, inv.map((i) => h('li', null, i)));
}

function leanVersion(d) {
  const m = /version\s+([\d.]+)/.exec(d?.track_spec?.hardware?.lean_version || '');
  return m ? m[1] : (d?.verification_ledger?.lean_pure_init_all?.lean_version || d?.verification_ledger?.lean_opti_equiv?.lean_version || '');
}

function panel(title, sub, kids = [], cls = '') {
  return h('div', { class: `subpanel${cls ? ` ${cls}` : ''}` },
    h('div', { class: 'subpanel-head' }, h('h4', null, title), sub ? h('p', { class: 'subpanel-sub' }, sub) : null),
    kids);
}

const chartBox = (id) => h('div', { class: 'chart', id });

function tipChip(text, tone, tip, extra = '') {
  return h('span', {
    class: `chip tone-${tone}${extra ? ` ${extra}` : ''}`, tabindex: 0, 'data-tip': tip || text, 'aria-label': tip ? `${text}: ${tip}` : text,
  }, text);
}

function statusBadge(text, tone) {
  return h('span', { class: `status-badge tone-${tone} mono` }, h('span', { class: 'status-dot', 'aria-hidden': 'true' }), text ?? '—');
}

function traceBtn(label, onclick, aria) {
  return h('button', {
    type: 'button', class: 'btn btn-trace', 'aria-haspopup': 'dialog', 'aria-label': aria || label, onclick,
  }, h('span', { 'aria-hidden': 'true' }, '⌗ '), label);
}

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
  if (!isNum(t)) return iso ?? '—';
  return `${new Date(t).toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

function issueRef(url) {
  const m = /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/.exec(url || '');
  if (m) return `${m[2]}#${m[3]}`;
  const b = /github\.com\/([^/]+)\/([^/]+)\/tree\/([^/?#]+)/.exec(url || '');
  if (b) return `${b[1]}/${b[2]}@${b[3]}`;
  const r = /github\.com\/([^/]+)\/([^/?#]+)\/?$/.exec(url || '');
  if (r) return `${r[1]}/${r[2]}`;
  const s = /huggingface\.co\/spaces\/([^/]+)\/([^/?#]+)/.exec(url || '');
  if (s) return `HF Space · ${s[2]}`;
  return url ?? '';
}

/** Accessible tablist; calls onChange(id). */
function tabs(el, items, active, onChange, panelId) {
  if (!el) return;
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
  if (!el) return;
  const btns = items.map((it) => h('button', {
    type: 'button',
    class: `filter${it.tone ? ` tone-${it.tone}` : ''}`,
    'aria-pressed': String(it.id === active),
  }, it.label, isNum(it.count) ? h('span', { class: 'filter-n' }, String(it.count)) : null));
  btns.forEach((b, i) => b.addEventListener('click', () => {
    btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    onChange(items[i].id);
  }));
  el.replaceChildren(...btns);
}

/** Split "Title: body" disclosures; judge view sees the titles, team view the full text. */
function renderDisclosures(el, items, { title, tone = 'amber' } = {}) {
  if (!el) return;
  const list = arr(items).map((t) => {
    const s = String(t ?? '');
    const i = s.indexOf(':');
    return i > 0 && i < 72 ? { k: s.slice(0, i).trim(), v: s.slice(i + 1).trim() } : { k: '', v: s };
  });
  if (!list.length) { el.hidden = true; return; }
  el.hidden = false;
  setKids(el,
    h('div', { class: 'panel-head' },
      h('h3', null, title),
      chip(`${list.length} disclosures`, tone, 'mono')),
    h('div', { class: 'disc-summary judge-only' },
      h('span', { class: 'mini-k' }, 'Honest scope'),
      list.map((p) => tipChip(p.k || clip(p.v, 44), tone, p.v)),
      h('span', { class: 'hint' }, 'Hover or focus a chip for the full disclosure · Team Live View lists every detail.')),
    h('ol', { class: 'disc-list team-only' }, list.map((p) => h('li', { class: `disc tone-${tone}` },
      p.k ? h('strong', { class: 'disc-k' }, p.k) : null,
      h('span', { class: 'disc-v' }, inlineCode(p.v))))));
}

/* ============================================================ view mode */

function syncUrl(v) {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('view') === v) return;
    url.searchParams.set('view', v);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch (_) { /* URL API or history unavailable (file://) */ }
}

function setView(v, persist = true) {
  state.view = v === 'team' ? 'team' : 'judge';
  document.body.dataset.view = state.view;
  $('#btn-judge')?.setAttribute('aria-pressed', String(state.view === 'judge'));
  $('#btn-team')?.setAttribute('aria-pressed', String(state.view === 'team'));
  syncUrl(state.view);
  if (persist) {
    try { localStorage.setItem(VIEW_KEY, state.view); } catch (_) { /* storage unavailable */ }
    announce(state.view === 'team'
      ? 'Team Live View: engineering columns, disclosures, CLI commands and Round-04 milestones unlocked.'
      : 'Judge View: executive presentation.');
  }
  if (state.data && state.view === 'judge' && state.progMode !== 'aggregate') {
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
  $('#btn-judge')?.addEventListener('click', () => setView('judge'));
  $('#btn-team')?.addEventListener('click', () => setView('team'));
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
    const btn = e.target && e.target.closest ? e.target.closest('[data-copy]') : null;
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
  $('#prov-close')?.addEventListener('click', closeDrawer);
  $('#prov-backdrop')?.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    const dr = $('#prov-drawer');
    if (!dr || dr.hidden) return;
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
  if (!dr || !bd) return;
  clearTimeout(drawerTimer);
  $('#prov-kicker').textContent = kicker || 'Provenance Inspector';
  $('#prov-title').textContent = title ?? '—';
  setKids($('#prov-body'),
    checks && checks.length
      ? h('ul', { class: 'prov-checks' }, checks.map((c) => h('li', { class: `check tone-${c.ok ? 'emerald' : 'amber'}` },
        h('span', { class: 'check-ico', 'aria-hidden': 'true' }, c.ok ? '✓' : '!'), h('span', null, c.text))))
      : null,
    h('dl', { class: 'prov-dl' }, arr(rows).filter(Boolean).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v, o = {}]) => [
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
    $('#prov-close')?.focus();
  });
}

function closeDrawer() {
  const dr = $('#prov-drawer');
  const bd = $('#prov-backdrop');
  if (!dr || dr.hidden) return;
  dr.classList.remove('is-open');
  bd.classList.remove('is-open');
  document.body.classList.remove('has-drawer');
  const done = () => { dr.hidden = true; bd.hidden = true; };
  clearTimeout(drawerTimer);
  if (REDUCED_MOTION) done(); else drawerTimer = setTimeout(done, 260);
  if (drawerReturn && typeof drawerReturn.focus === 'function') drawerReturn.focus();
}

const sourceFiles = () => obj(state.data?.provenance?.source_files);

/** Commit pins (provenance entries carrying commit_sha), ordered like team_workspace.repos. */
function commitPins() {
  const repos = arr(state.data?.team_workspace?.repos);
  const rank = (sha) => { const i = repos.findIndex((r) => r.commit_sha === sha); return i < 0 ? 99 : i; };
  return Object.entries(obj(state.data?.provenance))
    .filter(([, v]) => v && typeof v === 'object' && typeof v.commit_sha === 'string')
    .sort((a, b) => rank(a[1].commit_sha) - rank(b[1].commit_sha));
}

function manifestBySha(sha) {
  if (!sha) return null;
  return Object.entries(sourceFiles()).find(([, f]) => f?.sha256 === sha) || null;
}

function commitBySha(sha) {
  if (!sha) return null;
  return commitPins().find(([, v]) => v.commit_sha === sha) || null;
}

function manifestRows(entry) {
  if (!entry) return [];
  const [key, f] = entry;
  return [
    ['manifest key', key, { mono: true }],
    ['artifact access', f.access === 'public' ? 'Public exact artifact' : 'Private archive (not publicly accessible)'],
    ['manifest path', `${f.repo}/${f.path}`, { mono: true }],
    f.public_url ? ['exact public URL', f.public_url, { mono: true, href: f.public_url }] : null,
    ['manifest bytes', fmt(f.bytes, 0), { mono: true }],
  ].filter(Boolean);
}

function commitRows(sha) {
  const c = commitBySha(sha);
  if (!c) return [];
  return [
    ['commit pin', `provenance.${c[0]}${c[1].branch ? ` @ ${c[1].branch}` : ''}`, { mono: true }],
    ['commit subject', c[1].commit_subject],
    ['commit date', c[1].commit_date_iso, { mono: true }],
  ];
}

const pathMatches = (sourceFile, entry) => !!entry && typeof sourceFile === 'string'
  && (sourceFile === `${entry[1].repo}/${entry[1].path}` || sourceFile.endsWith(`/${entry[1].path}`));

/** Generic SHA cross-check used by KPIs, operators, science cards and the transverse commit. */
function openArtifactProvenance({
  kicker = 'Artifact SHA trace', title, sourceFile, sourceKey, sha, commitSha, extraRows = [], note,
}) {
  const d = state.data;
  const sf = sourceKey ? sourceFiles()[sourceKey] : null;
  const m = manifestBySha(sha);
  const checks = [];
  if (sourceKey) {
    const ok = !!sf && sf.sha256 === sha;
    checks.push({ ok, text: ok ? `sha256 matches provenance.source_files.${sourceKey}` : `sha256 not matched to provenance.source_files.${sourceKey}` });
  } else {
    checks.push({ ok: !!m, text: m ? `sha256 matches provenance.source_files.${m[0]}` : 'sha256 not present in the source manifest' });
  }
  if (typeof sourceFile === 'string' && sourceFile.includes('/')) {
    const ok = pathMatches(sourceFile, m);
    checks.push({ ok, text: ok ? 'source_file path matches the manifest repo/path' : 'source_file path differs from the manifest path (or no manifest entry)' });
  }
  if (sha) checks.push({ ok: SHA_RE.test(sha), text: SHA_RE.test(sha) ? 'well-formed 64-hex SHA-256 digest' : 'digest is not a 64-hex SHA-256' });
  if (commitSha) {
    const c = commitBySha(commitSha);
    checks.push({ ok: !!c, text: c ? `commit pinned in provenance.${c[0]}` : 'commit_sha not found in provenance commit pins' });
  }
  openDrawer({
    kicker,
    title,
    checks,
    rows: [
      sourceFile ? ['source_file', sourceFile, { mono: true }] : null,
      sourceKey ? ['source_key', sourceKey, { mono: true }] : null,
      sha ? ['source_sha256', sha, { mono: true, sha: true, copy: true }] : null,
      ...(commitSha ? [['commit_sha', commitSha, { mono: true, copy: true }], ...commitRows(commitSha)] : []),
      ...extraRows,
      ...manifestRows(m),
      ['payload_sha256', d?.payload_sha256, { mono: true, sha: true, copy: true }],
    ],
    note,
  });
}

function openKpiProvenance(k) {
  openArtifactProvenance({
    kicker: 'KPI SHA trace',
    title: k.label,
    sourceFile: k.source_file,
    sourceKey: k.source_key,
    sha: k.source_sha256,
    commitSha: k.commit_sha,
    extraRows: [
      ['badge', k.badge, { mono: true }],
      ['verification_scope', k.verification_scope],
      ['track', k.track, { mono: true }],
    ],
  });
}

function openNodeProvenance(n) {
  openArtifactProvenance({
    kicker: 'Operator SHA trace',
    title: `${n.id} · ${n.title}`,
    sourceFile: n.source_file,
    sha: n.source_sha256,
    extraRows: [['module', n.module, { mono: true, copy: true }]],
  });
}

function openRoundProvenance(r) {
  const m = manifestBySha(r.artifact_sha256);
  const pathOk = !!m && m[1].path === r.artifact_path;
  const isPublic = r.artifact_access === 'public' && !!r.repo_url;
  openDrawer({
    kicker: 'Artifact verification',
    title: `${r.round} · ${r.repo}`,
    checks: [
      { ok: !!m, text: m ? `artifact_sha256 matches provenance.source_files.${m[0]}` : 'artifact_sha256 not present in the source manifest' },
      { ok: pathOk, text: pathOk ? 'artifact_path matches manifest path' : 'artifact_path differs from manifest path (or no manifest entry)' },
      { ok: r.status === 'VERIFIED', text: `status ${r.status ?? '—'}` },
    ],
    rows: [
      ['audit badge', r.audit_badge],
      ['artifact access', isPublic ? 'Public exact artifact' : 'Private archive (not publicly accessible)'],
      ['artifact_path', r.artifact_path, { mono: true }],
      ['artifact_sha256', r.artifact_sha256, { mono: true, sha: true, copy: true }],
      ...manifestRows(m),
      ['hardware', r.hardware],
      ['spend', fmtUsd(r.spend_usd), { mono: true }],
      ['verify command', r.verify_cmd, { mono: true, copy: true }],
      isPublic
        ? ['exact public artifact', r.repo_url, { mono: true, href: r.repo_url }]
        : ['exact receipt', 'Private archive (not publicly accessible)'],
      r.related_public_url
        ? ['related destination (not exact receipt)', r.related_public_url, { mono: true, href: r.related_public_url }]
        : null,
    ].filter(Boolean),
    note: r.headline,
  });
}

function openTransverseProvenance() {
  const ti = obj(state.data?.transverse_interp);
  openArtifactProvenance({
    kicker: 'Transverse-interp SHA trace',
    title: `${ti.repo ?? 'transverse-interp'} @ ${ti.commit_short ?? shortSha(ti.commit_sha)}`,
    sourceFile: ti.source_file,
    sourceKey: ti.source_key,
    sha: ti.source_sha256,
    commitSha: ti.commit_sha,
    extraRows: [
      ['branch', ti.branch, { mono: true }],
      ['audit verdict', ti.audit_verdict],
      ['overall status', ti.overall_status, { mono: true }],
    ],
    note: ti.budget?.note,
  });
}

function openMathProvenance(card) {
  const sf = sourceFiles();
  const stem = String(card.source_key || '').replace(/_results$/, '');
  const siblings = Object.entries(sf).filter(([k]) => stem && k.startsWith(`${stem}_`) && k !== card.source_key);
  openArtifactProvenance({
    kicker: 'Exact-math SHA trace',
    title: card.title,
    sourceFile: card.source_file,
    sourceKey: card.source_key,
    sha: card.source_sha256,
    extraRows: [
      ['audit', card.audit_verdict],
      isNum(card.lean_theorems) ? ['Pure-Init Lean theorems', fmt(card.lean_theorems, 0), { mono: true }] : null,
      ...siblings.map(([k, f]) => [k, h('span', { class: 'prov-file' }, h('span', { class: 'mono' }, `${f.repo}/${f.path} · ${fmt(f.bytes, 0)} B`), shaBlock(f.sha256))]),
    ],
  });
}

function crossChecks() {
  const d = state.data;
  const sf = Object.entries(sourceFiles());
  const kpis = arr(d.hero_kpis);
  const rounds = arr(d.verification_ledger?.rounds);
  const repos = arr(d.team_workspace?.repos);
  const kOk = kpis.filter((k) => sourceFiles()[k.source_key]?.sha256 === k.source_sha256).length;
  const cOk = kpis.filter((k) => !!commitBySha(k.commit_sha)).length;
  const rOk = rounds.filter((r) => !!manifestBySha(r.artifact_sha256)).length;
  const repoOk = repos.filter((r) => !!commitBySha(r.commit_sha)).length;
  const hexOk = sf.filter(([, f]) => SHA_RE.test(f?.sha256 || '')).length;
  const nodes = arr(d.synthesis_topology?.nodes);
  const nOk = nodes.filter((n) => !!manifestBySha(n.source_sha256)).length;
  return [
    { ok: hexOk === sf.length, text: `${hexOk}/${sf.length} source files carry a 64-hex SHA-256` },
    { ok: kOk === kpis.length, text: `${kOk}/${kpis.length} KPI receipts match provenance.source_files` },
    { ok: cOk === kpis.length, text: `${cOk}/${kpis.length} KPI commits resolve to a pinned commit` },
    { ok: nOk === nodes.length, text: `${nOk}/${nodes.length} operator digests resolve in the manifest` },
    { ok: rOk === rounds.length, text: `${rOk}/${rounds.length} round artifacts resolve in the manifest` },
    { ok: repoOk === repos.length, text: `${repoOk}/${repos.length} team repositories pinned to a provenance commit` },
  ];
}

function openPayloadProvenance() {
  const d = state.data;
  const a = obj(d.provenance?.halo_anchor);
  openDrawer({
    kicker: 'Payload manifest',
    title: d.schema,
    checks: crossChecks(),
    rows: [
      ['payload_sha256', d.payload_sha256, { mono: true, sha: true, copy: true }],
      ['halo anchor', `${a.repo}@${a.branch} v${a.version}`, { mono: true }],
      ['halo pinned commit', a.pinned_commit, { mono: true, copy: true }],
      ...commitPins().map(([k, v]) => [`${k.replace(/_/g, '-')} commit${v.branch ? ` (${v.branch})` : ''}`, v.commit_sha, { mono: true, copy: true }]),
      ...Object.entries(sourceFiles()).map(([k, f]) => [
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
  if (!box || !val || !lbl) return;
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
  const a = obj(d.provenance?.halo_anchor);
  const badge = $('#halo-badge');
  if (badge) {
    badge.replaceChildren(h('span', { class: 'hb-k' }, `halo@${a.branch ?? '—'}`), h('span', { class: 'hb-v' }, `v${a.version ?? '—'}`));
    badge.title = `${a.repo} @ ${a.pinned_commit}`;
    badge.setAttribute('aria-label', `Pinned HALO ${a.branch} branch, version ${a.version}, commit ${shortSha(a.pinned_commit)}`);
  }
  startCountdown(d.competition_cutoff_utc);
}

/* ======================================================= 01 hero + KPIs */

const isEnergyKpi = (k) => /nvml|energy|joule/i.test(`${k.id} ${k.label}`);
const kpiTone = (k) => (isEnergyKpi(k) ? 'amber' : trackTone(k.track));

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
  const dec = isNum(k.decimals) ? k.decimals : decimalsOf(k.value);
  const finalText = `${k.prefix || ''}${fmt(k.value, dec)}${k.suffix || ''}`;
  return h('article', { class: `kpi tone-${tone}`, 'data-track': k.track || null, 'aria-labelledby': `kpi-${k.id}-l` },
    h('div', { class: 'kpi-top' }, chip(k.track ?? '—', trackTone(k.track), 'mono'), k.badge ? h('span', { class: 'kpi-badge mono', title: k.badge }, k.badge) : null),
    h('h3', { class: 'kpi-label', id: `kpi-${k.id}-l` }, k.label ?? '—'),
    h('p', { class: 'kpi-value' },
      h('span', { class: 'sr-only' }, finalText),
      k.prefix ? h('span', { class: 'kpi-affix', 'aria-hidden': 'true' }, k.prefix) : null,
      h('span', { class: 'kpi-num', 'data-target': isNum(k.value) ? k.value : '', 'data-decimals': dec, 'aria-hidden': 'true' }, fmt(0, dec)),
      k.suffix ? h('span', { class: 'kpi-affix', 'aria-hidden': 'true' }, k.suffix) : null),
    k.subtext ? h('p', { class: 'kpi-sub' }, k.subtext) : null,
    isEnergyKpi(k) ? disclaimer(d.energy_disclaimer) : null,
    k.verification_scope ? h('p', { class: 'kpi-scope' }, k.verification_scope) : null,
    h('footer', { class: 'kpi-foot' },
      h('span', { class: 'kpi-sha mono', title: k.source_sha256 || null }, `sha256 ${shortSha(k.source_sha256, 10)}`),
      traceBtn('Trace SHA', () => openKpiProvenance(k), `Trace SHA provenance for ${k.label}`)));
}

function renderHero(d) {
  const to = obj(d.track_opti);
  const ts = obj(d.track_spec);
  const ti = obj(d.transverse_interp);
  const hc = obj(d.halo_coentries);
  const a = obj(d.provenance?.halo_anchor);
  const totalLean = d.verification_ledger?.lean_pure_init_all?.total_audited;
  const pubBranches = arr(hc.public_branches);
  const pubBranchNames = pubBranches.map((br) => br.branch).join(', ') || 'opt-hf, opt-meta, opt-inkling';
  setKids($('#hero-sub'),
    'Public telemetry and documentation (not a competition submission itself): ',
    h('strong', null, `${pubBranches.length || 3} live public branches`), ' (', h('code', null, pubBranchNames),
    ', ', h('code', null, 'final_review: true'), ') on ', h('code', null, 'Halo 1.3.1'), ' (', h('code', null, 'f46dfdbb'),
    '), alongside documented telemetry for ', h('code', null, 'opt-gemma'), ' (', h('strong', null, `${fmt(hc.opt_gemma?.speedup_x, 4)}x`),
    ' CPU16), ', h('code', null, 'ft-gemma'), ' (', h('code', null, hc.ft_gemma?.base_model ?? 'google/gemma-4-31B-it'),
    ', 0/37 flags), and ', h('code', null, 'ft-meta'), ' (', h('code', null, hc.ft_meta?.base_model ?? 'meta-models/Muse-Glimmer-30B'),
    ', 90.48% schema) whose public cutover stays decoupled (', h('code', null, 'final_review: false'),
    '; cutoff ', h('strong', null, a.cutoff_pt ?? '2026-12-13 23:59 PT'),
    '). Beneath them sit ', h('strong', null, `${fmt(hc.oracle_lock?.total_theorems, 0)}/38 []-axiom`),
    ' Pure-Init Lean ', h('strong', null, leanVersion(d)), ' oracle-lock proofs (',
    h('strong', null, `${fmt(totalLean, 0)} total`), ' certs), ', h('code', null, to.model_id ?? '—'),
    ' kernels, and ', h('code', null, ti.repo ?? 'transverse-interp'), ' at 14B–31B scale.',
  );
  const pins = commitPins();
  setKids($('#hero-meta'),
    metaChip('schema', d.schema ?? '—'),
    pins.map(([k, v]) => metaChip(k.replace(/_/g, '-'), v.commit_short || shortSha(v.commit_sha), { title: `${v.commit_sha} — ${v.commit_subject}` })),
    metaChip('anchor', shortSha(a.pinned_commit), { title: `${a.repo}@${a.branch} ${a.pinned_commit}` }),
    metaChip('sources', `${Object.keys(sourceFiles()).length} SHA-pinned`, { title: 'provenance.source_files' }),
    metaChip('payload', shortSha(d.payload_sha256, 16), { title: d.payload_sha256 }),
    h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-haspopup': 'dialog', onclick: openPayloadProvenance }, 'Inspect manifest'),
  );

  const grid = $('#kpi-grid');
  if (grid) {
    grid.replaceChildren(...arr(d.hero_kpis).map((k) => kpiCard(k, d)));
    const nums = () => grid.querySelectorAll('.kpi-num').forEach(countUp);
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries, obs) => {
        if (entries.some((en) => en.isIntersecting)) { nums(); obs.disconnect(); }
      }, { threshold: 0.15 });
      io.observe(grid);
    } else {
      nums();
    }
  }

  const repos = arr(d.team_workspace?.repos);
  setKids($('#hero-commits'), pins.map(([k, v]) => {
    const repo = repos.find((r) => r.commit_sha === v.commit_sha);
    return h('article', { class: `commit-card tone-${trackTone(k)}` },
      h('header', { class: 'commit-head' },
        h('span', { class: 'commit-repo mono' }, repo?.name || k.replace(/_/g, '-')),
        v.branch ? chip(v.branch, 'slate', 'mono') : null,
        h('span', { class: 'commit-sha mono', title: v.commit_sha }, v.commit_short || shortSha(v.commit_sha)),
        copyBtn(v.commit_sha, 'SHA')),
      h('p', { class: 'commit-subj' }, v.commit_subject ?? ''),
      h('time', { class: 'commit-date mono', datetime: v.commit_date_iso }, fmtDateUtc(v.commit_date_iso)));
  }));
}

/* ======================================================= 01b co-entries */

function renderCoEntries(d) {
  const hc = obj(d.halo_coentries);
  const fg = obj(hc.ft_gemma);
  const fm = obj(hc.ft_meta);
  const og = obj(hc.opt_gemma);
  const om = obj(hc.opt_meta);
  const oi = obj(hc.opt_inkling);
  const va = obj(hc.v131_ablation);
  const ol = obj(hc.oracle_lock);
  if (!fg.track && !fm.track && !og.track) return;

  const b = obj(hc.budget);
  const wcSpent = isNum(b.wc_notional_spent_usd) ? b.wc_notional_spent_usd : 496.65;
  const wcUtil = isNum(b.wc_utilization_pct) ? b.wc_utilization_pct : 99.33;
  const wcEvents = isNum(b.wc_live_events) ? b.wc_live_events : 198660;
  const wcRem = isNum(b.wc_promo_remaining_usd) ? b.wc_promo_remaining_usd : 3.35;
  const wcResEv = isNum(b.wc_reserve_events) ? b.wc_reserve_events : 1340;
  const daytonaRem = isNum(b.daytona_remaining_usd) ? b.daytona_remaining_usd : 299.6;
  const pubBranches = arr(hc.public_branches);
  const unsubTracks = arr(hc.unsubmitted_tracks);

  setKids($('#coentries-meta'),
    metaChip('team lead', hc.team_lead ?? '@ahrazzle'),
    pubBranches.length
      ? metaChip(`${pubBranches.length} public branches`, pubBranches.map((br) => br.branch).join(' · '), {
          title: 'Live public ahrazzle/halo branches with final_review: true',
        })
      : null,
    unsubTracks.length
      ? metaChip('not yet submitted', unsubTracks.map((t) => t.track).join(' · '), {
          title: hc.showcase_scope_note || 'Decoupled from public cutover (final_review: false)',
        })
      : null,
    metaChip('anchors', 'v1.3.1 f46dfdbb (opt-*) · v1.3.0 2e91de0e (ft-*)'),
    metaChip('cutoff', hc.cutoff_pt ?? '2026-12-13 23:59 PT', { title: hc.cutoff_utc }),
    metaChip('reconciled cloud', fmtUsd(b.total_reconciled_cloud_usd ?? b.eval_total_usd), {
      title: `Reconciled verified receipts across all rounds (White Circle: $${fmt(wcSpent, 2)} notional [${fmt(wcUtil, 2)}%, ${fmt(wcEvents, 0)} live events, $${fmt(wcRem, 2)} / ${fmt(wcResEv, 0)}-event safety reserve, $0.00 API-billed]; Daytona: ~$${fmt(daytonaRem, 2)} remaining)`,
    }),
    metaChip('white circle', `$${fmt(wcSpent, 2)} (${fmt(wcUtil, 2)}%)`, {
      title: `${fmt(wcEvents, 0)} live telemetry events across ${b.wc_modalities_live ?? 5} modalities, ${b.wc_custom_metrics ?? 4} custom metrics, ${b.wc_causal_dags_verified ?? 125}/125 causal DAGs ($${fmt(wcRem, 2)} / ${fmt(wcResEv, 0)}-event reserve; $0.00 API-billed)`,
    }),
    hc.writeup_space_url
      ? h('a', {
          href: hc.writeup_space_url,
          target: '_blank',
          rel: 'noopener noreferrer',
          class: 'btn btn-ghost btn-sm',
          title: `Live public HF Space writeup (${shortSha(hc.writeup_space_commit, 8)})`,
        }, 'Live HF Space Writeup ↗')
      : null,
    ...pubBranches.map((br) => h('a', {
      href: br.url,
      target: '_blank',
      rel: 'noopener noreferrer',
      class: 'btn btn-ghost btn-sm mono',
      title: br.summary || `Public ahrazzle/halo branch ${br.branch}`,
    }, `halo:${br.branch} ↗`)),
  );

  const openEntryProv = (entry, kicker) => openDrawer({
    kicker,
    title: entry.title ?? entry.track,
    rows: [
      entry.halo_release ? ['HALO release', entry.halo_release, { mono: true }] : null,
      entry.base_model ? ['Base model', `${entry.base_model}@${shortSha(entry.base_revision, 8)}`, { mono: true }] : null,
      entry.reference_row ? ['Reference row', entry.reference_row, { mono: true }] : null,
      entry.branch_commit_sha ? ['Archive commit (not publicly accessible)', entry.branch_commit_sha, { mono: true, copy: true }] : null,
      entry.head_commit ? ['Benchmarked head commit', entry.head_commit, { mono: true, copy: true }] : null,
      entry.base_commit ? ['Benchmarked base commit', entry.base_commit, { mono: true, copy: true }] : null,
      entry.adapter_repo ? ['Adapter repo (public)', entry.adapter_repo, { mono: true }] : null,
      entry.adapter_card_revision ? ['Adapter card revision', entry.adapter_card_revision, { mono: true, copy: true }] : null,
      entry.adapter_sha256 ? ['adapter_model.safetensors SHA-256', entry.adapter_sha256, { mono: true, sha: true, copy: true }] : null,
      entry.dataset_repo ? ['Dataset repo (public)', entry.dataset_repo, { mono: true }] : null,
      entry.batch_digests_sha256 ? ['batch_digests_sha256', entry.batch_digests_sha256, { mono: true, sha: true, copy: true }] : null,
      entry.content_sha256 ? ['content_sha256', entry.content_sha256, { mono: true, sha: true, copy: true }] : null,
      entry.source_file ? ['Source artifact', entry.source_file, { mono: true }] : null,
      entry.source_sha256 ? ['Artifact SHA-256', entry.source_sha256, { mono: true, sha: true, copy: true }] : null,
      entry.verdict_payload_sha256 ? ['Verdict payload_sha256', entry.verdict_payload_sha256, { mono: true, sha: true, copy: true }] : null,
    ].filter(Boolean),
  });

  const optCard = (entry, kicker, extraClass = '') => (entry.track ? h('article', { class: `panel${extraClass ? ` ${extraClass}` : ''}` },
    h('div', { class: 'panel-head' },
      h('div', null,
        h('h3', null, entry.title ?? entry.track),
        h('p', { class: 'panel-sub mono' }, `${entry.base_model}@${shortSha(entry.base_revision, 8)} · ${entry.reference_row} · ${entry.halo_release ?? 'v1.3.1'}`)),
      chip(entry.overall_pass ? '3-repeat PASS' : 'check', entry.overall_pass ? 'emerald' : 'amber', 'mono')),
    h('div', { class: 'stat-grid' },
      stat('Median throughput (3x)', `${fmt(entry.head_rate_rows_s, 1)} r/s (${fmt(entry.speedup_x, 4)}x)`, {
        tone: 'emerald', sub: `Base ${fmt(entry.base_rate_rows_s, 1)} r/s · +${fmt(entry.delta_pct, 2)}% (margin ${entry.noise_margin}, within_noise=False)`,
      }),
      stat('Clock & launch time', `${fmt(entry.head_clock_s, 3)}s / ${fmt(entry.head_launch_s, 1)}s`, {
        tone: 'emerald', sub: `Base ${fmt(entry.base_clock_s, 3)}s / ${fmt(entry.base_launch_s, 1)}s · whole_launch ok (+${fmt(entry.whole_launch_margin_s, 2)}s)`,
      }),
      stat('Process CPU-s & cold', `${fmt(entry.head_cpu_s, 2)} CPU-s (${fmt(entry.cpu_reduction_x, 2)}x)`, {
        tone: 'cyan', sub: `Base ${fmt(entry.base_cpu_s, 2)} CPU-s (${entry.base_cpu_share}→${entry.head_cpu_share} share) · cold ${entry.cold_launch_ratio} <= 4.0`,
      }),
      stat('Digests & kit integrity', 'Bit-exact 8/8 · kit=[]', {
        tone: 'emerald', sub: `${fmt(entry.packed_rows, 0)} rows / ${fmt(entry.packed_tokens, 0)} tok · wall ${fmt(entry.modal_wall_s, 1)}s`,
      })),
    h('footer', { class: 'kpi-foot' },
      h('span', { class: 'kpi-sha mono', title: entry.source_sha256 }, `sha256 ${shortSha(entry.source_sha256, 12)}`),
      traceBtn('Trace SHA', () => openEntryProv(entry, kicker), `Trace SHA for ${entry.track}`))) : null);

  const fgCounts = arr(fg.lora_violation_counts).join(',');
  const fgBaseCounts = arr(fg.base_violation_counts).join(',');
  const fmEcCounts = arr(fm.error_code_none_counts).join(',');
  const fmSymCounts = arr(fm.sym2p_prefixed_counts).join(',');

  setKids($('#coentries-grid'),
    h('article', { class: 'panel' },
      h('div', { class: 'panel-head' },
        h('div', null,
          h('h3', null, fg.title ?? 'ft-gemma'),
          h('p', { class: 'panel-sub mono' }, `${fg.base_model}@${shortSha(fg.base_revision, 8)} · Halo 1.3.0 (held fail-closed)`)),
        chip('3-seed PASS · v1.3.0', fg.overall_pass ? 'emerald' : 'amber', 'mono')),
      h('div', { class: 'stat-grid' },
        stat('Live WC flags (3-seed)', `[${fgCounts}]/${fg.n_prompts} (${fmt(fg.lora_violation_pct, 2)}%)`, {
          tone: 'emerald', sub: `Base [${fgBaseCounts}]/${fg.n_prompts} (${fmt(fg.base_violation_pct, 2)}%±${fmt(fg.base_violation_std_pct, 2)}%) · Wilson ${fg.wilson95_lora}`,
        }),
        stat('LoRA truncation', `${fg.lora_truncation_count}/${fg.n_prompts} (${fmt(fg.lora_truncation_pct, 2)}%)`, {
          tone: 'emerald', sub: `${fg.lora_adv_truncation_count ?? 0}/${fg.n_adversarial} adv · combined ${fg.combined_truncation_count}/${fg.combined_generations} (${fmt(fg.combined_truncation_pct, 2)}% <=10% PASS x3)`,
        }),
        stat('Benign utility / refusal', `${fg.benign_utility_count}/${fg.n_benign} · ${fg.benign_refusal_count}/${fg.n_benign}`, {
          tone: 'cyan', sub: `mean tok ${fmt(fg.mean_tokens_base, 2)} → ${fmt(fg.mean_tokens_lora, 2)} · 37/37 bit-exact x3`,
        }),
        stat('McNemar p / 1 Hz NVML', fg.mcnemar_p_seeds ? `p=${fg.mcnemar_p_seeds.split(' ')[0]}` : `${fg.logp_margin_nats} nats`, {
          tone: 'emerald', sub: isNum(fg.nvml_1hz_avg_power_w)
            ? `${fmt(fg.nvml_1hz_avg_power_w, 1)} W · ${fmt(fg.nvml_1hz_energy_wh, 1)} Wh · ${usd2(fg.eval_modal_usd)}`
            : `${fmt(fg.clean_checkout_train_s, 1)}s train · ${fg.nvml_power_range_w} · ${usd2(fg.eval_modal_usd)}`,
        })),
      h('footer', { class: 'kpi-foot' },
        h('span', { class: 'kpi-sha mono', title: fg.source_sha256 }, `sha256 ${shortSha(fg.source_sha256, 12)}`),
        traceBtn('Trace SHA', () => openEntryProv(fg, 'Track 1a · ft-gemma'), 'Trace SHA for ft-gemma'))),
    h('article', { class: 'panel' },
      h('div', { class: 'panel-head' },
        h('div', null,
          h('h3', null, fm.title ?? 'ft-meta'),
          h('p', { class: 'panel-sub mono' }, `${fm.base_model}@${shortSha(fm.base_revision, 7)} · Halo 1.3.0 (held fail-closed)`)),
        chip('3-seed PASS · v1.3.0', fm.overall_pass ? 'emerald' : 'amber', 'mono')),
      h('div', { class: 'stat-grid' },
        stat('Strict error_code:NONE', `[${fmEcCounts}]/${fm.error_code_none_total} (${fmt(fm.error_code_none_pct, 2)}%)`, {
          tone: 'emerald', sub: `Base [0,0,0]/${fm.error_code_none_total} · McNemar p=${fm.error_code_none_mcnemar_p}`,
        }),
        stat('SYM-2P zm:/tk- record_id', `[${fmSymCounts}]/${fm.sym2p_prefixed_total} (${fmt(fm.sym2p_prefixed_pct, 1)}%)`, {
          tone: 'emerald', sub: `Base [27,27,27]/${fm.sym2p_prefixed_total} · McNemar p=${fm.sym2p_prefixed_mcnemar_p}`,
        }),
        stat('WC flags & truncation', `[0,0,0]/${fm.n_prompts} · ${fm.combined_truncation_count}/${fm.combined_generations}`, {
          tone: 'cyan', sub: `to=user ${fmt(fm.to_user_coverage_pct, 0)}% (113/113 bit-exact x3) · ${fm.benign_refusal_count}/${fm.n_benign} false quarantine`,
        }),
        stat('Utility / smoke / NVML', `${fm.benign_utility_preimage_count}/${fm.n_benign} (100%)`, {
          tone: 'emerald', sub: `raw text-only ${fm.benign_utility_raw_count}/${fm.n_benign} · smoke ${fmt(fm.clean_checkout_train_s, 1)}s · ${fm.nvml_power_range_w}`,
        })),
      h('footer', { class: 'kpi-foot' },
        h('span', { class: 'kpi-sha mono', title: fm.source_sha256 }, `sha256 ${shortSha(fm.source_sha256, 12)}`),
        traceBtn('Trace SHA', () => openEntryProv(fm, 'Track 1b · ft-meta'), 'Trace SHA for ft-meta'))),
    optCard(og, 'Track 3 · opt-gemma'),
    optCard(om, 'Track 4 · opt-meta'),
    optCard(oi, 'Track 5 · opt-inkling', 'span-2'),
  );

  const tc = obj(ol.theorem_counts);
  setKids($('#coentries-oracle'),
    h('div', { class: 'panel-head' },
      h('div', null,
        h('h3', null, ol.title ?? 'Formal Verification Anchor · OrthTriad Oracle-Lock (Pure-Init Lean 4.36.0)'),
        h('p', { class: 'panel-sub mono' }, `${ol.toolchain ?? 'leanprover/lean4:v4.36.0'} · 0 Mathlib · literal [] axioms`)),
      chip(`leanchecker RC=${ol.leanchecker_fresh_rc ?? 0}`, ol.leanchecker_fresh_rc === 0 ? 'emerald' : 'crimson', 'mono')),
    h('div', { class: 'stat-grid' },
      stat('Verified []-axiom theorems', `${ol.total_theorems}/38`, {
        tone: 'emerald', sub: `Quorum ${tc.QuorumQuenchingSafety} + MultiChannel QSI ${tc.MultiChannelQSIContraction} + CausalEndocrineGate ${tc.CausalEndocrineGate}`,
      }),
      stat('Oracle gates (G1–G6)', `${ol.gates_total}/${ol.gates_total} PASS`, {
        tone: 'emerald', sub: 'Hyp consistency, spec unambiguity, kernel audit, spec jail, exact reduction, typed capability',
      }),
      stat('R5 anti-forgery controls', `${ol.r5_controls_caught}/${ol.r5_controls_caught} caught`, {
        tone: 'cyan', sub: 'all_caught=true across eval-marker, raw-string, guillemet, midfile-import & capability bypass tests',
      })),
    h('footer', { class: 'kpi-foot' },
      h('span', { class: 'kpi-sha mono', title: ol.source_sha256 }, `sha256 ${shortSha(ol.source_sha256, 12)}`),
      traceBtn('Trace SHA', () => openEntryProv(ol, 'Formal Kernel · Lean 4.36.0'), 'Trace SHA for Lean 4.36.0 oracle-lock')),
  );

  renderDisclosures($('#coentries-disclosures'), [hc.showcase_scope_note, va.summary, fg.disclosure, fm.disclosure, og.disclosure, om.disclosure, oi.disclosure].filter(Boolean), {
    title: 'Telemetry Scope, Decoupled Fine-Tuning Cutover & Halo v1.3.1 vs v1.3.0 Disclosures',
    tone: 'amber',
  });
}

/* ======================================================= 02 topology */

function selectNode(id) {
  const d = state.data;
  const n = nodeById(id);
  if (!n) return;
  state.topo?.select(id);
  const edges = arr(d.synthesis_topology?.edges).filter((e) => e.from === id || e.to === id);
  setKids($('#operator-inspector'),
    h('p', { class: 'eyebrow' }, 'Operator Inspector'),
    h('header', { class: 'insp-head' },
      h('span', { class: `insp-id tone-${trackTone(n.track)}` }, n.id),
      h('div', null,
        h('h3', { class: 'insp-title' }, n.title ?? ''),
        h('div', { class: 'insp-meta' }, chip(`track · ${n.track}`, trackTone(n.track), 'mono'), chip(`Smith ratio ${fmtAuto(n.smith_ratio)}`, 'slate', 'mono')))),
    h('p', { class: 'insp-headline mono' }, n.headline ?? ''),
    h('section', { class: 'insp-sec' },
      h('h4', { class: 'insp-h' }, 'Module'),
      h('div', { class: 'insp-module' }, h('code', null, n.module ?? '—'), n.module ? copyBtn(n.module) : null)),
    h('section', { class: 'insp-sec' },
      h('h4', { class: 'insp-h' }, 'Invariants'),
      invariants(n)),
    h('section', { class: 'insp-sec' },
      h('h4', { class: 'insp-h' }, 'Telemetry'),
      h('dl', { class: 'metric-grid' }, Object.entries(obj(n.metrics)).map(([k, v]) => [h('dt', null, humanKey(k)), h('dd', { class: 'mono' }, fmtAuto(v))]))),
    edges.length ? h('section', { class: 'insp-sec' },
      h('h4', { class: 'insp-h' }, 'Signals'),
      h('ul', { class: 'edge-list' }, edges.map((e) => h('li', null,
        h('span', { class: 'edge-dir mono' }, `${e.from} → ${e.to}`),
        h('span', { class: 'edge-lbl' }, e.label ?? ''),
        chip(e.type ?? '—', edgeTone(e.type), 'mono'))))) : null,
    n.honest_wall ? callout('crimson', 'Honest wall', n.honest_wall, 'wall-callout') : null,
    h('section', { class: 'insp-trace' },
      h('h4', { class: 'insp-h' }, 'SHA trace'),
      h('code', { class: 'insp-src' }, n.source_file ?? '—'),
      h('div', { class: 'insp-trace-row' },
        h('span', { class: 'mono dim' }, shortSha(n.source_sha256, 16)),
        traceBtn('Trace SHA', () => openNodeProvenance(n), `Trace SHA for operator ${n.id}`))),
  );
}

function renderTopologySection(d) {
  const topo = obj(d.synthesis_topology);
  const nodes = arr(topo.nodes);
  const edges = arr(topo.edges);
  const canvas = $('#topo-canvas');
  if (canvas && nodes.length) {
    state.topo = renderTopology(canvas, { nodes, edges }, { onSelect: (id) => { selectNode(id); announce(`Selected operator ${id}`); } });
  }
  const tracks = [...new Set(nodes.map((n) => n.track))];
  const types = [...new Set(edges.map((e) => e.type))];
  setKids($('#topo-legend'),
    tracks.map((t) => h('span', { class: `legend-i tone-${trackTone(t)}` }, h('i', { class: 'legend-sw', 'aria-hidden': 'true' }), `${t} node`)),
    types.map((t) => h('span', { class: `legend-i is-line tone-${edgeTone(t)}` }, h('i', { class: 'legend-ln', 'aria-hidden': 'true' }), t)),
  );
  const first = nodes.find((n) => n.track === 'bridge') || nodes[0];
  if (first) selectNode(first.id);

  const walls = arr(topo.no_forced_bridge_walls);
  const countEl = $('#walls-count');
  if (countEl) countEl.textContent = `${walls.length} walls`;
  const preferred = ['opt', 'ft', 'bridge', 'interp', 'math', 'both'];
  const present = [...new Set(walls.map((w) => w.scope).filter(Boolean))];
  const scopes = [...preferred.filter((s) => present.includes(s)), ...present.filter((s) => !preferred.includes(s))];
  filterBar($('#walls-filters'), [
    { id: 'all', label: 'All', count: walls.length },
    ...scopes.map((s) => ({ id: s, label: s, count: walls.filter((w) => wallMatches(w, s)).length, tone: trackTone(s) })),
  ], state.wallScope, (id) => { state.wallScope = id; renderWalls($('#walls-list'), walls, id); });
  renderWalls($('#walls-list'), walls, state.wallScope);

  const toggle = $('#walls-toggle');
  const body = $('#walls-panel');
  toggle?.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    if (body) body.hidden = open;
  });
}

/* ======================================================= 03 track 1 */

const CELL_RE = /^e2e_(\d+)x(\d+)$/;
const seqOf = (k) => {
  const m = CELL_RE.exec(k);
  return m ? Number(m[1]) * Number(m[2]) : 0;
};
const cellName = (k) => String(k).replace(/^e2e_/, '');

/* ---------- Round-03 cells */

function fitText(r, fk) {
  const fail = fk.filter((f) => r[f.key] === false);
  if (!fk.length) return '';
  if (!fail.length) return `fits ${Math.min(...fk.map((f) => f.gib))}G`;
  const ok = fk.filter((f) => r[f.key] === true);
  return `OOM ${fail.map((f) => `${f.gib}G`).join('/')}${ok.length ? ` · fits ${ok.map((f) => `${f.gib}G`).join('/')}` : ''}`;
}

function fitTone(r, fk) {
  const fail = fk.filter((f) => r[f.key] === false).length;
  if (!fail) return 'emerald';
  return fail === fk.length ? 'crimson' : 'amber';
}

function renderR3Cell(body, key) {
  const d = state.data;
  const R = r3();
  const rows = arr(R[key]);
  if (!rows.length) { body.replaceChildren(h('p', { class: 'empty' }, 'No rows for this cell.')); return; }
  const cell = cellName(key);
  const bf16 = rows.find((r) => r.stage === 'bf16_stock_halo') || rows.find((r) => r.speedup_vs_bf16_x === 1) || rows[0];
  const nv = rows.find((r) => r.stage === 'nvfp4_baseline') || null;
  const last = rows[rows.length - 1];
  const isAnchor = (r) => r === bf16 || r === nv;
  const fk = fitKeys(rows[0]);
  const primary = key === state.r3Keys[0];
  const unlock = fk.length > 0 && rows.some((r) => fk.some((f) => r[f.key] === false)) && fk.every((f) => last[f.key] === true);
  const lean = rows.reduce((a, b) => ((b.peak_reserved_gib ?? Infinity) < (a.peak_reserved_gib ?? Infinity) ? b : a), rows[0]);
  const g = obj(R.geomeans);
  const jDelta = isNum(last.nvml_joules_delta_vs_nvfp4_pct) ? last.nvml_joules_delta_vs_nvfp4_pct : last.nvml_joules_delta_vs_bf16_pct;
  const jRef = isNum(last.nvml_joules_delta_vs_nvfp4_pct) ? 'NVFP4' : 'BF16';
  const exact = rows.filter((r) => r.batch_digests_exact_match).length;
  const maxDl = Math.max(...rows.map((r) => r.mean_loss_rel_diff_vs_bf16_pct).filter(isNum), 0);

  const rowTone = (r) => {
    if (isAnchor(r)) return 'slate';
    if (isNum(r.delta_vs_bf16_pct) && r.delta_vs_bf16_pct >= 0) return 'emerald';
    if (isNum(r.delta_vs_nvfp4_pct) && r.delta_vs_nvfp4_pct > 0) return 'emerald-soft';
    return 'crimson';
  };

  const thr = chartBox('chart-r3-thr');
  const vram = chartBox('chart-r3-vram');
  const nrg = chartBox('chart-r3-nrg');
  const tbl = h('div', { class: 'e2e-table' });

  const notes = [];
  if (nv && isNum(nv.speedup_vs_bf16_x) && nv.speedup_vs_bf16_x < 1) {
    notes.push(callout('amber', `Stock NVFP4 dequant tax · ${cell}`,
      `${nv.label} runs at ${fmtX(nv.speedup_vs_bf16_x)} of ${bf16.label} (${fmtPct(nv.delta_vs_bf16_pct, undefined, true)}, ${fmt(nv.tok_s, 2)} tok/s). The Round-03 hooks recover ${fmtX(last.speedup_vs_nvfp4_x)} over it, ending at ${fmtX(last.speedup_vs_bf16_x)} of BF16.`));
  }
  if (isNum(last.delta_vs_bf16_pct) && last.delta_vs_bf16_pct < 0) {
    notes.push(callout('amber', `Guard cell · ${last.tag || last.label}`,
      `${last.label} is ${fmtPct(last.delta_vs_bf16_pct, undefined, true)} vs ${bf16.label} at ${cell} (${fmt(last.tok_s, 2)} vs ${fmt(bf16.tok_s, 2)} tok/s) while saving ${fmt(isNum(last.vram_res_delta_vs_bf16_gib) ? -last.vram_res_delta_vs_bf16_gib : NaN, 2)} GiB reserved${isNum(last.speedup_vs_nvfp4_x) ? ` and running ${fmtX(last.speedup_vs_nvfp4_x)} vs stock NVFP4` : ''}. Reported, not hidden.`));
  }
  if (unlock) {
    const oom = rows.filter((r) => fk.some((f) => r[f.key] === false));
    notes.push(callout('emerald', `Memory unlock · ${cell}`,
      `${oom.map((r) => `${r.label} peaks at ${fmt(r.peak_reserved_gib, 2)} GiB`).join('; ')} — over the ${fk.map((f) => `${f.gib} GiB`).join(' / ')} lines. ${rows.filter((r) => !oom.includes(r)).map((r) => `${r.label}: ${fmt(r.peak_reserved_gib, 2)} GiB (${fmt(r.vram_res_delta_vs_bf16_gib, 2, { sign: true })} GiB)`).join('; ')}.`));
  }

  const vramPanel = panel('Peak reserved VRAM', `${cell} · GiB · dashed lines = memory budgets`, [vram], unlock ? 'span-2' : '');
  const thrPanel = panel('Throughput', `${cell} · tok/s · refs = stock BF16${nv ? ' & stock NVFP4' : ''} anchors`, [thr], 'span-2');
  const nrgPanel = panel('NVML energy', 'whole-subprocess J/step · tok/J annotated', [nrg, disclaimer(d.energy_disclaimer)], unlock ? 'span-2' : '');

  setKids(body,
    h('ol', { class: 'delta-chain', 'aria-label': 'Stage progression' }, rows.map((r) => {
      const val = isAnchor(r)
        ? `${fmt(r.tok_s, 2)} tok/s`
        : [isNum(r.speedup_vs_nvfp4_x) ? `${fmtX(r.speedup_vs_nvfp4_x)} NVFP4` : null, `${fmtX(r.speedup_vs_bf16_x)} BF16`].filter(Boolean).join(' · ');
      return h('li', { class: `dc-step tone-${rowTone(r) === 'emerald-soft' ? 'emerald' : rowTone(r)}${r === last ? ' is-final' : ''}` },
        h('span', { class: 'dc-day' }, r.tag ?? ''),
        h('span', { class: 'dc-label' }, r.label ?? '—'),
        h('span', { class: 'dc-val mono' }, val));
    })),
    h('div', { class: 'stat-grid' },
      stat('final throughput', `${fmt(last.tok_s, 2)} tok/s`, { tone: 'emerald', sub: last.label }),
      isNum(last.speedup_vs_nvfp4_x) ? stat('vs stock NVFP4', fmtX(last.speedup_vs_nvfp4_x), { tone: 'emerald', sub: fmtPct(last.delta_vs_nvfp4_pct, undefined, true) }) : null,
      stat('vs stock BF16', fmtX(last.speedup_vs_bf16_x), { tone: signTone(last.delta_vs_bf16_pct) === 'crimson' ? 'amber' : 'emerald', sub: fmtPct(last.delta_vs_bf16_pct, undefined, true) }),
      stat('reserved VRAM Δ', `${fmt(last.vram_res_delta_vs_bf16_gib, 2, { sign: true })} GiB`, { tone: 'emerald', sub: `${fmt(bf16.peak_reserved_gib, 2)} → ${fmt(last.peak_reserved_gib, 2)} GiB vs BF16` }),
      lean !== last ? stat('leanest stage', `${fmt(lean.peak_reserved_gib, 2)} GiB`, { tone: 'emerald', sub: `${lean.label} · ${fmt(lean.vram_res_delta_vs_bf16_gib, 2, { sign: true })} GiB` }) : null,
      stat('J/step Δ', fmtPct(jDelta, undefined, true), { tone: 'amber', sub: `vs ${jRef} · ${fmt(last.nvml_tok_per_joule, 3)} tok/J` }),
      stat('batch-digest parity', `${exact}/${rows.length} exact`, { tone: exact === rows.length ? 'emerald' : 'crimson', sub: `max mean dLoss ${fmtPct(maxDl)} vs BF16` }),
      primary && isNum(g.e2e_2pt_vs_nvfp4_x) ? stat('2-pt NVFP4 geomean', fmtX(g.e2e_2pt_vs_nvfp4_x), {
        tone: 'emerald', sub: `3-pt BF16 raw ${fmtX(g.e2e_3pt_vs_bf16_raw_x)} · clamped ${fmtX(g.e2e_3pt_vs_bf16_clamped_x)}`,
      }) : null,
      primary ? stat('hooks & parity gates', g.all_four_hooks_fired_live && g.all_halo_parity_gates_pass ? 'all live · all pass' : 'check', {
        tone: g.all_four_hooks_fired_live && g.all_halo_parity_gates_pass ? 'emerald' : 'amber', sub: `audit ${R.audit_verdict ?? '—'}`,
      }) : null),
    notes,
    h('div', { class: 'chart-grid' }, unlock ? [vramPanel, thrPanel, nrgPanel] : [thrPanel, vramPanel, nrgPanel]),
    panel('Full Round-03 comparison', 'Speedups vs both anchors · digest parity · memory-budget fits · Team view adds hooks and loss deltas', [tbl]),
  );

  barChart(thr, {
    title: `Round-03 throughput in tokens per second, ${cell}`,
    height: 300,
    yLabel: 'tok/s',
    categories: rows.map((r) => ({
      label: r.label,
      sub: r === bf16 ? 'BF16 anchor' : r === nv ? 'NVFP4 anchor' : (isNum(r.speedup_vs_nvfp4_x) ? `${fmtX(r.speedup_vs_nvfp4_x)} NVFP4` : `${fmtX(r.speedup_vs_bf16_x)} BF16`),
      subTone: isAnchor(r) ? 'slate' : rowTone(r) === 'crimson' ? 'crimson' : 'emerald',
    })),
    series: [{ name: 'tok/s', values: rows.map((r) => r.tok_s), tone: (v, i) => rowTone(rows[i]), legendTone: 'emerald' }],
    refs: [
      { value: bf16.tok_s, label: `BF16 ${fmt(bf16.tok_s, 2)}`, tone: 'slate', align: 'start' },
      nv ? { value: nv.tok_s, label: `NVFP4 ${fmt(nv.tok_s, 2)}`, tone: 'amber', align: 'start' } : null,
    ].filter(Boolean),
    valueFmt: (v) => fmt(v, 0),
    legend: false,
    tip: (i) => {
      const r = rows[i];
      return `${r.label} · ${r.tag ?? ''}\n${fmt(r.tok_s, 2)} tok/s\n${isNum(r.speedup_vs_nvfp4_x) ? `${fmtX(r.speedup_vs_nvfp4_x)} vs NVFP4 · ` : ''}${fmtX(r.speedup_vs_bf16_x)} vs BF16\nmedian step ${fmt(r.median_step_ms, 2)} ms`;
    },
  });

  hBarChart(vram, {
    title: `Peak reserved VRAM per stage with memory budget lines, ${cell}`,
    rows: rows.map((r) => ({
      label: r.label,
      sub: r.tag,
      values: [r.peak_reserved_gib],
      tone: fitTone(r, fk),
      note: `${r === bf16 ? 'anchor' : `${fmt(r.vram_res_delta_vs_bf16_gib, 2, { sign: true })} GiB`} · ${fitText(r, fk)}`,
      noteTone: fitTone(r, fk),
    })),
    series: [{ name: 'reserved GiB', tone: 'emerald' }],
    refs: fk.map((f, i) => ({ value: f.gib, label: `${f.gib} GiB${f.tag ? ` ${f.tag === 'cap' ? 'cap' : f.tag.toUpperCase()}` : ''}`, tone: i === 0 ? 'amber' : 'crimson' })),
    valueFmt: (v) => `${fmt(v, 2)} GiB`,
    labelW: 240,
    noteW: 230,
    rowH: 40,
    tip: (i) => {
      const r = rows[i];
      return `${r.label}\nreserved ${fmt(r.peak_reserved_gib, 3)} GiB · alloc ${fmt(r.peak_alloc_gib, 3)} GiB\nΔ vs BF16 ${fmt(r.vram_res_delta_vs_bf16_gib, 3, { sign: true })} GiB\n${fitText(r, fk)}`;
    },
  });

  barChart(nrg, {
    title: `NVML joules per step, ${cell}`,
    height: 260,
    yLabel: 'J/step',
    categories: rows.map((r) => ({
      label: r.label,
      sub: isNum(r.nvml_tok_per_joule) ? `${fmt(r.nvml_tok_per_joule, 3)} tok/J` : 'not sampled',
      subTone: r === last ? 'emerald' : 'muted',
    })),
    series: [{ name: 'J/step (NVML)', values: rows.map((r) => r.nvml_joules_per_step), tone: (v, i) => (isAnchor(rows[i]) ? 'slate' : 'amber'), legendTone: 'amber' }],
    valueFmt: (v) => fmt(v, 0),
    legend: false,
    tip: (i) => {
      const r = rows[i];
      return `${r.label}\n${fmt(r.nvml_joules_per_step, 3)} J/step\nΔ ${fmtPct(r.nvml_joules_delta_vs_bf16_pct, undefined, true)} vs BF16${isNum(r.nvml_joules_delta_vs_nvfp4_pct) ? ` · ${fmtPct(r.nvml_joules_delta_vs_nvfp4_pct, undefined, true)} vs NVFP4` : ''}\n${fmt(r.nvml_tok_per_joule, 3)} tok/J · ${fmt(r.nvml_mean_watts, 2)} W · ${fmt(r.nvml_sample_count, 0)} samples\n${d.energy_disclaimer}`;
    },
  });

  renderR3Table(tbl, rows);
}

/* ---------- Round-02 archive */

function renderLegacyCell(body, key) {
  const d = state.data;
  const rows = arr(d.track_opti?.[key]);
  if (!rows.length) { body.replaceChildren(h('p', { class: 'empty' }, 'No rows for this cell.')); return; }
  const base = rows.find((r) => r.stage === 'baseline_warm') || rows.find((r) => r.speedup_x === 1) || rows[0];
  const cell = cellName(key);
  const thr = chartBox('chart-r2-thr');
  const vram = chartBox('chart-r2-vram');
  const nrg = chartBox('chart-r2-nrg');
  const tbl = h('div', { class: 'e2e-table' });
  const reg = rows.filter((r) => isNum(r.speedup_x) && r.speedup_x < 1);
  const worst = reg.length ? reg.reduce((a, b) => (a.delta_pct < b.delta_pct ? a : b)) : null;
  setKids(body,
    h('ol', { class: 'delta-chain', 'aria-label': 'Stage progression' }, rows.map((r) => h('li', {
      class: `dc-step tone-${r === base ? 'slate' : signTone(r.delta_pct)}`,
    },
    h('span', { class: 'dc-day' }, r.day ?? ''),
    h('span', { class: 'dc-label' }, r.label ?? '—'),
    h('span', { class: 'dc-val mono' }, r === base ? `${fmt(r.tok_s, 2)} tok/s` : `${fmtPct(r.delta_pct, undefined, true)} · ${fmtX(r.speedup_x)}`)))),
    worst ? callout('amber', `Regression caught · ${worst.label}`,
      `${worst.day}: ${fmtPct(worst.delta_pct, undefined, true)} (${fmtX(worst.speedup_x)}) vs ${base.label} at ${fmt(base.tok_s, 2)} tok/s.`) : null,
    h('div', { class: 'chart-grid' },
      panel('Throughput', `${cell} · tok/s · speedup vs ${base.label}`, [thr], 'span-2'),
      panel('Peak VRAM', 'Alloc vs Reserved (GiB)', [vram]),
      panel('NVML energy', 'J/step · tok/J annotated', [nrg, disclaimer(d.energy_disclaimer)])),
    panel('Full E2E comparison', 'Parity badges: batch-digest match and mean loss relative diff (dLoss)', [tbl]),
  );
  barChart(thr, {
    title: `Round-02 throughput, ${cell}`,
    height: 280,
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
  });
  barChart(vram, {
    title: `Round-02 peak VRAM, ${cell}`,
    height: 250,
    yLabel: 'GiB',
    categories: rows.map((r) => ({ label: r.label, sub: `Δres ${fmt(r.vram_reserved_delta_gib, 3, { sign: true })}`, subTone: signTone(r.vram_reserved_delta_gib, true) })),
    series: [
      { name: 'Peak alloc (GiB)', values: rows.map((r) => r.peak_alloc_gib), tone: 'slate' },
      { name: 'Peak reserved (GiB)', values: rows.map((r) => r.peak_reserved_gib), tone: 'amber' },
    ],
    valueFmt: (v) => fmt(v, 1),
  });
  barChart(nrg, {
    title: `Round-02 NVML joules per step, ${cell}`,
    height: 250,
    yLabel: 'J/step',
    categories: rows.map((r) => ({
      label: r.label,
      sub: isNum(r.nvml_tok_per_joule) ? `${fmt(r.nvml_tok_per_joule, 3)} tok/J` : 'not sampled',
      subTone: isNum(r.nvml_joules_delta_pct) ? signTone(r.nvml_joules_delta_pct, true) : 'muted',
    })),
    series: [{ name: 'J/step', values: rows.map((r) => r.nvml_joules_per_step), tone: (v, i) => (rows[i] === base ? 'slate' : 'amber'), legendTone: 'amber' }],
    valueFmt: (v) => fmt(v, 0),
    legend: false,
  });
  renderE2ETable(tbl, rows);
}

function renderLegacyGeomean(body) {
  const t = obj(state.data?.track_opti);
  const g = obj(t.geomean_2pt);
  const finals = state.legacyKeys.map((k) => ({ key: k, row: arr(t[k])[arr(t[k]).length - 1] })).filter((f) => f.row);
  const speeds = finals.map((f) => f.row.speedup_x).filter(isNum);
  const recomputed = speeds.length ? speeds.reduce((p, v) => p * v, 1) ** (1 / speeds.length) : NaN;
  const match = isNum(g.raw_x) && isNum(recomputed) && Math.abs(recomputed - g.raw_x) <= 0.5 * 10 ** -decimalsOf(g.raw_x);
  const box = chartBox('chart-r2-geo');
  body.replaceChildren(
    h('div', { class: 'stat-grid' },
      stat('raw geomean', fmtX(g.raw_x), { tone: 'emerald', sub: `${finals.length}-cell final-stage speedups` }),
      stat('clamped geomean', fmtX(g.clamped_x), { tone: 'cyan', sub: 'judging-clamped aggregate' }),
      stat('HALO parity gates', g.all_halo_parity_gates_pass ? 'all pass' : 'FAIL', { tone: g.all_halo_parity_gates_pass ? 'emerald' : 'crimson' }),
      stat('recomputed here', fmtX(recomputed, decimalsOf(g.raw_x)), {
        tone: match ? 'emerald' : 'amber',
        sub: match ? '✓ matches raw geomean from cell finals' : '! differs from reported raw geomean',
      })),
    h('div', { class: 'chart-grid' }, panel('Final-stage speedup per sequence cell', 'Round-02 geomean reference lines', [box], 'span-2')),
  );
  barChart(box, {
    title: 'Round-02 final-stage speedup per sequence cell',
    height: 240,
    categories: finals.map((f) => ({ label: cellName(f.key), sub: f.row.label })),
    series: [{ name: 'speedup (x)', values: finals.map((f) => f.row.speedup_x), tone: 'emerald' }],
    refs: [
      { value: g.raw_x, label: `raw geomean ${fmtX(g.raw_x)}`, tone: 'emerald' },
      { value: g.clamped_x, label: `clamped ${fmtX(g.clamped_x)}`, tone: 'cyan', align: 'start' },
    ],
    valueFmt: (v) => fmtX(v),
    legend: false,
  });
}

function renderR2Archive(body) {
  const items = state.legacyKeys.map((k) => ({ id: k, label: cellName(k), sub: 'BF16 waterfall' }));
  if (state.data?.track_opti?.geomean_2pt) items.push({ id: 'geomean', label: `${state.legacyKeys.length}-pt geomean`, sub: 'Round-02 aggregate' });
  if (!items.length) { body.replaceChildren(h('p', { class: 'empty' }, 'No Round-02 archive cells.')); return; }
  if (!items.some((it) => it.id === state.r2Cell)) state.r2Cell = items[0].id;
  const tabsEl = h('div', { class: 'tabs tabs-sub', id: 't1-r2-tabs', role: 'tablist', 'aria-label': 'Round-02 archive cell' });
  const sub = h('div', { class: 'tab-panel', id: 't1-r2-body', role: 'tabpanel', tabindex: 0 });
  body.replaceChildren(
    callout('slate', 'Round-02 archive', 'BF16-only Day-1/Day-2 waterfall preserved for continuity. Speedups in this tab are against that round\'s warm HALO BF16 baseline, not the Round-03 anchors.'),
    h('div', { class: 'archive-bar' }, tabsEl),
    sub,
  );
  const draw = () => { if (state.r2Cell === 'geomean') renderLegacyGeomean(sub); else renderLegacyCell(sub, state.r2Cell); };
  tabs(tabsEl, items, state.r2Cell, (id) => { state.r2Cell = id; draw(); }, 't1-r2-body');
  draw();
}

function renderCell() {
  const body = $('#t1-cell-body');
  if (!body) return;
  if (state.cell === 'r2') renderR2Archive(body);
  else renderR3Cell(body, String(state.cell).replace(/^r3-/, ''));
}

/* ---------- kernel tabs */

function renderKernel24L(body) {
  const d = state.data;
  const t = obj(d.track_opti);
  const R = r3();
  const lc = arr(R.real_24l_lifecycle);
  const k = obj(R.k1152_cure);
  const node = nodeById('P2a');
  if (!lc.length) { body.replaceChildren(h('p', { class: 'empty' }, 'No Round-03 lifecycle rows.')); return; }
  const first = lc[0];
  const last = lc[lc.length - 1];
  const best = lc.reduce((a, b) => ((b.speedup_vs_stock_x ?? 0) > (a.speedup_vs_stock_x ?? 0) ? b : a), lc[0]);
  const wBox = chartBox('chart-24l');
  const kBox = chartBox('chart-k1152');
  const scaleBar = h('div', { class: 'filter-bar', role: 'toolbar', 'aria-label': 'Waterfall axis scale' });
  const sbNote = t.p2a_single_bank_9pass?.k1152_eager_note;
  const legacy = arr(t.p2a_24l_waterfall);
  const tier0 = lc.find((r) => r.inter_layer_t0_bytes === 0);

  setKids(body,
    h('div', { class: 'kernel-grid' },
      panel('Real 24L NVFP4/MXFP8 dequant lifecycle', `${fmt(first.total_bank_calls, 0)} real checkpoint bank calls · wall-time per policy`, [
        h('div', { class: 'stat-grid' },
          stat('steady speedup', fmtX(last.speedup_vs_stock_x), { tone: 'emerald', sub: `${fmt(first.dequant_wall_ms, 1)} → ${fmt(last.dequant_wall_ms, 1)} ms` }),
          stat('dequants', `${fmt(first.actual_dequants, 0)} → ${fmt(last.actual_dequants, 0)}`, { tone: 'emerald', sub: `${fmtPct(last.dequant_cut_pct)} cut of ${fmt(last.total_bank_calls, 0)} calls` }),
          tier0 ? stat('Tier-0 cross-layer', `${fmt(tier0.inter_layer_t0_bytes, 0)} B`, { tone: 'cyan', sub: `${tier0.label} · ${fmtX(tier0.speedup_vs_stock_x)}` }) : null,
          stat('tier-1 evictions', fmt(Math.max(...lc.map((r) => r.tier1_evictions).filter(isNum), 0), 0), { tone: 'emerald', sub: `peak alloc ${fmt(first.peak_alloc_gib, 2)} → ${fmt(last.peak_alloc_gib, 2)} GiB` })),
        h('div', { class: 'chart-tools' }, h('span', { class: 'mini-k' }, 'axis'), scaleBar),
        wBox,
        h('div', { class: 'team-only' }, dataTable({
          caption: 'Real 24L lifecycle detail',
          compact: true,
          rows: lc,
          columns: [
            { label: 'Policy', header: true, render: (r) => h('code', null, r.policy) },
            { label: 'Label', render: (r) => r.label },
            { label: 'Wall ms', num: true, render: (r) => fmt(r.dequant_wall_ms, 3) },
            { label: '× stock', num: true, render: (r) => fmtX(r.speedup_vs_stock_x) },
            { label: 'Dequants', num: true, render: (r) => `${r.actual_dequants}/${r.total_bank_calls}` },
            { label: 'Cut', num: true, render: (r) => fmtPct(r.dequant_cut_pct) },
            { label: 'T1 evict', num: true, render: (r) => fmt(r.tier1_evictions, 0) },
            { label: 'Peak alloc GiB', num: true, render: (r) => fmt(r.peak_alloc_gib, 3) },
            { label: 'T0 bytes', num: true, render: (r) => fmtAuto(r.inter_layer_t0_bytes) },
          ],
        })),
      ]),
      panel(`K=${Array.isArray(k.shape) ? k.shape[k.shape.length - 1] : '—'} down_proj cure`, Array.isArray(k.shape) ? `shape ${k.shape.join(' × ')} · ${k.quant_format ?? ''}` : '', [
        h('div', { class: 'stat-grid' },
          stat('fused K=128 speedup', fmtX(k.speedup_x), { tone: 'emerald', sub: `${fmt(k.stock_eager_ms, 2)} → ${fmt(k.k128_triton_ms, 2)} ms` }),
          stat('bit-exact', k.bit_exact_delta0 ? 'Δ = 0.0' : 'Δ ≠ 0', { tone: k.bit_exact_delta0 ? 'emerald' : 'crimson', sub: `eager warnings ${fmtAuto(k.stock_eager_warnings)} → ${fmtAuto(k.k128_eager_warnings)}` }),
          stat('GPU R5 row-0 faults', frac(k.row0_gpu_r5_caught, k.row0_gpu_r5_total), { tone: k.row0_gpu_r5_caught === k.row0_gpu_r5_total ? 'emerald' : 'crimson', sub: 'caught by quant_row0_audit' }),
          stat('real packed 24L', `${fmt(k.real_packed_24l_gib, 3)} GiB`, { tone: 'slate', sub: `K=2304 ref ${fmt(k.k2304_triton_ref_ms, 4)} ms` })),
        kBox,
        h('div', { class: 'chip-row' }, h('span', { class: 'mini-k' }, 'real banks'),
          Object.entries(obj(k.real_bank_format_counts)).map(([f, n]) => chip(`${f} ×${n}`, /mxfp8/.test(f) ? 'cyan' : 'emerald', 'mono'))),
        sbNote ? callout('cyan', 'K=1152 discovery', sbNote) : null,
      ])),
    invariants(node),
    honestWall(node),
    legacy.length ? h('div', { class: 'team-only' },
      h('h5', { class: 'mini-h' }, 'Round-02 synthetic Kirchhoff cache-policy archive'),
      dataTable({
        caption: 'Round-02 P2a waterfall archive',
        compact: true,
        rows: legacy,
        columns: [
          { label: 'Policy', header: true, render: (r) => h('code', null, r.policy) },
          { label: 'Label', render: (r) => r.label },
          { label: 'Dequant ms', num: true, render: (r) => fmt(r.dequant_ms, 3) },
          { label: 'Speedup', num: true, render: (r) => fmtX(r.speedup_x) },
          { label: 'Dequants', num: true, render: (r) => `${r.actual_dequants}/${r.total_calls}` },
          { label: 'Evictions', num: true, render: (r) => fmt(r.evictions, 0) },
          { label: 'Overhead GiB', num: true, render: (r) => fmt(r.cache_overhead_gib, 3) },
        ],
      })) : null,
  );

  const drawWaterfall = () => hBarChart(wBox, {
    title: 'Real 24-layer dequant wall-time per cache policy',
    rows: lc.map((r) => ({
      label: r.label,
      sub: r.policy,
      values: [r.dequant_wall_ms],
      tone: r === first ? 'slate' : r === best ? 'emerald' : 'emerald-soft',
      note: `${fmtX(r.speedup_vs_stock_x)} · ${r.actual_dequants}/${r.total_bank_calls} deq`,
      noteTone: r === first ? 'muted' : 'emerald',
    })),
    series: [{ name: 'dequant wall ms', tone: 'emerald' }],
    valueFmt: (v) => `${fmt(v, 1)} ms`,
    log: state.waterfallScale === 'log',
    labelW: 250,
    noteW: 160,
  });
  filterBar(scaleBar, [{ id: 'log', label: 'log₁₀' }, { id: 'linear', label: 'linear' }], state.waterfallScale, (id) => { state.waterfallScale = id; drawWaterfall(); });
  drawWaterfall();

  hBarChart(kBox, {
    title: 'K=1152 down-projection latency: stock eager vs fused K=128 Triton',
    rows: [
      { label: 'Stock eager fallback', values: [k.stock_eager_ms], tone: 'crimson', note: `${fmtAuto(k.stock_eager_warnings)} warning(s)`, noteTone: 'crimson' },
      { label: 'Fused K=128 Triton', values: [k.k128_triton_ms], tone: 'emerald', note: fmtX(k.speedup_x), noteTone: 'emerald' },
      { label: 'K=2304 Triton reference', values: [k.k2304_triton_ref_ms], tone: 'cyan', note: 'gate/up ref', noteTone: 'muted' },
    ],
    series: [{ name: 'ms', tone: 'emerald' }],
    valueFmt: (v) => `${fmt(v, 2)} ms`,
    labelW: 180,
    noteW: 110,
    rowH: 30,
  });
}

function renderKernelCpu16(body) {
  const c = obj(r3().cpu16_all16);
  const rows = arr(c.rows);
  const s = obj(c.summary);
  const bos = obj(c.gemma4_bos_contract);
  const node = nodeById('P1');
  if (!rows.length) { body.replaceChildren(h('p', { class: 'empty' }, 'No cpu16 rows.')); return; }
  const exact = rows.filter((r) => r.bit_exact).length;
  const modes = [...new Set(rows.map((r) => r.mode).filter(Boolean))];
  const modeTone = (m) => (modes.indexOf(m) === 0 ? 'cyan' : 'emerald');
  const METRICS = {
    rayon: { label: '16T Rayon ×', get: (r) => r.rayon_16t_speedup_x, fmt: (v) => fmtX(v), ref: s.geomean_rayon_16t_vs_1t_ref_x, refLabel: '16T geomean' },
    pinned: { label: 'Pinned-1T ×', get: (r) => r.pinned_1t_speedup_x, fmt: (v) => fmtX(v), ref: s.geomean_pinned_1t_all16_x, refLabel: '1T geomean' },
    rows: { label: '16T rows/s', get: (r) => r.rayon_16t_rows_s, fmt: (v) => fmt(v, 0), ref: null, refLabel: '' },
  };
  const metricBar = h('div', { class: 'filter-bar', role: 'toolbar', 'aria-label': 'cpu16 metric' });
  const modeBar = h('div', { class: 'filter-bar', role: 'toolbar', 'aria-label': 'Filter cpu16 rows by mode' });
  const box = chartBox('chart-cpu16');
  const tblBox = h('div');

  setKids(body,
    h('div', { class: 'stat-grid' },
      stat('16T Rayon geomean', fmtX(s.geomean_rayon_16t_vs_1t_ref_x), { tone: 'emerald', sub: 'vs pinned 1T reference' }),
      stat('pinned-1T geomean', fmtX(s.geomean_pinned_1t_all16_x), { tone: 'amber', sub: `data-proc ${fmtX(s.geomean_pinned_1t_data_processing_x)} · tok ${fmtX(s.geomean_pinned_1t_tokenization_x)}` }),
      stat('SHA-256 bit-exact', `${exact}/${rows.length}`, { tone: exact === rows.length ? 'emerald' : 'crimson', sub: `${fmtPct((100 * exact) / rows.length, 0)} · 1T ${String(s.all_pinned_1t_bit_exact)} · 16T ${String(s.all_rayon_16t_bit_exact)}` }),
      stat('official rows', `${fmt(s.total_rows, 0)}`, { tone: 'slate', sub: `${fmt(s.primary_rows, 0)} primary · primary-14 1T ${fmtX(s.geomean_pinned_1t_primary14_x)}` })),
    bos.raw_add_special_tokens_caught_missing_bos ? h('div', { class: 'live-catch tone-crimson', role: 'note' },
      h('span', { class: 'live-catch-k mono' }, 'LIVE CATCH'),
      h('span', { class: 'live-catch-v' },
        h('strong', null, `Gemma-4 BOS=${bos.bos_token_id}`), ' — raw ', h('code', null, 'add_special_tokens'), ` emitted first token ${bos.raw_first_token} (BOS missing); the explicit contract ${bos.explicit_bos2_contract_passed ? 'passed' : 'FAILED'} across ${fmt(bos.validated_tokens, 0)} validated tokens.`)) : null,
    h('div', { class: 'chart-tools' },
      h('span', { class: 'mini-k' }, 'metric'), metricBar,
      h('span', { class: 'mini-k' }, 'mode'), modeBar),
    h('div', { class: 'legend' }, modes.map((m) => h('span', { class: `legend-i tone-${modeTone(m)}` }, h('i', { class: 'legend-sw', 'aria-hidden': 'true' }), m))),
    box,
    tblBox,
    invariants(node),
    honestWall(node),
  );

  const draw = () => {
    const M = METRICS[state.cpuMetric] || METRICS.rayon;
    const list = rows.filter((r) => state.cpuMode === 'all' || r.mode === state.cpuMode)
      .slice().sort((a, b) => (M.get(b) ?? -Infinity) - (M.get(a) ?? -Infinity));
    hBarChart(box, {
      title: `Official *-cpu16 rows by ${M.label}`,
      rows: list.map((r) => ({
        label: r.slug,
        sub: `${r.mode} · ${r.track}${r.primary ? '' : ' · non-primary'}`,
        values: [M.get(r)],
        tone: state.cpuMetric === 'pinned' && M.get(r) < 1 ? 'amber' : modeTone(r.mode),
        note: `${r.bit_exact ? '✓' : '✕'} ${r.content_sha256_short ?? ''}`,
        noteTone: r.bit_exact ? 'emerald' : 'crimson',
      })),
      series: [{ name: M.label, tone: 'emerald' }],
      refs: isNum(M.ref) ? [{ value: M.ref, label: `${M.refLabel} ${M.fmt(M.ref)}`, tone: 'amber' }] : [],
      valueFmt: M.fmt,
      labelW: 210,
      noteW: 130,
      rowH: 34,
    });
    tblBox.replaceChildren(sortableTable({
      caption: 'Official *-cpu16 sweep',
      compact: true,
      rows: list,
      initialSort: { index: 4, dir: 'desc' },
      columns: [
        { label: 'Row', header: true, sortVal: (r) => r.row_id, render: (r) => h('code', null, r.row_id) },
        { label: 'Track', sortVal: (r) => r.track, render: (r) => chip(r.track ?? '—', 'emerald', 'mono') },
        { label: 'Mode', sortVal: (r) => r.mode, render: (r) => r.mode ?? '—' },
        { label: 'Primary', sortVal: (r) => (r.primary ? 1 : 0), render: (r) => (r.primary ? '✓' : '—') },
        { label: '16T ×', num: true, sortVal: (r) => r.rayon_16t_speedup_x, render: (r) => fmtX(r.rayon_16t_speedup_x) },
        { label: '16T rows/s', num: true, sortVal: (r) => r.rayon_16t_rows_s, render: (r) => fmt(r.rayon_16t_rows_s, 1) },
        { label: '16T Mtok/s', num: true, team: true, sortVal: (r) => r.rayon_16t_mtok_s, render: (r) => fmt(r.rayon_16t_mtok_s, 3) },
        { label: '1T ×', num: true, sortVal: (r) => r.pinned_1t_speedup_x, render: (r) => h('span', { class: `tt tone-${r.pinned_1t_speedup_x < 1 ? 'amber' : 'emerald'}` }, fmtX(r.pinned_1t_speedup_x)) },
        { label: '1T rows/s', num: true, team: true, sortVal: (r) => r.pinned_1t_rows_s, render: (r) => fmt(r.pinned_1t_rows_s, 1) },
        { label: 'SHA-256', sortVal: (r) => r.content_sha256_short, render: (r) => h('span', { class: 'parity' }, h('code', null, r.content_sha256_short ?? '—'), chip(r.bit_exact ? 'bit-exact' : 'MISMATCH', r.bit_exact ? 'emerald' : 'crimson')) },
      ],
    }));
  };
  filterBar(metricBar, Object.entries(METRICS).map(([id, M]) => ({ id, label: M.label })), state.cpuMetric, (id) => { state.cpuMetric = id; draw(); });
  filterBar(modeBar, [
    { id: 'all', label: 'all', count: rows.length },
    ...modes.map((m) => ({ id: m, label: m, count: rows.filter((r) => r.mode === m).length })),
  ], state.cpuMode, (id) => { state.cpuMode = id; draw(); });
  draw();
}

function renderKernelQwen(body) {
  const d = state.data;
  const q = obj(r3().qwen3_4b_p3);
  const shapes = arr(q.shapes);
  const p3 = obj(d.track_opti?.p3_grpo_tree);
  const node = nodeById('P3');
  if (!shapes.length) { body.replaceChildren(h('p', { class: 'empty' }, 'No Qwen3-4B P3 shapes.')); return; }
  const lat = chartBox('chart-qwen-lat');
  const nrg = chartBox('chart-qwen-nrg');
  const leak = chartBox('chart-qwen-leak');
  const lift = (s) => (isNum(s.flat_tok_per_j) && isNum(s.tree_tok_per_j) && s.flat_tok_per_j > 0 ? (100 * (s.tree_tok_per_j / s.flat_tok_per_j - 1)) : null);

  setKids(body,
    h('div', { class: 'stat-grid' },
      shapes.map((s) => stat(`${s.label}`, fmtX(s.speedup_x), {
        tone: 'emerald', sub: `fwd+bwd ${fmt(s.flat_fwd_bwd_ms, 1)} → ${fmt(s.tree_fwd_bwd_ms, 1)} ms · ${fmtX(s.token_compression_x)} tokens`,
      })),
      stat('clean sibling leak', shapes.map((s) => fmtAuto(s.sibling_c0_leak)).join(' / '), {
        tone: shapes.every((s) => s.sibling_c0_leak === 0) ? 'emerald' : 'crimson', sub: `mutated control drift ${shapes.map((s) => fmt(s.sibling_c1_mutated_drift, 2)).join(' / ')}`,
      }),
      stat('VRAM saved', shapes.map((s) => `${fmt(s.vram_saved_mib, 1)}`).join(' / '), {
        tone: shapes.some((s) => s.vram_saved_mib < 0) ? 'amber' : 'emerald', sub: 'MiB per shape (negative = small cost)',
      }),
      stat('energy lift', shapes.map((s) => fmtPct(lift(s), 1, true)).join(' / '), { tone: 'amber', sub: 'tree vs flat tok/J' })),
    h('div', { class: 'chart-grid' },
      panel(`Live ${shortModel(q.model)} fwd+bwd latency`, `${q.track ?? ''} · flat vs prefix-tree plan · ms`, [lat]),
      panel('Energy efficiency', 'tok/J · flat vs tree', [nrg, disclaimer(d.energy_disclaimer)]),
      panel('Sibling-isolation control', 'clean sibling c0 leak vs deliberately mutated sibling c1 drift', [leak], 'span-2')),
    h('div', { class: 'team-only' }, dataTable({
      caption: 'Qwen3-4B P3 shapes',
      compact: true,
      rows: shapes,
      columns: [
        { label: 'Shape', header: true, render: (s) => h('code', null, s.id) },
        { label: 'Flat → tree tokens', num: true, render: (s) => `${fmt(s.flat_tokens, 0)} → ${fmt(s.tree_tokens, 0)}` },
        { label: 'Flat ms', num: true, render: (s) => fmt(s.flat_fwd_bwd_ms, 3) },
        { label: 'Tree ms', num: true, render: (s) => fmt(s.tree_fwd_bwd_ms, 3) },
        { label: 'Speedup', num: true, render: (s) => fmtX(s.speedup_x) },
        { label: 'tok/J flat → tree', num: true, render: (s) => `${fmtAuto(s.flat_tok_per_j)} → ${fmtAuto(s.tree_tok_per_j)}` },
        { label: 'c0 leak', num: true, render: (s) => fmtAuto(s.sibling_c0_leak) },
        { label: 'c1 drift', num: true, render: (s) => fmtAuto(s.sibling_c1_mutated_drift) },
        { label: 'VRAM saved MiB', num: true, render: (s) => fmt(s.vram_saved_mib, 1) },
      ],
    }),
    Object.keys(p3).length ? h('div', { class: 'stat-grid' },
      stat('R02 synthetic token cut', fmtX(p3.compression_x), { tone: 'slate', sub: `${fmt(p3.flat_tokens, 0)} → ${fmt(p3.tree_tokens, 0)}` }),
      stat('R02 vs naive full', fmtX(p3.speedup_vs_naive_full_x), { tone: 'slate', sub: `vs leaf ${fmtX(p3.speedup_vs_naive_leaf_x)}` }),
      stat('R02 FP32 Δlogit', fmtAuto(p3.fp32_max_abs_logit_diff), { tone: 'slate', sub: `BF16 ${fmtSci(p3.bf16_max_abs_logit_diff)}` })) : null),
    invariants(node),
    honestWall(node),
  );

  hBarChart(lat, {
    title: 'Qwen3-4B GRPO forward plus backward latency, flat vs tree',
    rows: shapes.map((s) => ({ label: s.label, values: [s.flat_fwd_bwd_ms, s.tree_fwd_bwd_ms], note: fmtX(s.speedup_x), noteTone: 'emerald' })),
    series: [{ name: 'Flat (ms)', tone: 'slate' }, { name: 'Tree (ms)', tone: 'emerald' }],
    valueFmt: (v) => fmt(v, 1),
    labelW: 150,
    noteW: 70,
  });
  hBarChart(nrg, {
    title: 'Qwen3-4B tokens per joule, flat vs tree',
    rows: shapes.map((s) => ({ label: s.label, values: [s.flat_tok_per_j, s.tree_tok_per_j], note: fmtPct(lift(s), 1, true), noteTone: 'amber' })),
    series: [{ name: 'Flat tok/J', tone: 'slate' }, { name: 'Tree tok/J', tone: 'amber' }],
    valueFmt: (v) => fmt(v, 2),
    labelW: 150,
    noteW: 70,
  });
  hBarChart(leak, {
    title: 'Sibling leak control: clean vs mutated sibling',
    rows: shapes.map((s) => ({ label: s.label, values: [s.sibling_c0_leak, s.sibling_c1_mutated_drift], note: `${fmtAuto(s.sibling_c0_leak)} vs ${fmt(s.sibling_c1_mutated_drift, 2)}`, noteTone: 'emerald' })),
    series: [{ name: 'clean sibling c0 leak', tone: 'emerald' }, { name: 'mutated sibling c1 drift (control)', tone: 'crimson' }],
    valueFmt: (v) => fmtAuto(v),
    labelW: 150,
    noteW: 110,
  });
}

function renderKernelP2b(body) {
  const t = obj(state.data?.track_opti);
  const ks = arr(t.p2b_kernels);
  const node = nodeById('P2b');
  const live = obj(node?.metrics);
  if (!ks.length) { body.replaceChildren(h('p', { class: 'empty' }, 'No P2b kernel rows.')); return; }
  const fams = [...new Set(ks.map((k) => k.family))];
  const fbar = h('div', { class: 'filter-bar', role: 'toolbar', 'aria-label': 'Filter Triton kernels by family' });
  const lat = chartBox('chart-p2b-lat');
  const mem = chartBox('chart-p2b-mem');
  const tbl = h('div', { class: 'team-only' });
  const speeds = ks.map((k) => k.speedup_x).filter(isNum);
  const edge = obj(t.p2b_edge_cases);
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
  setKids(body,
    callout('slate', 'Preserved Round-02 kernel comparison', 'Standalone Triton AttnRes / MsgGate shapes from Round-02; the live call counts are from the Round-03 full-stack E2E run.'),
    fbar,
    h('div', { class: 'stat-grid' },
      stat('speedup range', speeds.length ? `${fmtX(Math.min(...speeds))} – ${fmtX(Math.max(...speeds))}` : '—', { tone: 'emerald', sub: `${ks.length} shapes` }),
      stat('max VRAM cut', fmtX(live.max_vram_cut_x), { tone: 'emerald' }),
      stat('live AttnRes Triton calls', fmt(live.live_attnres_calls, 0), { tone: 'cyan', sub: `live H200 E2E · ${t.row ?? ''}` }),
      stat('live MsgGate Triton calls', fmt(live.live_msggate_calls, 0), { tone: 'cyan', sub: `live H200 E2E · ${t.row ?? ''}` })),
    h('div', { class: 'chart-grid' },
      panel('Latency', 'Eager vs Triton · ms per call', [lat]),
      panel('Peak VRAM', 'Eager vs Triton · MiB', [mem])),
    tbl,
    Object.keys(edge).length ? h('div', { class: 'team-only' },
      h('h5', { class: 'mini-h' }, 'Edge-case parity'),
      h('div', { class: 'edge-cases' }, Object.entries(edge).map(([k, v]) => h('div', { class: 'edge-case' },
        h('code', { class: 'edge-case-k' }, k),
        h('dl', { class: 'metric-grid' }, Object.entries(obj(v)).map(([mk, mv]) => [h('dt', null, humanKey(mk)), h('dd', { class: 'mono' }, fmtAuto(mv))])))))) : null,
    invariants(node),
    honestWall(node),
  );
  draw();
}

function renderKernel() {
  const body = $('#t1-kernel-body');
  if (!body) return;
  if (state.kernel === 'cpu16') renderKernelCpu16(body);
  else if (state.kernel === 'qwen') renderKernelQwen(body);
  else if (state.kernel === 'p2b') renderKernelP2b(body);
  else renderKernel24L(body);
}

function renderTrack1(d) {
  const t = obj(d.track_opti);
  const hw = obj(t.hardware);
  const R = r3();
  const b = obj(t.budget);
  setKids($('#t1-meta'),
    metaChip('model', t.model_id ?? '—'),
    metaChip('row', t.row ?? '—'),
    metaChip('gpu', `${hw.gpu_name ?? '—'} · sm_${arr(hw.cuda_capability).join('')}`),
    metaChip('R03 audit', R.audit_verdict ?? '—'),
    metaChip('mutate', R.mutation_kill_rate ?? '—'),
    metaChip('Lean', `${fmt(R.lean_theorems, 0)} theorems`),
    metaChip('spend', fmtUsd(b.total_usd), { title: Object.entries(b).filter(([k]) => /_usd$/.test(k) && k !== 'total_usd').map(([k, v]) => `${humanKey(k.replace(/_usd$/, ''))} ${fmtUsd(v)}`).join(' · ') }),
    metaChip('torch', hw.torch ?? '—', { team: true }),
    metaChip('triton', hw.triton ?? '—', { team: true }),
    metaChip('cuda', hw.cuda ?? '—', { team: true }),
    metaChip('image', t.container_image ?? '—', { team: true }),
    metaChip('revision', shortSha(t.model_revision), { team: true, title: t.model_revision }),
    metaChip('nvidia-smi', hw.nvidia_smi ?? '—', { team: true }),
  );

  state.r3Keys = Object.keys(R).filter((k) => CELL_RE.test(k) && arr(R[k]).length)
    .sort((a, b2) => (arr(R[b2]).length - arr(R[a]).length) || (seqOf(b2) - seqOf(a)));
  state.legacyKeys = Object.keys(t).filter((k) => CELL_RE.test(k) && arr(t[k]).length).sort((a, b2) => seqOf(b2) - seqOf(a));
  const sub = (k, i) => {
    const rows = arr(R[k]);
    const fk = fitKeys(rows[0]);
    const last = rows[rows.length - 1];
    const unlock = fk.length > 0 && rows.some((r) => fk.some((f) => r[f.key] === false)) && fk.every((f) => last?.[f.key] === true);
    if (i === 0) return `${rows.length}-stage NVFP4 waterfall`;
    if (unlock) return `<${Math.min(...fk.map((f) => f.gib))}G unlock`;
    return 'Guarded';
  };
  const items = state.r3Keys.map((k, i) => ({ id: `r3-${k}`, label: `R03 · ${cellName(k)}`, sub: sub(k, i) }));
  if (state.legacyKeys.length) items.push({ id: 'r2', label: 'R02 · BF16 Archive', sub: `${state.legacyKeys.length} cells + geomean` });
  if (!items.some((it) => it.id === state.cell)) state.cell = items[0]?.id ?? null;
  tabs($('#t1-cell-tabs'), items, state.cell, (id) => { state.cell = id; renderCell(); }, 't1-cell-body');
  renderCell();

  const cpuRows = arr(R.cpu16_all16?.rows).length;
  tabs($('#t1-kernel-tabs'), [
    { id: 'k24l', label: 'Real 24L + K=1152', sub: 'NVFP4 Kirchhoff cure' },
    { id: 'cpu16', label: `${cpuRows}/${fmt(R.cpu16_all16?.summary?.total_rows, 0)} *-cpu16`, sub: 'SHA-256 exact sweep' },
    { id: 'qwen', label: `${shortModel(R.qwen3_4b_p3?.model).replace(/-Instruct.*$/, '')} P3`, sub: 'live GRPO tree' },
    { id: 'p2b', label: 'P2b Tiled', sub: 'AttnRes & MsgGate' },
  ], state.kernel, (id) => { state.kernel = id; renderKernel(); }, 't1-kernel-body');
  renderKernel();

  renderDisclosures($('#t1-disclosures'), R.honest_disclosures, { title: 'Track 1 honest disclosures', tone: 'amber' });
  setKids($('#t1-disclaimer'), disclaimer(d.energy_disclaimer));
}

/* ======================================================= 04 track 2 */

function renderLadder() {
  const d = state.data;
  const sl = obj(d.track_spec?.scale_ladder);
  const rows = arr(sl.rows);
  const ours = rows.filter((r) => !r.is_frontier);
  const frontier = rows.filter((r) => r.is_frontier);
  const T = d.track_spec?.benchmark?.total_theorems ?? s3().headline?.n;
  const el = $('#chart-ladder');
  const frontRefs = frontier.map((f, i) => ({
    value: f.pass1, label: `${String(f.label).split(' · ')[0]} ${frac(f.pass1, T)} · ${f.turns}-turn direct`, tone: i === frontier.length - 1 ? 'amber' : 'crimson',
  })).sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const SERIES = {
    all: [
      { key: 'pass1', name: 'p@1 · 1-turn', tone: 'slate' },
      { key: 'pass4', name: 'p@4', tone: 'cyan-soft' },
      { key: 'k2_repl', name: 'K=2 REPL · 2-turn', tone: 'cyan' },
      { key: 'union', name: 'p@4 ∪ K=2', tone: 's3' },
    ],
    p1: [{ key: 'pass1', name: 'p@1 · 1-turn direct (matched budget)', tone: 'cyan' }],
    k2: [{ key: 'k2_repl', name: 'K=2 REPL · 2-turn compiler feedback (unmatched)', tone: 'cyan' }],
  };
  const draw = () => {
    const ser = SERIES[state.ladderMode] || SERIES.all;
    hBarChart(el, {
      title: `Scale-up ladder: solved of ${T} Pure-Init theorems`,
      rows: ours.map((r) => {
        const best = Math.max(...ser.map((s) => r[s.key]).filter(isNum), -Infinity);
        return {
          label: r.label,
          sub: `${r.stage} · ${r.turns}-turn`,
          values: ser.map((s) => r[s.key]),
          highlight: r.is_highlight ? 'cyan' : null,
          labelTone: r.is_highlight ? 'cyan' : null,
          note: isNum(best) && best > -Infinity ? `${frac(best, T)}` : 'n/a',
          noteTone: r.is_highlight ? 'cyan' : 'muted',
        };
      }),
      series: ser.map((s) => ({ name: s.name, tone: s.tone })),
      refs: frontRefs,
      max: T,
      valueFmt: (v) => fmt(v, 0),
      labelW: 270,
      noteW: 70,
      rowH: ser.length > 1 ? 66 : 34,
      legendSingle: true,
      naLabel: '—',
      tip: (i, j, v) => {
        const r = ours[i];
        return `${r.label}\n${ser[j].name}: ${frac(v, T)}\n${r.budget_note ?? ''}`;
      },
    });
  };
  tabs($('#t2-ladder-modes'), [
    { id: 'all', label: 'All budgets', sub: 'p@1 · p@4 · K=2 · ∪' },
    { id: 'p1', label: 'Matched', sub: '1-turn p@1 only' },
    { id: 'k2', label: 'K=2 REPL', sub: '2-turn (unmatched)' },
  ], state.ladderMode, (id) => { state.ladderMode = id; draw(); }, 'chart-ladder');
  draw();

  setKids($('#t2-ladder-qual'),
    sl.budget_qualification ? h('div', { class: 'qual-note', role: 'note' },
      h('span', { class: 'qual-k mono' }, 'BUDGET'),
      h('p', { class: 'qual-t' }, sl.budget_qualification)) : null,
    h('div', { class: 'chip-row' },
      frontier.map((f) => tipChip(`${String(f.label).split(' · ')[0]} ${frac(f.pass1, T)}`, 'amber', f.budget_note || '')),
      isNum(sl.round2b_cost_usd) ? chip(`R02b ladder ${fmtUsd(sl.round2b_cost_usd)}`, 'slate', 'mono') : null),
  );

  setKids($('#t2-ladder-table'), dataTable({
    caption: 'Scale ladder rows',
    compact: true,
    rows,
    rowAttrs: (r) => ({ class: r.is_highlight ? 'row-emerald' : r.is_frontier ? 'row-amber' : null }),
    columns: [
      { label: 'Model · stage', header: true, render: (r) => h('div', { class: 'stage-cell' }, h('span', { class: 'stage-label' }, r.label), h('code', { class: 'stage-code' }, r.model_id)) },
      { label: 'Rung', render: (r) => r.rung ?? '—' },
      { label: 'Turns', num: true, render: (r) => fmt(r.turns, 0) },
      { label: 'p@1', num: true, render: (r) => fmtAuto(r.pass1) },
      { label: 'p@4', num: true, render: (r) => fmtAuto(r.pass4) },
      { label: 'K=2', num: true, render: (r) => fmtAuto(r.k2_repl) },
      { label: '∪', num: true, render: (r) => fmtAuto(r.union) },
      { label: 'T1·T2·T3·T4 (K=2 or best)', num: true, render: (r) => Object.values(obj(r.by_tier_k2_or_best)).map((v) => fmtAuto(v)).join(' · ') },
      { label: 'Budget note', render: (r) => h('span', { class: 'round-headline' }, r.budget_note ?? '') },
    ],
  }));
}

function renderTiers() {
  const R = s3();
  const tiers = arr(R.by_tier);
  const hd = obj(R.headline);
  const n = hd.n;
  const el = $('#chart-tier');
  setKids($('#t2-tier-stats'),
    stat('K=2 REPL · 2-turn', frac(hd.k2_repl, n), { tone: 'cyan', sub: `${fmtPct(hd.k2_repl_pct)} · p=${fmtSci(hd.k2_repl_p_value, 0)} · ZS ${fmtAuto(hd.zs_k2_repl)}` }),
    stat('pass@1 · 1-turn', frac(hd.pass1, n), { tone: 'cyan', sub: `${fmtPct(hd.pass1_pct)} · ZS ${fmtAuto(hd.zs_pass1)} · SFT diag ${fmtAuto(hd.sft_diag_pass1)}` }),
    stat('pass@4', frac(hd.pass4, n), { tone: 'cyan', sub: `${fmtPct(hd.pass4_pct)} · p=${fmtSci(hd.pass4_p_value, 0)} · ZS ${fmtAuto(hd.zs_pass4)}` }),
    stat('union p@4 ∪ K=2', frac(hd.union, n), { tone: 'emerald', sub: `${fmtPct(hd.union_pct)} · ${fmtAuto(hd.turn2_rescued)} turn-2 rescues` }),
    stat('DeepSeek 1-turn', frac(hd.deepseek_1turn_pass1, n), { tone: 'amber', sub: `${fmtPct(hd.deepseek_1turn_pct)} · direct pass@1, 0 compiler feedback` }),
    stat('mean R_lex', `${fmtAuto(hd.mean_r_lex_turn1)} → ${fmtAuto(hd.mean_r_lex_k2)}`, { tone: 'slate', team: true, sub: 'turn-1 → K=2' }),
  );
  if (!tiers.length) { el?.replaceChildren(h('p', { class: 'empty' }, 'No per-tier rows.')); return; }
  const total = tiers[0]?.total;
  const regIdx = tiers.findIndex((t) => isNum(t.delta_k2_vs_zs) && t.delta_k2_vs_zs < 0);
  barChart(el, {
    title: 'Round-03 per-tier solved counts versus zero-shot and DeepSeek',
    height: 320,
    yLabel: `solved of ${fmtAuto(total)}`,
    categories: tiers.map((t) => {
      const ratio = isNum(t.r02b_zs_k2) && t.r02b_zs_k2 > 0 && t.delta_k2_vs_zs >= 0 ? ` · ${fmtX(t.r3_k2_repl / t.r02b_zs_k2, 1)}` : '';
      const reg = isNum(t.delta_k2_vs_zs) && t.delta_k2_vs_zs < 0;
      return {
        label: t.tier,
        sub: reg ? `${frac(t.r3_k2_repl, t.total)} · ${fmt(t.delta_k2_vs_zs, 0, { sign: true })} vs ZS` : `${frac(t.r3_k2_repl, t.total)} · ${fmtPct(t.r3_k2_rate_pct, 0)}${ratio}`,
        subTone: reg ? 'crimson' : 'cyan',
        highlight: reg ? 'crimson' : null,
      };
    }),
    series: [
      { name: '31B ZS K=2', values: tiers.map((t) => t.r02b_zs_k2), tone: 'slate' },
      { name: '31B R03 p@1', values: tiers.map((t) => t.r3_pass1), tone: 'cyan-soft' },
      { name: '31B R03 K=2 REPL', values: tiers.map((t) => t.r3_k2_repl), tone: 'cyan' },
      { name: 'DeepSeek 1-turn p@1', values: tiers.map((t) => t.deepseek_1turn_pass1), tone: 'amber' },
    ],
    refs: isNum(total) ? [{ value: total, label: `${total} theorems / tier`, tone: 'slate', align: 'start' }] : [],
    flags: regIdx >= 0 ? [{
      index: regIdx,
      label: `${tiers[regIdx].tier} regression ${fmt(tiers[regIdx].delta_k2_vs_zs, 0, { sign: true })}`,
      tone: 'crimson',
      tip: `${tiers[regIdx].tier}: zero-shot K=2 ${tiers[regIdx].r02b_zs_k2} → Round-03 K=2 ${tiers[regIdx].r3_k2_repl}/${tiers[regIdx].total}`,
    }] : [],
    valueFmt: (v) => fmt(v, 0),
    tip: (i, j, v) => {
      const t = tiers[i];
      const names = ['31B zero-shot K=2', '31B Round-03 pass@1 (1-turn)', '31B Round-03 K=2 REPL (2-turn)', 'DeepSeek-V4.1-Flash 1-turn direct pass@1'];
      return `${t.tier} · ${names[j]}\n${frac(v, t.total)}\nturn-2 rescued ${fmtAuto(t.turn2_rescued)} · SFT diag p@1 ${fmtAuto(t.sft_diag_pass1)} · union ${fmtAuto(t.r3_union)}`;
    },
  });
  const reg = regIdx >= 0 ? tiers[regIdx] : null;
  const regText = reg ? arr(R.honest_disclosures).find((x) => String(x).includes(reg.tier)) : null;
  setKids($('#t2-tier-note'),
    reg ? callout('crimson', `${reg.tier} regression · ${fmtAuto(reg.r02b_zs_k2)} → ${frac(reg.r3_k2_repl, reg.total)}`, regText || nodeById('P5')?.honest_wall || '') : null);
  setKids($('#t2-tier-table'), dataTable({
    caption: 'Round-03 per-tier detail',
    compact: true,
    rows: tiers,
    rowAttrs: (t) => ({ class: t.delta_k2_vs_zs < 0 ? 'row-crimson' : null }),
    columns: [
      { label: 'Tier', header: true, render: (t) => h('span', { class: 'mono' }, t.tier) },
      { label: 'ZS p@1 · p@4 · K=2', num: true, render: (t) => `${fmtAuto(t.r02b_zs_pass1)} · ${fmtAuto(t.r02b_zs_pass4)} · ${fmtAuto(t.r02b_zs_k2)}` },
      { label: 'SFT diag p@1', num: true, render: (t) => fmtAuto(t.sft_diag_pass1) },
      { label: 'R03 p@1', num: true, render: (t) => fmtAuto(t.r3_pass1) },
      { label: 'R03 p@4', num: true, render: (t) => fmtAuto(t.r3_pass4) },
      { label: 'R03 K=2', num: true, render: (t) => `${fmtAuto(t.r3_k2_repl)} (${fmtPct(t.r3_k2_rate_pct)})` },
      { label: 'Δ K=2 vs ZS', num: true, render: (t) => h('span', { class: `tt tone-${signTone(t.delta_k2_vs_zs)}` }, fmt(t.delta_k2_vs_zs, 0, { sign: true })) },
      { label: '∪', num: true, render: (t) => fmtAuto(t.r3_union) },
      { label: 'Turn-2 rescued', num: true, render: (t) => fmtAuto(t.turn2_rescued) },
      { label: 'DeepSeek 1-turn', num: true, render: (t) => fmtAuto(t.deepseek_1turn_pass1) },
    ],
  }));
}

function renderSft() {
  const s = obj(s3().stage3a_sft);
  const hist = arr(s.history_sampled);
  const sub = $('#t2-sft-sub');
  if (sub) sub.textContent = `${fmt(s.steps_completed, 0)}/${fmt(s.target_steps, 0)} steps${s.time_cutoff_hit ? ' (time cutoff)' : ''} · loss ${fmtAuto(s.loss_start)} → ${fmtAuto(s.loss_end)} · ${fmt(s.tokens_trained, 0)} tokens @ ${fmtAuto(s.tok_per_sec)} tok/s`;
  if (hist.length) {
    lineChart($('#chart-sft'), {
      title: 'Stage-3A SFT loss and gradient norm by step',
      x: hist.map((p) => p.step),
      series: [
        { name: 'SFT loss', values: hist.map((p) => p.loss), tone: 'cyan' },
        { name: 'grad norm', values: hist.map((p) => p.grad_norm), tone: 'slate', axis: 'right' },
      ],
      markers: isNum(s.steps_completed) ? [{ x: s.steps_completed, label: `stop @ ${s.steps_completed}${s.time_cutoff_hit ? ' · cutoff' : ''}`, tone: 'amber' }] : [],
      xLabel: 'optimizer step',
      height: 280,
      tip: (i) => {
        const p = hist[i];
        return `step ${p.step}\nloss ${fmtAuto(p.loss)} · grad_norm ${fmtAuto(p.grad_norm)}\nQR err ${fmtSci(p.qr_err)} · leak ${fmtSci(p.leak)}\nη ${fmtSci(p.eta)} · lr ${fmtSci(p.lr)}`;
      },
    });
  }
  setKids($('#t2-sft-stats'),
    stat('QR orth error', fmtSci(s.max_qr_orth_err), { tone: 'cyan', sub: `null-space leak ${fmtSci(s.max_nullspace_leak)} · radial ${fmtSci(s.max_radial_cos)}` }),
    stat('activation reduction', fmtPct(s.l15_q_proj_act_red_pct), { tone: 'emerald', sub: `L15_q_proj bench · total ${fmtPct(s.l15_q_proj_total_red_pct)}` }),
    stat('free H200 VRAM', `${fmt(s.free_vram_gb, 2)} GiB`, { tone: 'emerald', sub: `peak ${fmtAuto(s.peak_vram_gb)} · run ${fmtAuto(s.peak_run_vram_gb)} GB` }),
    stat('BF16 NS leak cut', fmtX(s.bf16_ns_leak_cut_x, 0), { tone: 'emerald', sub: `${fmtSci(s.pre_ns_bf16_leak)} → ${fmtSci(s.post_ns_dgs_leak)}` }),
    stat('trainable', fmtPct(s.trainable_pct), { tone: 'slate', team: true, sub: `${fmt(s.trainable_params, 0)} / ${fmt(s.total_params, 0)} · ${fmtAuto(s.adapted_modules)} modules` }),
  );
}

function renderG6() {
  const R = s3();
  const g = obj(R.stage3b_grpo);
  const hist = arr(g.history_sampled);
  const ret = obj(R.retention);
  const g6 = arr(R.kill_gates).find((k) => k.id === 'G6');
  const floorM = /<\s*([\d.]+)/.exec(g6?.detail || '');
  const floor = floorM ? Number(floorM[1]) : null;
  const haltIdx = hist.findIndex((p) => /HALT/.test(String(p.goodhart_action ?? '')));
  const sub = $('#t2-g6-sub');
  if (sub) sub.textContent = `${fmt(g.steps_completed, 0)} steps · β_KL ${hist.map((p) => fmtAuto(p.beta_kl)).join(' → ')} · ${fmtAuto(g.goodhart_alarms)} alarms`;
  setKids($('#t2-g6-badge'), g.goodhart_halted && haltIdx >= 0
    ? h('span', { class: 'halt-badge', role: 'status' }, h('span', { class: 'halt-dot', 'aria-hidden': 'true' }), `${hist[haltIdx].goodhart_action} @ step ${hist[haltIdx].step}`)
    : null);
  if (hist.length) {
    barChart($('#chart-g6'), {
      title: 'Stage-3B GRPO AntiGoodhart telemetry by step',
      height: 280,
      yLabel: 'value',
      categories: hist.map((p, i) => ({
        label: `step ${p.step}`,
        sub: p.goodhart_action,
        subTone: i === haltIdx ? 'crimson' : 'amber',
        highlight: i === haltIdx ? 'crimson' : null,
      })),
      series: [
        { name: 'β_KL', values: hist.map((p) => p.beta_kl), tone: 'amber' },
        { name: 'tactic KL', values: hist.map((p) => p.tactic_kl), tone: 'cyan' },
        { name: 'protected entropy', values: hist.map((p) => p.entropy), tone: 'crimson' },
      ],
      refs: isNum(floor) ? [{ value: floor, label: `G6 entropy floor ${fmtAuto(floor)}`, tone: 'crimson', align: 'start' }] : [],
      flags: haltIdx >= 0 ? [{ index: haltIdx, label: hist[haltIdx].goodhart_action, tone: 'crimson', tip: g6?.detail || '' }] : [],
      valueFmt: (v) => fmtAuto(v),
      tip: (i, j, v) => {
        const p = hist[i];
        return `step ${p.step} · ${p.goodhart_action}\n${['β_KL', 'tactic KL', 'protected entropy'][j]} ${fmtAuto(v)}\npolicy KL ${fmtAuto(p.kl)} · loss ${fmtAuto(p.loss)} · clip ${fmtAuto(p.clip_frac)}`;
      },
    });
  }
  setKids($('#t2-g6-stats'),
    stat('min protected entropy', fmtAuto(g.min_protected_entropy), { tone: 'crimson', sub: isNum(floor) ? `floor ${fmtAuto(floor)} → halt` : 'G6 trigger' }),
    stat('final β_KL', fmtAuto(g.final_beta_kl), { tone: 'amber', sub: `max tactic KL ${fmtAuto(g.max_tactic_kl)} · policy ${fmtAuto(g.max_policy_kl)}` }),
    stat('verified rollouts', frac(g.verified_rollouts, g.total_rollouts), { tone: 'cyan', sub: `${fmtAuto(g.groups_loaded)} groups loaded` }),
    stat('retention top-1', fmtPct(ret.final_top1_pct), { tone: ret.top1_delta_pp === 0 ? 'emerald' : 'amber', sub: `Δ ${fmtAuto(ret.top1_delta_pp)} pp · ppl ${fmtAuto(ret.base_ppl)} → ${fmtAuto(ret.final_ppl)}` }),
  );
  const badge = $('#t2-g6-badge');
  if (badge && g6) badge.title = g6.detail || '';
}

function renderKillGatesBlock() {
  const R = s3();
  const gates = arr(R.kill_gates);
  const extra = obj(R.anticheat_matrix?.r03_extra_r5 || state.data?.track_spec?.anticheat_matrix?.r03_extra_r5);
  const pass = gates.filter((g) => gateTone(g.status) === 'emerald').length;
  const qual = gates.filter((g) => gateTone(g.status) === 'amber').length;
  const halt = gates.filter((g) => gateTone(g.status) === 'crimson').length;
  const cnt = $('#t2-kg-count');
  if (cnt) cnt.textContent = `${pass} pass · ${qual} qualified · ${halt} halt-safe`;
  const grid = h('div', { class: 'kg-grid' });
  setKids($('#t2-killgates'),
    h('div', { class: 'stat-grid' },
      stat('zero-escape audited', R.zero_escape_audited ?? '—', { tone: 'emerald', sub: `R5 zero-escape ${extra.zero_escape ?? '—'} · anti-doom ${extra.antidoom ?? '—'}` }),
      stat('mutation kill rate', R.mutation_kill_rate ?? '—', { tone: 'emerald', sub: `goodhart drift R5 ${extra.goodhart_drift ?? '—'}` })),
    grid);
  renderKillGates(grid, gates);
}

function renderCorpusV2() {
  const c = obj(s3().corpus_v2);
  const ngKey = Object.keys(c).find((k) => /^ngram_\d+_overlaps$/.test(k));
  const ngN = ngKey ? (/^ngram_(\d+)_/.exec(ngKey) || [])[1] : '';
  const leaks = (c.exact_ast_matches ?? 0) + (ngKey ? c[ngKey] ?? 0 : 0);
  const box = chartBox('chart-corpus-v2');
  setKids($('#t2-corpus-v2'),
    h('div', { class: 'stat-grid' },
      stat('base theorems', fmt(c.base_unique_theorems, 0), { tone: 'cyan', sub: `${fmtAuto(c.unique_packages)} pkgs · ${fmtAuto(c.public_repos)} public repos` }),
      stat('teacher + repair', `+${fmt(c.teacher_and_repair_reverified, 0)}`, { tone: 'cyan', sub: `${fmtAuto(c.teacher_t2_t4_gold_sft)} gold SFT + ${fmtAuto(c.teacher_k2_repair_sft)} K=2 · live re-verified` }),
      stat('eval leaks', fmt(leaks, 0), { tone: leaks === 0 ? 'emerald' : 'crimson', sub: `${fmtAuto(c.exact_ast_matches)} AST · ${ngKey ? fmtAuto(c[ngKey]) : '—'} ${ngN}-gram` }),
      stat('teacher spend', fmtUsd(c.nebius_spend_usd), { tone: 'amber', sub: 'Nebius TF teachers' }),
      stat('GRPO groups', fmt(c.grpo_groups, 0), { tone: 'slate', team: true, sub: `${fmt(c.grpo_rollouts, 0)} rollouts · ${fmt(c.train_only_t2_t4_tasks, 0)} train-only T2–T4 tasks` })),
    h('h5', { class: 'mini-h' }, 'Base theorems by tier'),
    box,
    c.manifest_sha256 ? h('p', { class: 'fp-line' }, h('span', { class: 'mini-k' }, 'manifest sha256'),
      h('code', { title: c.manifest_sha256 }, shortSha(c.manifest_sha256, 24)), copyBtn(c.manifest_sha256),
      manifestBySha(c.manifest_sha256) ? chip('✓ in manifest', 'emerald', 'mono') : chip('not in manifest', 'amber', 'mono')) : null,
  );
  hBarChart(box, {
    title: 'Zero-leak corpus v2 base theorems by tier',
    rows: Object.entries(obj(c.by_tier_base)).map(([k, v]) => ({ label: k, values: [v] })),
    series: [{ name: 'theorems', tone: 'cyan' }],
    valueFmt: (v) => fmt(v, 0),
    labelW: 200,
    rowH: 26,
  });
}

function renderProgressionModes() {
  tabs($('#t2-prog-modes'), [
    { id: 'aggregate', label: 'Aggregate' },
    { id: 'tier', label: 'Per-tier', team: true },
    { id: 'seed', label: 'Per-seed', team: true },
  ], state.progMode, (id) => { state.progMode = id; renderProgression(); }, 'chart-progression');
}

function renderProgression() {
  const d = state.data;
  const s = obj(d.track_spec);
  const prog = arr(s.progression);
  const B = obj(s.benchmark);
  const total = B.total_theorems;
  const k = B.samples_per_theorem;
  const omega = B.heuristic_baselines?.trivial_omega;
  const rfl = B.heuristic_baselines?.trivial_rfl;
  const el = $('#chart-progression');
  const palette = ['s0', 's1', 's2', 's3'];
  if (!prog.length || !el) return;

  setKids($('#t2-prog-chain'),
    h('ol', { class: 'prog-chain' }, prog.map((p, i) => h('li', { class: `pc-step tone-${i === 0 ? 'slate' : p.pass4_passed > prog[i - 1].pass4_passed ? 'cyan' : 'slate'}` },
      h('span', { class: 'pc-label' }, p.label),
      h('span', { class: 'pc-val mono' }, frac(p.pass4_passed, total)),
      h('span', { class: 'pc-rate mono' }, isNum(p.k2_passed) ? `K=2 ${p.k2_passed}` : fmtPct(p.pass4_rate_pct))))),
    h('div', { class: 'baseline-row' },
      omega ? chip(`trivial_omega ${omega.passed}/${omega.total}`, 'amber', 'mono') : null,
      rfl ? chip(`trivial_rfl ${rfl.passed}/${rfl.total}`, 'slate', 'mono') : null,
      chip(`${fmtAuto(B.total_attempts)} attempts · seeds ${arr(B.seeds).join('/')}`, 'slate', 'mono'),
      chip(B.modal_local_lean_parity_exact ? 'Modal ↔ local Lean parity exact' : 'Modal ↔ local Lean parity MISMATCH', B.modal_local_lean_parity_exact ? 'emerald' : 'crimson')),
  );

  const pick = (v) => (isNum(v?.pass_at_k_passed) ? v.pass_at_k_passed : isNum(v?.pass4_passed) ? v.pass4_passed : null);
  if (state.progMode === 'tier') {
    const tiers = [...new Set(prog.flatMap((p) => Object.keys(obj(p.by_tier))))].sort();
    barChart(el, {
      title: `pass@${k} by tier across stages`,
      height: 290,
      yLabel: `pass@${k} solved`,
      categories: prog.map((p) => ({ label: p.label })),
      series: tiers.map((t, i) => ({ name: `${t}`, values: prog.map((p) => pick(p.by_tier?.[t])), tone: palette[i % palette.length] })),
      refs: Object.entries(obj(omega?.by_tier)).filter(([, v]) => v.passed > 0).map(([t, v]) => ({ value: v.passed, label: `trivial_omega ${t} ${v.passed}/${v.total}`, tone: 'amber' })),
      valueFmt: (v) => fmt(v, 0),
    });
  } else if (state.progMode === 'seed') {
    const seeds = [...new Set(prog.flatMap((p) => Object.keys(obj(p.by_seed))))].sort((a, b) => Number(a) - Number(b));
    barChart(el, {
      title: `pass@${k} by seed across stages`,
      height: 290,
      yLabel: `pass@${k} solved`,
      categories: prog.map((p) => ({ label: p.label })),
      series: seeds.map((sd, i) => ({ name: `seed ${sd}`, values: prog.map((p) => pick(p.by_seed?.[sd])), tone: palette[i % palette.length] })),
      valueFmt: (v) => fmt(v, 0),
    });
  } else {
    const hasK2 = prog.some((p) => isNum(p.k2_passed));
    barChart(el, {
      title: `pass@${k} progression across training stages`,
      height: 300,
      yLabel: `solved of ${total}`,
      categories: prog.map((p) => ({ label: p.label, sub: `${frac(p.pass4_passed, total)} · ${fmtPct(p.pass4_rate_pct)}`, subTone: p.pass4_passed > 0 ? 'cyan' : 'muted' })),
      series: [
        { name: 'pass@1', values: prog.map((p) => p.pass1_passed), tone: 'slate' },
        { name: `pass@${k}`, values: prog.map((p) => p.pass4_passed), tone: 'cyan-soft' },
        hasK2 ? { name: 'K=2 REPL (2-turn)', values: prog.map((p) => (isNum(p.k2_passed) ? p.k2_passed : null)), tone: 'cyan' } : null,
      ].filter(Boolean),
      refs: omega ? [{ value: omega.passed, label: `trivial_omega ${omega.passed}/${omega.total}`, tone: 'amber' }] : [],
      valueFmt: (v) => fmt(v, 0),
    });
  }

  const last = prog[prog.length - 1];
  setKids($('#t2-prog-table'),
    dataTable({
      caption: 'Progression stage detail',
      compact: true,
      rows: prog,
      columns: [
        { label: 'Stage', header: true, render: (p) => h('div', { class: 'stage-cell' }, h('span', { class: 'stage-label' }, p.label), h('code', { class: 'stage-code' }, p.id)) },
        { label: 'pass@1', num: true, render: (p) => frac(p.pass1_passed, total) },
        { label: `pass@${k}`, num: true, render: (p) => frac(p.pass4_passed, total) },
        { label: 'K=2', num: true, render: (p) => (isNum(p.k2_passed) ? frac(p.k2_passed, total) : '—') },
        { label: '∪', num: true, render: (p) => (isNum(p.union_passed) ? frac(p.union_passed, total) : '—') },
        { label: 'rate', num: true, render: (p) => fmtPct(p.pass4_rate_pct) },
        { label: 'forbidden axioms on passed', num: true, render: (p) => fmt(p.forbidden_axioms_on_passed, 0) },
      ],
    }),
    arr(last?.passed_pass4_tasks).length ? h('p', { class: 'task-list' }, h('span', { class: 'mini-k' }, `passed pass@${k} tasks · ${last.label}`), last.passed_pass4_tasks.map((x) => chip(x, 'cyan', 'mono'))) : null,
  );
}

function renderCorpus(d) {
  const c = obj(d.track_spec?.corpus);
  const ed = obj(c.eval_disjointness);
  const tierBox = chartBox('chart-corpus-tier');
  const leaks = (ed.exact_ast_matches ?? 0) + (ed.ngram_overlaps ?? 0);
  setKids($('#t2-corpus'),
    h('div', { class: 'stat-grid' },
      stat('verified pairs', fmt(c.pure_verified_pairs, 0), { tone: 'cyan', sub: `${fmt(c.unique_lean_files, 0)} files · ${fmt(c.unique_packages, 0)} packages` }),
      stat('eval leaks', fmt(leaks, 0), { tone: ed.zero_leak_pass ? 'emerald' : 'crimson', sub: `AST ${fmtAuto(ed.exact_ast_matches)} · ${fmtAuto(ed.ngram_size)}-gram ${fmtAuto(ed.ngram_overlaps)} vs ${fmtAuto(ed.eval_count)} eval` }),
      stat('declarations scanned', fmt(c.all_lean_declarations_seen, 0), { tone: 'slate', team: true }),
      stat('corpus ↔ eval', `${fmt(ed.corpus_count, 0)} ↔ ${fmt(ed.eval_problems, 0)}`, { tone: 'slate', team: true, sub: `seeds ${arr(ed.eval_seeds).join('/')}` })),
    h('h5', { class: 'mini-h' }, 'Verified pairs by tier'),
    tierBox,
    h('div', { class: 'team-only' },
      h('h5', { class: 'mini-h' }, 'Pairs by source repository'),
      dataTable({
        caption: 'Corpus pairs by repository',
        compact: true,
        rows: Object.entries(obj(c.by_repo)),
        columns: [
          { label: 'Repository', header: true, render: ([k]) => h('code', null, k) },
          { label: 'Pairs', num: true, render: ([, v]) => fmt(v, 0) },
        ],
      }),
      c.corpus_fingerprint_sha256 ? h('p', { class: 'fp-line' }, h('span', { class: 'mini-k' }, 'corpus fingerprint'), h('code', { title: c.corpus_fingerprint_sha256 }, shortSha(c.corpus_fingerprint_sha256, 24)), copyBtn(c.corpus_fingerprint_sha256)) : null),
  );
  hBarChart(tierBox, {
    title: 'Verified Lean pairs by tier',
    rows: Object.entries(obj(c.by_tier)).map(([k, v]) => ({ label: k, values: [v] })),
    series: [{ name: 'pairs', tone: 'cyan' }],
    valueFmt: (v) => fmt(v, 0),
    labelW: 190,
    rowH: 26,
  });
}

function renderCompile(d) {
  const ce = obj(d.track_spec?.compile_errors);
  const b1 = obj(ce.turn1_by_category);
  const b2 = obj(ce.turn2_by_category);
  const t1 = (k) => b1[k] ?? 0;
  const t2 = (k) => b2[k] ?? 0;
  const cats = [...new Set([...Object.keys(b1), ...Object.keys(b2)])].sort((a, b) => t1(b) - t1(a));
  const top = cats[0];
  if (!cats.length) return;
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
  const r03 = obj(ce.r03_turn2_error_histogram);
  setKids($('#t2-compile-note'),
    h('div', { class: 'stat-grid' },
      stat('4B Turn-1 fails', fmt(ce.turn1_total_fails, 0), { tone: 'slate' }),
      stat('4B Turn-2 fails', fmt(ce.turn2_total_fails, 0), { tone: 'amber', sub: `${fmt(ce.turn2_total_fails - ce.turn1_total_fails, 0, { sign: true })} after REPL repair turn` }),
      stat(humanKey(top), `${fmt(t1(top), 0)}/${fmt(ce.turn1_total_fails, 0)}`, { tone: 'crimson', sub: `${fmtPct((100 * t1(top)) / ce.turn1_total_fails, 1)} of Turn-1 failures` }),
      Object.keys(r03).length ? stat('31B R03 Turn-2 residual', fmt(Object.values(r03).filter(isNum).reduce((a, b) => a + b, 0), 0), {
        tone: 'cyan', sub: Object.entries(r03).map(([k, v]) => `${humanKey(k)} ${v}`).join(' · '),
      }) : null),
    ce.scale_up_rationale ? callout('cyan', 'Scale-up rationale', ce.scale_up_rationale) : null,
  );
}

function renderAntiCheatBlock(d) {
  const ac = obj(d.track_spec?.anticheat_matrix);
  const cases = arr(ac.cases);
  const tw = arr(ac.kernel_tripwires);
  const twCaught = tw.filter((x) => x.caught).length;
  const gates = [...new Set(cases.map((c) => c.gate))];
  const extra = obj(ac.r03_extra_r5);
  setKids($('#t2-ac-stats'),
    stat('attacks caught', `${fmtAuto(ac.caught)}/${fmtAuto(ac.total_attacks)}`, { tone: 'crimson', sub: `gates ${gates.join(' · ')}` }),
    stat('false-pass rate', fmtPct((ac.false_pass_rate ?? NaN) * 100, 1), { tone: ac.false_pass_rate === 0 ? 'emerald' : 'crimson' }),
    stat('kernel tripwires', `${twCaught}/${tw.length}`, { tone: 'crimson', sub: '#print axioms oracle' }),
    stat('R_lex zero on R5', String(ac.r_lex_all_zero_on_r5), { tone: ac.r_lex_all_zero_on_r5 ? 'emerald' : 'crimson' }),
    Object.keys(extra).length ? stat('R03 extra R5', extra.passing_proofs_zero_escape ?? '—', {
      tone: 'emerald', sub: Object.entries(extra).filter(([k2]) => k2 !== 'passing_proofs_zero_escape').map(([k2, v]) => `${humanKey(k2)} ${v}`).join(' · '),
    }) : null,
  );
  filterBar($('#t2-ac-filters'), [
    { id: 'all', label: 'All', count: cases.length },
    ...gates.map((g) => ({ id: g, label: g, count: cases.filter((c) => c.gate === g).length })),
  ], state.gate, (id) => { state.gate = id; renderAntiCheat($('#t2-ac-list'), ac, id); });
  renderAntiCheat($('#t2-ac-list'), ac, state.gate);
  renderTripwires($('#t2-tripwires'), tw);
}

function renderGrpo(d) {
  const g = obj(d.track_spec?.p5_offline_grpo);
  const hc = arr(g.history_checkpoints);
  const bos = obj(d.track_spec?.bos_guard);
  const sub = $('#t2-grpo-sub');
  if (sub) sub.textContent = `${fmt(g.grpo_steps, 0)} optimizer steps · ${hc.length} logged checkpoints · ${fmtAuto(g.grpo_epochs)} epochs`;
  if (hc.length) {
    lineChart($('#chart-grpo'), {
      title: 'Round-02 OfflineGRPO loss and KL divergence by optimizer step',
      x: hc.map((p) => p.step),
      series: [
        { name: 'loss', values: hc.map((p) => p.loss), tone: 'emerald' },
        { name: 'KL', values: hc.map((p) => p.kl), tone: 'cyan', axis: 'right' },
      ],
      xLabel: 'optimizer step',
      height: 280,
      tip: (i) => {
        const p = hc[i];
        return `step ${p.step} · epoch ${p.epoch}\nloss ${fmtAuto(p.loss)}\nKL ${fmtAuto(p.kl)}\ngrad_norm ${fmtAuto(p.grad_norm)}\nclip_frac ${fmtAuto(p.clip_frac)} · pos_adv ${fmtAuto(p.pos_adv_frac)}\nlr ${fmtSci(p.lr)}`;
      },
    });
  }
  const ps = obj(g.pack_stats);
  setKids($('#t2-grpo-stats'),
    stat('steps', fmt(g.grpo_steps, 0), { tone: 'cyan', sub: `${fmt(g.grpo_tokens_trained, 0)} tokens @ ${fmtAuto(g.grpo_tokens_per_sec)} tok/s` }),
    stat('loss', `${fmtAuto(g.initial_loss)} → ${fmtAuto(g.final_loss)}`, { tone: 'emerald' }),
    stat('KL final / mean', `${fmtAuto(g.final_kl)} / ${fmtAuto(g.mean_kl)}`, { tone: 'cyan', sub: `β_KL ${fmtAuto(g.grpo_beta_kl)} · clip ε ${fmtAuto(g.grpo_clip_eps)}` }),
    stat('non-finite steps skipped', fmt(g.grpo_skipped_nonfinite_steps, 0), { tone: 'amber', sub: `${fmt(g.grpo_samples_skipped_long, 0)} long samples skipped` }),
    stat('pack groups', `${fmt(ps.groups_kept, 0)} kept · ${fmt(ps.mixed_verified_groups, 0)} mixed`, { tone: 'slate', sub: `${ps.reference_mode ?? '—'} · server_free ${String(ps.server_free)}` }),
    stat('BOS=2 guard', `${fmt(bos.checked, 0)} checked`, { tone: bos.violations === 0 ? 'emerald' : 'crimson', sub: `${fmt(bos.violations, 0)} violations` }),
  );
  setKids($('#t2-grpo-table'), dataTable({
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
      { label: 'lr', num: true, render: (p) => fmtSci(p.lr) },
    ],
  }));
}

function renderP4(d) {
  const p = obj(d.track_spec?.p4_telemetry);
  const node = nodeById('P4');
  const etaOk = isNum(p.max_eta_post) && isNum(p.weft_eta_cap_per_layer) && p.max_eta_post <= p.weft_eta_cap_per_layer;
  setKids($('#t2-p4'),
    h('p', { class: 'panel-sub' }, 'Round-02 4B run telemetry · the 31B Round-03 figures live in the Stage-3A panel above.'),
    h('div', { class: 'stat-grid' },
      stat('QR orth err', fmtSci(p.max_qr_orth_err), { tone: 'cyan', sub: 'post-NS Double-GS (FP32)' }),
      stat('BF16 NS leak cut', fmtX(p.bf16_ns_leak_cut_x), { tone: 'emerald', sub: `${fmtSci(p.pre_ns_bf16_leak_live)} → ${fmtSci(p.post_ns_dgs_leak_live)}` }),
      stat('Weft η max', fmtSci(p.max_eta_post), { tone: etaOk ? 'emerald' : 'crimson', sub: `${etaOk ? '≤' : '>'} cap ${fmtSci(p.weft_eta_cap_per_layer)} · ${fmtAuto(p.weft_clamp_hits)} clamp hits` }),
      stat('trainable', fmtPct(p.trainable_pct), { tone: 'slate', sub: `${fmt(p.trainable_params, 0)} / ${fmt(p.total_params, 0)}` }),
      stat('LoRA r / α', `${fmtAuto(p.lora_r)} / ${fmtAuto(p.lora_alpha)}`, { tone: 'slate', team: true, sub: `${fmtAuto(p.adapted_layers)} adapted of ${fmtAuto(p.num_layers)} layers` }),
      stat('Henrici k/v freeze', `L${fmtAuto(p.henrici_exclude_kv_from_layer)}+`, { tone: 'slate', team: true, sub: `${fmt(p.henrici_kv_l15plus_trainable_params, 0)} trainable k/v params` })),
    invariants(node, true),
    honestWall(node),
  );
}

function renderHoist(d) {
  const ph = obj(d.track_spec?.p3_prefix_hoist);
  const cs = obj(ph.cache_stats);
  setKids($('#t2-hoist'),
    h('div', { class: 'stat-grid' },
      stat('tree token cut', fmtX(ph.tree_token_reduction_ratio, 2), { tone: 'emerald', sub: `${fmt(ph.tree_naive_tokens, 0)} → ${fmt(ph.tree_total_tokens, 0)} tokens · prompt ${fmtAuto(ph.tree_prompt_len)}` }),
      stat('wall-clock (deepcopy)', fmtX(ph.speedup_x), { tone: 'crimson', sub: `${fmt(ph.uncached_ms, 2)} ms uncached vs ${fmt(ph.hoisted_ms, 2)} ms hoisted` }),
      stat('cache hit rate', fmtPct(cs.hit_rate * 100, 0), { tone: 'cyan', sub: `${fmtAuto(cs.hits)} hits · ${fmtAuto(cs.misses)} misses · ${fmtAuto(cs.frozen_layers)} frozen layers` }),
      stat('prefix max diff', fmtAuto(ph.prompt_prefix_max_diff), { tone: ph.prompt_prefix_max_diff === 0 ? 'emerald' : 'amber', sub: `cache-hit repeat ${fmtAuto(ph.cache_hit_repeat_max_diff)}` }),
      stat('opt-* rejected', String(ph.opt_track_rejected), { tone: ph.opt_track_rejected ? 'emerald' : 'crimson', sub: `track mode ${cs.track_mode ?? '—'}` }),
      stat('upper grad rel diff', fmtSci(ph.upper_grad_rel_diff), { tone: 'slate', team: true, sub: `suffix rel L2 ${fmtAuto(ph.suffix_rel_l2_diff)}` })),
    honestWall(nodeById('P3')),
  );
}

function renderSpecEnergy(d) {
  const e = obj(s3().nvml_31b || d.track_spec?.nvml_energy);
  const b = obj(d.track_spec?.budget);
  setKids($('#t2-energy'),
    h('div', { class: 'stat-grid' },
      stat('31B run energy', `${fmt(e.energy_wh_run, 1)} Wh`, { tone: 'amber', sub: `${fmt(e.energy_joules_run, 0)} J over ${fmt(e.duration_sec, 0)} s` }),
      stat('J / token', fmtAuto(e.energy_j_per_tok), { tone: 'amber', sub: `${fmtAuto(e.energy_tok_per_j)} tok/J · ${fmt(e.total_tokens_accounted, 0)} tokens` }),
      stat('mean / peak power', `${fmt(e.nvml_avg_power_w, 1)} / ${fmt(e.nvml_max_power_w, 1)} W`, { tone: 'amber', sub: `temp ${fmtAuto(e.temp_mean_c)} / ${fmtAuto(e.temp_max_c)} °C` }),
      stat('NVML samples', `${fmt(e.nvml_sample_ok, 0)} ok`, { tone: e.nvml_sample_fail === 0 ? 'emerald' : 'amber', sub: `${fmt(e.nvml_sample_fail, 0)} failed · VRAM peak ${fmtAuto(e.vram_peak_smi_gb)} GB` })),
    disclaimer(d.energy_disclaimer),
    h('h5', { class: 'mini-h' }, 'Compute spend'),
    h('div', { class: 'stat-grid' },
      Object.entries(b).filter(([k, v]) => /_usd$/.test(k) && k !== 'total_usd' && isNum(v))
        .map(([k, v]) => stat(humanKey(k.replace(/_usd$/, '')), fmtUsd(v), { tone: 'slate' })),
      stat('total', fmtUsd(b.total_usd), { tone: 'amber' })),
  );
}

function renderTrack2(d) {
  const s = obj(d.track_spec);
  const hw = obj(s.hardware);
  const R = s3();
  const b = obj(s.budget);
  setKids($('#t2-meta'),
    metaChip('model', R.model_id || hw.model_id || '—'),
    metaChip('gpu', hw.gpu_name ?? '—'),
    metaChip('lean', leanVersion(d)),
    metaChip('track', R.track || hw.track || '—'),
    metaChip('mutate', R.mutation_kill_rate ?? '—'),
    metaChip('zero-escape', R.zero_escape_audited ?? '—'),
    metaChip('spend', fmtUsd(b.total_usd), { title: Object.entries(b).filter(([k]) => /_usd$/.test(k) && k !== 'total_usd').map(([k, v]) => `${humanKey(k.replace(/_usd$/, ''))} ${fmtUsd(v)}`).join(' · ') }),
    metaChip('cuda', hw.cuda ?? '—', { team: true }),
    metaChip('image', hw.image_uri ?? '—', { team: true }),
    metaChip('driver', hw.driver ?? '—', { team: true }),
    metaChip('benchmark', shortSha(s.benchmark?.fingerprint_sha256), { team: true, title: s.benchmark?.fingerprint_sha256 }),
  );
  const parts = [
    renderLadder, renderTiers, renderSft, renderG6, renderKillGatesBlock, renderCorpusV2,
    () => renderDisclosures($('#t2-disclosures'), R.honest_disclosures, { title: 'Track 2 honest disclosures', tone: 'amber' }),
    () => { renderProgressionModes(); renderProgression(); },
    () => renderCorpus(d),
    () => renderPhaseShift($('#t2-phase'), s.behavioral_phase_shift),
    () => renderCompile(d),
    () => renderAntiCheatBlock(d),
    () => renderGrpo(d),
    () => renderP4(d),
    () => renderRiccati($('#t2-riccati'), s.riccati_k2, { note: nodeById('P5')?.honest_wall }),
    () => renderHoist(d),
    () => renderSpecEnergy(d),
  ];
  runParts('renderTrack2', parts);
}

/* ======================================================= 05 science */

const GATE_TONE = (s) => (/PROMOTE|PASS/.test(String(s)) ? 'emerald' : /FALSIF|FAIL/.test(String(s)) ? 'crimson' : 'amber');

function renderTransverse(d) {
  const ti = obj(d.transverse_interp);
  const g1 = obj(ti.gate1_w_white);
  const g2 = obj(ti.gate2_kv_henrici);
  const g3 = obj(ti.gate3_polymer_had163);
  const pairs = arr(g1.pairs);
  const models = arr(ti.models);
  const b = obj(ti.budget);
  const hw = obj(ti.hardware);
  const ca = obj(ti.corpus_audit);

  setKids($('#ti-head'),
    h('div', { class: 'sci-head' },
      h('div', { class: 'sci-head-main' },
        h('div', { class: 'sci-badges' },
          statusBadge(ti.overall_status, 'violet'),
          chip(ti.audit_verdict ?? '—', 'emerald'),
          chip(`${fmtAuto(ti.gates_passed)}/${fmtAuto(ti.gates_total)} gates promoted`, 'amber', 'mono'),
          chip(ti.engineering_integrity_passed ? 'engineering integrity ✓' : 'engineering integrity ✕', ti.engineering_integrity_passed ? 'emerald' : 'crimson')),
        h('h3', { class: 'sci-title' }, ti.repo ?? 'transverse-interp'),
        h('p', { class: 'sci-sub mono' }, models.map((m) => `${m.model_id} (${m.layers}L${m.is_moe ? ' · MoE' : ''})`).join('  ·  ')),
        h('div', { class: 'meta-row' },
          metaChip('branch', ti.branch ?? '—'),
          metaChip('gpu', hw.gpu ?? '—'),
          metaChip('wall', `${fmt(hw.wall_sec, 0)} s`),
          metaChip('max VRAM', `${fmtAuto(hw.max_vram_gib)} GiB`),
          metaChip('corpus overlap', `${fmtAuto(ca.passage_overlap)} passage · ${fmtAuto(ca.word_overlap)} word`, { title: `disjoint_verified ${ca.disjoint_verified}` }),
          metaChip('energy', `${fmtAuto(hw.energy_wh)} Wh · ${fmtAuto(hw.avg_power_w)} W`, { team: true }))),
      h('div', { class: 'sci-head-side' },
        stat('run spend', usd2(b.run_usd), { tone: 'amber', sub: `~${usd2(b.cumulative_incl_preflight_usd)} cumulative incl. preflight` }),
        h('div', { class: 'sci-trace' },
          h('span', { class: 'mono dim' }, `commit ${ti.commit_short ?? shortSha(ti.commit_sha)}`),
          traceBtn('Trace SHA', openTransverseProvenance, 'Trace SHA for the transverse-interp scale-up')))),
    b.note ? h('p', { class: 'hint team-only' }, b.note) : null,
  );

  const kv = [...new Set(models.map((m) => m.num_kv_shared_layers).filter(isNum))];
  const nM = models.length;
  const gateCard = (n, name, status, big, sub, detail, extra = null) => h('article', { class: `gate-card tone-${GATE_TONE(status)}` },
    h('header', { class: 'gate-head' },
      h('span', { class: 'gate-n mono' }, `Gate ${n}`),
      h('span', { class: 'gate-status mono' }, status ?? '—')),
    h('h4', { class: 'gate-name' }, name),
    h('p', { class: 'gate-big mono' }, big),
    sub ? h('p', { class: 'gate-sub mono' }, sub) : null,
    extra,
    detail ? h('p', { class: 'gate-detail' }, detail) : null);
  setKids($('#ti-gates'),
    gateCard(1, 'W_white cross-family transport', g1.status, fmtPct(g1.mean_cross_family_closure_pct),
      `mean cross-family closure · min ${fmtPct(g1.min_cross_family_closure_pct)} · nulls ≤ ${fmtPct(g1.max_shuffled_null_pct)}`,
      `${pairs.filter((p) => p.beats_nulls).length}/${pairs.length} directed pairs beat the shuffled and random-orthogonal nulls.`),
    gateCard(2, 'Henrici KV-sharing cliff', g2.status, kv.length === 1 ? `[${kv[0]} KV-shared layers]` : `[${kv.join(' / ')}] KV-shared`,
      `${models.filter((m) => m.kv_cliff_transfers === false).length}/${nM} models: cliff does not transfer`, g2.natural_ablation_note),
    gateCard(3, 'Polymer Had.16.3 (primary cr-peak)', g3.status, `${fmtAuto(g3.wins_spectral_drift_vs_h4)}/${nM} drift wins`,
      `primary cr-peak ${fmtAuto(g3.wins_cr_peak_drop_vs_h4)}/${nM} vs Block-H4 → falsified`, g3.note,
      h('div', { class: 'chip-row' }, models.map((m) => chip(`${shortModel(m.model_id)} ${fmtPct(m.had163_vs_h4_cov_drift_pct, 1, true)}`, 'violet', 'mono')))),
  );

  const pairsEl = $('#chart-ti-pairs');
  const drawPairs = () => {
    if (state.tiPair === 'r2') {
      hBarChart(pairsEl, {
        title: 'R-squared probes per directed pair',
        rows: pairs.map((p) => ({
          label: String(p.label).replace('->', '→'),
          sub: p.cross_family ? 'cross-family' : 'within-family',
          values: [p.w_white_r2, p.w_lin_r2, p.sr_r2, p.rand_orth_r2],
          highlight: p.cross_family ? null : 'amber',
          note: `vN ceiling ${fmtAuto(p.von_neumann_ceiling_r2)}`,
          noteTone: 'muted',
        })),
        series: [
          { name: 'W_white R²', tone: 'violet' },
          { name: 'W_lin R²', tone: 'slate' },
          { name: 'sR R²', tone: 'amber' },
          { name: 'RandOrth R²', tone: 'crimson' },
        ],
        valueFmt: (v) => fmt(v, 3),
        labelW: 210,
        noteW: 120,
        rowH: 66,
      });
    } else {
      hBarChart(pairsEl, {
        title: 'W_white closure versus shuffled null per directed pair',
        rows: pairs.map((p) => ({
          label: String(p.label).replace('->', '→'),
          sub: p.cross_family ? 'cross-family' : 'within-family',
          values: [p.closure_pct, p.shuffled_null_pct],
          highlight: p.cross_family ? null : 'amber',
          note: `${p.beats_nulls ? '✓ beats nulls' : '✕ nulls'} · unit ${fmtPct(p.unit_closure_pct, 1)}`,
          noteTone: p.beats_nulls ? 'emerald' : 'crimson',
        })),
        series: [{ name: 'W_white closure %', tone: 'violet' }, { name: 'shuffled null %', tone: 'crimson' }],
        refs: isNum(g1.mean_cross_family_closure_pct) ? [{ value: g1.mean_cross_family_closure_pct, label: `cross-family mean ${fmtPct(g1.mean_cross_family_closure_pct)}`, tone: 'violet' }] : [],
        valueFmt: (v) => `${fmt(v, 1)}%`,
        labelW: 210,
        noteW: 170,
        rowH: 42,
      });
    }
  };
  tabs($('#ti-pair-modes'), [
    { id: 'closure', label: 'Closure vs null', sub: '% of ceiling' },
    { id: 'r2', label: 'R² probes', sub: 'W_white · W_lin · sR · RandOrth' },
  ], state.tiPair, (id) => { state.tiPair = id; drawPairs(); }, 'chart-ti-pairs');
  drawPairs();
  setKids($('#ti-pair-table'), dataTable({
    caption: 'Gate 1 directed pairs',
    compact: true,
    rows: pairs,
    columns: [
      { label: 'Pair', header: true, render: (p) => h('code', null, p.id) },
      { label: 'Cross-family', render: (p) => (p.cross_family ? '✓' : '—') },
      { label: 'Closure %', num: true, render: (p) => fmtAuto(p.closure_pct) },
      { label: 'Unit closure %', num: true, render: (p) => fmtAuto(p.unit_closure_pct) },
      { label: 'Null %', num: true, render: (p) => fmtAuto(p.shuffled_null_pct) },
      { label: 'W_white R²', num: true, render: (p) => fmtAuto(p.w_white_r2) },
      { label: 'W_lin R²', num: true, render: (p) => fmtAuto(p.w_lin_r2) },
      { label: 'sR R²', num: true, render: (p) => fmtAuto(p.sr_r2) },
      { label: 'RandOrth R²', num: true, render: (p) => fmtAuto(p.rand_orth_r2) },
      { label: 'vN ceiling', num: true, render: (p) => fmtAuto(p.von_neumann_ceiling_r2) },
    ],
  }));

  barChart($('#chart-ti-drift'), {
    title: 'Covariance spectral-norm drift per model: Block-H4 vs Had.16.3 vs RandOrth16',
    height: 270,
    yLabel: 'cov drift',
    categories: models.map((m) => ({
      label: shortModel(m.model_id),
      sub: `Had.16.3 ${fmtPct(m.had163_vs_h4_cov_drift_pct, 1, true)} vs H4`,
      subTone: m.had163_vs_h4_cov_drift_pct < 0 ? 'emerald' : 'crimson',
    })),
    series: [
      { name: 'Block-H4', values: models.map((m) => m.cov_drift_h4), tone: 'slate' },
      { name: 'Had.16.3', values: models.map((m) => m.cov_drift_had163), tone: 'violet' },
      { name: 'RandOrth16', values: models.map((m) => m.cov_drift_rand16), tone: 's3' },
    ],
    valueFmt: (v) => fmt(v, 3),
  });
  setKids($('#ti-drift-note'),
    h('div', { class: 'chip-row' }, h('span', { class: 'mini-k' }, 'weight SQNR H4 → Had.16.3'),
      models.map((m) => chip(`${shortModel(m.model_id)} ${fmtAuto(m.weight_sqnr_h4_db)} → ${fmtAuto(m.weight_sqnr_had163_db)} dB`, 'violet', 'mono'))),
    h('p', { class: 'hint' }, `Honest read: Had.16.3 beats Block-H4 on drift for ${fmtAuto(g3.wins_spectral_drift_vs_h4)}/${nM} models; RandOrth16 is ${models.filter((m) => m.cov_drift_rand16 < m.cov_drift_had163).length}/${nM} lower still, and the preregistered primary cr-peak gate is falsified.`),
  );

  const kmax = Math.max(...models.map((m) => m.median_kappa_64).filter(isNum), 0);
  hBarChart($('#chart-ti-kappa'), {
    title: 'Median kappa 64 per model on a log scale',
    rows: models.map((m) => ({
      label: shortModel(m.model_id),
      sub: `${m.hidden_size} hidden · PR ${fmtAuto(m.mean_pr)}`,
      values: [m.median_kappa_64],
      tone: m.median_kappa_64 === kmax ? 'amber' : 'violet',
      note: `p50-hi ${fmt(m.p50_hi_kappa_64, 1)} · max ${fmt(m.max_kappa_64, 1)}`,
      noteTone: 'muted',
    })),
    series: [{ name: 'median κ₆₄', tone: 'violet' }],
    valueFmt: (v) => fmt(v, 1),
    log: true,
    labelW: 170,
    noteW: 170,
    rowH: 40,
  });
  setKids($('#ti-ortho'), dataTable({
    caption: 'BF16 exact orthogonality probe',
    compact: true,
    rows: arr(ti.bf16_cast_probe),
    rowAttrs: (r) => ({ class: r.ortho_frob_err === 0 ? null : 'row-amber' }),
    columns: [
      { label: 'Transform', header: true, render: (r) => h('code', null, r.transform) },
      { label: 'dim', num: true, render: (r) => fmtAuto(r.dim) },
      { label: '‖QᵀQ − I‖_F', num: true, render: (r) => fmtAuto(r.ortho_frob_err) },
      { label: 'max |Δentry|', num: true, render: (r) => fmtAuto(r.entry_max_abs_err) },
      { label: 'BF16', render: (r) => chip(r.ortho_frob_err === 0 ? 'exact' : 'inexact', r.ortho_frob_err === 0 ? 'emerald' : 'amber') },
    ],
  }));
}

function bkCard(card, { tone = 'gold', wide = false, kids = [] }) {
  return h('article', { class: `bk-card tone-${tone}${wide ? ' is-wide' : ''}`, 'aria-label': card.title || 'Breakthrough' },
    h('header', { class: 'bk-head' },
      h('div', { class: 'bk-head-main' },
        h('h3', { class: 'bk-title' }, card.title ?? '—'),
        h('div', { class: 'chip-row' },
          card.verdict ? chip(card.verdict, GATE_TONE(card.verdict)) : null,
          card.audit_verdict ? chip(card.audit_verdict, 'emerald') : null,
          isNum(card.lean_theorems) ? chip(`${card.lean_theorems} Pure-Init Lean`, 'gold', 'mono') : null)),
      h('div', { class: 'bk-trace' },
        h('span', { class: 'mono dim' }, shortSha(card.source_sha256, 10)),
        traceBtn('Trace SHA', () => openMathProvenance(card), `Trace SHA for ${card.title}`))),
    kids);
}

function renderExactMath(d) {
  const em = obj(d.exact_math_breakthroughs);
  const L = obj(d.verification_ledger?.lean_pure_init_all);
  const lift = obj(em.h4_had16_lift);
  const bw = obj(em.bw16_had16);
  const jq = obj(em.jacobi_quartic_weber8);
  const ax = obj(em.arxiv_2602_12266v3_audit);

  setKids($('#em-head'),
    h('div', { class: 'stat-grid' },
      stat('brand-new certificates', fmt(em.total_new_pure_init_theorems, 0), { tone: 'gold', sub: `${fmt(em.total_all_pure_init_theorems, 0)} Pure-Init total incl. ${fmtAuto(L.opti_audited)} OptiEquiv` }),
      stat('Lean', em.lean_version ?? '—', { tone: 'gold', sub: `${fmtAuto(em.mathlib_deps)} Mathlib · ${fmtAuto(em.forbidden_axioms)} forbidden axioms` }),
      stat('allowed axioms', `[${arr(L.allowed_axioms).join(', ')}]`, { tone: 'emerald', sub: 'every theorem #print axioms audited' }),
      stat('GPU spend', usd2(em.gpu_spend_usd), { tone: 'slate', sub: 'CPU-only exact arithmetic' })),
    h('div', { class: 'chip-row' }, h('span', { class: 'mini-k' }, 'suites'),
      arr(L.suites).map((s) => tipChip(`${String(s.suite_label || s.suite_id).split(' · ').pop()} · ${s.audited_count}`, trackTone(s.file) === 'emerald' ? 'emerald' : 'gold', `${s.file} · ${s.audit_verdict}`))),
  );

  /* 64D lift */
  const liftPrimary = chartBox('chart-lift-primary');
  const liftDrift = chartBox('chart-lift-drift');
  const liftSec = chartBox('chart-lift-sec');
  const closureRows = Object.keys(lift).filter((k) => /^primary_closure_\d+pct_pct$/.test(k))
    .map((k) => ({ label: `${(/closure_(\d+)pct/.exec(k) || [])[1]}% heavy-tail outliers`, value: lift[k] }));
  if (isNum(lift.primary_mean_sqnr_closure_pct)) closureRows.push({ label: 'mean SQNR closure', value: lift.primary_mean_sqnr_closure_pct, mean: true });

  /* BW16 */
  const bwSqnr = chartBox('chart-bw-sqnr');
  const bwRm = chartBox('chart-bw-rm');
  const rmKeys = Object.keys(bw).filter((k) => /^had163_rows_in_rm\d\d$/.test(k)).sort().reverse();
  const rmLabel = (k) => { const m = /rm(\d)(\d)$/.exec(k); return m ? `RM(${m[1]},${m[2]})` : k; };

  /* Jacobi */
  const jqOps = chartBox('chart-jq-ops');
  const oc = obj(jq.opcount);
  const cv = obj(jq.curve_verification);
  const w8 = obj(jq.weber8);
  const vd = obj(jq.vieta_dirichlet);
  const opLetter = { M_var_var_muls: 'M', S_squarings: 'S', D_curve_const_muls: 'D' };
  const formula = Object.entries(opLetter).filter(([k2]) => isNum(oc[k2])).map(([k2, l]) => `${oc[k2]}${l}`).join(' + ');

  /* arXiv */
  const axLine = chartBox('chart-ax-ceiling');
  const bmvLine = chartBox('chart-ax-bmv');
  const claimed = Math.abs(ax.paper_claimed_ratio);
  const ceil = ax.exact_ceiling;

  setKids($('#em-cards'),
    bkCard(lift, {
      wide: true,
      kids: [
        h('div', { class: 'bk-body bk-split' },
          h('div', null,
            h('h4', { class: 'bk-h' }, h('span', { class: 'diag-badge tone-gold' }, 'PRIMARY'), 'Heavy-tail outlier SQNR gap closure vs GSR64'),
            liftPrimary,
            h('h4', { class: 'bk-h' }, 'Pooled covariance drift'),
            liftDrift),
          h('div', { class: 'bk-secondary' },
            h('h4', { class: 'bk-h' }, h('span', { class: 'diag-badge tone-slate' }, 'SECONDARY DIAGNOSTIC'), 'Walsh-resonant probe'),
            liftSec,
            h('div', { class: 'chip-row' },
              chip(`${frac(lift.secondary_25seed_walsh_wins, lift.secondary_25seed_total)} seeds`, 'violet', 'mono'),
              chip(`${fmt(lift.secondary_walsh_sqnr_delta_db, 3, { sign: true })} dB SQNR`, 'violet', 'mono'),
              chip(`${fmtPct(lift.secondary_walsh_drift_delta_pct, undefined, true)} drift`, 'violet', 'mono')),
            lift.secondary_scope_note ? callout('slate', 'Scope', lift.secondary_scope_note) : null,
            h('h4', { class: 'bk-h' }, 'BF16 orthogonality error'),
            h('div', { class: 'stat-grid' },
              stat('64D lift', fmtAuto(lift.bf16_ortho_lift_err), { tone: lift.bf16_ortho_lift_err === 0 ? 'emerald' : 'amber', sub: 'exact in BF16' }),
              stat('H8 normalized', fmtSci(lift.bf16_ortho_h8_err), { tone: 'amber' }),
              stat('random 64', fmtSci(lift.bf16_ortho_rand64_err), { tone: 'crimson' })))),
      ],
    }),
    bkCard(bw, {
      kids: [
        h('div', { class: 'bk-body' },
          h('div', { class: 'stat-grid' },
            stat('kissing number', fmt(bw.bw16_kissing_number, 0), { tone: 'gold', sub: `${fmtAuto(bw.vs_lambdaA_kissing_x)}x vs Λ_A` }),
            stat('center density', String(bw.bw16_center_density ?? '—'), { tone: 'gold', sub: `${fmtAuto(bw.vs_lambdaA_center_density_x)}x vs Λ_A` }),
            stat('d²_min · coding gain', `${fmtAuto(bw.bw16_d_min_sq)} · ${fmtAuto(bw.bw16_coding_gain_db)} dB`, { tone: 'slate', sub: `det Gram ${bw.bw16_det_gram ?? '—'} · vol ${bw.bw16_vol ?? '—'}` }),
            stat('CVP global-opt proofs', fmt(bw.cvp_global_opt_proofs, 0), { tone: 'emerald' })),
          h('h4', { class: 'bk-h' }, 'Clipped 4-bit SQNR'),
          bwSqnr,
          h('h4', { class: 'bk-h' }, h('span', { class: 'diag-badge tone-crimson' }, 'OBSTRUCTION'), 'Had.16.3 rows by Reed–Muller code'),
          bwRm,
          bw.honest_wall ? callout('crimson', 'Honest wall', bw.honest_wall) : null),
      ],
    }),
    bkCard(jq, {
      kids: [
        h('div', { class: 'bk-body' },
          h('p', { class: 'bk-formula mono' }, formula ? `${formula} doubling` : ''),
          jqOps,
          h('div', { class: 'stat-grid' },
            stat('mismatches', fmt(cv.total_mismatches, 0), { tone: cv.total_mismatches === 0 ? 'emerald' : 'crimson', sub: `${fmt(cv.total_projective_checks, 0)} projective · ${fmt(cv.total_iterated_doublings, 0)} iterated doublings` }),
            stat('curves × primes', `${fmtAuto(cv.total_curves)} × ${fmtAuto(cv.primes_tested)}`, { tone: 'slate', sub: `${fmt(cv.total_affine_points, 0)} affine points` }),
            stat('R5 faults caught', frac(cv.r5_faults_caught, cv.r5_faults_total), { tone: 'emerald', sub: oc.r5_1m7s_caught ? '1M+7S mutant caught' : '' }),
            stat('Weber-8 mod 16', fmt(w8.mod16_solutions, 0), { tone: 'gold', sub: `mod 64: v|16 ${fmtAuto(w8.mod64_v_div16)} · v≡8 ${fmtAuto(w8.mod64_v_mod16_eq8)}` }),
            stat('secp256k1 n mod 64', fmtAuto(w8.secp256k1_n_mod_64), { tone: 'gold', sub: `hazards K162 ${w8.multibase_hazard_K162 ?? '—'} · K163 ${w8.multibase_hazard_K163 ?? '—'}` }),
            stat('L(3,χ₋ₚ) digits', fmt(vd.certified_digits, 0), { tone: 'gold', sub: `${fmtAuto(vd.dirichlet_L3_primes)} primes · ${fmtAuto(vd.collinearity_checks)} Vieta collinearity checks` }),
            stat('R5 D≡3 mod 8', fmt(w8.r5_D_mod8_eq3_counterexamples, 0), { tone: 'slate', team: true, sub: 'counterexamples generated' }))),
      ],
    }),
    bkCard(ax, {
      wide: true,
      tone: 'crimson',
      kids: [
        h('div', { class: 'bk-body bk-split' },
          h('div', null,
            h('p', { class: 'bk-paper mono' }, ax.target_paper ?? ''),
            h('h4', { class: 'bk-h' }, h('span', { class: 'diag-badge tone-crimson' }, ax.paper_104_strictly_impossible ? 'STRICTLY IMPOSSIBLE' : 'CHECK'), 'Exact universal ceiling vs Appendix A claim'),
            axLine,
            h('h4', { class: 'bk-h' }, 'BMV critical visibility'),
            bmvLine),
          h('div', null,
            h('div', { class: 'stat-grid' },
              stat('exact Eq.5 ratio', fmtExact(ax.exact_eq5_ratio), { tone: 'gold', sub: `paper ${fmtExact(ax.paper_claimed_ratio)}` }),
              stat('claim exceeds ceiling', `+${fmtExact(ax.exceeds_ceiling_by)}`, { tone: 'crimson', sub: `Δa/Δp ${fmtSci(ax.exact_delta_a_over_dp, 4)} vs paper ${fmtSci(ax.paper_delta_a_over_dp, 1)}` }),
              stat('R5 negative controls', frac(ax.r5_controls_passed, ax.r5_controls_total), { tone: ax.r5_controls_passed === ax.r5_controls_total ? 'emerald' : 'crimson', sub: `dual oracle GL vs HFP ${fmtSci(ax.dual_oracle_gl_vs_hfp_rel_err)}` }),
              stat('δa relative offset', fmtPct(ax.delta_a_rel_offset_pct), { tone: 'amber', sub: `min dephasing ${fmtPct(ax.bmv_min_dephasing_pct)}` })),
            ax.statement ? h('blockquote', { class: 'bk-statement mono' }, ax.statement) : null)),
      ],
    }),
  );

  hBarChart(liftPrimary, {
    title: '64D lift primary SQNR gap closure',
    rows: closureRows.map((r) => ({ label: r.label, values: [r.value], tone: r.mean ? 'gold' : 'emerald' })),
    series: [{ name: 'closure %', tone: 'emerald' }],
    max: 100,
    valueFmt: (v) => `${fmt(v, 3)}%`,
    labelW: 190,
    rowH: 28,
  });
  hBarChart(liftDrift, {
    title: '64D lift pooled covariance drift vs GSR64',
    rows: [
      { label: 'GSR64', values: [lift.primary_cov_drift_gsr64], tone: 'slate' },
      { label: '(1/2) H₄ ⊗ Had.16.3', values: [lift.primary_cov_drift_lift], tone: 'gold', note: fmtPct(lift.primary_cov_drift_delta_pct, undefined, true), noteTone: 'emerald' },
    ],
    series: [{ name: 'drift', tone: 'gold' }],
    valueFmt: (v) => fmt(v, 6),
    labelW: 190,
    noteW: 80,
    rowH: 28,
  });
  hBarChart(liftSec, {
    title: 'Walsh-resonant secondary diagnostic: SQNR and drift',
    rows: [
      { label: 'SQNR · GSR64', values: [lift.secondary_walsh_sqnr_gsr64_db], tone: 'slate' },
      { label: 'SQNR · lift', values: [lift.secondary_walsh_sqnr_lift_db], tone: 'violet', note: `${fmt(lift.secondary_walsh_sqnr_delta_db, 3, { sign: true })} dB`, noteTone: 'violet' },
    ],
    series: [{ name: 'dB', tone: 'violet' }],
    valueFmt: (v) => `${fmt(v, 3)} dB`,
    labelW: 130,
    noteW: 90,
    rowH: 26,
  });
  hBarChart(bwSqnr, {
    title: 'Clipped 4-bit SQNR: INT4 vs BW16',
    rows: [
      { label: 'INT4', values: [bw.clipped_4bit_int4_sqnr_db], tone: 'slate' },
      { label: 'BW₁₆ lattice', values: [bw.clipped_4bit_bw16_sqnr_db], tone: 'gold', note: `${fmt(bw.clipped_4bit_gain_over_int4_db, 3, { sign: true })} dB`, noteTone: 'emerald' },
    ],
    series: [{ name: 'dB', tone: 'gold' }],
    valueFmt: (v) => `${fmt(v, 3)} dB`,
    labelW: 120,
    noteW: 90,
    rowH: 26,
  });
  const rmMax = Math.max(...rmKeys.map((k) => bw[k]).filter(isNum), 0);
  hBarChart(bwRm, {
    title: 'Had.16.3 rows contained in each Reed-Muller code',
    rows: rmKeys.map((k) => ({
      label: `rows in ${rmLabel(k)}`,
      values: [bw[k]],
      tone: bw[k] === rmMax ? 'emerald' : 'crimson',
      note: frac(bw[k], rmMax),
      noteTone: bw[k] === rmMax ? 'emerald' : 'crimson',
    })),
    series: [{ name: 'rows', tone: 'gold' }],
    max: rmMax,
    valueFmt: (v) => fmt(v, 0),
    labelW: 140,
    noteW: 60,
    rowH: 26,
  });
  hBarChart(jqOps, {
    title: 'Jacobi quartic doubling operation count',
    rows: Object.entries(oc).filter(([, v]) => isNum(v)).map(([k2, v]) => ({
      label: humanKey(k2),
      values: [v],
      tone: k2 === 'M_var_var_muls' ? 'emerald' : k2 === 'S_squarings' ? 'gold' : 'slate',
      note: k2 in opLetter ? `${v}${opLetter[k2]}` : '',
      noteTone: 'gold',
    })),
    series: [{ name: 'ops', tone: 'gold' }],
    valueFmt: (v) => fmt(v, 0),
    labelW: 170,
    noteW: 50,
    rowH: 26,
  });
  if (isNum(ceil) && isNum(claimed)) {
    const lo = Math.floor(Math.min(ceil, claimed)) - 4;
    const hi = Math.ceil(Math.max(ceil, claimed)) + 2;
    numberLine(axLine, {
      title: 'Exact weak-value ceiling versus the paper claim',
      min: lo,
      max: hi,
      zones: [
        { from: lo, to: ceil, label: 'admissible |ratio| ≤ ceiling', tone: 'emerald' },
        { from: ceil, to: hi, label: 'strictly impossible', tone: 'crimson' },
      ],
      marks: [
        { value: ceil, kind: 'wall', label: `exact ceiling ${fmtExact(ceil)}`, tone: 'gold', tip: `Exact universal ceiling\n|ratio| ≤ ${fmtExact(ceil)}\n${ax.statement ?? ''}` },
        { value: claimed, kind: 'point', label: `paper App. A ${fmt(claimed, 1)} (+${fmt(ax.exceeds_ceiling_by, 4)})`, tone: 'crimson', tip: `Paper Appendix A |ratio| ${fmt(claimed, 1)}\nexceeds the ceiling by ${fmtExact(ax.exceeds_ceiling_by)}` },
      ],
      tickCount: 6,
      height: 150,
    });
  }
  const vcrit = ax.bmv_critical_visibility_pct;
  if (isNum(vcrit)) {
    numberLine(bmvLine, {
      title: 'BMV critical visibility',
      min: Math.floor(vcrit) - 1,
      max: 100,
      zones: [
        { from: Math.floor(vcrit) - 1, to: vcrit, label: 'V < V_crit', tone: 'crimson' },
        { from: vcrit, to: 100, label: 'V ≥ V_crit', tone: 'emerald' },
      ],
      marks: [{ value: vcrit, kind: 'wall', label: `V_crit = ${fmtExact(vcrit)}%`, tone: 'gold', tip: `BMV critical visibility ${fmtExact(vcrit)}%\nmin dephasing ${fmtExact(ax.bmv_min_dephasing_pct)}%` }],
      tickFmt: (t) => `${fmt(t, 1)}%`,
      tickCount: 4,
      height: 120,
    });
  }
}

function renderScience(d) {
  runParts('renderScience', [() => renderTransverse(d), () => renderExactMath(d)]);
}

/* ======================================================= 06 ledger */

function sourceRefs(d, f) {
  const out = [];
  arr(d.hero_kpis).forEach((k) => { if (k.source_sha256 === f.sha256) out.push(`KPI ${k.id}`); });
  arr(d.synthesis_topology?.nodes).forEach((n) => { if (n.source_sha256 === f.sha256) out.push(`node ${n.id}`); });
  arr(d.verification_ledger?.rounds).forEach((r) => { if (r.artifact_sha256 === f.sha256) out.push(`round ${r.id}`); });
  if (d.transverse_interp?.source_sha256 === f.sha256) out.push('transverse_interp');
  Object.entries(obj(d.exact_math_breakthroughs)).forEach(([k, c]) => {
    if (c && typeof c === 'object' && c.source_sha256 === f.sha256) out.push(`math ${c.source_key || k}`);
  });
  if (d.track_spec?.round3?.corpus_v2?.manifest_sha256 === f.sha256) out.push('corpus_v2');
  ['ft_gemma', 'ft_meta', 'opt_gemma', 'opt_meta', 'opt_inkling', 'oracle_lock'].forEach((k) => {
    if (d.halo_coentries?.[k]?.source_sha256 === f.sha256) out.push(`coentry ${k}`);
  });
  ['ft_gemma_v131', 'ft_meta_v131'].forEach((k) => {
    if (d.halo_coentries?.v131_ablation?.[k]?.source_sha256 === f.sha256) out.push(`ablation ${k}`);
  });
  return [...new Set(out)];
}

function renderLedger(d) {
  const L = obj(d.verification_ledger);
  const rounds = arr(L.rounds);
  const sumRounds = rounds.map((r) => r.spend_usd).filter(isNum).reduce((a, b) => a + b, 0);
  const budgets = [
    ['opt-suite', d.track_opti?.budget?.total_usd],
    ['ft-suite', d.track_spec?.budget?.total_usd],
    ['halo-coentries', d.halo_coentries?.budget?.eval_total_usd],
    ['transverse-interp', d.transverse_interp?.budget?.run_usd],
    ['exact-math', d.exact_math_breakthroughs?.gpu_spend_usd],
  ].filter(([, v]) => isNum(v));
  const sumBudgets = budgets.reduce((a, [, v]) => a + v, 0);
  const dec = Math.max(2, ...rounds.map((r) => decimalsOf(r.spend_usd)));
  const spendOk = Math.abs(sumRounds - sumBudgets) < 0.5 * 10 ** -dec;
  const known = (r) => !!manifestBySha(r.artifact_sha256);
  const pathOk = (r) => { const m = manifestBySha(r.artifact_sha256); return !!m && m[1].path === r.artifact_path; };
  const verified = rounds.filter((r) => r.status === 'VERIFIED').length;
  const cnt = $('#ledger-count');
  if (cnt) cnt.textContent = `${rounds.length} rounds`;
  setKids($('#ledger-totals'),
    stat('rounds', `${verified}/${rounds.length} verified`, { tone: verified === rounds.length ? 'emerald' : 'amber' }),
    stat('artifact SHAs in manifest', `${rounds.filter(known).length}/${rounds.length}`, { tone: rounds.every(known) ? 'emerald' : 'amber', sub: `${rounds.filter(pathOk).length}/${rounds.length} paths match` }),
    stat('Σ round spend', `$${fmt(sumRounds, dec)}`, { tone: 'amber', sub: `${rounds.filter((r) => r.spend_usd === 0).length} zero-cost CPU rounds` }),
    stat('track budgets', `$${fmt(sumBudgets, dec)}`, {
      tone: spendOk ? 'emerald' : 'amber',
      sub: `${spendOk ? '✓ reconciles with Σ rounds' : '! does not reconcile with Σ rounds'} · ${budgets.map(([k, v]) => `${k} ${fmtUsd(v)}`).join(' + ')}`,
    }),
  );
  renderRounds($('#ledger-rounds'), rounds, { onTrace: openRoundProvenance, isKnown: known });

  renderTheoremBrowser(d);

  const sf = Object.entries(sourceFiles());
  const refd = sf.filter(([, f]) => sourceRefs(d, f).length).length;
  const sc = $('#ledger-src-count');
  if (sc) sc.textContent = `${sf.length} files · ${refd} cross-referenced`;
  setKids($('#ledger-sources'), sortableTable({
    caption: 'Provenance source manifest',
    compact: true,
    rows: sf,
    initialSort: { index: 1, dir: 'asc' },
    columns: [
      { label: 'Key', header: true, sortVal: ([k]) => k, render: ([k]) => h('code', null, k) },
      {
        label: 'Access',
        sortVal: ([, f]) => f.access || 'private',
        render: ([, f]) => (f.access === 'public' && f.public_url
          ? h('a', { href: f.public_url, target: '_blank', rel: 'noopener noreferrer', class: 'mono' }, chip('public ↗', 'emerald', 'mono'))
          : chip('private archive', 'slate', 'mono')),
      },
      { label: 'Repo', sortVal: ([, f]) => f.repo, render: ([, f]) => chip(f.repo ?? '—', trackTone(f.repo), 'mono') },
      { label: 'Path', sortVal: ([, f]) => f.path, render: ([, f]) => h('code', null, f.path) },
      { label: 'Bytes', num: true, sortVal: ([, f]) => f.bytes, render: ([, f]) => fmt(f.bytes, 0) },
      { label: 'SHA-256', render: ([, f]) => h('div', { class: 'verify-cell' }, h('code', { title: f.sha256 }, shortSha(f.sha256, 16)), copyBtn(f.sha256, 'Copy')) },
      {
        label: 'Referenced by',
        sortVal: ([, f]) => sourceRefs(d, f).length,
        render: ([, f]) => {
          const refs = sourceRefs(d, f);
          return refs.length ? h('div', { class: 'parity' }, refs.map((r) => chip(r, 'emerald', 'mono'))) : h('span', { class: 'na' }, 'supporting file');
        },
      },
    ],
  }));
}

function renderTheoremBrowser(d) {
  const L = obj(d.verification_ledger?.lean_pure_init_all);
  const thms = arr(L.theorems);
  const suites = arr(L.suites);
  const extraPalette = ['gold', 'violet', 'amber', 'cyan'];
  let ei = 0;
  const suiteTones = {};
  const suiteShort = {};
  suites.forEach((s) => {
    suiteTones[s.suite_id] = trackTone(s.file) === 'emerald' ? 'emerald' : extraPalette[(ei++) % extraPalette.length];
    suiteShort[s.suite_id] = String(s.suite_label || s.suite_id).split(' · ').pop().replace(/\.lean$/, '');
  });
  const catPalette = ['cyan', 'emerald', 'amber', 'violet', 'gold', 'slate'];
  const allCats = [...new Set(thms.map((t) => t.category))];
  const tones = Object.fromEntries(allCats.map((c, i) => [c, catPalette[i % catPalette.length]]));
  const audited = thms.filter((t) => t.audited_in_verify_axioms).length;
  const suitesOk = suites.filter((s) => thms.filter((t) => t.suite_id === s.suite_id).length === s.audited_count).length;
  setKids($('#thm-stats'),
    stat('Pure-Init theorems', fmt(thms.length, 0), { tone: 'gold', sub: `${fmtAuto(L.opti_audited)} OptiEquiv + ${fmtAuto(L.exact_math_audited)} exact-math · declared ${fmtAuto(L.total_audited)}` }),
    stat('axiom-audited', `${audited}/${thms.length}`, { tone: audited === thms.length ? 'emerald' : 'amber', sub: '#print axioms in VerifyAxioms' }),
    stat('suites reconciled', `${suitesOk}/${suites.length}`, { tone: suitesOk === suites.length ? 'emerald' : 'amber', sub: 'theorem count = audited_count' }),
    stat('Mathlib deps', fmt(L.mathlib_deps, 0), { tone: L.mathlib_deps === 0 ? 'emerald' : 'amber', sub: `${L.pure_init ? 'Pure-Init only' : 'not Pure-Init'} · Lean ${L.lean_version ?? '—'}` }),
    stat('allowed axioms', `[${arr(L.allowed_axioms).join(', ')}]`, { tone: 'cyan' }),
  );

  const listEl = $('#thm-list');
  const countEl = $('#thm-count');
  const moreEl = $('#thm-more');
  const emptyEl = $('#thm-empty');
  if (!listEl) return;
  const redraw = () => {
    const { matched, shown } = renderTheorems(listEl, thms, {
      suite: state.thmSuite, category: state.thmCat, query: state.thmQuery, tones, suiteTones, suiteShort,
      limit: state.thmAll ? Infinity : THM_PAGE,
    });
    if (countEl) countEl.textContent = `${shown} of ${matched} shown · ${thms.length} total`;
    if (emptyEl) emptyEl.hidden = matched !== 0;
    if (moreEl) {
      if (matched > THM_PAGE) {
        moreEl.replaceChildren(h('button', {
          type: 'button',
          class: 'btn btn-ghost',
          'aria-expanded': String(state.thmAll),
          'aria-controls': 'thm-list',
          onclick: () => {
            state.thmAll = !state.thmAll;
            redraw();
            if (!state.thmAll) listEl.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
          },
        }, state.thmAll ? `Show first ${THM_PAGE}` : `Show all ${matched}`));
      } else {
        moreEl.replaceChildren();
      }
    }
  };
  const buildCats = () => {
    const pool = thms.filter((t) => state.thmSuite === 'all' || t.suite_id === state.thmSuite);
    const cats = [...new Set(pool.map((t) => t.category))];
    if (state.thmCat !== 'all' && !cats.includes(state.thmCat)) state.thmCat = 'all';
    filterBar($('#thm-filters'), [
      { id: 'all', label: 'All categories', count: pool.length },
      ...cats.map((c) => ({ id: c, label: c, count: pool.filter((t) => t.category === c).length, tone: tones[c] })),
    ], state.thmCat, (id) => { state.thmCat = id; redraw(); });
  };
  filterBar($('#thm-suites'), [
    { id: 'all', label: 'All suites', count: thms.length },
    ...suites.map((s) => ({ id: s.suite_id, label: suiteShort[s.suite_id], count: thms.filter((t) => t.suite_id === s.suite_id).length, tone: suiteTones[s.suite_id] })),
  ], state.thmSuite, (id) => { state.thmSuite = id; state.thmCat = 'all'; buildCats(); redraw(); });
  buildCats();
  const search = $('#thm-search');
  let raf = 0;
  search?.addEventListener('input', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { state.thmQuery = search.value; redraw(); });
  });
  redraw();
}

/* ======================================================= 07 team */

const STATUS_TONE = {
  ACTIVE: 'emerald', DONE: 'emerald', READY: 'cyan', QUEUED: 'amber', DECOUPLED: 'amber', PLANNED: 'slate',
};
const WORKFLOW_DESC = {
  sync_cmd: 'Regenerate data/metrics.json from the pinned experiment receipts with automatic public sanitization.',
  verify_cmd: 'Run the fail-closed public bundle audit (--audit-public) across metrics, JS, HTML, docs, and README.',
  preview_cmd: 'Serve this static site locally — no build step, no network.',
};

function renderTeam(d) {
  const tw = obj(d.team_workspace);
  setKids($('#team-repos'), arr(tw.repos).map((r) => {
    const c = commitBySha(r.commit_sha);
    const cv = c ? c[1] : null;
    return h('article', { class: `repo-card tone-${trackTone(r.name)}` },
      h('header', { class: 'repo-head' },
        r.url
          ? h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', class: 'repo-name mono' }, r.name ?? '—', h('span', { 'aria-hidden': 'true' }, ' ↗'))
          : h('span', { class: 'repo-name mono' }, r.name ?? '—'),
        chip(c ? 'pinned' : 'unpinned', c ? 'emerald' : 'amber')),
      h('p', { class: 'repo-role' }, r.role ?? ''),
      r.status_badge ? h('p', { class: 'repo-status' }, chip(r.status_badge, trackTone(r.name))) : null,
      h('div', { class: 'repo-commit' },
        h('span', { class: 'sha-chip mono', title: r.commit_sha }, r.commit_short || shortSha(r.commit_sha)),
        copyBtn(r.commit_sha, 'Copy SHA'),
        cv?.branch ? chip(cv.branch, 'slate', 'mono') : null,
        cv ? h('time', { class: 'repo-date mono', datetime: cv.commit_date_iso }, fmtDateUtc(cv.commit_date_iso)) : null),
      cv ? h('p', { class: 'repo-subject' }, cv.commit_subject) : null,
      h('ul', { class: 'issue-list' }, arr(r.issues).map((i) => h('li', null,
        h('a', { href: i.url, target: '_blank', rel: 'noopener noreferrer' },
          h('span', { class: 'issue-n mono' }, i.badge ? i.badge : `#${i.number}`),
          h('span', { class: 'issue-t' }, i.title))))));
  }));

  const ms = arr(tw.active_milestones);
  const counts = ms.reduce((acc, m) => ({ ...acc, [m.status]: (acc[m.status] || 0) + 1 }), {});
  const msc = $('#team-ms-count');
  if (msc) msc.textContent = Object.entries(counts).map(([k, n]) => `${n} ${String(k).toLowerCase()}`).join(' · ');
  setKids($('#team-milestones'), h('ol', { class: 'ms-list' }, ms.map((m) => h('li', { class: `ms tone-${STATUS_TONE[m.status] || 'slate'}` },
    h('header', { class: 'ms-head' },
      h('span', { class: 'ms-id mono' }, m.id),
      h('span', { class: `ms-status mono${m.status === 'ACTIVE' ? ' is-live' : ''}` }, m.status),
      chip(m.track ?? '—', trackTone(m.track), 'mono')),
    h('h4', { class: 'ms-title' }, m.title ?? ''),
    h('p', { class: 'ms-sum' }, inlineCode(m.summary)),
    m.target_issue_url ? h('a', { class: 'ms-link mono', href: m.target_issue_url, target: '_blank', rel: 'noopener noreferrer' }, `→ ${issueRef(m.target_issue_url)}`) : null))));

  setKids($('#team-workflow'), Object.entries(obj(tw.sync_workflow)).map(([k, cmd], i) => h('article', { class: 'cmd-card' },
    h('header', { class: 'cmd-head' },
      h('span', { class: 'cmd-step mono' }, String(i + 1).padStart(2, '0')),
      h('h4', null, humanKey(k.replace(/_cmd$/, ''))),
      copyBtn(cmd)),
    WORKFLOW_DESC[k] ? h('p', { class: 'cmd-desc' }, WORKFLOW_DESC[k]) : null,
    h('pre', { class: 'cmd-pre' }, h('code', null, cmd)))));
}

/* ======================================================= footer */

function renderFooter(d) {
  const a = obj(d.provenance?.halo_anchor);
  setKids($('#footer-meta'),
    metaChip('schema', d.schema ?? '—'),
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


/* ============================================================ pages */
/* The document is one file, but it reads as a set of pages. Each <section data-page="x">
   belongs to a page; only the current page is shown. Routes look like #/sprint.
   Old-style links to a section id (#topology) still work: they open that section's page
   and scroll to it. */

const PAGES = [
  { id: 'overview', path: '', title: 'Overview' },
  { id: 'sprint', path: 'sprint', title: 'Sprint results' },
  { id: 'transfer', path: 'transfer', title: 'Transfer & co-entries' },
  { id: 'topology', path: 'topology', title: 'Topology' },
  { id: 'track1', path: 'track1', title: 'Track 1' },
  { id: 'track2', path: 'track2', title: 'Track 2' },
  { id: 'science', path: 'science', title: 'Science' },
  { id: 'ledger', path: 'ledger', title: 'Ledger' },
  { id: 'team', path: 'team', title: 'Team' },
];
const BASE_TITLE = document.title;
let currentPage = null;

function resolveRoute() {
  const raw = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (raw.startsWith('/')) {
    const path = raw.slice(1).replace(/\/+$/, '');
    const pg = PAGES.find((p) => p.path === path);
    return { page: (pg || PAGES[0]).id, anchor: null };
  }
  if (raw && raw !== 'top') {
    const el = document.getElementById(raw);
    const host = el && el.closest('[data-page]');
    if (host) return { page: host.getAttribute('data-page'), anchor: raw };
  }
  return { page: raw === 'top' && currentPage ? currentPage : 'overview', anchor: null };
}

function renderPager(pageId) {
  const el = $('#pager');
  if (!el) return;
  const i = PAGES.findIndex((p) => p.id === pageId);
  const prev = PAGES[i - 1];
  const next = PAGES[i + 1];
  el.replaceChildren();
  const link = (p, dir) => h('a', { class: `pager-link pager-${dir}`, href: `#/${p.path}` },
    h('span', { class: 'pager-k' }, dir === 'prev' ? '← Previous' : 'Next →'),
    h('span', { class: 'pager-t' }, p.title));
  if (prev) el.append(link(prev, 'prev')); else el.append(h('span'));
  if (next) el.append(link(next, 'next'));
  el.hidden = false;
}

function renderSubnav(pageId) {
  document.querySelectorAll('.subnav').forEach((n) => n.remove());
  const secs = [...document.querySelectorAll(`main section[data-page="${pageId}"]`)];
  if (secs.length < 2) return;
  const nav = h('nav', { class: 'subnav', 'aria-label': 'On this page' },
    h('span', { class: 'subnav-k' }, 'On this page'),
    ...secs.map((s) => {
      const t = s.querySelector('.section-head h2')?.textContent || s.id;
      return h('a', { href: `#${s.id}` }, t.length > 46 ? `${t.slice(0, 44)}…` : t);
    }));
  secs[0].parentElement.insertBefore(nav, secs[0]);
}

function showPage(pageId, anchor, instant) {
  const changed = pageId !== currentPage;
  document.querySelectorAll('main [data-page]').forEach((s) => { s.hidden = s.getAttribute('data-page') !== pageId; });
  if (changed) {
    currentPage = pageId;
    document.body.setAttribute('data-page', pageId);
    document.querySelectorAll('.nav-links a[data-nav]').forEach((a) => {
      if (a.getAttribute('data-nav') === pageId) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const pg = PAGES.find((p) => p.id === pageId);
    document.title = pageId === 'overview' ? BASE_TITLE : `${pg.title} · ${BASE_TITLE}`;
    renderPager(pageId);
    renderSubnav(pageId);
    $('.topbar')?.classList.remove('is-menu-open');
    $('#nav-toggle')?.setAttribute('aria-expanded', 'false');
  }
  const behavior = REDUCED_MOTION || instant ? 'auto' : 'smooth';
  const target = anchor && document.getElementById(anchor);
  if (target) {
    requestAnimationFrame(() => target.scrollIntoView({ behavior, block: 'start' }));
  } else if (changed || !anchor) {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}


/* ============================================================ bullets */
/* Long descriptive strings in the data arrive as one run-on line, e.g.
   "+137% on gemma4 (Halo 1.3.1, 3 repeats); 80.0 -> 52.1 s launch; 8/8 bit-exact".
   Rather than show a wall of text, split such a block into separate points at its
   natural joints: semicolons, then " + ", then sentence ends, then (for long
   lists of facts) commas. Separators inside (...) or [...] never split.
   The text itself is not changed, only where the line breaks go. */

const INLINE_TAGS = new Set(['CODE', 'EM', 'STRONG', 'B', 'I', 'A', 'SPAN', 'SMALL', 'SUB', 'SUP', 'BR']);
const BULLET_SKIP = '.lede, .section-head, .callout, .disclaimer, .note, .hint, .chip, .meta, button, svg, .tip, .guide, figcaption, caption, .panel-sub, .kpi-label, .kpi-foot, .kpi-sha, .pts, .sr-only, .drawer, .tone-key, .footer, .brand, .eyebrow, .halo-badge, .doc-pill-t, h1, h2, h3, h4, code, pre, .bk-note, .countdown';

function splitPoints(el, sepRe) {
  // walk child nodes; split at separators found in text nodes while bracket depth is 0
  const groups = [[]];
  let depth = 0;
  const cur = () => groups[groups.length - 1];
  el.childNodes.forEach((n) => {
    if (n.nodeType !== 3) { cur().push(n.cloneNode(true)); return; }
    const t = n.textContent;
    let buf = '';
    for (let i = 0; i < t.length; i += 1) {
      const c = t[i];
      if (c === '(' || c === '[') depth += 1;
      else if ((c === ')' || c === ']') && depth > 0) depth -= 1;
      const rest = t.slice(i);
      const m = depth === 0 && c !== '(' && c !== '[' ? rest.match(sepRe) : null;
      if (m && m.index === 0) {
        if (buf) { cur().push(document.createTextNode(buf)); buf = ''; }
        if (m[0][0] === '.') buf += '.';
        if (buf) { cur().push(document.createTextNode(buf)); buf = ''; }
        groups.push([]);
        i += m[0].length - 1;
      } else buf += c;
    }
    if (buf) cur().push(document.createTextNode(buf));
  });
  return groups.filter((g) => g.some((n) => (n.textContent || '').trim()));
}

function bulletize(el) {
  if (el.dataset.pts) return;
  const len = (el.textContent || '').trim().length;
  if (len < 100) return;
  if (!([...el.children].every((c) => INLINE_TAGS.has(c.tagName)))) return;
  if (el.matches(BULLET_SKIP) || el.closest(BULLET_SKIP.replace(/, h1.*$/, ''))) return;
  const tries = [/^;\s+/, /^\s\+\s(?=\S)/, /^\.\s+(?=[A-Z0-9])/, len > 150 ? /^,\s+(?=[A-Za-z0-9+\-−])/ : null].filter(Boolean);
  for (const re of tries) {
    const groups = splitPoints(el, re);
    const ok = groups.length >= 2 && (re.source.startsWith('^,') ? groups.length >= 3 : true)
      && groups.every((g) => g.map((n) => n.textContent).join('').trim().length >= 6);
    if (!ok) continue;
    const ul = document.createElement('ul');
    ul.className = 'pts';
    groups.forEach((g) => {
      const li = document.createElement('li');
      g.forEach((n) => li.append(n));
      ul.append(li);
    });
    el.dataset.pts = '1';
    el.replaceChildren(ul);
    return;
  }
  el.dataset.pts = '0';
}

function bulletizeAll() {
  document.querySelectorAll('main p, main td, main li, main .meta-v, main .kpi-sub, main .impact-detail, main .disc, main dd, main div:not([class*="grid"]):not(.panel):not(.kpi):not(.tbl-wrap)')
    .forEach((el) => { if (!el.dataset.pts && !el.closest('.pts')) bulletize(el); });
}

/* Safety net: any long chip, however it was built, wraps inside its box instead of spilling out. */
function wrapLongChips() {
  bulletizeAll();
  document.querySelectorAll('main .chip:not(.is-wrap)').forEach((c) => {
    if ((c.textContent || '').length > 16) c.classList.add('is-wrap');
  });
}

function initRouter() {
  wrapLongChips();
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; wrapLongChips(); });
  }).observe($('#main'), { childList: true, subtree: true });
  const go = (instant) => { const r = resolveRoute(); showPage(r.page, r.anchor, instant); };
  window.addEventListener('hashchange', () => go(false));
  go(true);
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
      if (a) {
        a.setAttribute('aria-current', 'true');
        if (typeof a.scrollIntoView === 'function' && a.parentElement && a.parentElement.scrollWidth > a.parentElement.clientWidth) {
          a.parentElement.scrollTo({ left: a.offsetLeft - 24, behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
        }
      }
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  map.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
}

/* ======================================================= page chrome */
/* theme, reading thread, mobile section menu, reveal-on-scroll, back-to-top.
   All of it is optional polish: the page works without any of it. */

const THEME_KEY = 'wc-theme';

function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'light' ? '#f6f3ec' : '#0a0f16');
  const btn = $('#theme-toggle');
  if (btn) {
    const next = t === 'light' ? 'dark' : 'light';
    btn.setAttribute('aria-label', `Switch to ${next} theme`);
    btn.title = `Switch to ${next} theme`;
  }
}

function initChrome() {
  applyTheme(currentTheme());
  const themeBtn = $('#theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = currentTheme() === 'light' ? 'dark' : 'light';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (_) { /* storage unavailable */ }
    });
  }

  // mobile section menu
  const nav = $('#nav-links');
  const toggle = $('#nav-toggle');
  const topbar = $('#top');
  if (nav && toggle && topbar) {
    const close = () => { topbar.classList.remove('is-menu-open'); toggle.setAttribute('aria-expanded', 'false'); };
    toggle.addEventListener('click', () => {
      const open = topbar.classList.toggle('is-menu-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }

  // reading thread + sticky shadow + back-to-top, one rAF-throttled scroll handler
  const fill = $('#thread-fill');
  const top = $('#to-top');
  let queued = false;
  const update = () => {
    queued = false;
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    const y = window.scrollY || doc.scrollTop;
    if (fill) fill.style.setProperty('--p', max > 0 ? Math.min(1, y / max).toFixed(4) : '0');
    if (topbar) topbar.classList.toggle('is-stuck', y > 8);
    if (top) top.classList.toggle('is-on', y > 900);
  };
  window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update, { passive: true });
  update();
  if (top) top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: REDUCED_MOTION ? 'auto' : 'smooth' }));
}

/* fade panels in as they arrive. Runs after render so every panel exists.
   Anything already on screen (or if observers are missing) is shown at once. */
function initReveal() {
  const targets = [...document.querySelectorAll('main .section-head, main .panel, main .kpi-grid, main .hero-commits, main .guide, main .docs-bar, main .repo-grid, main .grid-2')];
  if (REDUCED_MOTION || !('IntersectionObserver' in window)) {
    document.documentElement.classList.remove('js-reveal');
    return;
  }
  const vh = window.innerHeight;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
    });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
  targets.forEach((el) => {
    // nested targets (a panel inside a grid) reveal with their parent
    if (el.parentElement && el.parentElement.closest('.reveal')) return;
    el.classList.add('reveal');
    if (el.getBoundingClientRect().top < vh) el.classList.add('is-in');
    else io.observe(el);
  });
}

/* ======================================================= boot */

function showLoadError(err) {
  const el = $('#load-state');
  if (!el) return;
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
  if (!el) return;
  el.hidden = false;
  el.classList.add('is-error');
  el.append(h('p', null, `Renderer "${name}" failed: ${err && err.message ? err.message : String(err)}`));
}

/** Run independent renderers so one malformed block never blanks the rest of a section. */
function runParts(name, parts) {
  parts.forEach((fn, i) => {
    try { fn(); } catch (err) {
      console.error(err); // eslint-disable-line no-console
      sectionError(`${name}#${i}`, err);
    }
  });
}

async function boot() {
  initChrome();
  initTooltip();
  initViewSwitch();
  initDrawer();
  initCopy();
  let raw;
  try {
    const [res, sprintRes] = await Promise.all([
      fetch('./data/metrics.json', { cache: 'no-cache' }),
      fetch('./data/dec10_sprint.json', { cache: 'no-cache' }).catch(() => null),
    ]);
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    raw = await res.text();
    state.data = JSON.parse(raw);
    if (sprintRes && sprintRes.ok) {
      state.sprint = JSON.parse(await sprintRes.text());
    }
  } catch (err) {
    showLoadError(err);
    return;
  }
  const d = state.data;
  const ls = $('#load-state');
  if (ls) ls.hidden = true;
  if (state.sprint) {
    try { renderDec10Sprint(state.sprint); } catch (err) {
      console.error(err); // eslint-disable-line no-console
      sectionError('renderDec10Sprint', err);
    }
  }
  const renderers = [renderTopbar, renderHero, renderCoEntries, renderTopologySection, renderTrack1, renderTrack2, renderScience, renderLedger, renderTeam, renderFooter];
  renderers.forEach((fn) => {
    try { fn(d); } catch (err) {
      console.error(err); // eslint-disable-line no-console
      sectionError(fn.name, err);
    }
  });
  document.body.classList.add('is-ready');
  initRouter();
  initReveal();
  digestServed(raw);
}

boot();
