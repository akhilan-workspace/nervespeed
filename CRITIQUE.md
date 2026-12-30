# NerveSpeed — hard self-review

This file is a reviewer-style critique of my own tool, written as harshly as I could, followed by
what I changed in response and the evidence that the change works. Every number quoted here is
produced by `node validation/run.js` (see `validation/RESULTS.md`), so anyone can rerun it.

## Round 1 critique of v1.0 (December 2026)

Severity: **[major]** would make a reviewer doubt the result; **[minor]** weakens it; **[code]** engineering.

1. **[major] The headline result is circular.** The README and my CV say the tool "shows that limb
   biomechanics pull the estimate from a true 50 m/s down to an apparent 13 m/s". But the simulator
   simply *adds* a 28 ms "biomechanical" delay to every foot trial — a number I chose. The 13 m/s is
   the arithmetic consequence of that assumption (0.61 m / (12 ms + 28 ms) ≈ 15 m/s, plus noise),
   not a finding. Nothing in the code measures or estimates the confound.
2. **[major] The "big insight" panel is wrong.** It computes "nerve travel time" as foot path ÷
   *apparent* velocity. With a confounded 13 m/s that gives ~105 ms of "nerve travel", which
   contradicts the README's own (correct) claim that conduction is only ~10–40 ms of a reaction.
