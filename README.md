# Foundation-0 wc-showcase

Static, zero-build, SHA-pinned telemetry viewer and technical playbook repository for our White Circle HALO Competition results, Hopper GPU kernel suite, fine-tuning root-cause diagnostics, Wishart pullback geometry, and `Init`-only Lean `4.36.0` verification workspace.

The competition cutoff is `2026-12-13 23:59 PT` / `2026-12-14 07:59 UTC` (`whitecircle/halo@4a6c0a60`). All optimization branches anchor on `whitecircle/halo@f46dfdbb` (`v1.3.1`, `hopper-1.3.1`), while banked fine-tuning champions stay on `whitecircle/halo@2e91de0e` (`v1.3.0`) while Wave-2 promotion runs finish.

## Dec-10 Sprint Highlights

| Domain | Verification Tier | Headline Verified Result | Scope & Controls |
| :--- | :--- | :--- | :--- |
| **CPU16 C11 Engine (`7` tracks)** | **Official 3-Rep `compare.py PASS`** | **`25.4844x` geomean (`+2,448.44%`)** across `opt-{hf,gemma,meta,gpt-oss,nemotron,mistral,inkling}` (`23.79x–27.40x`; peak `95,877 rows/s`; `6.23x` above `4.09x` public bar) | Engine `16032847` (`halo/data/**` only), `56/56` bit-exact digests, `1,112,064/1,112,064` Unicode scalars, `1,128` CPU subtests, `0` new deps, `kit_diff=[]`, `$2.36` Modal |
| **`opt-hf` H200 GPU GRPO** | **Official 3-Rep `compare.py PASS`** | **`2.2302x` (`+123.02%`)** geomean (`7.55 -> 16.8 samples/s/GPU`; **`2.982x`** at `6k x 8`, `1.668x` at `6k x 1`) | `feat/opt-hf-grpo-gpu@cb84b2e3`, varlen FA3 + `GrpoTreePlan` + SM90 `AdamWBF16` + deferred clip, `398/398` update parity, `281` CPU + `4` GPU tests, `kit_diff=[]` |
| **`opt-gemma` 2x H200 GPU SFT** | **Official `1k` PASS + Multi-Len Live** | **`1.039x` official `1024x1`** (`-1.4 GiB`, `7/7` checks green, `0` waiver) · **`1.225x` warm `4096x1`** (`-4.92 GiB`, `4.31x` SM90 AdamWBF16, `22.3x` chunked softcap CE, `1.62x` `D=512` FA) | `feat/opt-gemma-gpu@f93694ad`, `254/254` CPU tests, `kit_diff=[]`, `scan 0/0`; multi-length 3-repeat sweep (incl. `8k` OOM unlock test) running |
| **`opt-meta` 1x H200 GPU SFT** | **H200 3-Pt Preview · 12-Pt Sweep Live** | **`1.410x` (`+41.0%`)** 3-pt geomean (`1k` `1.663x`, `4k` `1.366x`, `16k` `1.235x`) & **`-22.4 GiB`** peak HBM (`111.8 -> 89.4 GiB`) | `feat/opt-meta-sft-gpu@5ef78c54`, chunked `202k`-vocab scaled-softcap head + centered sandwich norms + fused SwiGLU, `53` CPU + `4` CUDA tests; full 12-pt x 3-rep sweep live |
| **`opt-inkling` 1x H200 GPU SFT** | **H200 Preview · 12-Pt Sweep Live** | **`1.354x` (`+35.4%`)** 3-pt geomean, **`-29.7 GiB`** (`8k x 2`), & **`32k x 1` OOM unlock** (`2,781 tok/s` at `107.4 GiB`) | `feat/opt-inkling-sft-gpu@0857d954`, bitwise-exact NVFP4/MXFP8 `K=1152` dequant (`max_diff=0.0`) + two-tier `DynamicFrozenBankCache`, `111` CPU + `5` CUDA tests; full 12-pt x 3-rep sweep live |
| **Zero-Overlap CPU16 + GPU Fusion** | **Verified Disjoint Surfaces** | **`0` overlapping files** between `opt-c11-bpe-v2` (`halo/data/**`) and all 4 GPU branches (`halo/{kernels,models,optimizers,trainers}/**`) | Clean merge stacks `25.48x` CPU preprocessing onto GPU step-time wins, escaping the `85/100` CPU-only rubric cap |
| **FT Diagnostics, Wishart `GI-4` & Lean** | **Diagnostics Verified · Runs Live** | `ft-meta`: **`41/42` (`97.62%`) `NONE`** (`u2`) + `ctl_bom_055` 100% cured (`u2b`, `680`-step run live for `42/42`); `ft-gemma`: **`50/50` verifiable util**, `0/50` ref, `min_log_prob=-3.0` cliff proved (`-8.0` run live); `GI-4` peak at `a_rel=0.05` (`3.93x`/`2.67x` KL) | Banked `v1.3.0` champions (`ft-gemma@6205d699` `0/37` WC, `ft-meta@05026d5c` `38/42` `NONE`) remain intact; `38/38` `[]`-axiom Oracle-Lock + `321` audited Pure-`Init` Lean `4.36.0` certs live |
| **Partner Integrations (`4/4`)** | **Verified Live & Receipts** | **`modal`** (H200 + CPU16), **`white-circle`** (`2,022+` calls, `10/s`), **`nebius`** (`6,483` OK calls, `$6.3627`, `2,205` Lean items), **`baseten`** (`3` gVisor microVMs, `0.45s` boot) | Reproducible receipts, clean teardown, zero leaked credentials |

