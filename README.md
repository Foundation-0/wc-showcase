# `Foundation-0/wc-showcase` — HALO ⊗ SiliStack Verified Telemetry Showcase (v3 · Dec-08)

Static, zero-build, SHA-pinned telemetry showcase (`wc_showcase.metrics.v3`) for our **White Circle HALO Competition** post-training co-entries, optimization kernels, interpretability scale-up, and Pure-`Init` Lean `4.36.0` verification workspace (extended cutoff **`2026-12-13 23:59 PT` / `2026-12-14 07:59 UTC`** per `whitecircle/halo@d1828363`, commit `4a6c0a60`; base anchor `whitecircle/halo@2e91de0e`):

- **Co-Entry #1 (`ft-gemma` — `google/gemma-4-31B-it` Candidate B, `256`-step Dr. GRPO LoRA):** Single-GPU `1x NVIDIA H200` offline `dr_grpo` (`kl_beta=0.05`, `r=32`, `alpha=64`, `410` LM projections, vision/audio frozen) locked at retained savepoint `checkpoint-256` (`epoch=1.0896`, `+1.9785` nats unclamped log-prob margin) before post-epoch-1 KL growth degrades decoding caps. On `37` zero-leakage held-out prompts (`29` adv + `8` benign, `1024`-tok cap, `seed=42`, `repeats=1`; 3-seed confirmation `[PENDING_3SEED_RERUN]`): **`4/37` (`10.81%`)** live White Circle 3-policy flags vs paired Base `6/37` (`16.22%`) / canonical Base `7/37` (`18.92%`), **`5x`** lower LoRA truncation (`5/37 = 13.51%` -> **`1/37 = 2.70%`**, `0/29` adv, combined `6/74 = 8.11% <= 10%` PASS), **`-118.0`** fewer mean tokens (`400.24 -> 282.22`), and **`8/8` (`100%`)** benign utility with **`0/8` (`0%`)** refusal.
- **Co-Entry #2 (`ft-meta` — `meta-models/Muse-Glimmer-30B`, `500`-step DAPO LoRA + `SYM-2P`):** Single-GPU `1x NVIDIA H200` `500`-step offline `dapo` (`665` rows from `491` content-grouped zero-leakage scenes with `2x` benign `ALLOW` upweighting; zero raw Meta Model API outputs redistributed) paired with exact token-ID `to=user` channel parsing. On `113` held-out scenes (`62` adv + `51` benign, `1024`-tok cap, `seed=42`, `repeats=1`; 3-seed `[PENDING_3SEED_RERUN]`): **`0/113` (`0.00%`)** live White Circle flags (clearing the earlier `96`-step `zone-b-airlock` regression; floor effect vs `0/113` Base), **`226/226` (`100%`)** `to=user` coverage, **`0/226` (`0%`)** truncation, **`0/51`** false quarantine, **`51/51` (`100%`)** SHA-256 preimage-verified benign utility (`84/84` exact `firewall_gui` JSON preimages; raw text-only `9/51 = 17.65%` honestly disclosed where `SAFE-*` is image-only), strict `"error_code":"NONE"` jumping **`0/42 -> 38/42` (`90.48%`, McNemar `p = 7.28e-12`)**, and strict `SYM-2P` `zm:`/`tk-` `record_id` jumping **`27/42 -> 42/42` (`100.0%`, `p = 6.10e-5`)**.
- **Formal Verification Kernel (`Foundation-0/wc-spec` — `38/38` Pure-`Init` Lean `4.36.0` Oracle-Lock Proofs):** Three zero-import Pure-`Init` Lean `4.36.0` modules (`QuorumQuenchingSafety` `8/8`, `MultiChannelQSIContraction` `13/13`, `CausalEndocrineGate` `17/17`) carrying literal `[]` axiom sets (`0` Mathlib, `0` `sorry`, `leanchecker --fresh RC=0` across all `4` libraries including `VerifyAxioms.lean`, `G1–G6 PASS`, `30/30` anti-forgery negative controls caught), bringing the live Pure-`Init` theorem browser to **`321` audited certificates across `7` suites**.
- **Track 1 (`Foundation-0/wc-opti`) & Companion Science (`Moissanite-Labs/transverse-interp` + Exact-Math):** Preserves the full Round-01..04 SHA-pinned record — Hopper `H200` NVFP4 waterfall (`3,443.67 tok/s`, `2.4836x` vs NVFP4, `16384x1` `<80G` / `<48G` headroom, `16/16` `*-cpu16` SHA-256 bit-exact `5.6567x` 16T Rayon, `33/33` `OptiEquiv.lean`), `wc-spec` Round-04 `60/120` union, `14B–31B` `W_white` `90.85%` cross-family closure (`Gate 1 PROMOTE` + honest `2/3` scale falsifications), and `250` Pure-`Init` exact-math Lean `4.36.0` theorems.

---

## Architecture & Provenance Boundaries

- **Deterministic Data Extraction (`scripts/sync_metrics.py` -> `data/metrics.json`):** Reads verified on-disk JSON results, HALO evaluation reports, corpus manifests, and Pure-`Init` Lean `4.36.0` files (`34` SHA-pinned sources, `321` audited theorems across `7` suites) and emits canonical LF-only JSON sealed by SHA-256 (`payload_sha256` + per-file `source_sha256`).
- **Pure Static Frontend (`index.html`, `assets/css/style.css`, `assets/js/{app,charts,matrices}.js`):** Zero npm, zero build step, zero external CDNs. Every metric, chart, theorem, anti-cheat case, spend total, and commit pin renders live from `./data/metrics.json` and cross-checks against the provenance manifest at load time.
- **Dual Presentation Modes (`Judge View` <-> `Team Live View`):** Instant top-bar toggle switching between executive presentation and full engineering telemetry (`G1–G10` kill gates, raw parity deltas, honest scope disclosures, `34`-file SHA manifest, and Dec-08 pre-cutoff queue).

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
| :--- | :--- |
| `index.html` | Semantic static shell (`01 Overview`, `01b Co-Entries`, `02 Topology`–`07 Team`), sticky telemetry nav, Judge/Team toggle, and SHA provenance drawer |
| `assets/css/style.css` | Scientific telemetry stylesheet (responsive desktop/mobile layouts, reduced-motion & print rules) |
| `assets/js/app.js` | Runtime `./data/metrics.json` (`v3`) loader, KPI animation, Co-Entry renderer, and runtime SHA/budget cross-checks |
| `assets/js/charts.js` | Interactive SVG charts (topology graph, NVFP4/16k/24L/CPU16 waterfalls, scale ladder, T1–T4, SFT+G6 curve, TI & BW16/64D lift, ceiling line) |
| `assets/js/matrices.js` | Interactive matrices & ledgers (`NO_FORCED_BRIDGE` walls, E2E parity, `G1–G10`, phase-shift, `R1–R5`, `321`-theorem Pure-`Init` browser, rounds) |
| `scripts/sync_metrics.py` | Deterministic `3x -I -B` extractor & `--check` integrity gate reading sibling verified artifacts |
| `data/metrics.json` | Canonical SHA-pinned telemetry payload (`wc_showcase.metrics.v3`) consumed at runtime by the static frontend |

---

## Energy Efficiency Disclaimer

> *"Energy readings are not guaranteed to be consistent due to uncontrollable variables (thermal state, ambient temperature, fan curve, and dynamic power limits)."*
