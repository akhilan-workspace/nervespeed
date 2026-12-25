// Round 3: can a group study (README H1) recover conduction speed from the slope of Δ on path difference?
// Run: node validation/group_power.js [--write]
'use strict';
const C = require('../core.js'), fs = require('fs'), path = require('path');
const REPS = 200, rows = [];
for (const n of [10, 30, 100, 300, 1000]) {
  let cov = 0, pos = 0, bounded = 0; const w = [];
  for (let r = 0; r < REPS; r++) {
    const g = C.simulateGroup({ n, seed: 1000 * n + r });
    const f = C.groupRegression(g, 500, r);
    if (f.vCI[0] <= 50 && 50 <= f.vCI[1]) cov++;
    if (f.slopeCI[0] > 0) pos++;
    if (f.slopeCI[0] > 0 && Number.isFinite(f.vCI[1])) bounded++;
    w.push(f.slopeCI[1] - f.slopeCI[0]);
  }
  rows.push({ n, coverage: cov / REPS, slopeDetected: pos / REPS, halfWidth: C.median(w) / 2 });
}
// Height-linked movement delay (taller people slower to move a longer leg) biases the slope directly
const biased = C.groupRegression(C.simulateGroup({ n: 5000, seed: 9, biomechPerCm: 0.2 }), 300, 1);
let md = '\n## Round 3: group study power (README H1)\n\nSimulated people: height 168 ± 9 cm, true speed 50 m/s (slope 20 ms/m), movement delay 28 ± 8 ms between people, per-person Δ standard error 8 ms. ' + REPS + ' groups per size.\n\n| People | 95% CI covers 50 m/s | Slope detected (> 0) | Median slope CI half-width |\n|---|---|---|---|\n';
for (const r of rows) md += `| ${r.n} | ${(100 * r.coverage).toFixed(0)}% | ${(100 * r.slopeDetected).toFixed(0)}% | ±${r.halfWidth.toFixed(0)} ms/m |\n`;
md += `\nIf movement delay grows 0.2 ms per cm of height (a plausible longer-leg effect), 5,000 people give a slope of ${biased.slope.toFixed(1)} ms/m, i.e. ${biased.v.toFixed(0)} m/s instead of 50: the "constant delay cancels" argument fails as soon as delay depends on body size.\n`;
console.log(md);
if (process.argv.includes('--write')) fs.appendFileSync(path.join(__dirname, 'RESULTS.md'), md);
