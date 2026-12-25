# NerveSpeed — Estimate Your Nerve Conduction Velocity from Reaction Time

> An educational neuroscience toy: react to a flash with a **finger** vs a **toe**, and the extra
> delay over the extra nerve length estimates how fast your nerves conduct.
> **Not a medical device. Not a nerve conduction study.**

NerveSpeed is the fourth in a small "measure your own body" family with **CapScope** (capillary
refill), **PupilTrace** (pupil light reflex), and **DDKScope** (speech rate). Same shape — measure
→ statistics → a meaningful number → confidence → insight — but a new kind of signal: **reaction-time
trials and bootstrap statistics**, and a new system: the **peripheral nerves**.

---

## 1. The idea (and why it's a great "knowledge about the body" project)

When you react to a stimulus, the signal takes a round trip: eye → brain → spinal cord →
**peripheral motor nerve** → muscle. The trip to your **foot** is longer than the trip to your
**hand** — by roughly a metre of nerve. So if you respond to the *same* flash with a finger tap
versus a toe tap, the foot is measurably slower, and:

```
            Δ(reaction time, foot − hand)
velocity ≈ ───────────────────────────────
            Δ(nerve path length, foot − hand)
```

Real peripheral nerves conduct at ≈ **50 m/s** (about 180 km/h). Two things make this project
genuinely insightful:

1. **Most of your reaction time is *not* nerve travel.** Of a ~250 ms reaction, only ~10–40 ms is
   the peripheral conduction; the rest is phototransduction, brain processing, decision, and muscle
   activation. NerveSpeed shows you that split directly (the line's **intercept** is the
   non-conduction time).
2. **The honest confound is the lesson.** The foot is also slower for **biomechanical** reasons
   (more limb inertia, different muscles), so the simple method *underestimates* true nerve speed.
   That's exactly why a clinical nerve conduction study **stimulates the nerve directly at two
   points** and records the muscle — removing the brain and biomechanics. Understanding *why this
   toy is an underestimate* teaches you what a real NCV test actually does.

This is a classic, beautiful DIY physiology experiment that almost nobody has built as a clean,
self-contained tool.

---

## 2. How it works

```
many reaction-time trials  (HAND block: finger ;  FOOT block: toe)
        │   reject anticipations (<100 ms) and lapses (>800 ms)
        ▼
median RT per condition  →  ΔRT = median(foot) − median(hand)
        │
velocity = Δpath / ΔRT          (Δpath estimated from your height, editable)
intercept = non-conduction (brain + movement) time
        ▼
bootstrap 95% CI  +  confidence (trial count, CI width, ΔRT vs noise)
```

- **Stimulus timing** is taken at the actual paint (via `requestAnimationFrame` + `performance.now()`),
  and responses come from `keydown` (Space) or a tap on the box.
- **Robust statistics:** medians (not means) resist the occasional slow lapse; a **bootstrap**
  (2000 resamples) gives the confidence interval on velocity — important because the hand/foot gap
  is small relative to trial-to-trial noise.
- **Path length** defaults from your height (hand ≈ 0.44·H, foot ≈ 0.80·H) and is fully editable.

---

## 3. Running it

Pure client-side HTML/JS — **no build, no server, no dependencies, no camera/mic.** Just double-click
`index.html` (or serve it with `python3 -m http.server 4181`).

### Two ways to use it
1. **Simulate** — `Typical / Fast / Slowed conduction / Idealized` buttons generate reaction-time
   trials from a known underlying conduction velocity (plus realistic central time, the
   biomechanical penalty, and noise) and run the *exact same statistics*. The **Idealized** button
   sets the biomechanical confound to zero so you can watch the apparent velocity jump from ~13 m/s
   back up toward the true ~50 m/s — the clearest way to *see* the confound.
2. **Test yourself** — set trials per block, run a **Hand block** (finger on Space), then a **Foot
   block** (put the keyboard on the floor and tap Space with your big toe, or tap the box on a
   touchscreen with your foot). Only respond on **green**.