3. **[major] The confidence interval is invalid when it matters most.** The bootstrap resamples
   medians and computes velocity = Δpath / ΔRT, but silently *drops* every resample where ΔRT ≤ 0.
   When the hand–foot gap is small (exactly the noisy case) this conditions the interval on the
   answer and reports a finite, too-narrow CI. A ratio with a denominator near zero needs the CI on
   ΔRT first, then inversion (with an unbounded side when ΔRT's CI touches zero).
4. **[major] One seeded run is not validation.** "Typical ≈ 13, Idealized ≈ 50–60" comes from a single
   seed of 40 trials. There is no bias, error spread or CI coverage over repeated simulations. In v1
   the Idealized run actually gives 61.5 m/s (CI 39–104) for a true 50.
5. **[major] Blocked design confounds condition with time.** All hand trials run first, then all foot
   trials. Practice, fatigue or attention drift between blocks lands entirely in ΔRT, which is only
   ~10–50 ms. An ABBA order (hand, foot, foot, hand) cancels a linear drift; v1 doesn't offer it.
6. **[minor] Difference of medians is an inefficient shift estimator** for skewed reaction-time data.
   The Hodges–Lehmann shift (median of all foot−hand pairwise differences) is the standard,
   more efficient choice and comes with a matching CI.
7. **[minor] Unrealistic simulator.** Gaussian RT noise, while real simple RTs are right-skewed
   (ex-Gaussian). No keyboard polling, no display-frame quantisation, no drift across trials, no
   genuine anticipations (they are injected as values, not as early responses).
8. **[minor] Path model is under-explained.** Hand ≈ 0.44·H and foot ≈ 0.80·H are presented as nerve
   lengths without saying what path (cortex→spinal cord→limb) they stand for, or that the central and
   peripheral segments conduct at different speeds.
9. **[minor] Timing.** Response time is taken with `performance.now()` inside the handler instead of
   the event's own `timeStamp`, adding handler latency jitter; touch input on the stimulus box is fine.
10. **[minor] No guidance on how many trials are enough.** The user can't tell whether 12 trials can
    resolve a 15 ms gap (it usually can't).
11. **[code] No tests, no reproducible numbers, dead code** (`procs.push(mh-(dL? (median(hand))*0:0))`),
    global RNG reseeded as a side effect inside `analyze()`, all logic tangled with the DOM.
12. **[minor] README over-claims novelty** ("almost nobody has built…"). The finger-vs-toe reaction-time
    demonstration is a classic teaching lab; the contribution here is a clean, honest, tested tool.
13. **[major] The live self-test could not finish.** Found while scripting a full run in headless
    Chrome: starting the second block called `$('stimSub').textContent`, but the first block had
    already replaced that element, so v1 threw *"Cannot set properties of null"* and hung with the
    buttons disabled. In v1.0 only the simulations ever produced a result; a real person could not
    complete a hand block followed by a foot block.

## Response to round 1 (v2.0)

Numbers below are from `validation/RESULTS.md` (300 simulated sessions per case, fixed seeds).

| # | What changed | Evidence |
|---|---|---|
| 1 | The headline is now the **measured foot − hand delay**, not a speed. The foot movement delay is an explicit, user-set assumption (slider), and the speed is shown as a function of it. The README states that v1.0's 13 m/s came from the simulator's assumed 28 ms delay. | Typical case: true Δ 40.2 ms, v2 median "beyond conduction" 27.3 ms against the simulated 28 ms. |
| 2 | The "nerve travel" panel now subtracts conduction at a reference 50 m/s (Δpath/50 ≈ 12 ms) and calls the rest "beyond conduction", with its interval. | v1's claim had a median of 90 ms of "nerve travel"; the simulated conduction difference was 12.2 ms. |
| 3 | The interval is computed for Δ (Hodges–Lehmann, bootstrap) and then inverted; when Δ's interval reaches zero the speed has no upper bound and the app says so. **Correction to my own critique:** in simulation v1's interval was not too narrow; it covered the true apparent speed 96–98% of the time (slightly conservative). Its real problem is that it always printed a finite upper bound, even when the data could not exclude "no delay at all". | v2 Δ coverage 95–96% in every ABBA case; with 12 trials per condition v2 flags an unbounded speed in 30% of sessions. |
| 4 | Validation is now Monte Carlo (300 sessions per case, 7 cases), comparing v1 and v2 statistics on identical data, rerunnable with `node validation/run.js --check`. | RESULTS.md. |
| 5 | ABBA order (hand, foot, foot, hand) is the default; blocked order remains available. | Fatigue drift of 0.5 ms per trial: blocked bias +19.7 ms (coverage 39%), ABBA bias −0.5 ms (coverage 95%). |
| 6 | Hodges–Lehmann shift replaces the difference of medians. | RMSE 8.7 vs 10.6 ms (typical), 2.4 vs 2.9 ms (no foot delay): ~18% lower. |
| 7 | Simulator: ex-Gaussian reaction times, keyboard polling (0–8 ms), genuine early responses (some before the go signal), lapses, optional drift. | `core.js` `simulate()`. |
| 8 | README §2 explains what the path stands for and that central and peripheral segments conduct at different speeds. | — |
| 9 | Response time uses the event's own `timeStamp`; go time is the `requestAnimationFrame` timestamp (same clock). | — |
| 10 | The app shows how many trials per condition would give a ±10 ms interval, from the observed spread. | — |
| 11 | Statistics moved to `core.js` (no DOM, seeded RNG passed explicitly, dead code removed) and shared by the app and the validation. | — |
| 12 | README no longer claims novelty; it describes a classic teaching experiment done carefully. | — |
| 13 | The live-test crash is fixed. A headless-Chrome script now runs a complete 4-block ABBA session with simulated key presses. | 12 hand + 12 foot valid trials recorded, result rendered, no page errors. |

## Round 2 critique of v2.0

1. **[major] Still no real data.** Every number is from a simulator I wrote. The decisive test is a
   small study: several volunteers, measured limb lengths, repeated sessions (test–retest), and the
   cooling manipulation (README §5). Until then the tool demonstrates a method, not a measurement.
2. **[minor] The foot movement delay is assumed, not estimated.** A design that could estimate it would
   compare two foot responses with different path lengths but the same movement (for example, toe vs
   a knee-height target), which needs extra hardware.
3. **[minor] Height-based path lengths** can be off by several centimetres per person; measuring the
   spine-to-finger and spine-to-toe distances with a tape is better and the fields accept it.
4. **[code] No automated checks.** The validation existed but nothing ran it on each change.

## Response to round 2

- (4) Added `test/core.test.js` (Node's built-in test runner: Hodges–Lehmann on known data, interval
  inversion, the unbounded case, ABBA ordering, and an end-to-end coverage smoke test) and `npm test`.
  A GitHub Actions workflow runs it on every push.
- (3) The setup card now says how to measure the path lengths with a tape.
- (1) and (2) need a human study and hardware; they are written into README §5–6 as the next step
  rather than papered over.

## Round 3 critique (harsher)

1. **Mixed input devices go unnoticed.** The README told people to press Space with a finger and then tap the screen with a foot. Keyboards and touchscreens differ in input latency by tens of ms, which is larger than the whole nerve-travel time we are trying to see (about 12 ms). Nothing in the data recorded which device was used.
2. **H1 (group regression on limb length) was sold as the fix for the movement-delay problem, without a power check.** Path difference varies only a few cm between adults, so the slope is tiny compared with person-to-person differences in movement delay.
3. **"A constant movement delay cancels" assumes the delay does not depend on body size.** Taller people move a longer, heavier leg, so that assumption is doubtful.
4. **Coarse browser clocks are silent.** Firefox with fingerprinting protection and some Safari modes round `performance.now()` and event timestamps to many ms. The app never checked.
5. **Considered and rejected: a phone-vibration "skin" mode.** `navigator.vibrate` has unknown motor onset lag that varies by phone and is absent on iOS, so it would add a bigger unknown than it removes.

## Round 3 responses

| # | Change | Evidence |
|---|---|---|
| 1 | Each trial now stores its input device (keyboard, touch, mouse, pen). If hand and foot used different devices, the result is marked Poor with the reason. The CSV has an `input` column; README now says to use one device for both. | `test/core.test.js` "mixed input devices"; UI smoke test passes |
| 2 | Added `groupRegression` and `simulateGroup` and a power study. With 30 people the 95% interval on the slope is ±124 ms/m around a true 20 ms/m, and only 8% of groups detect any slope; 1,000 people still give ±21 ms/m. README H1 rewritten as "not feasible as a class project". | `validation/group_power.js`, RESULTS.md "Round 3" |
| 3 | Simulated: if movement delay grows 0.2 ms per cm of height, 5,000 people give 14 m/s instead of 50. Documented in RESULTS.md. | same |
| 4 | The app measures its clock resolution at load; above 2 ms, live results get a note and drop from Good to Fair. | index.html `TIMER_RES` |
| 5 | Not built; reason recorded here. | — |

## Round 4 critique

1. **"30+ trials per condition" was taken as given.** Nobody checked whether a smarter estimator could reach the same precision with fewer trials, which matters because a long session brings fatigue and drift.

## Round 4 response

Tested on identical simulated sessions (`validation/estimators.js`, 400 per row): the difference of medians, the app's Hodges–Lehmann shift, and an ex-Gaussian maximum-likelihood shift. Hodges–Lehmann already beats the median difference by 10–17% in error. The likelihood fit improves on it by only 3–7% in error, i.e. 9–14% fewer trials, and it relies on the reaction-time shape being ex-Gaussian. Not worth the fragility, so the app keeps Hodges–Lehmann; the table is in RESULTS.md. The precision limit is the spread of reaction times itself, not the estimator.

## Round 5 critique

1. **The result text could print "−0" as "-0".** Seen on the typical demo: "(95% CI -0 to 42)". A reader takes "-0" for a typo and trusts the rest less.

## Round 5 response

All whole-millisecond values in the result text now go through one formatter that rounds first, prints 0 instead of −0, and uses a real minus sign for negatives. The typical demo now reads "(95% CI 0 to 42)"; UI smoke test passes.

## Round 6 critique

1. **No way to compare two measurements.** The research uses in the README (before/after cooling, H2) need a change with an interval, and the app only showed single sessions.
2. **The cooling experiment was never checked for feasibility**, just as the group study wasn't before round 3.
3. **Screen readers got nothing from the charts or the delay slider** (no text alternative or label).

## Round 6 responses

| # | Change | Evidence |
|---|---|---|
| 1 | `compareSessions`: change in the foot−hand delay between two saved measurements, with a bootstrap 95% interval (trials resampled within each block of each session), whether it excludes zero, and the smallest change those trial counts could detect. In the app: save two measurements, pick before and after. | `validation/compare.js`, 300 pairs per row: 4–6% false alarms with no change (also with fatigue drift in one session), 95–96% coverage; a 40 ms change found in 78% of pairs at 30 trials and 96% at 60 |
| 2 | Cooling 50 → 30 m/s adds only about 8 ms over a 61 cm path; with 60 trials per condition the interval on a change is ±20 ms, so about 716 trials per condition per session would be needed. README H2 rewritten as not feasible, and the comparison text says how small a change it could detect. | Same table |
| 3 | Charts have `role="img"` with a description; the delay slider and comparison pickers have labels. | Scorecard accessibility check passes |

## Round 7 critique

1. **A trial could be timed while the tab was in the background.** Switching tabs, a notification that takes focus, or a phone call on a mobile browser throttles timers to once a second or more and stops painting. The green signal then appears late, or the reaction is timed from a frame that was never shown. Nothing marked those trials, so one interruption could add a reaction time hundreds of milliseconds off, or cut one short.
2. **A busy page shifted the go time.** The go time is the timestamp of the frame that paints green. If the page is held up (garbage collection, another heavy tab), that frame comes late, and nothing checked how late.

## Round 7 responses

| # | Change | Evidence |
|---|---|---|
| 1 | Hiding the tab or losing window focus pauses the test. A trial in progress is stored as restarted (never counted), and the test waits for a tap or Space before starting that trial again. | Headless Chrome test of the live app: a hide during the wait and a focus loss while green both paused the test, no green appeared during a 3 s hidden period, both trials were redone, and 12 valid trials per condition were still collected. |
| 2 | If green is painted more than 50 ms after it was due, the trial is redone and counted as stalled; many stalls lower the quality rating. | Same test with an injected 90 ms stall: the trial was redone and counted. |
| 1, 2 | The CSV has a `restarted` column, and the JSON has both counts. | `npm test`: restarted trials leave the estimate, the trial counts and the early-response count exactly unchanged. |

## Round 8 critique

1. **The first trials of a session were analysed.** People are slower for their first few reactions while they settle in. Those trials all fall in the first hand block, which slows the hand and shortens foot − hand. In simulation a 100–200 ms slow start shortened it by 6–25 ms (true value 40 ms) and dropped the 95% interval coverage to 63–92%. Nothing in the app guarded against this, and a shorter gap means a faster apparent speed.
2. **Slowing after each break was never checked either.** Each block begins after a pause, and the first trial after a pause is usually slow.

## Round 8 responses

| # | Change | Evidence (`validation/warmup.js`, 200 simulated sessions per cell) |
|---|---|---|
| 1 | The test now starts with 5 practice trials per limb, recorded and exported (CSV `practice` column) but never analysed. A checkbox turns them off. | Slow session start: bias −6 to −25 ms → within ±1.3 ms; coverage 63–92% → 93–97%. With no slow start, results are unchanged (bias within ±1 ms either way). |
| 2 | No change needed. | A block start 150 ms slower changes the bias by at most 1 ms, because both limbs have the same number of block starts and the Hodges–Lehmann shift is not moved by a few slow trials. |
