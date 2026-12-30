'use strict';
const test = require('node:test'), assert = require('node:assert');
const C = require('../core.js');

test('Hodges–Lehmann shift recovers an exact shift', () => {
  const a = [200, 210, 220, 230, 250, 300], b = a.map(v => v + 37);
  assert.strictEqual(C.hodgesLehmann(a, b), 37);
});
test('velocity inversion and the unbounded case', () => {
  assert.ok(Math.abs(C.velocity(0.61, 12.2, 0) - 50) < 0.01);
  assert.strictEqual(C.velocity(0.61, 20, 25), Infinity);
});
test('ABBA order interleaves hand and foot halves', () => {
  const s = C.simulate({ nPerBlock: 10, design: 'abba', seed: 3 });
  assert.deepStrictEqual(s.order.slice(0, 5), Array(5).fill('hand'));
  assert.deepStrictEqual(s.order.slice(5, 15), Array(10).fill('foot'));
  assert.deepStrictEqual(s.order.slice(15), Array(5).fill('hand'));
});
test('analysis: CI on the delay covers the truth in most simulated sessions', () => {
  let cover = 0; const R = 60;
  for (let r = 0; r < R; r++) { const s = C.simulate(Object.assign({}, C.SCENARIOS.typical, { seed: 100 + r }));
    const a = C.analyze(s.trials, { iters: 400, seed: r }); if (a.deltaCI[0] <= s.truth.dRT && s.truth.dRT <= a.deltaCI[1]) cover++; }
  assert.ok(cover / R > 0.85, 'coverage ' + cover / R);
});
test('few trials with no real gap: speed reported as unbounded', () => {
  const s = C.simulate({ biomech: 0, vTrue: 1e6, nPerBlock: 10, seed: 9 });
  const a = C.analyze(s.trials, { iters: 400 });
  assert.ok(!a.valid || a.ncvUnbounded);
});

test('round 3: mixed input devices are flagged Poor', () => {
  const sim = C.simulate({ nPerBlock: 15, seed: 3 });
  sim.trials.hand.forEach(t => t.input = 'keyboard');
  sim.trials.foot.forEach(t => t.input = 'touch');
  const r = C.analyze(sim.trials, { iters: 300 });
  assert.ok(r.inputMismatch);
  assert.strictEqual(r.quality.level, 'Poor');
  sim.trials.foot.forEach(t => t.input = 'keyboard');
  assert.ok(!C.analyze(sim.trials, { iters: 300 }).inputMismatch);
});

test('round 3: group regression recovers slope with a huge noiseless group', () => {
  const g = C.simulateGroup({ n: 400, biomechSd: 0, se: 0.5, seed: 2 });
  const f = C.groupRegression(g, 300, 1);
  assert.ok(Math.abs(f.v - 50) < 5, 'v=' + f.v);
});

test('round 6: comparing two sessions finds a large change and not a null one', () => {
  const v = s => ({ hand: s.trials.hand.map(t => t.rt).filter(C.validRT), foot: s.trials.foot.map(t => t.rt).filter(C.validRT) });
  const a = C.simulate({ nPerBlock: 40, seed: 31 }), same = C.simulate({ nPerBlock: 40, seed: 32 }), big = C.simulate({ nPerBlock: 40, seed: 33, biomech: 28 + 60 });
  assert.ok(!C.compareSessions(v(a), v(same), { iters: 500 }).changed);
  const c = C.compareSessions(v(a), v(big), { iters: 500 });
  assert.ok(c.changed && c.change > 30, JSON.stringify(c));
});

test('restarted trials (focus lost, screen stalled) are counted but never used', () => {
  const sim = C.simulate(Object.assign({}, C.SCENARIOS.typical, { nPerBlock: 30, seed: 7 }));
  const base = C.analyze(sim.trials, {});
  const t = { hand: sim.trials.hand.concat([{ rt: NaN, interrupted: true }, { rt: NaN, stalled: true }]), foot: sim.trials.foot.concat([{ rt: NaN, interrupted: true }]) };
  const r = C.analyze(t, {});
  assert.equal(r.interrupted, 2); assert.equal(r.stalled, 1);
  assert.equal(r.nHand, base.nHand); assert.equal(r.nFoot, base.nFoot); assert.equal(r.delta, base.delta);
  assert.equal(r.anticipations, base.anticipations);
  assert.ok(r.quality.reasons.some(s => /lost focus/.test(s)));
});

test('practice trials are recorded but not analysed', () => {
  const a = C.simulate(Object.assign({}, C.SCENARIOS.typical, { nPerBlock: 30, practiceN: 5, seed: 11 }));
  assert.equal(a.trials.hand.filter(t => t.practice).length, 5); assert.equal(a.trials.foot.filter(t => t.practice).length, 5);
  const r = C.analyze(a.trials, {}), strip = { hand: a.trials.hand.filter(t => !t.practice), foot: a.trials.foot.filter(t => !t.practice) };
  const r2 = C.analyze(strip, {}); assert.equal(r.practice, 10); assert.equal(r.delta, r2.delta); assert.equal(r.nHand, r2.nHand);
});
