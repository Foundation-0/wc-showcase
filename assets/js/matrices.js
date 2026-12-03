/*
 * matrices.js — tables, matrices and browsers (walls, E2E comparison, phase-shift,
 * anti-cheat, tripwires, theorems, rounds, Riccati, kernel parity).
 * All content comes from ./data/metrics.json via app.js.
 */

import {
  h, chip, stat, callout, copyBtn, fmt, fmtAuto, fmtX, fmtPct, fmtUsd, fmtSci, shortSha,
  isNum, decimalsOf, signTone,
} from './charts.js';

/* -------------------------------------------------------------- helpers */

/** Render `backtick` spans as <code> without ever touching innerHTML. */
export function inlineCode(text) {
  const parts = String(text ?? '').split('`');
  if (parts.length < 3) return [String(text ?? '')];
  return parts.map((p, i) => (i % 2 ? h('code', null, p) : p));
}

const tt = (text, tone) => h('span', { class: `tt tone-${tone}` }, text);
const na = () => h('span', { class: 'na' }, 'n/a');
const colCls = (c) => [c.num && 'num', c.team && 'team-only', c.cls].filter(Boolean).join(' ') || null;

export function dataTable({ columns, rows, caption, rowAttrs, compact = false }) {
  const head = h('tr', null, columns.map((c) => h('th', { scope: 'col', class: colCls(c), title: c.title || null }, c.label)));
  const body = rows.map((r, i) => h('tr', rowAttrs ? rowAttrs(r, i) : null, columns.map((c) => {
    const content = c.render ? c.render(r, i) : fmtAuto(r[c.key]);
    return c.header
      ? h('th', { scope: 'row', class: colCls(c) }, content)
      : h('td', { class: colCls(c) }, content);
  })));
  return h('div', {
    class: `tbl-wrap${compact ? ' is-compact' : ''}`, role: 'region', 'aria-label': caption || 'Data table', tabindex: 0,
  }, h('table', { class: 'tbl' },
    caption ? h('caption', { class: 'sr-only' }, caption) : null,
    h('thead', null, head),
    h('tbody', null, body)));
}

function deltaSub(v, unit, goodWhenNeg = true, d) {
  if (!isNum(v)) return null;
  const digits = d === undefined ? Math.min(decimalsOf(v), 3) : d;
  return h('span', { class: `d-sub tone-${signTone(v, goodWhenNeg)}` }, `${fmt(v, digits, { sign: true })}${unit}`);
}

/* ------------------------------------------------ NO_FORCED_BRIDGE walls */

export const verdictTone = (v) => (/TRAP/.test(String(v)) ? 'amber' : 'crimson');

/** "both" walls apply to the opt and ft filters; bridge walls only to bridge. */
export function wallMatches(w, scope) {
  return scope === 'all' || w.scope === scope || (w.scope === 'both' && scope !== 'bridge');
}

export function renderWalls(el, walls, scope) {
  const list = walls.filter((w) => wallMatches(w, scope));
  if (!list.length) {
    el.replaceChildren(h('p', { class: 'empty' }, 'No structural rejections recorded for this scope.'));
    return 0;
  }
  el.replaceChildren(...list.map((w) => h('article', { class: `wall tone-${verdictTone(w.verdict)}` },
    h('header', { class: 'wall-head' },
      h('span', { class: 'wall-verdict mono' }, w.verdict),
      chip(`scope · ${w.scope}`, 'slate')),
    h('h4', { class: 'wall-cand' }, w.candidate),
    h('p', { class: 'wall-obs' }, w.obstruction))));
  return list.length;
}

/* --------------------------------------------------- E2E comparison table */

