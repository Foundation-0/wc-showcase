# `Foundation-0/wc-showcase` — HALO ⊗ SiliStack Interactive Scientific Showcase (v2 · Round 03)

Static, zero-build, SHA-pinned telemetry showcase (`wc_showcase.metrics.v2`) for our White Circle HALO Competition Round-03 engineering, interpretability scale-up, and Pure-`Init` Lean `4.36.0` verification workspace:

- **Track 1 (`Foundation-0/wc-opti` @ `76fdabce26e2`, Blinded R2 PASS `0|0|3`, `72/72` mutate):** Live Hopper `H200` NVFP4 stacked waterfall (`3,443.67 tok/s`, `2.4836x` vs NVFP4 / `1.2637x` vs BF16, `3.0563x` 2-pt NVFP4 geomean), `16384x1` `<80G` / `<48G` VRAM unlock (`-57.72 GiB` full / `-79.70 GiB` Tier-0, `-32.07 GiB` @ `8192x1`), `-52.82%` whole-run NVML J/step (`4.989 tok/J`), cured `K=1152` fused Triton dequant (`11.930x`, `Δ=0.0`), real 24L Kirchhoff lifecycle (`57.222x`), `Qwen3-4B` `P3` GRPO tree (`1.560x`, `0.0` sibling leak), `16/16` `*-cpu16` SHA-256 bit-exact direct sweep (`5.6567x` 16T Rayon), and `33/33` Pure-`Init` Lean `4.36.0` equivalence certificates (`OptiEquiv.lean`).
- **Track 2 (`Foundation-0/wc-spec` @ `dfaac9edc93d`, Blinded R2 PASS `0|0|5`, `61/61` mutate, `153/153` zero-escape):** `google/gemma-4-31B-it` Stage-3 specialization jumping `7 -> 40/120` `1`-turn `pass@1` (`33.3%`, SFT diag `42/120`), `15 -> 44/120` `pass@4` (`36.7%`, `p=1e-5`), and `20 -> 53/120` `2`-turn `Riccati K=2 REPL` (`44.2%`, `p=3e-6`; explicitly qualified as 2-turn compiler-feedback REPL vs `DeepSeek-V4.1-Flash` `50/120` 1-turn direct `pass@1`), union `55/120` (`45.8%`), `T3=24/30` (`80%`), `T4=12/30` (`40%`), `GaugeWhitenedActGRA` (`qr=7.72e-8`, `99.89%` module act reduction, `54.04 GiB` free VRAM), live `G6 HALT_GOODHART` save at GRPO step 3, and zero-leak `8,459` base + `704` live-verified teacher/repair corpus.
- **Companion Science (`Moissanite-Labs/transverse-interp` @ `e8dc896e54bd`, Blinded R2 PASS `0|0|8` & Exact-Math Breakthroughs):** `14B–31B` `W_white` `90.85%` mean cross-family alignment (`Gate 1 PROMOTE`), honest `FALSIFIED_AT_SCALE` natural ablation on `0`-KV-sharing `26B/31B` (`Gate 2`), `Had.16.3` `3/3` covariance spectral drift wins (`-14.2% / -34.7% / -31.1%`), exact `0.0` BF16 orthogonality for `H4/H16/Had163` vs `H8_norm = 6.04e-4`, plus **`250` brand-new Pure-`Init` Lean `4.36.0` theorems** (`58` `BW_16^int <-> H_16` R3 `0|0|0`, `102` `(1/2) H_4 (x) Had.16.3` 64D lift R2 `0|0|2` with `98.085%` outlier SQNR closure & `-9.525%` drift, `90` clean-room `0M+8S` Jacobi + Weber-8 + Vieta R2 `0|0|3`) and the `arXiv:2602.12266v3` exact weak-value ceiling (`-100.263391 < 104`).

---

## Architecture & Provenance Boundaries

- **Deterministic Data Extraction (`scripts/sync_metrics.py` → `data/metrics.json`):**
  Reads only verified on-disk JSON results, corpus manifests, and Pure-`Init` Lean `4.36.0` files (`25` SHA-pinned sources, `283` audited theorems across `4` suites) and emits canonical LF-only JSON pinned by SHA-256 (`payload_sha256` + per-file `source_sha256`).
- **Pure Static Frontend (`index.html`, `assets/css/style.css`, `assets/js/{app,charts,matrices}.js`):**
  Zero npm, zero build tools, zero external CDNs. Every rendered figure, chart series, theorem, anti-cheat case, spend total, and commit reference loads dynamically at runtime from `./data/metrics.json`.
- **Dual Presentation Modes (`Judge View` ↔ `Team Live View`):**
  Instant top-bar toggle switching between an executive Judge presentation and full Team engineering telemetry (`G1–G10` gates, raw parity deltas, honest disclosures, `25`-file SHA provenance manifest, and Round-04 milestone queue).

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
| `index.html` | Semantic static shell (`01 Overview`–`07 Team`), sticky telemetry nav, Judge/Team view toggle, and SHA provenance drawer |
| `assets/css/style.css` | Scientific telemetry theme (responsive desktop & mobile layouts, reduced-motion & print rules) |
| `assets/js/app.js` | Runtime `./data/metrics.json` (`v2`) loader, KPI counter animation, section orchestration, and SHA cross-checks |
| `assets/js/charts.js` | Interactive SVG charts (topology graph, NVFP4/16k/24L/CPU16 waterfalls, scale ladder, T1–T4, SFT+G6 curve, TI & BW16/64D lift, ceiling number line) |
| `assets/js/matrices.js` | Interactive matrices & ledgers (`NO_FORCED_BRIDGE` walls, E2E parity, `G1–G10`, phase-shift, `R1–R5`, `283`-theorem Pure-`Init` browser, rounds) |
| `scripts/sync_metrics.py` | Deterministic `3x -I -B` extractor & `--check` integrity gate reading sibling verified artifacts |
| `data/metrics.json` | Canonical SHA-pinned telemetry payload (`wc_showcase.metrics.v2`) consumed at runtime by the showcase frontend |

---

## Energy Efficiency Disclaimer

> *"Energy readings are not guaranteed to be consistent due to uncontrollable variables (thermal state, ambient temperature, fan curve, and dynamic power limits)."*
