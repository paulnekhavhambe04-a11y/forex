/* Deterministic engine (port of the tested Python core). No randomness, no LLM. Candle = {t(sec),o,h,l,c} */
(function (root) {
  const E = {};
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  E.ema = (v, n) => { const k = 2 / (n + 1), o = v.map(() => NaN); let p = NaN;
    for (let i = 0; i < v.length; i++) { if (isNaN(v[i])) continue; p = isNaN(p) ? v[i] : v[i] * k + p * (1 - k); if (i >= n - 1) o[i] = p; } return o; };
  function wilder(x, n) { const o = x.map(() => NaN), f = x.findIndex(v => !isNaN(v));
    if (f < 0 || x.length - f < n) return o; const s = f + n - 1; o[s] = mean(x.slice(f, s + 1));
    for (let i = s + 1; i < x.length; i++) o[i] = (o[i - 1] * (n - 1) + x[i]) / n; return o; }
  E.rsi = (c, n = 14) => { const d = c.map((v, i) => i ? v - c[i - 1] : NaN);
    const g = wilder(d.map(v => isNaN(v) ? NaN : Math.max(v, 0)), n), l = wilder(d.map(v => isNaN(v) ? NaN : Math.max(-v, 0)), n);
    return g.map((v, i) => l[i] === 0 ? (v > 0 ? 100 : NaN) : 100 - 100 / (1 + v / l[i])); };
  E.atr = (bars, n = 14) => wilder(bars.map((b, i) => i ? Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)) : NaN), n);
  E.macdHist = c => { const a = E.ema(c, 12), b = E.ema(c, 26), line = a.map((v, i) => v - b[i]);
    const sig = E.ema(line, 9); return line.map((v, i) => v - sig[i]); };
  E.swings = (bars, n = 2) => { const out = [];
    for (let i = n; i < bars.length - n; i++) {
      const L = bars.slice(i - n, i), R = bars.slice(i + 1, i + n + 1);
      if (bars[i].h > Math.max(...L.map(b => b.h)) && bars[i].h >= Math.max(...R.map(b => b.h))) out.push({ idx: i, kind: 'high', price: bars[i].h, conf: i + n });
      if (bars[i].l < Math.min(...L.map(b => b.l)) && bars[i].l <= Math.min(...R.map(b => b.l))) out.push({ idx: i, kind: 'low', price: bars[i].l, conf: i + n });
    } return out.sort((a, b) => a.idx - b.idx); };
  E.trend = sw => { const h = sw.filter(s => s.kind === 'high').slice(-2).map(s => s.price), l = sw.filter(s => s.kind === 'low').slice(-2).map(s => s.price);
    if (h.length < 2 || l.length < 2) return 'unclear';
    return h[1] > h[0] && l[1] > l[0] ? 'bullish' : h[1] < h[0] && l[1] < l[0] ? 'bearish' : 'ranging'; };
  const body = b => Math.abs(b.c - b.o), rng = b => b.h - b.l;
  E.pin = (b, bull) => { const r = rng(b); if (!r) return false; const up = b.h - Math.max(b.o, b.c), lo = Math.min(b.o, b.c) - b.l;
    return body(b) <= .3 * r && (bull ? lo >= .6 * r && up <= .15 * r : up >= .6 * r && lo <= .15 * r); };
  E.engulf = (p, b, bull) => bull ? p.c < p.o && b.c > b.o && b.o <= p.c && b.c >= p.o : p.c > p.o && b.c < b.o && b.o >= p.c && b.c <= p.o;
  E.validate = bars => { const e = [];
    if (!bars || bars.length < 60) e.push(`only ${bars ? bars.length : 0} bars (need 60)`);
    else { if (bars.some(b => [b.o, b.h, b.l, b.c].some(v => !isFinite(v)))) e.push('invalid numbers');
      if (bars.some(b => b.h < b.l || b.h < Math.max(b.o, b.c) - 1e-9 || b.l > Math.min(b.o, b.c) + 1e-9)) e.push('inconsistent OHLC');
      if (bars.some((b, i) => i && b.t <= bars[i - 1].t)) e.push('timestamps not ascending'); } return e; };
  E.snapshot = bars => ({ trend: E.trend(E.swings(bars)) });
  const res = (category, reasons, x = {}) => Object.assign({ category, reasons, state: 'new' }, x);
  E.signal = (data, entryTf = '15m', htf = ['1h', '4h'], expiry = 20) => {
    for (const tf of [entryTf, ...htf]) { if (!data[tf]) return res('NO TRADE', [`missing data for ${tf}`]);
      const er = E.validate(data[tf]); if (er.length) return res('NO TRADE', er.map(e => `${tf}: ${e}`)); }
    const panel = {}; for (const tf of [...htf, entryTf]) panel[tf] = E.snapshot(data[tf]).trend;
    const t = htf.map(tf => panel[tf]), bull = t.filter(x => x === 'bullish').length, bear = t.filter(x => x === 'bearish').length;
    if (bull && bear) return res('WAIT', ['Higher timeframes disagree'], { timeframes: panel });
    if (!bull && !bear) return res('NO TRADE', ['No directional trend on higher timeframes'], { timeframes: panel });
    const isBuy = bull > 0, dir = isBuy ? 'BUY' : 'SELL', want = isBuy ? 'bullish' : 'bearish', sg = isBuy ? 1 : -1;
    const bars = data[entryTf], last = bars.length - 1, a = E.atr(bars)[last], entry = bars[last].c;
    const known = E.swings(bars).filter(s => s.conf <= last);
    const conf = E.engulf(bars[last - 1], bars[last], isBuy) || E.pin(bars[last], isBuy) ||
      E.engulf(bars[last - 2], bars[last - 1], isBuy) || E.pin(bars[last - 1], isBuy);
    if (!conf) return res('WAIT', [`HTF bias ${want}; waiting for ${entryTf} confirmation candle`], { timeframes: panel, bias: want });
    const side = known.filter(s => isBuy ? s.kind === 'low' && s.price < entry : s.kind === 'high' && s.price > entry);
    const base = side.length ? side[side.length - 1].price : entry - sg * 1.5 * a, stop = base - sg * .25 * a, risk = (entry - stop) * sg;
    if (!(risk > 0) || risk > 5 * a) return res('NO TRADE', ['Stop distance invalid or too wide relative to ATR'], { timeframes: panel });
    const opp = known.filter(s => isBuy ? s.kind === 'high' && s.price > entry : s.kind === 'low' && s.price < entry).map(s => s.price);
    const liq = opp.length ? (isBuy ? Math.min(...opp) : Math.max(...opp)) : null, rrl = liq == null ? null : Math.abs(liq - entry) / risk;
    const c = bars.map(b => b.c), e20 = E.ema(c, 20)[last], e50 = E.ema(c, 50)[last], mh = E.macdHist(c)[last], r = E.rsi(c)[last];
    const pts = ((e20 - e50) * sg > 0) + (mh * sg > 0) + (isBuy ? r < 70 : r > 30);
    const factors = { structure_agreement: panel[entryTf] === want ? 25 : 0, htf_alignment: Math.round(20 * Math.max(bull, bear) / htf.length),
      price_action_confirmation: 20, indicator_agreement: Math.round(20 * pts / 3),
      risk_reward_quality: rrl == null ? 0 : rrl >= 2 ? 10 : rrl >= 1.5 ? 7 : rrl >= 1 ? 4 : 0, data_quality: 5 };
    const score = Object.values(factors).reduce((x, y) => x + y, 0);
    if (rrl != null && rrl < 1) return res('WAIT', [`Nearest liquidity only ${rrl.toFixed(2)}R away`], { timeframes: panel, confidence: score, factors });
    return res(score >= 60 ? (score >= 80 ? 'STRONG ' : '') + dir : 'WAIT', [`HTF bias ${want}`, `${entryTf} confirmation candle`], {
      direction: dir, entry, stop_loss: stop, take_profits: [1.5, 2, 3].map(m => entry + sg * risk * m), nearest_liquidity: liq, rr_to_liquidity: rrl,
      timeframes: panel, confidence: score, factors, confidence_note: 'Heuristic checklist, not a calibrated win probability',
      invalidation: `Close ${isBuy ? 'below' : 'above'} ${stop.toFixed(5)} invalidates; expires after ${expiry} ${entryTf} bars`, signal_time: bars[last].t });
  };
  E.positionSize = ({ balance, riskPct, entry, stop, contractSize, quoteToAccount, step = .01 }) => {
    if (!(balance > 0) || !(riskPct > 0 && riskPct <= 100) || entry === stop || !(contractSize > 0) || !(quoteToAccount > 0)) throw new Error('invalid inputs');
    const riskAmt = balance * riskPct / 100, lossPerLot = Math.abs(entry - stop) * contractSize * quoteToAccount;
    const lots = Math.round(Math.floor(riskAmt / lossPerLot / step + 1e-9) * step * 1e8) / 1e8;
    return { riskAmt, lots, actualRisk: lots * lossPerLot, lossPerLot, warning: lots === 0 ? 'Risk budget too small for minimum volume at this stop' : null }; };

  const sum = a => a.reduce((x, y) => x + y, 0), SECS = { '15m': 900, '1h': 3600, '4h': 14400 };
  // Bar-by-bar trade resolution. If SL and TP are both touched in one bar, SL is assumed first (conservative).
  E.simulate = (bars, j0, sg, fill, stop, tp, maxHold) => { const end = Math.min(bars.length - 1, j0 + maxHold);
    for (let j = j0; j <= end; j++) { const b = bars[j];
      if (sg > 0 ? b.l <= stop : b.h >= stop) return { j, exit: stop, reason: 'SL' };
      if (sg > 0 ? b.h >= tp : b.l <= tp) return { j, exit: tp, reason: 'TP' }; }
    return { j: end, exit: bars[end].c, reason: 'TIME' }; };
  // Walk-forward: signal at close of bar i uses only bars <= i (HTF bars only if fully closed); fill at open of bar i+1 plus cost.
  E.backtest = (data, o = {}) => { const { targetR = 2, cost = 0, window = 300, maxHold = 20, entryTf = '15m', htf = ['1h', '4h'], start = 100 } = o;
    const B = data[entryTf], ptr = {}, trades = []; htf.forEach(h => ptr[h] = 0);
    for (let i = start; i < B.length - 1; i++) { const close = B[i].t + SECS[entryTf], d = { [entryTf]: B.slice(Math.max(0, i - window + 1), i + 1) };
      for (const h of htf) { while (ptr[h] < data[h].length && data[h][ptr[h]].t + SECS[h] <= close) ptr[h]++; d[h] = data[h].slice(Math.max(0, ptr[h] - window), ptr[h]); }
      const s = E.signal(d, entryTf, htf); if (!/BUY|SELL/.test(s.category)) continue;
      const sg = s.direction === 'BUY' ? 1 : -1, fill = B[i + 1].o + sg * cost, risk = (fill - s.stop_loss) * sg; if (!(risk > 0)) continue;
      const tp = fill + sg * risk * targetR, r = E.simulate(B, i + 1, sg, fill, s.stop_loss, tp, maxHold);
      trades.push({ t: B[i + 1].t, dir: s.direction, fill, stop: s.stop_loss, tp, exit: r.exit, reason: r.reason, R: (r.exit - fill) * sg / risk, score: s.confidence }); i = r.j; }
    return trades; };
  E.metrics = (p, start = 100) => { const w = p.filter(x => x > 0), l = p.filter(x => x < 0); let eq = start, pk = start, dd = 0, cw = 0, cl = 0, mw = 0, ml = 0; const curve = [start];
    for (const x of p) { eq += x; curve.push(eq); pk = Math.max(pk, eq); dd = Math.max(dd, (pk - eq) / pk); if (x > 0) { cw++; cl = 0 } else if (x < 0) { cl++; cw = 0 } else cw = cl = 0; mw = Math.max(mw, cw); ml = Math.max(ml, cl); }
    const gw = sum(w), gl = -sum(l);
    return { n: p.length, wins: w.length, losses: l.length, winRate: p.length ? w.length / p.length : 0, profitFactor: gl ? gw / gl : gw ? Infinity : 0, net: eq - start, netPct: (eq - start) / start * 100,
      maxDD: dd * 100, avgWin: w.length ? gw / w.length : 0, avgLoss: l.length ? -gl / l.length : 0, maxConsecW: mw, maxConsecL: ml, curve }; };
  // Compounding risk-% sizing from R multiples; reports all trades plus an in-sample (first 70%) / out-of-sample (last 30%) split.
  E.evaluate = (trades, riskPct = 1) => { const pn = ts => { let eq = 100; return ts.map(t => { const d = eq * riskPct / 100 * t.R; eq += d; return d; }); };
    const k = Math.floor(trades.length * .7), ins = trades.slice(0, k), oos = trades.slice(k);
    return { all: E.metrics(pn(trades)), inSample: E.metrics(pn(ins)), outSample: E.metrics(pn(oos)), avgR: trades.length ? sum(trades.map(t => t.R)) / trades.length : 0 }; };
  if (typeof module !== 'undefined') module.exports = E; else root.Engine = E;
})(this);
