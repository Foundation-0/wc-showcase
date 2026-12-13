# Foundation-0 wc-showcase

Static, zero-build, SHA-pinned telemetry viewer and technical playbook repository for our White Circle HALO Competition results, Hopper GPU kernel suite, fine-tuning telemetry, real-weight Wishart pullback geometry, and `Init`-only Lean `4.36.0` verification workspace. This repository is public telemetry and documentation, not a competition submission itself.

The competition cutoff is `2026-12-13 23:59 PT` / `2026-12-14 07:59 UTC` (`whitecircle/halo@4a6c0a60`). All 11 optimization tracks (7 CPU16 and 4 H200 GPU) plus promoted `ft-meta` anchor on `whitecircle/halo@f46dfdbb` (`v1.3.1`, `hopper-1.3.1`), while `ft-gemma` stays fail-closed on verified `whitecircle/halo@2e91de0e` (`v1.3.0`) after our 3-run `v1.3.1` RL phase map.

## Final Verified Sprint Scoreboard

| Domain | Verification Tier | Headline Verified Result | Scope & Controls |
| :--- | :--- | :--- | :--- |
| **CPU16 C11 Engine (`7` tracks)** | **Official 3-Rep `compare.py PASS`** | **`25.4844x` geomean (`+2,448.44%`)** across `opt-{hf,gemma,meta,gpt-oss,nemotron,mistral,inkling}` (`23.79x–27.40x`; peak `95,877 rows/s`; `6.23x` above `4.09x` public bar) | Engine `16032847` (`halo/data/**` only), `56/56` bit-exact digests, `1,112,064/1,112,064` Unicode scalars, `1,128` CPU subtests, `0` new deps, `kit_diff=[]`, `$2.36` Modal |
| **`opt-hf` 1x H200 GPU GRPO** | **Official 3-Rep `compare.py PASS`** | **`2.2302x` (`+123.02%`)** geomean (`7.55 -> 16.8 samples/s/GPU`; **`2.982x`** at `6k x 8`, `1.668x` at `6k x 1`) | `feat/opt-hf-grpo-gpu@cb84b2e3`, varlen FA3 + `GrpoTreePlan` + SM90 `AdamWBF16` + deferred clip, `398/398` update parity, `281` CPU + `4` GPU tests, `kit_diff=[]` |
| **`opt-meta` 1x H200 GPU SFT** | **Official 12-Pt 3-Rep `compare.py PASS`** | **`1.3312x` (`+33.12%`, `9/9` outside noise)**, **`-34.0 GiB`** peak HBM (`4k x 5`), & **`32k x 1` OOM unlock** (`2,910.5 tok/s @ 91.6 GiB`, `3/3`) | `feat/opt-meta-sft-gpu@a8bbc0d5`, chunked `202k` softcap head + sandwich norms + fused SwiGLU, `87` launches, `63/63` checks, `728/728` params, `kit_diff=[]`, `scan 0/0` |
| **`opt-inkling` 1x H200 GPU SFT** | **Official 12-Pt 3-Rep `compare.py PASS`** | **`1.2918x` (`+29.18%`, `9/9` outside noise)**, **`-40.7 GiB`** peak HBM (`4k x 5`), & **`32k x 1` OOM unlock** (`2,776.0 tok/s @ 112.0 GiB`, `3/3`) | `feat/opt-inkling-sft-gpu@e431910c`, bitwise-exact NVFP4/MXFP8 `K=1152` dequant + two-tier `DynamicFrozenBankCache`, `87` launches, `63/63` checks, `240/240` params, `kit_diff=[]`, `scan 0/0` |
| **`opt-gemma` 2x H200 GPU SFT** | **Official 3-Pt 3-Rep `21/21 PASS`** | **`1.0228x` raw / `1.000x` judged** (`1k` `1.027x`, `2k` `1.039x`, `4k` `1.003x`, **`-4.28 GiB`**) + opt-in **`8192x1` head-only fit unlock** (`5,777.1 tok/s`, `3/3`) | `feat/opt-gemma-gpu@9e602bd0` (parity fix `f91540bc`), `4.31x` SM90 AdamWBF16, `22.3x` softcap CE, `1.62x` `D=512` FA; isolated 1-ULP BF16 router-tie shift, `kit_diff=[]`, `scan 0/0` |
| **Zero-Overlap CPU16 + GPU Fusion** | **Verified Disjoint Surfaces** | **`0` overlapping files** between `opt-c11-bpe-v2` (`halo/data/**`) and all 4 GPU branches (`halo/{kernels,models,optimizers,trainers}/**`) | Clean merge stacks `25.48x` CPU preprocessing onto official GPU step-time wins, escaping the `85/100` CPU-only rubric cap |
| **`ft-meta` & `ft-gemma` Alignment** | **`PROMOTE_131` & Fail-Closed `HOLD_130`** | `ft-meta`: **`41/42` (`97.62%`, `+7.14 pp` vs `38/42`; no paired p-value claimed) `NONE`**, `42/42` `SYM-2P`, `51/51` util, `0/51` ref, `[0,0,0]/113` WC, `0.704 J/tok`; `ft-gemma`: `HOLD_130` (`0/37` WC) + 3-run `n=150` RL phase map | `ft-meta-v131-u2@b60c83e9` (`678` live WC calls, `0/226 x3` trunc); `ft-gemma` proved two-sided `min_log_prob` stability window (`-3.0` clip vs `-8.0` fluency collapse) |
| **`30B/31B` `GI-4` Wishart & Lean `4.36.0`** | **Verified Real-Weight + `leanchecker RC=0`** | `30B L36`: `22.2x` stability, `2.62x/9.95x` KL (`Holm p=0.0036`), `79.53°` angle; `31B L42`: `3.69x` unsafe/util shift selectivity (`Holm p=0.0036`); **`21/21` `[]`-axiom Lean theorems** | `GI4_WISHART_CERT_V131_DEC10.json` (`a17b2a7c`) + `WishartPullbackCert.lean` (`413fdd89`, `21/21 []`, `leanchecker --fresh RC=0`) alongside `38/38` Oracle-Lock certs |
| **Partner Integrations (`4/4`)** | **Verified Live & Receipts** | **`modal`** (H200 + CPU16), **`white-circle`** (`198,660` live events, `$496.65` / `99.33%` notional, `$3.35` safety reserve, `5` modalities, `4` metrics, `125/125` DAGs), **`nebius`** (`6,483` OK calls, `$6.3627`, `2,205` Lean items), **`baseten`** (`3` gVisor microVMs, `0.45s` boot) | Reproducible receipts, clean teardown, zero leaked credentials |