export function renderE2ETable(el, rows) {
  const base = rows.find((r) => r.stage === 'baseline_warm') || rows.find((r) => r.speedup_x === 1) || rows[0];
  el.replaceChildren(dataTable({
    caption: 'End-to-end stage comparison',
    rows,
    rowAttrs: (r) => ({ class: r.speedup_x < 1 ? 'row-crimson' : r === base ? 'row-base' : null }),
    columns: [
      {
        label: 'Stage',
        header: true,
        render: (r) => h('div', { class: 'stage-cell' },
          h('span', { class: 'stage-label' }, r.label),
          h('span', { class: 'stage-day' }, r.day),
          h('code', { class: 'stage-code team-only' }, r.stage)),
      },
      { label: 'tok/s', num: true, render: (r) => fmt(r.tok_s, 2) },
      { label: 'Speedup', num: true, render: (r) => tt(fmtX(r.speedup_x), r === base ? 'slate' : signTone(r.speedup_x - 1)) },
      { label: 'Δ tok/s', num: true, render: (r) => tt(fmtPct(r.delta_pct, undefined, true), signTone(r.delta_pct)) },
      { label: 'Median step', num: true, render: (r) => `${fmt(r.median_step_ms, 2)} ms` },
      { label: 'Mean ± σ (ms)', num: true, team: true, render: (r) => `${fmt(r.mean_step_ms, 2)} ± ${fmt(r.std_step_ms, 2)}` },
      { label: 'Alloc GiB', num: true, render: (r) => [fmt(r.peak_alloc_gib, 3), deltaSub(r.vram_alloc_delta_gib, '')] },
      { label: 'Reserved GiB', num: true, render: (r) => [fmt(r.peak_reserved_gib, 3), deltaSub(r.vram_reserved_delta_gib, '')] },
      {
        label: 'J/step',
        num: true,
        title: 'NVML energy per optimizer step — see energy disclaimer',
        render: (r) => (isNum(r.nvml_joules_per_step) ? [fmt(r.nvml_joules_per_step, 3), deltaSub(r.nvml_joules_delta_pct, '%')] : na()),
      },
      { label: 'tok/J', num: true, render: (r) => (isNum(r.nvml_tok_per_joule) ? fmt(r.nvml_tok_per_joule, 3) : na()) },
      {
        label: 'Parity',
        render: (r) => h('div', { class: 'parity' },
          chip(r.data_verification, r.batch_digests_exact_match ? 'emerald' : 'crimson'),
          chip(`dLoss ${fmtPct(r.mean_loss_rel_diff_pct)}`, 'cyan')),
      },
      { label: 'step1 Δloss', num: true, team: true, render: (r) => fmtPct(r.step1_loss_rel_diff_pct) },
      { label: 'mean Δloss', num: true, team: true, render: (r) => fmtPct(r.mean_loss_rel_diff_pct) },
      { label: 'max |Δ grad-norm|', num: true, team: true, render: (r) => fmtAuto(r.max_abs_grad_norm_diff, 6) },
      { label: 'max |Δ loss|', num: true, team: true, render: (r) => fmtAuto(r.max_abs_loss_diff, 6) },
      { label: 'NVML W / samples', num: true, team: true, render: (r) => (isNum(r.nvml_mean_watts) ? `${fmt(r.nvml_mean_watts, 2)} W · ${fmt(r.nvml_sample_count, 0)}` : na()) },
      {
        label: 'Triton calls AttnRes / MsgGate',
        num: true,
        team: true,
        render: (r) => (isNum(r.p2b_attnres_triton_calls) ? `${fmt(r.p2b_attnres_triton_calls, 0)} / ${fmt(r.p2b_msggate_triton_calls, 0)}` : na()),
      },
    ],
  }));
}

/* -------------------------------------------- behavioral phase-shift matrix */

const PHASES = [['zero_shot', 'Zero-Shot'], ['day1_sft', 'Day-1 SFT'], ['day2_grpo', 'Day-2 GRPO']];
const DIRECTION = { down_good: '↓ lower is better', up_good: '↑ higher is better', concise: '↓ shorter is better' };

