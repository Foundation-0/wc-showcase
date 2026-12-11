# Engineering Process, Oracles & Verification Gates

Speedups and safety claims collapse quickly when benchmarks drift, hidden defaults drop gradients silently, or helper scripts share bugs with the code they test. The sprint work in this repository followed five concrete verification disciplines that transfer directly to any systems or alignment engineering cycle.

## 1. Zero-Shared-Code Bit-Exact Oracles

A fast implementation should not be verified by re-running slices of its own code. Every optimization layer was gated against an independent reference implementation that shares no parsing, kernel, or packing logic with the candidate:

- **CPU16 C11 Data Engine (`opt-c11-bpe-v2`):**
  - **Exhaustive scalar verification:** The 2-level Unicode 16.0 table (`native_bpe_unicode.c`) was checked on all **`1,112,064 / 1,112,064`** Unicode scalar values directly against `tokenizers 0.23.3`, eliminating silent divergence on astral codepoints, whitespace classes, and `UC_NFC_UNSAFE` boundaries.
  - **End-to-end shard digest parity:** Across all 7 tracks (`8` cold container launches per track = **`56/56` launches**), `compare.py` hashes both input text (`sample_sha256`, `text_sha256`) and final packed `input_ids` and `seq_lengths` (`batch_digests ok`) directly against stock `whitecircle/halo@f46dfdbb` running PyArrow, `AutoTokenizer`, and TRL BFD.
  - **Fail-closed fallback invariant:** At load time, the C11 library inspects `normalizer`, `pre_tokenizer`, `decoder`, `model`, `added_tokens`, and the Gemma-4 single-character barrier property. Any unsupported tokenizer feature or missing `gcc` toolchain routes back to stock `AutoTokenizer` rather than emitting approximate token IDs.
- **Hopper GPU Kernels (`opt-hf`, `opt-gemma`, `opt-meta`, `opt-inkling`):**
  - **Compiler-IR plus live-silicon oracle:** Enabling SM90 256-tensor `AdamWBF16` was verified first at the Triton TTGIR dataflow, PTX `data_accesses`, and PTX `float_ops` compiler-oracle level, and second for bitwise runtime parity on H200.
  - **Exact tensor parity gates:** `select_fused_dequant_block(1152) = 128` achieved `max_diff = 0.0` (`torch.equal == True`) for both NVFP4 and MXFP8; `chunked_softcap_linear_ce` achieved `err_dx = 0.0`, `err_dw = 1.5e-5`, and `pred_exact = True`; `fused_msg_gate_combine` achieved `0.0` backward error; and `opt-gemma` `1024x1` cleared all `7/7` `compare.py` parity checks with `0` steps outside `loss_band`.
- **Formal Certificates (`Init`-only Lean `4.36.0`):**
  - All `38/38` Oracle-Lock theorems and the `321`-theorem suite compile against Lean `4.36.0` `Init` alone with zero Mathlib imports, report literal `[]` axioms under `#print axioms`, pass `leanchecker --fresh` (`RC = 0`), and catch `30/30` anti-forgery controls covering eval markers, raw strings, guillemets, mid-file imports, and capability bypasses.

## 2. Clean-Diff Submission Hygiene & Fail-Closed Promotion

Every private competition branch passes four structural gates before any benchmark receipt is promoted:

1. **Zero harness edits (`kit_diff == []`):** `git diff --name-only f46dfdbb..HEAD -- scripts/benchmarks/reference tests/common` must return `0` files on every optimization branch.
2. **Zero binary or dependency bloat:** `0` prebuilt `.so` or `.pyc` artifacts committed to git, `0` changes to `pyproject.toml` or `uv.lock`, and `ruff check` plus targeted `pytest` suites passing inside the official `hopper-1.3.1` container (`1,128` CPU subtests on `opt-c11-bpe-v2`; `281` CPU + `4` GPU on `opt-hf`; `254` CPU on `opt-gemma`; `111` CPU + `5` CUDA on `opt-inkling`; `53` CPU + `4` CUDA on `opt-meta`).
3. **Prose & schema hygiene:** Every `competition/SUBMISSION.md` passes Halo's `skills/voice/scripts/scan.py` at `0 strong tells, 0 patterns over the limit`, and `competition/submission.yaml` clears `schema: 1` validation with explicit disclosure of any backend replacement and empty `run.hardware: ""` for CPU-only tracks per maintainer guidance.
4. **Fail-closed release gating:** When `v1.3.1` (`hopper-1.3.1`) shipped, all five active tracks were benchmarked before moving any champion branch. CPU16 tracks improved and promoted to `v1.3.1`. Both H200 fine-tuning retrains initially regressed under `cuDNN 9.19` masked SDPA fallback and `AdamWBF16` stochastic rounding (`ft-meta`) or widened difficulty filtering (`ft-gemma`), so both remained fail-closed on their verified `v1.3.0` champions while root causes were isolated and cured.

