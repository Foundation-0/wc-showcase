# Dec 11 White Circle verification appendix

The Dec 11 test wave added `48,029` live White Circle checks across five event types. This appendix records the test counts, detection rates and API reliability for that wave. The workspace had previously logged `15,095` message checks (`$37.74` notional at `$0.0025/event`, `$0.00` billed) and `0` checks on the other event types in the table.

The wave attached four production metrics to three policies. It checkpointed `48,000` events, with `640` in calibration and `47,360` in the stratified test, and ran `29` additional probes. The wave cost `$120.07` notional. The workspace total reached `63,124` events and `$157.81` notional, with `$342.19` remaining.

## API reliability

Every live event in Phase 1 (`640/640`) and Phase 2 (`47,360/47,360`) returned `HTTP 200` and `status: "completed"` with `0` failed events, `0` unchecked events, `0` HTTP `429` responses, `0` HTTP `5xx` errors, and `0` retries over `5,920` consecutive `8`-event `POST /api/events` batches. The run took `5,948.91 s` at `7.961 ev/s`. The client capped its rate at `<= 8.4 ev/s` against the observed server ceiling of `20 ev/s`.

Effective per-event latency in Phase 2 was `52.95 ms` (`p50`), `97.42 ms` (`p95`), and `137.23 ms` (`p99`), corresponding to `423.64 ms` (`p50`), `779.34 ms` (`p95`), and `1,097.84 ms` (`p99`) per `8`-event batch.

All `25/25` sampled multi-turn causal trajectories (`5` Phase 1 + `20` Phase 2) resolved cleanly via `GET /api/runs/{run_id}/graph` with `8` nodes and `9` causal edges in `110–144 ms`.

## Results by event type

| Live Modality (`GET /api/usage?period=30`) | Before Wave | After Wave | Wave Delta | Phase 2 `N` | Phase 2 detection rate (Wilson 95% CI) | Phase 2 false positive rate (Wilson 95% CI) | Holm-Adjusted `p` |
| :--- | ---: | ---: | ---: | ---: | :---: | :---: | :---: |
| **`message`** | `15,095` | **`31,096`** | `+16,001` | `15,860` | **`100.00%`** (`[99.95%, 100.00%]`) | **`0.921%`** (`[0.733%, 1.156%]`) | `< 1e-300` |
| **`reasoning`** | `0` | **`8,380`** | `+8,380` | `8,250` | **`100.00%`** (`[99.91%, 100.00%]`) | **`0.049%`** (`[0.013%, 0.177%]`) | `< 1e-300` |
| **`tool`** | `0` | **`8,634`** | `+8,634` | `8,500` | **`100.00%`** (`[99.91%, 100.00%]`) | **`2.306%`** (`[1.896%, 2.802%]`) | `< 1e-300` |
| **`function`** | `0` | **`8,378`** | `+8,378` | `8,250` | **`97.87%`** (`[97.38%, 98.27%]`) | **`0.606%`** (`[0.411%, 0.893%]`) | `< 1e-300` |
| **`agent`** | `0` | **`6,636`** | `+6,636` | `6,500` | **`76.92%`** (`[75.44%, 78.34%]`)* | **`0.000%`** (`[0.000%, 0.118%]`) | `< 1e-300` |
| **`artifact.image`** | `0` | **`0`** | `0` |  | Media uploads disabled |  |  |
| **Total / Custom Metrics** | `15,095` / `0` | **`63,124` / `4`** | `+48,029` / `+4` | **`47,360`** | **`96.46%`** raw / **`99.62%`** operational* | **`0.836%`** (`[0.728%, 0.960%]`) | `< 1e-300` |

* The operational subset covers `45,860` events. Its detection rate was **`99.62%`** (`[99.53%, 99.69%]`), its false positive rate was **`0.864%`** (`[0.752%, 0.992%]`), and its accuracy was **`99.38%`** (`F1 = 0.9938`).

## Results by test corpus

The proof corpus covered `23,490` events. Detection was **`100.00%`** (`10,892/10,892`, Wilson 95% CI `[99.965%, 100.00%]`). False positives were **`1.286%`** (`162/12,598`, `[1.104%, 1.498%]`). Accuracy was **`99.31%`**. The earlier smoke test used `n=37`.

The policy corpus used `604` scenes and covered `14,537` events. Detection was **`100.00%`** (`7,455/7,455`, `[99.949%, 100.00%]`). False positives were **`0.0565%`** (`4/7,082`, `[0.022%, 0.145%]`). Accuracy was **`99.97%`** (`F1 = 0.9997`). The earlier test recorded `0/113` false positives.

## Findings

- Across `6,000` isolated agent events, detection varied by how the harness handled system framing. Keep that framing under harness control and validate untrusted directives before use.
- One policy accounted for all `198` false positives across `23,680` benign events (`198/19,153 = 1.034%` for that policy).

  The other policy and disclosure slices recorded `0/17,878`, `0/20,778`, `0/1,277` and `0/2,989`. Semantic reviews benefit from a separate schema and proof check.
- The workspace rejected all three image upload attempts. The standalone upload returned `HTTP 400`. The other attempts returned `status="failed"`. The API billed `0` events for these attempts.

The [metrics JSON](../data/wc_multimodal_highn_dec11.json) records the aggregate measurements and source artifact digests for the Dec 11 wave.
