# NerveSpeed — foot-minus-hand reaction delay and apparent nerve conduction speed

> An educational physiology tool: react to a flash with a **finger** and with a **big toe**; the extra
> delay over the extra path length gives an *apparent* conduction speed, and the tool shows exactly
> how much of that delay real nerve conduction can explain.
> **Not a medical device. Not a nerve conduction study.**

[![validation](https://github.com/akhilan-workspace/nervespeed/actions/workflows/validate.yml/badge.svg)](https://github.com/akhilan-workspace/nervespeed/actions/workflows/validate.yml)

<img src="docs/screenshot.png" width="360" alt="NerveSpeed result on a simulated session">

*NerveSpeed's result panel on a simulated session, with the simulation truth shown underneath.*

Part of a small set of tools that turn subjective bedside tests into measured numbers, with
[PupilTrace](https://github.com/akhilan-workspace/pupiltrace) and
[DDKScope](https://github.com/akhilan-workspace/ddkscope).

**v2 (December 2026)** is a rewrite after a hard self-review: see [CRITIQUE.md](CRITIQUE.md) for every
weakness found in v1.0 and how it was answered, and [validation/RESULTS.md](validation/RESULTS.md) for
the Monte Carlo evidence. Headline changes:

- The result is now the **foot − hand delay with a valid 95% interval** (Hodges–Lehmann shift,
  bootstrap); the apparent speed is derived from it, and reported as "at least X m/s" when the
  interval can't rule out a zero delay.
- An **assumption slider** shows the implied conduction speed for any assumed foot movement delay,
  and the result splits the delay into what 50 m/s conduction explains versus the rest.
- **ABBA block order** (hand, foot, foot, hand) cancels fatigue drift, which biased v1's blocked
  design by ~20 ms in simulation.
- Fixed a v1.0 bug that **hung the live test when starting the second block**; v1.0 could only
  produce results from its simulator.
- All statistics moved into `core.js`, shared by the app and a reproducible validation script.

---

## 1. The idea, and its honest catch

The command to tap your toe travels further (cortex → spinal cord → leg) than the command to tap
your finger. If you react to the same flash with each, the toe is later, and

```
apparent speed = Δpath / Δdelay      (Δpath ≈ 0.61 m for a 170 cm adult)
```

Healthy motor nerves conduct at about **50 m/s**, so 0.61 m costs only **~12 ms**. Measured
foot − hand delays are usually several times that, because the foot is also slower to *move*
(heavier limb, different muscles). Treating the whole delay as conduction therefore gives a speed
far below 50 m/s. That gap is the lesson, and it is exactly why a clinical nerve conduction study
stimulates the nerve electrically at two points and records the muscle.

v1.0 presented "the biomechanical confound pulls 50 m/s down to 13 m/s" as a result. In fact the
simulator *assumed* a 28 ms foot movement delay, so 13 m/s was an input in disguise. v2 makes the
assumption explicit instead of hiding it.

## 2. Method

```
trials (ABBA: hand, foot, foot, hand)       go-signal timestamp: requestAnimationFrame
        │                                    response timestamp: the event's own timeStamp
        │  discard responses before green, < 100 ms (anticipation) or > 800 ms (lapse)
        ▼
Δ = Hodges–Lehmann shift (median of all foot−hand pairwise differences)
95% CI = percentile bootstrap of Δ (2,000 resamples of each condition)
        ▼
apparent speed = Δpath / Δ          CI = inverted Δ interval (upper bound = ∞ if Δ's CI reaches 0)
beyond conduction = Δ − Δpath / 50 m/s
implied speed(b) = Δpath / (Δ − b)  for an assumed foot movement delay b (slider)
        ▼
confidence: trial counts, interval width, early responses, drift (Spearman of RT vs order)
trial planning: trials per condition for a ±10 ms interval, from the observed spread
```

- **Path lengths** default to 0.44 × height (hand) and 0.80 × height (foot) and are editable. They
  stand for the whole cortex-to-effector path; the central (spinal cord) and peripheral segments
  conduct at different speeds, so "apparent speed" is an average over both.
- **Why Hodges–Lehmann?** Reaction times are right-skewed. In simulation the HL shift had ~18% lower
  error than the difference of medians at the same trial count (RESULTS.md).
- **Timing.** The go time is the `requestAnimationFrame` timestamp just before the green frame is
  painted; the response time is the key or pointer event's `timeStamp` (same clock). Display and
  keyboard latency add a near-constant offset that cancels in foot − hand.
- **Interruptions.** If the tab is hidden or the window loses focus during a trial, browsers throttle timers and stop
  painting, so the green signal can appear late. The test pauses, the trial is voided and restarts when you come back.
  If the page is busy and green is painted more than 50 ms after it was due, that trial is redone too. Both counts are
  in the CSV and JSON and never enter the estimate.

- **Practice.** The first reactions of a session are slow and would all land in the first hand block, shortening
  foot − hand. Five practice trials per limb run first and are kept in the CSV but not analysed
  (`node validation/warmup.js`: a 200 ms slow start biased the gap by up to −25 ms without them and by at most 1.3 ms with them).
## 3. Validation (summary)

`node validation/run.js` simulates sessions from an ex-Gaussian reaction-time model with keyboard
polling, anticipations, lapses and optional fatigue drift, and analyses each with both the v1.0
statistics (`validation/legacy_v1.js`, copied from the `v1.0` branch) and v2's. 300 sessions per row:

| Case (40 trials per condition) | True Δ | v1 Δ RMSE | v2 Δ RMSE | v2 Δ CI coverage |
|---|---|---|---|---|
| Typical (ABBA) | 40.2 ms | 10.6 ms | 8.7 ms | 95% |
| Slowed conduction, 28 m/s (ABBA) | 51.8 ms | 11.5 ms | 9.4 ms | 95% |
| No foot movement delay (ABBA) | 12.2 ms | 2.9 ms | 2.4 ms | 95% |
| Typical + fatigue drift, **blocked** order | 40.2 ms | bias +20 ms | bias +20 ms | 39% |
| Typical + fatigue drift, **ABBA** order | 40.2 ms | bias −2 ms | bias −1 ms | 95% |

With only 12 trials per condition, 30% of sessions can't exclude a zero delay; v2 says so instead of
printing a finite speed. Full table and the "nerve travel" check: [validation/RESULTS.md](validation/RESULTS.md).
The app itself was driven end to end in headless Chrome (a full ABBA live session and every simulator button).

## 4. Running it

Pure client-side HTML/JS, no build and no dependencies. Open `index.html` (works from `file://`), or
serve it: `python3 -m http.server 4181`. To rerun the validation: `node validation/run.js --check`
(Node 18+, about 3 minutes).

1. Enter your height (or measured path lengths) and choose trials per condition (30+ recommended).
2. Press **Start next block** and follow the sequence. Respond only when the box turns green: Space
   with a finger, then Space with your big toe (keyboard on the floor). Use the same device for both
   conditions: a keyboard and a touchscreen differ in latency by tens of ms, which lands straight in Δ,
   so the app records the device per trial and marks the result Poor when the two differ.
3. Read the delay and its interval, then move the assumption slider.

Export the trials CSV (with trial order), a full JSON report, or the chart.

## 5. Using it as a student research project

- **H1 (not feasible as a class project):** Δ scales with limb length across people. The slope of Δ
  on path difference is 1/velocity, about 20 ms per metre. But path difference varies only ~5 cm
  between people of normal height, while person-to-person movement delay varies by several ms, so
  in simulation the 95% interval on the slope is ±124 ms/m with 30 people and still ±21 ms/m with
  1,000 (`validation/group_power.js`). The app includes the regression (`groupRegression`) for
  anyone who wants to try, but expect "no detectable effect" from a class-sized group.
- **H2 (not feasible either):** cooling the leg slows conduction (~1.5–2 m/s per °C), but even 50 → 30 m/s
  adds only about 8 ms over a 61 cm path. The app's before/after comparison (save two measurements, then
  compare) gives the change with a 95% interval and says how small a change it could detect; with 60 trials
  per condition that is far above 8 ms (`validation/compare.js`).
- **H3:** auditory go-signals shorten both reaction times but leave Δ unchanged.
- Report Δ with its interval, the trial count, the block order and the drift diagnostic.

## 6. Limitations

- The foot movement delay is not measured; the speed depends on what you assume for it, which is the
  point of the slider.
- Path length is estimated from height, and central and peripheral segments differ in speed.
- Small effect, noisy data: tens of trials per condition are needed for a ±10 ms interval.
- Not diagnostic: it cannot detect neuropathy.

## 7. Files

- `index.html` — the app (UI, trial runner, charts, export).
- `core.js` — simulator and statistics (browser and Node).
- `validation/run.js`, `validation/legacy_v1.js`, `validation/RESULTS.md`, `validation/results.json`.
- `CRITIQUE.md` — the self-review and responses.

**About the v1.0 numbers.** The figures in earlier descriptions of this project (an apparent ~13 m/s
from a 50 m/s simulated nerve, with a 2,000-resample bootstrap) are reproducible from the `v1.0` branch; as
explained above, the 13 m/s follows from the simulator's assumed 28 ms foot delay.

## 8. Reading (verify before citing)

- Hodges JL, Lehmann EL (1963). Estimates of location based on rank tests. Ann Math Stat 34:598–611.
- Efron B, Tibshirani RJ (1993). An Introduction to the Bootstrap. Chapman & Hall.
- Healthy adult motor conduction velocity ≈ 45–60 m/s; temperature dependence ≈ 1.5–2 m/s per °C.

**Disclaimer:** NerveSpeed is for education only. It is not a medical device, not a nerve conduction
study, and must never be used to make decisions about anyone's health.

---

Built by Akhilan S K (B.S. Medical Sciences and Engineering, IIT Madras).
