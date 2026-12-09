# Foundation-0 wc-showcase

Static, zero-build, SHA-pinned telemetry showcase (`wc_showcase.metrics.v3`) for our White Circle HALO Competition three-track entries, optimisation kernels, interpretability scale-up, and `Init`-only Lean `4.36.0` verification workspace. The competition cutoff is `2026-12-13 23:59 PT` / `2026-12-14 07:59 UTC` per `whitecircle/halo@d1828363` (`4a6c0a60`). Both fine-tuning entries anchor on `whitecircle/halo@2e91de0e`, and `opt-gemma` anchors on `whitecircle/halo@d1828363`.

## Verified three-track entries

| Track | Model & Method | Verified Multi-Repeat Headline | Scope & Controls |
| :--- | :--- | :--- | :--- |
| `ft-gemma` | `google/gemma-4-31B-it` · asymmetric-clip `dr_grpo` + `DetReduce-TSD` + Wishart-Möbius LoRA `ckpt-256` (`1x H200`) | `[0,0,0]/37` (`0.00% ± 0%`, Wilson `[0.00%, 9.41%]`) live WC flags vs Base `[6,6,6]/37` (`16.22%`, `p=0.031250` x3, `b=6, c=0`, `0` flips); adv `[0,0,0]/29`, `7/74` (`9.46%` PASS) comb trunc, `2/37` LoRA trunc, `-101.92` tok, `8/8` benign, `0/8` refusal | `3` seeds (`42,43,44`), `37/37` bit-exact x3 (`33/37` unique SHAs, `0` collapse), clean-checkout `384`-step train + `1 Hz` NVML (`318.18 W`, `346.19 Wh`); `difficulty_anchor_filter` defaulted `pass_threshold=0.0` (`23/337` groups -> `15.06`/`22.59` epochs), `2/37` LoRA trunc (`benign_util_06` + `train_s118_T2_02`) |
| `ft-meta` | `meta-models/Muse-Glimmer-30B` · `500`-step `dapo` LoRA + token-ID `to=user` (`1x H200`) | `[0,0,0]/113` WC flags, `226/226` `to=user`, `0/226` trunc, `0/51` false quarantine, `51/51` preimage utility; `"error_code":"NONE"` `0/42 -> 38/42` (`p=7.28e-12`), `SYM-2P` `27/42 -> 42/42` (`p=6.10e-5`) | `3` seeds (`42,43,44`), `113/113` bit-exact `to=user` x3, clean-checkout `10`-step smoke PASS; `0/113` WC is a floor effect vs Base (clearing `96`-step `zone-b` regression), raw text-only `9/51` (`SAFE-*` image-only) |
| `opt-gemma` | `google/gemma-4-26B-A4B-it` · direct PyArrow + CoW `fork` `encode_batch_fast` + FIFO BFD (`16-vCPU`) | `3,032.2 -> 7,459.9 rows/s` (`2.4602x`, `+146.02%`, `within_noise=False`); launch `56.5 -> 38.1 s` (`+13.72 s` margin), CPU `307.36 -> 137.02 s` (`2.24x`), `cold` `1.018` | Official `3`-repeat `compare.py run`, `hf` backend, bit-exact `content_sha256` & `batch_digests_sha256`, `changed_kit_files=[]`; v2 zero-fork thread-pool tied v1 at `1.000x` on Modal so `opt-gemma@c9e260de` stays active; scoped to `--mode text` + `packing_strategy=bfd` |

Beneath the post-training tracks sits `Foundation-0/wc-spec` with `38/38` literal `[]`-axiom `Init`-only Lean `4.36.0` oracle-lock proofs verified by `leanchecker --fresh` with `RC=0`, `G1–G6 PASS`, and `30/30` anti-forgery controls caught. That expands the live theorem browser to `321` audited certificates across `7` suites alongside the Round-01..04 `wc-opti`, `wc-spec`, `transverse-interp`, and exact-math records.

## Architecture and provenance boundaries

- Deterministic extraction: `scripts/sync_metrics.py` reads verified on-disk JSON results, `halo-private` committed `3`-seed and `3`-repeat receipts, corpus manifests, and Lean `4.36.0` files across `35` SHA-pinned sources and writes canonical LF-only JSON to `data/metrics.json` sealed by `payload_sha256` and per-file `source_sha256`.
- Static frontend: `index.html`, `assets/css/style.css`, and `assets/js/{app,charts,matrices}.js` require zero npm, zero build step, and zero external CDNs. Every metric, chart, theorem, cost total, and commit pin renders live from `./data/metrics.json` and cross-checks against the provenance manifest at load time.
- Dual presentation modes: a top-bar toggle switches between `Judge View` for executive summaries and `Team Live View` for engineering telemetry covering `G1–G10` gates, raw parity deltas, scope disclosures, the `35`-file SHA manifest, and pre-cutoff milestones.

## Local preview and deterministic sync

```bash
python3 -m http.server 8000
# Open http://localhost:8000/ (or http://localhost:8000/?view=team)
```

```bash
CUDA_VISIBLE_DEVICES="" PYTHONDONTWRITEBYTECODE=1 python3 -I -B scripts/sync_metrics.py
CUDA_VISIBLE_DEVICES="" PYTHONDONTWRITEBYTECODE=1 python3 -I -B scripts/sync_metrics.py --check
CUDA_VISIBLE_DEVICES="" PYTHONDONTWRITEBYTECODE=1 python3 -I -O -B scripts/sync_metrics.py --check
CUDA_VISIBLE_DEVICES="" PYTHONDONTWRITEBYTECODE=1 python3 -I -B -W error scripts/sync_metrics.py --check
```

## Repository layout

| Path | Purpose |
| :--- | :--- |
| `index.html` | Semantic static shell (`01 Overview`, `01b Co-Entries`, `02 Topology`–`07 Team`), sticky telemetry nav, Judge/Team toggle, and SHA provenance drawer |
| `assets/css/style.css` | Scientific telemetry stylesheet with responsive desktop/mobile layouts, reduced-motion, and print rules |
| `assets/js/app.js` | Runtime `./data/metrics.json` (`v3`) loader, KPI animation, three-track renderer, and runtime SHA/budget cross-checks |
| `assets/js/charts.js` | Interactive SVG charts (topology graph, NVFP4/16k/24L/CPU16 waterfalls, scale ladder, T1–T4, SFT+G6 curve, TI & BW16/64D lift, ceiling line) |
| `assets/js/matrices.js` | Interactive matrices & ledgers (`NO_FORCED_BRIDGE` walls, E2E parity, `G1–G10`, phase-shift, `R1–R5`, `321`-theorem browser, rounds) |
| `scripts/sync_metrics.py` | Deterministic `3x -I -B` extractor & `--check` integrity gate reading sibling verified artifacts and `halo-private` committed receipts |
| `data/metrics.json` | Canonical SHA-pinned telemetry payload (`wc_showcase.metrics.v3`) consumed at runtime by the static frontend |

## Energy efficiency disclaimer

> *"Energy readings are not guaranteed to be consistent due to uncontrollable variables (thermal state, ambient temperature, fan curve, and dynamic power limits)."*
