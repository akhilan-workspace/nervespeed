/* NerveSpeed v1.0 statistics, copied from the v1.0 index.html (branch v1.0) and wrapped for Node,
 * so v1 and v2 can be compared on identical simulated data. Logic unchanged. */
'use strict';
const { mulberry32 } = require('../core.js');
const median = a => { const b = [...a].filter(v => isFinite(v)).sort((x, y) => x - y), m = b.length >> 1; return b.length ? (b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2) : 0; };
const validRT = rt => rt >= 100 && rt <= 800;
function bootstrapCI(hand, foot, dL, iters, RNG) {
  const vs = [];
  const rs = a => { const o = []; for (let i = 0; i < a.length; i++) o.push(a[(RNG() * a.length) | 0]); return o; };
  for (let k = 0; k < iters; k++) { const mh = median(rs(hand)), mf = median(rs(foot)), dt = (mf - mh) / 1000; if (dt > 1e-4) vs.push(dL / dt); }
  vs.sort((a, b) => a - b);
  return vs.length ? { lo: vs[Math.floor(vs.length * 0.025)], hi: vs[Math.floor(vs.length * 0.975)], n: vs.length } : { lo: null, hi: null, n: 0 };
}
function analyzeV1(trials, Lh, Lf, seed = 99) {
  const hand = trials.hand.filter(t => validRT(t.rt)).map(t => t.rt), foot = trials.foot.filter(t => validRT(t.rt)).map(t => t.rt);
  const dL = Lf - Lh, mh = median(hand), mf = median(foot), dRT = mf - mh;
  const ncv = dRT > 0 ? dL / (dRT / 1000) : null;
  const ci = (hand.length >= 3 && foot.length >= 3) ? bootstrapCI(hand, foot, dL, 2000, mulberry32(seed)) : { lo: null, hi: null, n: 0 };
  const valid = hand.length >= 5 && foot.length >= 5 && dRT > 0 && ncv != null && ncv < 200;
  return { dRT, ncv, ci, valid, conductionClaimMs: valid ? Lf / ncv * 1000 : null };
}
module.exports = { analyzeV1 };