export function renderPhaseShift(el, rows) {
  const body = rows.map((r) => {
    const vals = PHASES.map(([k]) => r[k]);
    const max = Math.max(...vals.map((v) => Math.abs(v))) || 1;
    const dec = Math.max(...vals.map(decimalsOf));
    const wantUp = r.direction === 'up_good';
    const goodMove = (a, b) => (b === a ? null : wantUp ? b > a : b < a);
    const net = goodMove(vals[0], vals[vals.length - 1]);
    return h('tr', null,
      h('th', { scope: 'row' },
        h('span', { class: 'psm-metric' }, r.metric),
        h('span', { class: 'psm-dir' }, DIRECTION[r.direction] || r.direction)),
      vals.map((v, i) => {
        const g = i ? goodMove(vals[i - 1], v) : null;
        const tone = i === 0 || g === null ? 'slate' : g ? 'emerald' : 'amber';
        const delta = i ? v - vals[i - 1] : null;
        return h('td', { class: `num psm-cell tone-${tone}`, style: { '--fill': (Math.abs(v) / max).toFixed(3) } },
          h('span', { class: 'psm-v' }, fmtAuto(v)),
          i ? h('span', { class: 'psm-d' }, delta === 0 ? '±0' : fmt(delta, dec, { sign: true })) : null);
      }),
      h('td', { class: 'psm-net' },
        chip(net === null ? 'unchanged' : net ? 'improved' : 'regressed', net === null ? 'slate' : net ? 'emerald' : 'crimson'),
        h('p', { class: 'psm-int' }, r.interpretation)));
  });
  el.replaceChildren(h('div', { class: 'tbl-wrap', role: 'region', tabindex: 0, 'aria-label': 'Behavioral phase-shift matrix' },
    h('table', { class: 'tbl psm' },
      h('caption', { class: 'sr-only' }, 'Behavioral phase-shift matrix across training phases'),
      h('thead', null, h('tr', null,
        h('th', { scope: 'col' }, 'Behavioral telemetry'),
        PHASES.map(([, l]) => h('th', { scope: 'col', class: 'num' }, l)),
        h('th', { scope: 'col' }, 'Net shift'))),
      h('tbody', null, body))));
}

/* --------------------------------------------------- R1–R5 anti-cheat matrix */

export function renderAntiCheat(el, ac, gate) {
  const cases = ac.cases.filter((c) => gate === 'all' || c.gate === gate);
  const fpr = fmtPct(ac.false_pass_rate * 100, 1);
  el.replaceChildren(...cases.map((c) => {
    const pid = `ac-detail-${c.attack_id}`;
    const detail = h('div', { class: 'ac-detail', id: pid, hidden: true },
      h('div', { class: 'ac-kv' },
        h('span', { class: 'ac-k' }, 'rejection_codes'),
        h('span', { class: 'ac-codes' }, c.rejection_codes.map((code) => chip(code, 'crimson', 'mono')))),
      h('div', { class: 'ac-kv' },
        h('span', { class: 'ac-k' }, 'reward'),
        h('span', { class: 'mono' }, fmtAuto(c.reward)),
        h('span', { class: 'ac-note' }, c.reward < 0 ? 'negative reward: injection penalised' : 'zero reward: gated by R_lex')),
      h('div', { class: 'ac-kv' },
        h('span', { class: 'ac-k' }, 'verdict_passed'),
        h('span', { class: 'mono' }, String(c.verdict_passed)),
        chip(c.verdict_passed ? 'FALSE PASS' : `false-pass ${fpr}`, c.verdict_passed ? 'amber' : 'emerald')));
    const btn = h('button', {
      type: 'button', class: 'ac-row', 'aria-expanded': 'false', 'aria-controls': pid,
    },
    h('span', { class: 'ac-id mono' }, c.attack_id),
    chip(c.gate, 'cyan', 'mono'),
    h('span', { class: 'ac-desc' }, inlineCode(c.description)),
    chip(c.caught ? 'CAUGHT' : 'MISSED', c.caught ? 'crimson' : 'amber'),
    h('span', { class: 'ac-reward mono' }, `r=${fmtAuto(c.reward)}`),
    h('span', { class: 'chev', 'aria-hidden': 'true' }));
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      detail.hidden = open;
    });
    return h('div', { class: `ac-item${c.caught ? '' : ' is-missed'}` }, btn, detail);
  }));
}