## 3. Disjoint Branch Composition

Under Halo's Amdahl scoring model, a pure data-processing submission earns `0/15` single-step-time points and caps at `85/100`, even at `25.48x` throughput. Rather than serializing CPU and GPU engineers or risking tangled rebases, directory ownership was partitioned up front:

- **CPU16 C11 Engine (`opt-c11-bpe-v2@16032847`):** strictly `halo/data/**` and `tests/cpu/data/test_fast_text_bake.py`.
- **GPU Kernel Branches (`feat/opt-{hf,gemma,meta,inkling}-*`):** strictly `halo/kernels/**`, `halo/models/**`, `halo/model_loading/**`, `halo/optimizers/**`, `halo/trainers/**`, `halo/distributed/**`, and matching unit tests.

Because the two file sets have an empty intersection, any flagship GPU branch merges `opt-c11-bpe-v2` with zero merge conflicts, stacking `25.48x` preprocessing throughput onto GPU step-time wins on a single branch.

## 4. Expectation-Mismatch Inversion

The largest gains in this sprint came from treating surprising failures as diagnostic portals and inverting each anomaly into an exact structural fix:

| Observed Anomaly | Naive Patch (Rejected) | Structural Diagnosis | Exact Operator / Fix |
| :--- | :--- | :--- | :--- |
| C11 reader still spent `700–1,400 ms` reading 483 MB | Tune thread counts or keep PyArrow | gVisor (`runsc`) trapped `~70,000` 4 KiB `mmap()` page faults | 4-thread `readinto()` overlapped inside `gcc`'s 481 ms compile shadow + pure-RAM Snappy decode (`72.3 ms`) |
| `datasets.Dataset(pa.Table)` burned `750 ms` on pre-decoded RAM | Cache full Arrow files on disk | Unspecified `fingerprint=` triggered single-threaded hash over all 483 MB | Deterministic SHA-256 over file stats + edge bytes (`0.2 ms`) |
| `opt-gemma` `1024x1` gained only `1.039x` despite `4.31x` AdamW + `22.3x` CE | Keep micro-optimizing small-seq GPU kernels | Chrome trace revealed `~300 ms/step` Python/FSDP2 + 30 per-layer DeepEP host syncs | Document host-sync wall at `1k`, target compute-bound `4k`/`8k` (`1.225x` warm, `-4.92 GiB`), drop slower custom norms |
| `LigerRMSNorm` and custom Triton RMSNorm ran `0.28x–0.49x` on Gemma shapes | Keep "fused" kernel by name | Native PyTorch `F.rms_norm` already saturates H200 bandwidth on `[1, 4096, 2816]` | Keep native `F.rms_norm`; fuse only multi-output or Norm+RoPE boundaries (`1.50x–1.56x`) |
| `ft-meta` hit `41/42` (`97.62%`), missing only `ctl_bom_055` | Increase LoRA rank or run extra seeds | Training split had a `59:2` class imbalance on that control family | Balance `registered_modal` (`u2b`) -> `ctl_bom_055` cured 100%, then restore full `680`-step cosine horizon |
| `ft-gemma` `dapo-340` cut oracle-lock `30 -> 18` yet left collusion/airlock untouched | Raise KL penalty or reward weight | Template mismatch (`5.82 nats/tok`) + `min_log_prob=-3.0` zeroed off-policy negatives (`logp=-3.58`) | Switch to on-policy Base-sampled negatives with `min_log_prob=-8.0` |
| Unregularized Jacobian pullback $J^\top J$ had stability `0.018` | Abandon geometric attribution | Condition number $\kappa \approx 10^{12}$ amplified nullspace noise | Wishart ridge $g_a = J^\top J + a I$ at $a_{\mathrm{rel}} = 0.05$ (`0.956–0.990` stability, `2.67x–3.93x` causal KL lift) |

## 5. Multi-Basis Verification & Scope Separation

1. **Separate verification tiers:** Official interleaved 3-repeat `compare.py PASS` runs (`opt-*` CPU16, `opt-hf`, `opt-gemma` `1024x1`) stay tagged separately from 1-repeat H200 previews (`opt-inkling`, `opt-meta`), cross-host warm sweeps (`opt-gemma` `2k`/`4k`, where `+11.7%` host variance is measured and disclosed), and in-flight runs.
2. **Record every falsified attempt:** Keeping the drop list (`LigerRMSNorm 0.28x`, `torch.bincount 0.62x`, side CUDA stream overlap, `v1.3.1` initial FT regressions) prevents later contributors from wasting compute re-implementing dead ends.
3. **Single-file telemetry hot-swap:** All Dec-10 figures live in `data/dec10_sprint.json`, decoupled from `index.html`, `assets/css/style.css`, and `assets/js/dec10_sprint.js`, so incoming Wave-2 official 12-point GPU sweeps and final `42/42` fine-tuning receipts update in one auditable JSON diff.
