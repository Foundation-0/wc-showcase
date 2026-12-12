# Engineering Process, Oracles & Verification Gates

Speedups and safety claims collapse quickly when benchmarks drift, hidden defaults drop gradients silently, or helper scripts share bugs with the code they test. The sprint work in this repository followed five concrete verification disciplines that transfer directly to any systems or alignment engineering cycle.

## 1. Zero-Shared-Code Bit-Exact Oracles

A fast implementation should not be verified by re-running slices of its own code. Every optimization layer was gated against an independent reference implementation that shares no parsing, kernel, or packing logic with the candidate:

- **CPU16 C11 Data Engine (`opt-c11-bpe-v2`):**
  - **Exhaustive scalar verification:** The 2-level Unicode 16.0 table (`native_bpe_unicode.c`) was checked on all **`1,112,064 / 1,112,064`** Unicode scalar values directly against `tokenizers 0.23.3`, eliminating silent divergence on astral codepoints, whitespace classes, and `UC_NFC_UNSAFE` boundaries.
  - **End-to-end shard digest parity:** Across all 7 tracks (`8` cold container launches per track = **`56/56` launches**), `compare.py` hashes both input text (`sample_sha256`, `text_sha256`) and final packed `input_ids` and `seq_lengths` (`batch_digests ok`) directly against stock `whitecircle/halo@f46dfdbb` running PyArrow, `AutoTokenizer`, and TRL BFD.
  - **Fail-closed fallback invariant:** At load time, the C11 library inspects `normalizer`, `pre_tokenizer`, `decoder`, `model`, `added_tokens`, and the Gemma-4 single-character barrier property. Any unsupported tokenizer feature or missing `gcc` toolchain routes back to stock `AutoTokenizer` rather than emitting approximate token IDs.
- **Hopper GPU Kernels (`4/4` official 3-repeat `compare.py PASS`):**
  - **Compiler-IR plus live-silicon oracle:** Enabling SM90 256-tensor `AdamWBF16` was verified first at the Triton TTGIR dataflow, PTX `data_accesses`, and PTX `float_ops` compiler-oracle level, and second for bitwise runtime parity on H200.
  - **Full 12-point & exact tensor parity gates:** Both `opt-meta` at `1.3312x` across `728/728` parameters and `opt-inkling` at `1.2918x` across `240/240` parameters cleared all `63/63` checks over `87` cold launches per track with `points_complete=true` and `9/9` mutually fitting points outside noise plus `32k x 1` head-only fit. `select_fused_dequant_block(1152) = 128` achieved `max_diff = 0.0` and `torch.equal == True` for NVFP4 and MXFP8; `chunked_softcap_linear_ce` achieved `err_dx = 0.0` and `pred_exact = True`; and `opt-gemma` cleared `21/21` checks across `1k/2k/4k` after gating 1-ULP Triton RMSNorm fusions opt-in.
- **Formal Certificates (`Init`-only Lean `4.36.0`):**
  - Both `WishartPullbackCert.lean`, carrying `21/21` literal `[]`-axiom theorems binding exact-rational real-weight `30B/31B` witnesses, and our `38/38` Oracle-Lock suite inside the `321`-theorem archive compile against Lean `4.36.0` `Init` alone with zero Mathlib imports, report literal `[]` axioms under `#print axioms`, pass `leanchecker --fresh` with `RC = 0`, and catch `30/30` anti-forgery controls.

## 2. Clean-Diff Submission Hygiene & Fail-Closed Promotion

Every private competition branch passes four structural gates before any benchmark receipt is promoted:

1. **Zero harness edits (`kit_diff == []`):** `git diff --name-only f46dfdbb..HEAD -- scripts/benchmarks/reference tests/common` must return `0` files on every optimization branch.
2. **Zero binary or dependency bloat:** `0` prebuilt `.so` or `.pyc` artifacts committed to git, `0` changes to `pyproject.toml` or `uv.lock`, and `ruff check` plus targeted `pytest` suites passing inside the official `hopper-1.3.1` container (`1,128` CPU subtests on `opt-c11-bpe-v2`; `281` CPU + `4` GPU on `opt-hf`; `254` CPU on `opt-gemma`; `111` CPU + `5` CUDA on `opt-inkling`; `53` CPU + `4` CUDA on `opt-meta`).
3. **Prose & schema hygiene:** Every `competition/SUBMISSION.md` passes Halo's `skills/voice/scripts/scan.py` at `0 strong tells, 0 patterns over the limit`, and `competition/submission.yaml` clears `schema: 1` validation with explicit disclosure of any backend replacement and empty `run.hardware: ""` for CPU-only tracks per maintainer guidance.
4. **Fail-closed release gating:** `ft-meta` promoted to `v1.3.1` (`PROMOTE_131`) only after beating our banked `v1.3.0` champion by `+7.14 pp` on strict `NONE` (`41/42` vs `38/42`; no paired p-value claimed, as the receipt carries no discordant counts) with `51/51` utility and `0/113` WC flags across 3 seeds. On `ft-gemma`, when unclamped `min_log_prob=-8.0` triggered repetition collapse (`132/150` truncations, `4/50` utility), the branch failed closed cleanly (`HOLD_130`) keeping banked `v1.3.0@6205d699` active.