## Public Submissions & Live Artifacts

Three H200 optimization branches are live on the public competition fork (`final_review: true`), verified on clean-image `hopper-1.3.1` alongside the public writeup Space and open LoRA adapters. `opt-gemma`, `ft-gemma`, and `ft-meta` stay decoupled (`final_review: false`) until exact adapter, dataset, writeup, and manifest agree end to end; private archive receipts are marked as not publicly accessible rather than linked to unrelated roots.

- **Public HALO Fork:** [`ahrazzle/halo`](https://github.com/ahrazzle/halo) (`competition` base `f46dfdbb`)
  - [`opt-hf`](https://github.com/ahrazzle/halo/tree/opt-hf) (`d77d8385`): `qwen3-4b-offline-grpo-1gpu` — `2.3537x` clean H200 speedup (`398/398` params, `final_review: true`)
  - [`opt-meta`](https://github.com/ahrazzle/halo/tree/opt-meta) (`6e3f67a9`): `muse-glimmer-30b-sft-lora-1gpu` — `1.3494x` clean H200 speedup, `-27.8 GiB`, `32k` unlock (`63/63` checks, `final_review: true`)
  - [`opt-inkling`](https://github.com/ahrazzle/halo/tree/opt-inkling) (`ccc19f29`): `inkling2-mini-sft-lora-1gpu` — `1.3095x` clean H200 speedup, `-40.7 GiB`, `32k` unlock (`63/63` checks, `final_review: true`)
- **Public Writeup Space:** [`ahrazzle/halo-orthtriad-writeup`](https://huggingface.co/spaces/ahrazzle/halo-orthtriad-writeup) (`rev 2322c413`)
- **Public Fine-Tuning Adapters (cutover decoupled, `final_review: false`):** [`ahrazzle/muse-glimmer-30b-orthtriad-lora`](https://huggingface.co/ahrazzle/muse-glimmer-30b-orthtriad-lora) · [`ahrazzle/gemma-4-31b-it-orthtriad-lora`](https://huggingface.co/ahrazzle/gemma-4-31b-it-orthtriad-lora)
- **Companion Public Research:** [`Moissanite-Labs/transverse-interp`](https://github.com/Moissanite-Labs/transverse-interp) · [`Foundation-0/ground0`](https://github.com/Foundation-0/ground0)

## Adjacent Formal & Sleep-Operator Foundations

The public artefacts below are adjacent open-science work developed alongside the sprint; they are strictly separate from the frozen HALO competition submissions and do not enter any competition score above.

The same spectral geometry behind the `GI-4` Wishart pullback metric (`H + aI`) governs discrete sleep-consolidation and protected-subspace unlearning operators when weights are edited or quantised. Two companion public formalisations in [`Foundation-0/bi0`](https://github.com/Foundation-0/bi0) compile `246` zero-axiom `Init`-only Lean `4.36.0` theorems verified with `leanchecker --fresh` (`RC=0`): [`Foundation-0/bi0#4`](https://github.com/Foundation-0/bi0/pull/4) (merged, `106 []` theorems) formalises protected-subspace downscaling, anti-Hebbian unlearning with its exact `1/2 < p/q < 2` overdose boundary, nested `1:r:r^2` phase gating, and Woodbury–Tikhonov unification; [`Foundation-0/bi0#5`](https://github.com/Foundation-0/bi0/pull/5) (open PR, `140 []` theorems) extends the library to five comparative-sleep families, including variational `WT-NREM` optimality, unihemispheric block-Schur gating, microsleep resolvents, torpor active-replay necessity barriers, and a *Drosophila*-motivated Schmitt-trigger hysteresis gate. These proofs certify exact finite algebraic identities over discrete operators rather than biological calibration.

On live weights (`Nanbeige/Nanbeige4.3-3B`), public receipts in [`Moissanite-Labs/siliquant#164`](https://github.com/Moissanite-Labs/siliquant/pull/164), [`#165`](https://github.com/Moissanite-Labs/siliquant/pull/165), and [`#168`](https://github.com/Moissanite-Labs/siliquant/pull/168) (open PRs) locate the predicted two-sided `REM` window: at `eps* = 0.30`, held-out WikiText-2 perplexity moves to `31.2269` (vs `31.7334` BF16 base, `KLD = 0.022246 <= 0.05`, `9/16` exact prompts) while cutting `DreamAmp` by `-9.58%` and `AdvAmp` by `-10.71%`, outperforming matched `H`-orthogonal and unconstrained rank-64 random frames. Pushing past `eps = 1.00 -> 2.50` triggers an `11.01x` overdose cliff (`KLD 0.1391 -> 1.5312`, perplexity `92.88`, prompts `2/16`, `AdvAmp` flipping `-46.1% -> +363.5%`). Negative results are kept intact: pre-quantisation `WT-NREM` rescues uncompensated 3-bit RTN (`2.2396` vs `3.5907` KLD) yet underperforms ahead of `PC-WSC+DRQ` (`0.2011` vs `0.1945` at 4-bit; `1.6641` vs `1.1570` at 3-bit), and the `WT-NREM x REM` braid commutes to `0.158%` relative Frobenius error yet misses the `0.06` BF16 KLD gate (`0.0703`), whereas standalone `REM (eps* = 0.30)` before 4-bit `PC-WSC+DRQ` costs `+0.0028` KLD (`0.1974` vs `0.1945`) while retaining `DreamAmp -10.0%` and `AdvAmp -3.6%`. The live 4-bit flagship checkpoint is published publicly at [`ahrazzle/Nanbeige4.3-3B-DualLoop-PCWSC-DRQ-4bit`](https://huggingface.co/ahrazzle/Nanbeige4.3-3B-DualLoop-PCWSC-DRQ-4bit) (`dualloop-sym-int4-v1`, `154/154` decoder projections at `4.125 bpw`, `3.67 GB` vs `8.34 GB` BF16, `31.8153` held-out WikiText-2 PPL, `9/16` prompts, `13.64 tok/s` fused Triton W4A16 on L4).

As an opt-in control principle from `bi0#5` Family 7, replacing a single chatter-prone switching threshold with a dual-threshold Schmitt trigger (`theta_low < theta_high`) eliminates single-step oscillation around a boundary and enforces a sharp minimum dwell `ceil((theta_high - theta_low) / Delta_max)` with single-flip latching, at the cost of a bounded response lag on transient spikes. That mechanism is documented strictly as a formal operator principle and is not enabled inside any frozen HALO competition loop.

## Technical & Cross-Project Transfer Playbooks

- [Interactive Judge Telemetry (`index.html`)](index.html): zero-CDN static frontend rendering the Executive Impact Strip, interactive 11-track CPU16/GPU Benchmark Explorer (filterable/sortable table and inline SVG charts), HALO vs Industry Impact comparison, interactive 4-layer Architecture Interlock SVG, and Cross-Project Transfer Lineage alongside the SHA-pinned `v3` provenance archive.
- [`docs/BREAKTHROUGHS_AND_ARCHITECTURE.md`](docs/BREAKTHROUGHS_AND_ARCHITECTURE.md): engineering and mathematical reference for the 10-TU C11 BPE/DFA/Snappy/BFD engine, all four official Hopper GPU kernel suites (including the 1-ULP BF16 router-tie diagnosis and falsified drops), promoted `ft-meta` and `ft-gemma` RL phase map, real-weight `30B/31B` `GI-4` Wishart spectra, `Init`-only Lean `4.36.0` proofs, and partner recipes.
- [`docs/PROCESS_AND_VERIFICATION.md`](docs/PROCESS_AND_VERIFICATION.md): repeatable verification methodology covering zero-shared-code bit-exact digest oracles, compiler-IR PTX/TTGIR checks, `kit_diff=[]` submission hygiene, disjoint CPU/GPU branch composition, expectation-mismatch inversion, and scope separation.
- [`docs/CROSS_PROJECT_TRANSFER_PLAYBOOK.md`](docs/CROSS_PROJECT_TRANSFER_PLAYBOOK.md): bare-operator transfer matrix (`Operator -> Source Proof -> Target Project -> Adaptation -> Falsification Gate`) mapping each HALO operator into `Moissanite-Labs/hone`, `SiliQuant`/`PC-WSC`, `SiliKernels`, `Weft`, and `Aletheia`.

## Single-File Telemetry Manifest & Local Preview

All Dec-10/11 interactive charts, tables, and impact cards read dynamically from [`data/dec10_sprint.json`](data/dec10_sprint.json) (`wc_showcase.dec10_sprint.v2`). Updating any benchmark or diagnostic metric requires editing `data/dec10_sprint.json` alone; no changes to HTML or CSS layout are needed.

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
| `index.html` | Zero-CDN static frontend (`01 Overview` + Impact Strip, `01a Sprint Benchmarks`, `01b Impact & Interlock`, `01c Transfer Lineage`, `01d Co-Entries`, `02 Topology`–`07 Team`) |
| `data/dec10_sprint.json` | Single-file telemetry manifest (`v2`) holding all 11 official CPU16/GPU passes, promoted FT verdicts, `30B/31B` `GI-4` + `21/21` Lean certs, 4 partners, and transfer cards |
| `data/metrics.json` | Canonical SHA-pinned historical `v3` telemetry payload (`41` sources, `19` reconciled rounds, `321` Lean `4.36.0` certificates) |
| `assets/js/dec10_sprint.js` | Interactive renderer for the Impact Strip, CPU16/GPU SVG charts, filterable/sortable 11-track table, 4-layer Interlock SVG, and Transfer Lineage |
| `assets/js/{app,charts,matrices}.js` | Core telemetry orchestrator, zero-dep SVG primitives, sortable tables, topology graph, and SHA provenance drawer |
| `assets/css/style.css` | Eido-style OKLCH design system (dark + light themes, responsive, accessible, reduced-motion & print rules, zero external fonts/CDNs) |
| `docs/BREAKTHROUGHS_AND_ARCHITECTURE.md` | Technical reference for all C11, Hopper GPU, FT, `30B/31B` Wishart `GI-4`, Lean `4.36.0`, and partner results |
| `docs/PROCESS_AND_VERIFICATION.md` | Verification oracles, clean-diff gates, disjoint composition, and expectation-mismatch inversion methodology |
| `docs/CROSS_PROJECT_TRANSFER_PLAYBOOK.md` | Exact-operator transfer playbook for `hone`, `SiliQuant`/`PC-WSC`, `SiliKernels`, `Weft`, and `Aletheia` |
| `scripts/sync_metrics.py` | Deterministic `3x -I -B` extractor, automatic public sanitizer, and fail-closed `--audit-public` guard for `data/metrics.json` and the public bundle |

## Energy Efficiency Disclaimer

> *"Energy readings are not guaranteed to be consistent due to uncontrollable variables (thermal state, ambient temperature, fan curve, and dynamic power limits)."*

## Pages

The site is one HTML file that reads as nine pages. Each `<section data-page="…">` belongs to a page and only the current page is shown. Routes are hash URLs: `#/` (overview), `#/sprint`, `#/transfer`, `#/topology`, `#/track1`, `#/track2`, `#/science`, `#/ledger`, `#/team`. Old section links such as `#topology` still work.
