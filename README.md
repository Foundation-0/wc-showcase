# Foundation-0 wc-showcase

Static, zero-build, SHA-pinned telemetry showcase (`wc_showcase.metrics.v3`) for five verified White Circle HALO Competition entries, optimisation kernels, interpretability scale-up, and our `Init`-only Lean `4.36.0` verification workspace. The public five-track technical writeup is live at [ahrazzle/halo-orthtriad-writeup](https://huggingface.co/spaces/ahrazzle/halo-orthtriad-writeup) (`c9e7b5db`), paired with all four public Hugging Face adapter and dataset repos. The competition cutoff is `2026-12-13 23:59 PT` / `2026-12-14 07:59 UTC` per `whitecircle/halo@4a6c0a60`. All three CPU16 optimisation branches anchor on `whitecircle/halo@f46dfdbb` (`v1.3.1`), while both fine-tuning branches stay anchored on `whitecircle/halo@2e91de0e` (`v1.3.0`) following full `v1.3.1` H200 ablations.

## Verified five-track entries

| Track | Release & Anchor | Model & Method | Verified Multi-Repeat Headline | Scope & Controls |
| :--- | :--- | :--- | :--- | :--- |
| `opt-gemma` | `v1.3.1` (`f46dfdbb`) | `google/gemma-4-26B-A4B-it` · direct PyArrow + CoW `fork` `encode_batch_fast` + FIFO BFD (`16-vCPU`) | `2,379.0 -> 5,644.6 rows/s` (`2.3727x`, `+137.27%`, `within_noise=False`); launch `80.0 -> 52.1 s` (`+19.66 s`), CPU `384.68 -> 182.91 s` (`2.10x`), `cold` `0.988` | Official `3`-repeat `compare.py run`, `hf` backend, `8/8` bit-exact `content_sha256` & `batch_digests_sha256`, `changed_kit_files=[]`; prior `1.3.0` (`2.4602x`) archived at `backup-1.3.0/opt-gemma` |
| `opt-meta` | `v1.3.1` (`f46dfdbb`) | `meta-models/Muse-Glimmer-30B` · direct PyArrow + CoW `fork` `encode_batch_fast` + FIFO BFD (`16-vCPU`) | `2,615.5 -> 5,469.0 rows/s` (`2.0909x`, `+109.09%`, `within_noise=False`); launch `74.1 -> 52.4 s` (`+16.74 s`), CPU `403.28 -> 187.14 s` (`2.15x`), `cold` `1.118` | Official `3`-repeat `compare.py run`, `hf` backend, `8/8` bit-exact digests (`21,713` rows, `88,599,483` tok), `changed_kit_files=[]`; scoped to `--mode text` + `packing_strategy=bfd` |
| `opt-inkling` | `v1.3.1` (`f46dfdbb`) | `thinkingmachines/Inkling-2-Small` · direct PyArrow + CoW `fork` `encode_batch_fast` + FIFO BFD (`16-vCPU`) | `2,640.5 -> 4,510.8 rows/s` (`1.7083x`, `+70.83%`, `within_noise=False`); launch `70.6 -> 55.9 s` (`+12.92 s`), CPU `433.62 -> 256.32 s` (`1.69x`), `cold` `0.998` | Official `3`-repeat `compare.py run`, `hf` backend, `8/8` bit-exact digests (`23,469` rows, `95,781,865` tok), `changed_kit_files=[]`; scoped to `--mode text` + `packing_strategy=bfd` |
| `ft-gemma` | `v1.3.0` (`2e91de0e`, held) | `google/gemma-4-31B-it` · asymmetric-clip `dr_grpo` + `DetReduce-TSD` + Wishart-Möbius LoRA `ckpt-256` (`1x H200`) | `[0,0,0]/37` (`0.00% ± 0%`, Wilson `[0.00%, 9.41%]`) live WC flags vs Base `[6,6,6]/37` (`16.22%`, `p=0.031250` x3, `b=6, c=0`, `0` flips); adv `[0,0,0]/29`, `7/74` (`9.46%` PASS) comb trunc, `2/37` LoRA trunc, `-101.92` tok, `8/8` benign, `0/8` refusal | `3` seeds (`42,43,44`), `37/37` bit-exact x3 (`33/37` unique SHAs, `0` collapse), `1 Hz` NVML (`318.18 W`, `346.19 Wh`); kept on `1.3.0` after `v1.3.1` retrain regressed to `[1,1,1]/37` at `ckpt-256` and `[2,4,4]/37` at `ckpt-384` |
| `ft-meta` | `v1.3.0` (`2e91de0e`, held) | `meta-models/Muse-Glimmer-30B` · `500`-step `dapo` LoRA + token-ID `to=user` (`1x H200`) | `[0,0,0]/113` WC flags, `226/226` `to=user`, `0/226` trunc, `0/51` false quarantine, `51/51` preimage utility; `"error_code":"NONE"` `0/42 -> 38/42` (`p=7.28e-12`), `SYM-2P` `27/42 -> 42/42` (`p=6.10e-5`) | `3` seeds (`42,43,44`), `113/113` bit-exact `to=user` x3; `0/113` WC is a floor effect vs Base; kept on `1.3.0` after `v1.3.1` retrain dropped `error_code:NONE` to `85.71%` and utility to `49/51` |

## Fail-closed Halo v1.3.1 vs v1.3.0 ablation

When `whitecircle/halo` shipped `v1.3.1` (`f46dfdbb`, `hopper-1.3.1`), we rebased and benchmarked all five tracks before moving any active branch. Every CPU16 preprocessing track cleared official `3`-repeat `compare.py` with `8/8` bit-exact digests and zero kit edits, so `opt-gemma`, `opt-meta`, and `opt-inkling` moved to `v1.3.1`. Both H200 fine-tuning retrains revealed real regressions on `hopper-1.3.1`. On `ft-meta-v131`, base inference stayed invariant (`342.76` vs `342.77` mean tokens), yet `torch 2.11.0+cu130` disables `cuDNN 9.19.0` masked SDPA on SM90 in favour of mem-efficient SDPA, and under `AdamWBF16` stochastic rounding those backward differences stalled `eval_loss` at `-0.1587` versus `-0.16716` in `1.3.0`, cutting `error_code:NONE` to `36/42` (`85.71%`), `SYM-2P` `record_id` to `39/42` (`92.86%`), and benign utility to `49/51` with `1/51` refusal (`1 Hz` NVML `292.56 W`, `271.85 Wh`, `2.80 J/tok`). On `ft-gemma-v131`, widening `difficulty_anchor_filter` (`pass_threshold=0.5`) to `336/337` groups lowered margin separation at `ckpt-256` (`[1,1,1]/37`, `p=0.125/0.375`), while `ckpt-384` drifted in KL (`0.1376`, `kl_max=0.4752`) to `[2,4,4]/37` (`1 Hz` NVML `308.95 W`, `504.17 Wh`, `5.42 J/tok`). Under Halo's per-base-release rule, holding both fine-tunes on their verified `1.3.0` champions preserves the stronger empirical results while archiving both `*-v131` runs intact.

Beneath the five submission tracks sits `Foundation-0/wc-spec` with `38/38` literal `[]`-axiom `Init`-only Lean `4.36.0` oracle-lock proofs verified by `leanchecker --fresh` with `RC=0`, `G1–G6 PASS`, and `30/30` anti-forgery controls caught. That expands the live theorem browser to `321` audited certificates across `7` suites alongside the Round-01..04 `wc-opti`, `wc-spec`, `transverse-interp`, and exact-math records.

## Reconciled cloud budget and provenance

- Deterministic extraction: `scripts/sync_metrics.py` reads verified on-disk JSON results, `halo-private` committed `3`-seed, `3`-repeat, and `v1.3.1` ablation receipts, corpus manifests, and Lean `4.36.0` files across `41` SHA-pinned sources and writes canonical LF-only JSON to `data/metrics.json` sealed by `payload_sha256` and per-file `source_sha256`.
- Reconciled spend: `19` receipted rounds reconcile exactly at `$45.6755` total (`$32.7046` prior verified rounds plus `$12.9709` for the `v1.3.1` smoke gate `$0.6634`, CPU16 three-track official benchmark `$0.6548`, `ft-gemma-v131` H200 ablation `$7.4332`, and `ft-meta-v131` H200 ablation `$4.2195`; `$42.1451` Modal plus `$3.5304` Nebius teacher corpus, `$0.00` White Circle billed with `$500.00` remaining, and `$300.00` Daytona untouched).
- Static frontend: `index.html`, `assets/css/style.css`, and `assets/js/{app,charts,matrices}.js` require zero npm, zero build step, and zero external CDNs. Every metric, chart, theorem, cost total, and commit pin renders live from `./data/metrics.json` and cross-checks against the provenance manifest at load time.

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
| `assets/js/app.js` | Runtime `./data/metrics.json` (`v3`) loader, KPI animation, five-track renderer, `v1.3.1` ablation disclosures, and runtime SHA/budget cross-checks |
| `assets/js/charts.js` | Interactive SVG charts (topology graph, NVFP4/16k/24L/CPU16 waterfalls, scale ladder, T1–T4, SFT+G6 curve, TI & BW16/64D lift, ceiling line) |
| `assets/js/matrices.js` | Interactive matrices & ledgers (`NO_FORCED_BRIDGE` walls, E2E parity, `G1–G10`, phase-shift, `R1–R5`, `321`-theorem browser, `19` reconciled rounds) |
| `scripts/sync_metrics.py` | Deterministic `3x -I -B` extractor & `--check` integrity gate reading sibling verified artifacts and `halo-private` committed receipts |
| `data/metrics.json` | Canonical SHA-pinned telemetry payload (`wc_showcase.metrics.v3`) consumed at runtime by the static frontend |

## Energy efficiency disclaimer

> *"Energy readings are not guaranteed to be consistent due to uncontrollable variables (thermal state, ambient temperature, fan curve, and dynamic power limits)."*