Export the **trials CSV**, **report JSON**, or **chart PNG**; **save** repeated runs for a session
mean ± SD.

> Verified against ground truth: the simulator's known velocities are recovered by the analysis —
> Typical ≈ 13 m/s (confounded), Slowed ≈ 9 m/s, and **Idealized ≈ 50–60 m/s** with the confound
> removed; a run where the foot isn't slower is reported *indeterminate* (no fabricated number).

---

## 4. Using it *as a student research project*

**Research question.** *How much of reaction time is nerve conduction vs. central processing, and can
a reaction-time paradigm estimate conduction velocity — and what biases it?*

**Hypotheses**
- H1: ΔRT (foot − hand) scales with limb length across people (taller → larger ΔRT).
- H2: The apparent velocity is *systematically lower* than textbook NCV, and the gap shrinks when the
  movement is matched (the confound).
- H3: Cooling a hand (briefly, safely) slows the apparent velocity (conduction is temperature-dependent).

**Experiments**
- Measure several volunteers; regress ΔRT against measured limb length → slope estimates a group
  conduction velocity.
- Compare **visual vs auditory** go-signals (auditory RT is faster/less variable).
- **Cold vs warm** hand (a cool pack for a minute) → does apparent velocity drop? (Real NCV falls
  ~2 m/s per °C.)
- Vary trials/block and watch the bootstrap CI tighten — a lesson in measurement precision.

**Analysis from the exported data**
- Bootstrap / CI on velocity (built in); regression of RT vs path length.
- Decompose RT into conduction (slope) vs processing (intercept).
- Bland–Altman of repeat sessions (test–retest).

**What to write up:** the reaction-time chain, the conduction-velocity estimate and its CI, the
intercept (processing time) insight, and a rigorous discussion of the **biomechanical confound** and
how a clinical NCV study removes it.

---

## 5. Limitations (be upfront about these)

- **Biomechanical confound** dominates: the foot is slower to *move*, not just to *signal*, so the
  number underestimates true NCV. This is the headline caveat.
- **Path length is estimated**, not measured; the geometric body length isn't exactly the neural path.
- **Display/keyboard latency** adds a roughly constant offset (it mostly cancels in the hand−foot
  difference, which is why the *difference* method is used).
- **Small signal, big noise:** the hand/foot gap (~tens of ms) is comparable to trial-to-trial
  variability, so many trials are needed — the CI makes this honest.
- **Not diagnostic.** This cannot detect neuropathy; a real nerve conduction study is a different,
  instrumented measurement.

## 6. Possible extensions

- **Auditory** go-signal and **release** (lift-off) responses for cleaner timing.
- A **third site** (e.g., knee/thigh tap) to fit a proper RT-vs-distance regression instead of two points.
- **Temperature** logging to demonstrate the conduction–temperature relationship.
- Pair with the other tools into one "objective bedside-signs / measure-your-body" suite.

---

## 7. Selected reading (verify before citing)

- Healthy adult peripheral motor nerve conduction velocity ≈ 45–55 m/s.
- Simple reaction-time literature: visual RT ≈ 200–270 ms, auditory faster; large central component.
- Classic classroom "human nerve conduction / reaction-time chain" demonstrations.

---

### Files
- `index.html` — the entire app (UI + trial runner + bootstrap statistics + charts + export).

**Disclaimer:** NerveSpeed is for education and curiosity only. It is not a medical device, is not a
nerve conduction study, and must never be used to make decisions about anyone's health.

---

Built by Akhilan S K (B.S. Medical Sciences and Engineering, IIT Madras). Part of a small set of tools that turn subjective bedside tests into measured numbers, alongside [PupilTrace](https://github.com/akhilan-workspace/pupiltrace), [DDKScope](https://github.com/akhilan-workspace/ddkscope) and [NerveSpeed](https://github.com/akhilan-workspace/nervespeed).