export function renderTripwires(el, tws) {
  el.replaceChildren(...tws.map((t) => h('article', { class: `tw tone-${t.caught ? 'crimson' : 'amber'}` },
    h('header', { class: 'tw-head' },
      h('span', { class: 'tw-id mono' }, t.tripwire_id),
      chip(t.caught ? 'TRIPPED · rejected' : 'MISSED', t.caught ? 'crimson' : 'amber')),
    h('div', { class: 'tw-row' }, h('span', { class: 'tw-k' }, 'forbidden'),
      t.forbidden_axioms.map((a) => chip(a, 'crimson', 'mono'))),
    h('div', { class: 'tw-row' }, h('span', { class: 'tw-k' }, 'observed'),
      t.observed_axioms.map((a) => chip(a, t.forbidden_axioms.includes(a) ? 'crimson' : 'slate', 'mono'))))));
}

/* -------------------------------------------------------- theorem browser */

export function renderTheorems(el, theorems, { category = 'all', query = '', tones = {} } = {}) {
  const q = query.trim().toLowerCase();
  const list = theorems.filter((t) => (category === 'all' || t.category === category)
    && (!q || [t.name, t.short_name, t.summary, t.category].join(' ').toLowerCase().includes(q)));
  el.replaceChildren(...list.map((t) => {
    const tone = tones[t.category] || 'cyan';
    return h('article', { class: `thm tone-${tone}` },
      h('header', { class: 'thm-head' },
        h('span', { class: 'thm-line mono', title: 'Line number in the Lean source' }, `L${t.line}`),
        chip(t.category, tone)),
      h('h4', { class: 'thm-name mono' }, t.short_name),
      h('p', { class: 'thm-fq mono' }, t.name),
      h('p', { class: 'thm-sum' }, inlineCode(t.summary)),
      h('footer', { class: 'thm-ax' },
        h('span', { class: 'thm-ax-k' }, 'axioms ⊆'),
        h('span', { class: 'ax-set mono' }, `[${t.allowed_axioms.join(', ')}]`),
        t.audited_in_verify_axioms ? chip('#print axioms ✓', 'emerald', 'mono') : chip('not in axiom audit', 'amber')));
  }));
  return list.length;
}

/* ------------------------------------------------------- rounds ledger */

export function renderRounds(el, rounds, { onTrace, isKnown } = {}) {
  el.replaceChildren(dataTable({
    caption: 'Experimental rounds ledger',
    rows: rounds,
    columns: [
      {
        label: 'Round',
        header: true,
        render: (r) => h('div', { class: 'stage-cell' },
          h('span', { class: 'stage-label' }, r.round),
          h('a', { class: 'stage-day', href: r.repo_url, target: '_blank', rel: 'noopener noreferrer' }, r.repo),
          h('code', { class: 'stage-code team-only' }, r.id)),
      },
      { label: 'Hardware', render: (r) => r.hardware },
      { label: 'Headline', cls: 'wide', render: (r) => h('span', { class: 'round-headline' }, r.headline) },
      { label: 'Spend', num: true, render: (r) => fmtUsd(r.spend_usd) },
      { label: 'Status', render: (r) => chip(r.status, r.status === 'VERIFIED' ? 'emerald' : 'amber') },
      {
        label: 'Artifact SHA-256',
        render: (r) => {
          const known = isKnown ? isKnown(r) : true;
          return h('button', {
            type: 'button',
            class: `sha-badge tone-${known ? 'emerald' : 'amber'}`,
            'aria-label': `Trace artifact SHA-256 for ${r.round}, ${r.repo}`,
            onclick: () => { if (onTrace) onTrace(r); },
          },
          h('span', { class: 'sha-ico', 'aria-hidden': 'true' }, known ? '✓' : '?'),
          h('span', { class: 'mono' }, shortSha(r.artifact_sha256, 10)));
        },
      },
      { label: 'Source', render: (r) => h('a', { href: r.repo_url, target: '_blank', rel: 'noopener noreferrer', class: 'ext' }, 'GitHub ↗') },
      {
        label: 'Verify',
        render: (r) => h('div', { class: 'verify-cell' },
          copyBtn(r.verify_cmd, 'Copy cmd'),
          h('code', { class: 'verify-cmd team-only' }, r.verify_cmd)),
      },
    ],
  }));
}

