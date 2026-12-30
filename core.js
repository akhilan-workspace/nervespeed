/* NerveSpeed core v2 — simulation + statistics, no DOM.
 * Works in the browser (window.NerveCore) and in Node (require('./core.js')).
 * Every number in README.md / CRITIQUE.md is produced by validation/run.js using this file.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NerveCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VERSION = '2.0.0';

  /* ---------- random numbers (seedable) ---------- */
  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(rng) { let u = 0, v = 0; while (u === 0) u = rng(); while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function expo(rng, m) { let u = 0; while (u === 0) u = rng(); return -Math.log(u) * m; }

  /* ---------- descriptive statistics ---------- */
  const sum = a => a.reduce((s, v) => s + v, 0);
  const mean = a => a.length ? sum(a) / a.length : NaN;
  function sd(a) { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); }
  function quantile(a, q) { // type-7 (linear interpolation), like R's default
    const b = a.filter(Number.isFinite).sort((x, y) => x - y); if (!b.length) return NaN;
    const h = (b.length - 1) * q, lo = Math.floor(h), hi = Math.ceil(h);
    return b[lo] + (h - lo) * (b[hi] - b[lo]);
  }
  const median = a => quantile(a, 0.5);
  function mad(a) { const m = median(a); return 1.4826 * median(a.map(v => Math.abs(v - m))); }
  /** Hodges–Lehmann shift: median of all pairwise differences (b_j − a_i). */
  function hodgesLehmann(a, b) {
    const d = new Float64Array(a.length * b.length); let k = 0;
    for (let j = 0; j < b.length; j++) for (let i = 0; i < a.length; i++) d[k++] = b[j] - a[i];
    d.sort(); const n = d.length; return n ? (n % 2 ? d[(n - 1) / 2] : (d[n / 2 - 1] + d[n / 2]) / 2) : NaN;
  }
  function spearman(x, y) {
    const rank = v => { const idx = v.map((val, i) => [val, i]).sort((p, q) => p[0] - q[0]); const r = new Array(v.length);
      for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
        for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
    if (x.length < 3) return NaN; const rx = rank(x), ry = rank(y), mx = mean(rx), my = mean(ry);
    let n = 0, dx = 0, dy = 0; for (let i = 0; i < rx.length; i++) { n += (rx[i] - mx) * (ry[i] - my); dx += (rx[i] - mx) ** 2; dy += (ry[i] - my) ** 2; }
    return dx && dy ? n / Math.sqrt(dx * dy) : 0;
  }

  /* ---------- trial validity ---------- */
  const RT_MIN = 100, RT_MAX = 800;
  const validRT = rt => Number.isFinite(rt) && rt >= RT_MIN && rt <= RT_MAX;

  /* ---------- path model ---------- */
  /** Path lengths (m) from body height (cm). Total cortex → effector path; see README §2. */
  function pathsFromHeight(hCm) { return { hand: 0.44 * hCm / 100, foot: 0.80 * hCm / 100 }; }

  /* ---------- simulator ----------
   * RT = central (ex-Gaussian: mu + N(0,sigma) + Exp(tau)) + path/v + foot movement delay
   *      + keyboard polling (U[0,poll]) + slow drift across the session (fatigue/practice)
   * plus anticipations (responses before or just after the go signal) and lapses.
   */
  const SCENARIOS = {
    typical: { label: 'Typical', vTrue: 50, mu: 205, sigma: 22, tau: 35, biomech: 28 },
    fast:    { label: 'Fast', vTrue: 55, mu: 172, sigma: 16, tau: 25, biomech: 22 },
    chilled: { label: 'Slowed conduction', vTrue: 28, mu: 222, sigma: 24, tau: 38, biomech: 30 },
    ideal:   { label: 'Idealized (no foot delay)', vTrue: 50, mu: 205, sigma: 8, tau: 6, biomech: 0 },
  };
  function simulate(p) {
    const o = Object.assign({ vTrue: 50, mu: 205, sigma: 22, tau: 35, biomech: 28, Lh: 0.75, Lf: 1.36,
      nPerBlock: 40, design: 'abba', driftMsPerTrial: 0, warmupMs: 0, practiceMs: 0, practiceN: 0, pAnticip: 0.04, pLapse: 0.03, pollMs: 8, seed: 1 }, p);
    const rng = mulberry32(o.seed);
    // build the trial order
    const half = Math.ceil(o.nPerBlock / 2), order = [], P = o.practiceN;
    // optional practice: P hand then P foot trials first, recorded but never analysed
    for (let i = 0; i < P; i++) order.push('hand'); for (let i = 0; i < P; i++) order.push('foot');
    if (o.design === 'blocked') { for (let i = 0; i < o.nPerBlock; i++) order.push('hand'); for (let i = 0; i < o.nPerBlock; i++) order.push('foot'); }
    else { for (const [c, n] of [['hand', half], ['foot', half], ['foot', o.nPerBlock - half], ['hand', o.nPerBlock - half]]) for (let i = 0; i < n; i++) order.push(c); }
    // block boundaries: every change of condition, and (ABBA) the break between the two foot blocks
    const blockOf = [], inBlock = []; { let b = 0, i = 0; const sizes = (P ? [P, P] : []).concat(o.design === 'blocked' ? [o.nPerBlock, o.nPerBlock] : [half, half, o.nPerBlock - half, o.nPerBlock - half]);
      for (const n of sizes) { for (let j = 0; j < n; j++) { blockOf.push(b); inBlock.push(j); i++; } b++; } }
    const trials = { hand: [], foot: [] };
    order.forEach((cond, k) => {
      const L = cond === 'hand' ? o.Lh : o.Lf;
      let rt = o.mu + gauss(rng) * o.sigma + expo(rng, o.tau) + L / o.vTrue * 1000 + (cond === 'foot' ? o.biomech : 0)
        + rng() * o.pollMs + o.driftMsPerTrial * k
        + o.warmupMs * Math.exp(-inBlock[k])   // slower first trials after each break: warmupMs, then 37%, 14%, …
        + o.practiceMs * Math.exp(-k / 3);     // practice: the first few trials of the whole session are slower
      let anticip = false;
      if (rng() < o.pAnticip) { rt = -250 + rng() * 340; if (rt < 0) { anticip = true; rt = NaN; } }
      else if (rng() < o.pLapse) rt += 300 + rng() * 500;
      trials[cond].push(Object.assign({ rt, anticip, seq: k, block: blockOf[k], inBlock: inBlock[k] }, k < 2 * P ? { practice: true } : {}));
    });
    const dL = o.Lf - o.Lh, condMs = dL / o.vTrue * 1000, dTrue = condMs + o.biomech;
    return { trials, order, params: o,
      truth: { dRT: dTrue, conductionMs: condMs, biomech: o.biomech, vTrue: o.vTrue, vApparent: dL / (dTrue / 1000), dL } };
  }

  /* ---------- analysis ---------- */
  function bootstrapShift(hand, foot, iters, rng) {
    const out = new Float64Array(iters), nh = hand.length, nf = foot.length, h = new Array(nh), f = new Array(nf);
    for (let k = 0; k < iters; k++) {
      for (let i = 0; i < nh; i++) h[i] = hand[(rng() * nh) | 0];
      for (let i = 0; i < nf; i++) f[i] = foot[(rng() * nf) | 0];
      out[k] = hodgesLehmann(h, f);
    }
    return Array.from(out);
  }
  /** v = dL / ((Δ − b)/1000); returns Infinity when the corrected delay is ≤ 0. */
  const velocity = (dL, deltaMs, b) => (deltaMs - b) > 0 ? dL / ((deltaMs - b) / 1000) : Infinity;

  function analyze(trials, opts) {
    const o = Object.assign({ Lh: 0.75, Lf: 1.36, biomechAssumed: 0, vRef: 50, iters: 2000, seed: 99, ciLevel: 0.95 }, opts);
    // practice trials are kept in the record (and the CSV) but never analysed
    const nPractice = (trials.hand || []).concat(trials.foot || []).filter(t => t.practice).length;
    const all = { hand: (trials.hand || []).filter(t => !t.practice), foot: (trials.foot || []).filter(t => !t.practice) };
    const hand = all.hand.filter(t => validRT(t.rt)).map(t => t.rt), foot = all.foot.filter(t => validRT(t.rt)).map(t => t.rt);
    const dL = o.Lf - o.Lh;
    const res = { version: VERSION, nHand: hand.length, nFoot: foot.length, hand, foot, Lh: o.Lh, Lf: o.Lf, dL,
      anticipations: all.hand.concat(all.foot).filter(t => t.anticip || (Number.isFinite(t.rt) && t.rt < RT_MIN)).length,
      lapses: all.hand.concat(all.foot).filter(t => Number.isFinite(t.rt) && t.rt > RT_MAX).length,
      // trials restarted because the tab lost focus, or because the display stalled before showing green: never counted
      practice: nPractice, interrupted: all.hand.concat(all.foot).filter(t => t.interrupted).length, stalled: all.hand.concat(all.foot).filter(t => t.stalled).length,
      biomechAssumed: o.biomechAssumed, vRef: o.vRef };
    res.mh = median(hand); res.mf = median(foot); res.dMedian = res.mf - res.mh;
    res.iqrH = [quantile(hand, 0.25), quantile(hand, 0.75)]; res.iqrF = [quantile(foot, 0.25), quantile(foot, 0.75)];
    const enough = hand.length >= 5 && foot.length >= 5 && dL > 0;
    if (!enough) { res.valid = false; res.quality = { level: 'Poor', reasons: ['need at least 5 valid trials in each block'] }; return res; }

    res.delta = hodgesLehmann(hand, foot);                       // ms, foot − hand
    const boot = bootstrapShift(hand, foot, o.iters, mulberry32(o.seed));
    const a = (1 - o.ciLevel) / 2;
    res.deltaCI = [quantile(boot, a), quantile(boot, 1 - a)];
    res.pFootNotSlower = boot.filter(v => v <= 0).length / boot.length;   // one-sided bootstrap p
    const b = o.biomechAssumed;
    res.ncv = velocity(dL, res.delta, b);
    // invert the Δ interval (velocity is monotone decreasing in Δ)
    res.ncvCI = [velocity(dL, res.deltaCI[1], b), velocity(dL, res.deltaCI[0], b)];
    res.ncvUnbounded = !Number.isFinite(res.ncvCI[1]);
    // decomposition at a reference conduction speed (textbook ~50 m/s)
    res.conductionAtRef = dL / o.vRef * 1000;
    res.nonConduction = res.delta - res.conductionAtRef;
    res.nonConductionCI = [res.deltaCI[0] - res.conductionAtRef, res.deltaCI[1] - res.conductionAtRef];
    res.handConductionAtRef = o.Lh / o.vRef * 1000;
    // sensitivity: implied speed for an assumed foot movement delay b
    res.sensitivity = [];
    for (let bb = 0; bb <= 60; bb += 2) res.sensitivity.push({ b: bb, v: velocity(dL, res.delta, bb) });
    // trial planning: n per condition for a ±10 ms (95%) interval on Δ (HL efficiency ≈ 0.955 vs mean)
    const sh = mad(hand), sf = mad(foot);
    res.spread = { hand: sh, foot: sf };
    res.nFor10ms = Math.ceil(1.96 ** 2 * (sh * sh + sf * sf) / 0.955 / 100);
    // drift diagnostics: RT vs order within each condition
    const seqs = c => all[c].filter(t => validRT(t.rt));
    res.driftRho = { hand: spearman(seqs('hand').map(t => t.seq ?? 0), seqs('hand').map(t => t.rt)),
                     foot: spearman(seqs('foot').map(t => t.seq ?? 0), seqs('foot').map(t => t.rt)) };
    // input devices: a keyboard and a touchscreen differ in latency by tens of ms, which lands directly in Δ
    const dom = c => { const n = {}; all[c].filter(t => validRT(t.rt)).forEach(t => { const k = t.input || 'unknown'; n[k] = (n[k] || 0) + 1; });
      const e = Object.entries(n).sort((a, b) => b[1] - a[1]); return e.length ? e[0][0] : 'unknown'; };
    res.input = { hand: dom('hand'), foot: dom('foot') };
    res.inputMismatch = res.input.hand !== 'unknown' && res.input.foot !== 'unknown' && res.input.hand !== res.input.foot;
    res.valid = res.delta > 0 && res.deltaCI[1] > 0;
    res.quality = score(res);
    return res;
  }
  const RANK = { Good: 0, Fair: 1, Poor: 2 }, worse = (x, y) => RANK[y] > RANK[x] ? y : x;
  function score(r) {
    const reasons = []; let lvl = 'Good';
    if (!r.valid) return { level: 'Poor', reasons: ['the foot was not reliably slower than the hand'].concat(r.inputMismatch ? ['the two conditions used different input devices (' + r.input.hand + ' vs ' + r.input.foot + ')'] : []) };
    if (r.deltaCI[0] <= 0) { reasons.push('the 95% interval for the foot−hand delay includes zero, so the speed has no upper bound'); lvl = worse(lvl, 'Fair'); }
    if (r.nHand < 15 || r.nFoot < 15) { reasons.push('few trials, so the interval is wide; about ' + r.nFor10ms + ' per condition would pin the delay to ±10 ms'); lvl = worse(lvl, 'Fair'); }
    if (r.anticipations > Math.max(2, 0.2 * (r.nHand + r.nFoot))) { reasons.push('many early responses: wait for green'); lvl = worse(lvl, 'Fair'); }
    if (r.inputMismatch) { reasons.push('the two conditions used different input devices (' + r.input.hand + ' vs ' + r.input.foot + '); their latencies differ by tens of ms, so use the same device for both'); lvl = worse(lvl, 'Poor'); }
    if (r.interrupted) reasons.push(r.interrupted + ' trial' + (r.interrupted > 1 ? 's were' : ' was') + ' restarted because the window lost focus (they are not counted)');
    if (r.stalled > Math.max(2, 0.1 * (r.nHand + r.nFoot))) { reasons.push('the screen often stalled before showing green (' + r.stalled + ' trials redone); close other tabs and apps, since a stalled display adds timing error'); lvl = worse(lvl, 'Fair'); }
    if (Math.abs(r.driftRho.hand) > 0.5 || Math.abs(r.driftRho.foot) > 0.5) { reasons.push('reaction times drift strongly across the session (fatigue or practice); prefer the ABBA order'); lvl = worse(lvl, 'Fair'); }
    return { level: lvl, reasons };
  }

  /**
   * Group design: regress each person's Δ on their Δpath. The slope (ms per m) is 1/velocity and is not biased by a
   * movement delay that is the same on average for everyone. Returns slope, velocity and a bootstrap CI over people.
   */
  function groupRegression(people, iters = 2000, seed = 5) {
    const fit = ps => { const mx = mean(ps.map(p => p.dL)), my = mean(ps.map(p => p.delta)); let sxy = 0, sxx = 0;
      for (const p of ps) { sxy += (p.dL - mx) * (p.delta - my); sxx += (p.dL - mx) ** 2; } const b = sxx ? sxy / sxx : NaN; return { slope: b, intercept: my - b * mx }; };
    const f = fit(people), rng = mulberry32(seed), bs = [];
    for (let k = 0; k < iters; k++) { const s = people.map(() => people[(rng() * people.length) | 0]); const b = fit(s).slope; if (Number.isFinite(b)) bs.push(b); }
    const ci = [quantile(bs, 0.025), quantile(bs, 0.975)], v = b => b > 0 ? 1000 / b : Infinity;
    return { n: people.length, slope: f.slope, intercept: f.intercept, slopeCI: ci, v: v(f.slope), vCI: [v(ci[1]), v(ci[0])] };
  }
  /** Simulate a group of people: heights ~ N(mean, sd) cm, per-person movement delay ~ N(b, bSd), measurement SE. */
  function simulateGroup(o) {
    const p = Object.assign({ n: 20, hMean: 168, hSd: 9, vTrue: 50, biomech: 28, biomechSd: 8, se: 8, biomechPerCm: 0, seed: 1 }, o), rng = mulberry32(p.seed), out = [];
    for (let i = 0; i < p.n; i++) { const h = p.hMean + p.hSd * gauss(rng), path = pathsFromHeight(h), dL = path.foot - path.hand;
      const b = p.biomech + p.biomechSd * gauss(rng) + p.biomechPerCm * (h - p.hMean);
      out.push({ h, dL, delta: dL / p.vTrue * 1000 + b + p.se * gauss(rng) }); }
    return out;
  }

  /**
   * Compare two sessions of the same person (e.g. before and after cooling the leg). Each session is
   * { hand: [rt...], foot: [rt...] } of valid reaction times. Returns the change in the foot−hand delay (B − A)
   * with a percentile bootstrap 95% interval (trials resampled within each block of each session) and whether the
   * interval excludes zero. A movement delay that is the same in both sessions cancels in this difference.
   */
  function compareSessions(A, B, opts) {
    const o = Object.assign({ iters: 2000, seed: 17 }, opts), rng = mulberry32(o.seed);
    const ok = s => s.hand.length >= 5 && s.foot.length >= 5; if (!ok(A) || !ok(B)) return null;
    const dA = hodgesLehmann(A.hand, A.foot), dB = hodgesLehmann(B.hand, B.foot), bA = bootstrapShift(A.hand, A.foot, o.iters, rng), bB = bootstrapShift(B.hand, B.foot, o.iters, rng);
    const diffs = bA.map((v, i) => bB[i] - v), ci = [quantile(diffs, 0.025), quantile(diffs, 0.975)];
    const se = (ci[1] - ci[0]) / 3.92; // smallest change these two sessions could detect 80% of the time: about 2.8 standard errors
    return { dA, dB, change: dB - dA, ci, changed: ci[0] > 0 || ci[1] < 0, minDetectable: 2.8 * se };
  }

  return { VERSION, SCENARIOS, compareSessions, groupRegression, simulateGroup, mulberry32, gauss, median, quantile, mad, mean, sd, hodgesLehmann, spearman,
    validRT, RT_MIN, RT_MAX, pathsFromHeight, simulate, analyze, velocity };
});
