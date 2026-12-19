const E = require('../public/engine.js'), assert = require('assert');
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;   // seeded noise, tests only
const mk = (n, step, drift, per) => { const bars = []; let p = 100; for (let i = 0; i < n; i++) { const c = 100 + drift * i + 3 * Math.sin(i / per) + (rnd() - .5) * 1.6, o = i ? p : c; p = c;
  bars.push({ t: 1e9 + i * step, o, h: Math.max(o, c) + rnd() * .4, l: Math.min(o, c) - rnd() * .4, c }); } return bars; };
// 1) SL-first rule and TP/time exits
const sb = [{ o: 10, h: 10.5, l: 9.4, c: 10 }, { o: 10, h: 12, l: 9, c: 10 }];
assert.equal(E.simulate(sb, 1, 1, 10, 9.5, 11, 5).reason, 'SL');                       // both touched -> SL
assert.equal(E.simulate([{ o: 10, h: 11.5, l: 9.9, c: 11 }], 0, 1, 10, 9, 11, 5).reason, 'TP');
assert.equal(E.simulate([{ o: 10, h: 10.2, l: 9.9, c: 10.1 }], 0, -1, 10, 11, 9, 5).reason, 'TIME');
// 2) metrics
const m = E.metrics([2, -1, -1, 3, -1], 100);
assert.equal(m.n, 5); assert.equal(m.wins, 2); assert.equal(m.maxConsecL, 2); assert(Math.abs(m.profitFactor - 5 / 3) < 1e-9); assert(Math.abs(m.net - 2) < 1e-9);
assert.equal(m.curve[m.curve.length - 1], 102);
// 3) backtest runs, trades are consistent, and NO LOOK-AHEAD: truncating the future must not change earlier trades
const d = { '15m': mk(3000, 900, .01, 9), '1h': mk(760, 3600, .04, 5), '4h': mk(190, 14400, .16, 3) };
const full = E.backtest(d, { cost: .05 }); assert(full.length > 0, 'no trades generated');
for (const t of full) { const sg = t.dir === 'BUY' ? 1 : -1; assert((t.fill - t.stop) * sg > 0); assert(isFinite(t.R)); }
const cutN = 2000, cutT = d['15m'][cutN - 1].t + 900, cut = { '15m': d['15m'].slice(0, cutN), '1h': d['1h'].filter(b => b.t + 3600 <= cutT), '4h': d['4h'].filter(b => b.t + 14400 <= cutT) };
const part = E.backtest(cut, { cost: .05 }), lim = d['15m'][cutN - 30].t;
assert.deepStrictEqual(part.filter(t => t.t < lim), full.filter(t => t.t < lim), 'look-ahead detected');
const ev = E.evaluate(full, 1); assert.equal(ev.inSample.n + ev.outSample.n, ev.all.n);
const higherCost = E.backtest(d, { cost: .5 }); assert(E.evaluate(higherCost).all.net <= ev.all.net + 1e-9 || higherCost.length !== full.length);
console.log(`backtest tests passed (${full.length} synthetic trades, no look-ahead)`);