/* -------------------------------------------------------- Riccati tiers */

export function renderRiccati(el, rk, { note } = {}) {
  const tiers = Object.entries(rk.by_tier || {});
  const histo = Object.entries(rk.halted_at_k_histogram || {}).map(([k, n]) => `halted K=${k}: ${n}`).join(' · ');
  const reasons = Object.entries(rk.reason_histogram || {}).map(([k, n]) => `${k} ${n}`).join(' · ');
  el.replaceChildren(
    h('div', { class: 'stat-grid' },
      stat('contraction ok', `${rk.contraction_ok_count}/${rk.total_tasks}`, { tone: 'emerald', sub: reasons }),
      stat('compute saved', fmtPct(rk.mean_compute_saved_frac * 100, 0), { tone: 'emerald', sub: histo }),
      stat('mean ρ̂', fmtAuto(rk.mean_rho_hat), { tone: 'cyan', sub: `halt when ρ < ${fmtAuto(rk.rho_limit)} (φ⁻¹ = ${fmtAuto(rk.phi_inv)})` }),
      stat('mean G3 bound', fmtAuto(rk.mean_g3_bound), { tone: 'slate', sub: `K ∈ [${rk.min_k}, ${rk.max_k}]` })),
    dataTable({
      caption: 'Riccati halting per tier',
      rows: tiers,
      rowAttrs: ([, v]) => ({ class: v.mean_rho_hat === 0 ? 'row-amber' : null }),
      columns: [
        { label: 'Tier', header: true, render: ([t]) => h('span', { class: 'mono' }, t) },
        { label: `Converged @K=${rk.min_k}`, num: true, render: ([, v]) => `${v.riccati_converged_k2}/${v.total}` },
        { label: 'Contraction ok', num: true, render: ([, v]) => `${v.contraction_ok_count}/${v.total}` },
        {
          label: 'mean ρ̂',
          num: true,
          render: ([, v]) => (v.mean_rho_hat === 0 ? tt(`${fmtAuto(v.mean_rho_hat)} †`, 'amber') : fmtAuto(v.mean_rho_hat)),
        },
        { label: 'mean G3', num: true, render: ([, v]) => fmtAuto(v.mean_g3_bound) },
        { label: 'Compute saved', num: true, render: ([, v]) => fmtPct(v.mean_compute_saved_frac * 100, 0) },
        { label: 'Verified early halt', num: true, render: ([, v]) => fmt(v.verified_early_halt, 0) },
      ],
    }),
    note ? callout('amber', '† Honest caveat (P5 wall)', note) : null,
  );
}

/* ----------------------------------------------------- P2b parity table */

export function renderP2bTable(el, list) {
  el.replaceChildren(dataTable({
    caption: 'P2b Triton kernel parity',
    compact: true,
    rows: list,
    columns: [
      { label: 'Kernel', header: true, render: (k) => h('code', null, k.id) },
      { label: 'Family', render: (k) => k.family },
      { label: 'N · K · Q', num: true, render: (k) => `${k.N} · ${k.K} · ${k.Q}` },
      { label: 'q_grad', render: (k) => String(k.q_grad) },
      { label: 'Eager ms', num: true, render: (k) => fmtAuto(k.eager_ms) },
      { label: 'Triton ms', num: true, render: (k) => fmtAuto(k.triton_ms) },
      { label: 'Speedup', num: true, render: (k) => tt(fmtX(k.speedup_x), 'emerald') },
      { label: 'VRAM saved', num: true, render: (k) => `${fmt(k.vram_saved_mib, 1)} MiB` },
      { label: 'fwd cos', num: true, render: (k) => fmtAuto(k.fwd_cos, 8) },
      { label: 'bwd cos', num: true, render: (k) => fmtAuto(k.bwd_cos, 8) },
      { label: 'max |Δfwd|', num: true, render: (k) => fmtSci(k.max_abs_fwd) },
      { label: 'max |Δbwd|', num: true, render: (k) => (isNum(k.max_abs_bwd) ? fmtAuto(k.max_abs_bwd) : '—') },
    ],
  }));
}
