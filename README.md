# `Foundation-0/wc-showcase` — HALO ⊗ SiliStack Interactive Scientific Showcase

Static, zero-build, SHA-pinned telemetry showcase for our White Circle HALO Competition engineering & formal-verification workspace:
- **Track 1 (`Foundation-0/wc-opti`):** Hopper `H200` / `CPU16` kernels, 2-tier Kirchhoff `FrozenBank` caching, column-tiled Triton `AttnRes`/`MsgGate`, `NodeTable` GRPO tree scoring, and Pure-`Init` Lean `4.36.0` equivalence certificates (`OptiEquiv.lean`).
- **Track 2 (`Foundation-0/wc-spec`):** Contamination-proof Pure-`Init` Lean `4.36.0` specialization (`R_lex` + server-free `OfflineGRPO` + Gauge-Whitened `P4` LoRA + `Riccati K=2` halting), `14/14` `R1–R5` anti-cheat oracle (`0.0%` false-pass), and `4B → 14B/26B/31B → Frontier` scaling roadmap.

---

## Architecture & Provenance Boundaries

- **Deterministic Data Extraction (`scripts/sync_metrics.py` → `data/metrics.json`):**
  Reads only committed, verified JSON results and Lean theorem files from sibling `../wc-opti` and `../wc-spec` checkouts and emits canonical LF-only JSON pinned by SHA-256 (`payload_sha256` + per-file `source_sha256`).
- **Pure Static Frontend (`index.html`, `assets/css/style.css`, `assets/js/{app,charts,matrices}.js`):**
  Zero npm, zero build tools, zero external CDNs. Every rendered figure, chart series, theorem, anti-cheat case, spend total, and commit reference loads dynamically at runtime from `./data/metrics.json`.
- **Dual Presentation Modes (`Judge View` ↔ `Team Live View`):**
  Instant top-bar toggle switching between an executive Judge presentation and full Team engineering telemetry (loss/gradient parity deltas, per-seed/per-tier Lean breakdowns, `OfflineGRPO` checkpoint curves, provenance manifest, and next milestones).

---

## Quickstart: Local Preview & Deterministic Sync

### 1. Preview Locally (`0` Build Step)

```bash
python3 -m http.server 8000
# Open http://localhost:8000/ (or http://localhost:8000/?view=team)
```

### 2. Refresh & Verify `data/metrics.json` (CPU-Only)

```bash
CUDA_VISIBLE_DEVICES="" PYTHONDONTWRITEBYTECODE=1 python3 -I -B scripts/sync_metrics.py
CUDA_VISIBLE_DEVICES="" PYTHONDONTWRITEBYTECODE=1 python3 -I -B scripts/sync_metrics.py --check
CUDA_VISIBLE_DEVICES="" PYTHONDONTWRITEBYTECODE=1 python3 -I -O -B scripts/sync_metrics.py --check
CUDA_VISIBLE_DEVICES="" PYTHONDONTWRITEBYTECODE=1 python3 -I -B -W error scripts/sync_metrics.py --check
```

---

## Repository Layout

| Path | Purpose |
|---|---|
| `index.html` | Semantic static shell, sticky telemetry navigation, Judge/Team view toggle, and SHA provenance drawer |
| `assets/css/style.css` | Scientific telemetry theme (responsive desktop & mobile layouts, reduced-motion & print rules) |
| `assets/js/app.js` | Runtime `./data/metrics.json` loader, KPI counter animation, section orchestration, and provenance cross-checks |
| `assets/js/charts.js` | Interactive SVG charts (directed synthesis topology graph, vertical/horizontal waterfalls, dual-axis GRPO curve) |
| `assets/js/matrices.js` | Interactive matrices & ledgers (`NO_FORCED_BRIDGE` walls, E2E parity, phase-shift, `R1–R5` anti-cheat, `OptiEquiv.lean`, rounds) |
| `scripts/sync_metrics.py` | Deterministic `3x -I -B` extractor & `--check` integrity gate reading sibling `wc-opti` & `wc-spec` repos |
| `data/metrics.json` | Canonical SHA-pinned telemetry payload consumed at runtime by the showcase frontend |

---

## Energy Efficiency Disclaimer

> *"Energy readings are not guaranteed to be consistent due to uncontrollable variables (thermal state, ambient temperature, fan curve, and dynamic power limits)."*