## Technical & Cross-Project Transfer Playbooks

- [Interactive Judge Telemetry (`index.html`)](index.html): zero-CDN static frontend rendering the Dec-10 Executive Impact Strip, interactive 11-track CPU16/GPU Benchmark Explorer (filterable/sortable table and inline SVG charts), HALO vs Industry Impact comparison, interactive 4-layer Architecture Interlock SVG, and Cross-Project Transfer Lineage alongside the SHA-pinned `v3` provenance archive.
- [`docs/BREAKTHROUGHS_AND_ARCHITECTURE.md`](docs/BREAKTHROUGHS_AND_ARCHITECTURE.md): engineering and mathematical reference for the 10-TU C11 BPE/DFA/Snappy/BFD engine, all four Hopper GPU kernel suites (including falsified kernels dropped after H200 profiling), fine-tuning root-cause cures, real-weight `GI-4` Wishart pullback geometry, `Init`-only Lean `4.36.0` certificates, and partner infrastructure recipes.
- [`docs/PROCESS_AND_VERIFICATION.md`](docs/PROCESS_AND_VERIFICATION.md): repeatable verification methodology covering zero-shared-code bit-exact digest oracles, compiler-IR PTX/TTGIR checks, `kit_diff=[]` submission hygiene, disjoint CPU/GPU branch composition, expectation-mismatch inversion, and scope separation.
- [`docs/CROSS_PROJECT_TRANSFER_PLAYBOOK.md`](docs/CROSS_PROJECT_TRANSFER_PLAYBOOK.md): bare-operator transfer matrix (`Operator -> Source Proof -> Target Project -> Adaptation -> Falsification Gate`) mapping each HALO operator into `Moissanite-Labs/hone`, `SiliQuant`/`PC-WSC`, `SiliKernels`, `Weft`, and `Aletheia`.

## Wave-2 Single-File Hot-Swap & Local Preview

All Dec-10 interactive charts, tables, and impact cards read dynamically from [`data/dec10_sprint.json`](data/dec10_sprint.json). When Wave-2 official 12-point GPU sweeps (`opt-inkling`, `opt-meta`, `opt-gemma`) and final fine-tuning or `GI-4` receipts land, update only `data/dec10_sprint.json`; no edits to `index.html`, `assets/css/style.css`, or `assets/js/dec10_sprint.js` are needed.

```bash
python3 -m http.server 8000
# Open http://localhost:8000/ (or http://localhost:8000/?view=team)
```

```bash
# Verify JS syntax and sprint telemetry JSON
node --check assets/js/app.js assets/js/charts.js assets/js/matrices.js assets/js/dec10_sprint.js
python3 -m json.tool data/dec10_sprint.json > /dev/null
```

## Repository Layout

| Path | Purpose |
| :--- | :--- |
| `index.html` | Zero-CDN static frontend (`01 Overview` + Dec-10 Impact Strip, `01a Sprint Benchmarks`, `01b Impact & Interlock`, `01c Transfer Lineage`, `01d Co-Entries`, `02 Topology`–`07 Team`) |
| `data/dec10_sprint.json` | Single-file Wave-1/Wave-2 hot-swappable telemetry manifest for all Dec-10 benchmarks, diagnostics, partners, and transfer cards |
| `data/metrics.json` | Canonical SHA-pinned historical `v3` telemetry payload (`41` sources, `19` reconciled rounds, `321` Lean `4.36.0` certificates) |
| `assets/js/dec10_sprint.js` | Interactive renderer for the Dec-10 Impact Strip, CPU16/GPU SVG charts, filterable/sortable 11-track table, 4-layer Interlock SVG, and Transfer Lineage |
| `assets/js/{app,charts,matrices}.js` | Core telemetry orchestrator, zero-dep SVG primitives, sortable tables, topology graph, and SHA provenance drawer |
| `assets/css/style.css` | Dark telemetry stylesheet (responsive, accessible, reduced-motion & print rules, zero external fonts/CDNs) |
| `docs/BREAKTHROUGHS_AND_ARCHITECTURE.md` | Technical reference for all C11, Hopper GPU, FT, Wishart `GI-4`, Lean `4.36.0`, and partner results |
| `docs/PROCESS_AND_VERIFICATION.md` | Verification oracles, clean-diff gates, disjoint composition, and expectation-mismatch inversion methodology |
| `docs/CROSS_PROJECT_TRANSFER_PLAYBOOK.md` | Exact-operator transfer playbook for `hone`, `SiliQuant`/`PC-WSC`, `SiliKernels`, `Weft`, and `Aletheia` |
| `scripts/sync_metrics.py` | Deterministic `3x -I -B` extractor & `--check` integrity gate for `data/metrics.json` |

## Energy Efficiency Disclaimer

> *"Energy readings are not guaranteed to be consistent due to uncontrollable variables (thermal state, ambient temperature, fan curve, and dynamic power limits)."*
