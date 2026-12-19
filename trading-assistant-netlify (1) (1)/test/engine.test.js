const E = require('../public/engine.js'), assert = require('assert');
const mk = (n, drift = .2) => { const bars = []; let p = 100;
  for (let i = 0; i < n; i++) { const c = 100 + drift * i + 2 * Math.sin(i / 3), o = i ? p : c; p = c;
    bars.push({ t: 1e9 + i * 900, o, h: Math.max(o, c) + .3, l: Math.min(o, c) - .3, c }); } return bars; };
const eng = (b, bull) => { const c = b[b.length - 1].c, t = b[b.length - 1].t, x = bull
  ? [{ o: c, c: c - .5, h: c + .1, l: c - .6 }, { o: c - .6, c: c + 1, h: c + 1.1, l: c - .7 }]
  : [{ o: c, c: c + .5, h: c + .6, l: c - .1 }, { o: c + .6, c: c - 1, h: c + .7, l: c - 1.1 }];
  return b.concat(x.map((z, i) => ({ t: t + 900 * (i + 1), ...z }))); };
// RSI textbook value (same check as the Python suite)
const cl = [44.34,44.09,44.15,43.61,44.33,44.83,45.10,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28];
assert(Math.abs(E.rsi(cl)[14] - 70.5) < .2, 'rsi');
assert.equal(E.positionSize({ balance: 10000, riskPct: 1, entry: 1.1, stop: 1.095, contractSize: 1e5, quoteToAccount: 1 }).lots, .2);
assert.equal(E.positionSize({ balance: 10000, riskPct: 1, entry: 2000, stop: 1990, contractSize: 100, quoteToAccount: 1 }).lots, .1);
assert.throws(() => E.positionSize({ balance: 1, riskPct: 1, entry: 1, stop: 1, contractSize: 1, quoteToAccount: 1 }));
assert.equal(E.signal({ '15m': mk(20) }, '15m', ['1h']).category, 'NO TRADE');
assert.equal(E.signal({ '15m': mk(100) }, '15m', ['1h']).category, 'NO TRADE');
assert.equal(E.signal({ '4h': mk(150), '1h': mk(150, -.2), '15m': mk(150) }, '15m', ['4h', '1h']).category, 'WAIT');
assert.equal(E.signal({ '1h': mk(150), '15m': mk(150) }, '15m', ['1h']).category, 'WAIT'); // bias, no confirmation
let hit = 0; for (const n of [150, 151, 152]) { const b = mk(n), r = E.signal({ '1h': b, '15m': eng(b, true) }, '15m', ['1h']);
  if (/BUY/.test(r.category)) { hit++; assert(r.stop_loss < r.entry && r.entry < r.take_profits[0] && r.take_profits[0] < r.take_profits[2]);
    assert.equal(Object.values(r.factors).reduce((a, b) => a + b), r.confidence); } }
assert(hit >= 1, 'expected at least one BUY in good locations');
let sh = 0; for (const n of [141, 142, 143]) { const b = mk(n, -.2), r = E.signal({ '1h': b, '15m': eng(b, false) }, '15m', ['1h']);
  if (/SELL/.test(r.category)) { sh++; assert(r.take_profits[2] < r.take_profits[0] && r.take_profits[0] < r.entry && r.entry < r.stop_loss); } }
assert(sh >= 1, 'expected at least one SELL');
console.log('all JS engine tests passed');