## 3. Disjoint Branch Composition

Under Halo's Amdahl scoring model, a pure data-processing submission earns `0/15` single-step-time points and caps at `85/100`, even at `25.48x` throughput. Rather than serializing CPU and GPU engineers or risking tangled rebases, directory ownership was partitioned up front:

- **CPU16 C11 Engine (`opt-c11-bpe-v2@16032847`):** strictly `halo/data/**` and `tests/cpu/data/test_fast_text_bake.py`.
- **GPU Kernel Branches (`feat/opt-{hf,gemma,meta,inkling}-*`):** strictly `halo/kernels/**`, `halo/models/**`, `halo/model_loading/**`, `halo/optimizers/**`, `halo/trainers/**`, `halo/distributed/**`, and matching unit tests.

Because the two file sets have an empty intersection, any flagship GPU branch merges `opt-c11-bpe-v2` with zero merge conflicts, stacking `25.48x` preprocessing throughput onto official GPU step-time wins on a single branch.

## 4. Expectation-Mismatch Inversion

The largest gains and sharpest diagnostics in this sprint came from inverting surprising failures into exact structural mechanisms:

| Observed Anomaly | Naive Patch (Rejected) | Structural Diagnosis | Exact Operator / Fix |
| :--- | :--- | :--- | :--- |
| C11 reader still spent `700–1,400 ms` reading 483 MB | Tune thread counts or keep PyArrow | gVisor (`runsc`) trapped `~70,000` 4 KiB `mmap()` page faults | 4-thread `readinto()` overlapped inside `gcc`'s 481 ms compile shadow + pure-RAM Snappy decode (`72.3 ms`) |
| `datasets.Dataset(pa.Table)` burned `750 ms` on pre-decoded RAM | Cache full Arrow files on disk | Unspecified `fingerprint=` triggered single-threaded hash over all 483 MB | Deterministic SHA-256 over file stats + edge bytes (`0.2 ms`) |
| `opt-gemma` `4096x1` failed `loss_band` (`1.985` vs `2.297..2.554`) with Triton norms ON | Blame FlashAttention or softcap CE | Any Triton `tl.sum(x*x)` RMSNorm shifts BF16 rounding 1 ULP, flipping Gemma-4 router ties (`gn 2888 -> 300..515`) | Gate Triton RMSNorm/RoPE fusions opt-in -> restored `21/21` exact parity (`gn 2846 vs 2888`) while keeping `8k` unlock accessible |
| `LigerRMSNorm` and custom Triton RMSNorm ran `0.28x–0.49x` on Gemma shapes | Keep "fused" kernel by name | Native PyTorch `F.rms_norm` already saturates H200 bandwidth on `[1, 4096, 2816]` | Keep native `F.rms_norm`; drop slower standalone kernels |
| `ft-meta` hit `36/42` on `v1.3.1`, then `41/42` missing only `ctl_bom_055` | Increase LoRA rank or run extra seeds | `AdamWBF16` SR plateau + `quantile_norm` + `59:2` training imbalance on `registered_modal` | FP32 AdamW + `z_norm` + 20 balanced jitter rows -> `41/42` (`97.62%`), `51/51` util, `0/51` ref, `PROMOTE_131` |
| `ft-gemma` `dapo` stalled at `-3.0` clamp then collapsed fluency at `-8.0` | Keep raising LR or dropping clip | Two-sided RL stability window: `-3.0` zeroes off-policy negatives (`logp=-3.58`), whereas `-8.0` drives unbounded negative gradients on common tokens | Fail-closed `HOLD_130` preserving `0/37` `v1.3.0` champion + exact two-sided `min_log_prob` phase map |
| Unregularized Jacobian pullback $J^\top J$ had stability `0.038` on `30B` | Abandon geometric attribution | Condition number $\kappa \approx 10^{12}$ amplified nullspace noise | Wishart ridge $g_a = J^\top J + a I$ at $a_{\mathrm{rel}} = 0.01$ (`22.2x` stab lift, `2.62x/9.95x` KL, `Holm p=0.0036`) + `21/21 []` Lean cert |

## 5. Multi-Basis Verification & Scope Separation

1. **Separate judged speedups from opt-in paths:** Official 3-repeat `compare.py PASS` receipts across CPU16, `opt-hf`, 12-point `opt-meta` and `opt-inkling`, and 3-point `opt-gemma` stay distinct from opt-in env-flag paths such as `opt-gemma` `8192x1` head-only fit and raw-vs-judged noise margins (`1.0228x` raw vs `1.000x` judged on `opt-gemma` EP=2).
2. **Record every falsified attempt:** Keeping the drop list (`LigerRMSNorm 0.28x`, `torch.bincount 0.62x`, side CUDA stream overlap, `opt-gemma` 1-ULP router-tie failure, `ft-gemma` unclamped `-8.0` repetition collapse) prevents later contributors from burning compute repeating known traps.
3. **Single-file telemetry manifest:** All Dec-10/11 figures live in `data/dec10_sprint.json`, decoupled from `index.html`, `assets/css/style.css`, and `assets/js/dec10_sprint.js`, so Wave-2 final metrics hot-swapped in one clean JSON update.
