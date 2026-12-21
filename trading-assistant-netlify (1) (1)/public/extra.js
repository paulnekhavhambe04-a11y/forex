/* Backtest, paper trading, journal, analytics, calendar, AI tabs. Data lives in this browser's localStorage (single user). */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'ta_v1', db = { paper: [], manual: [], limits: { dailyLoss: 3, weeklyLoss: 6, maxOpen: 3, maxConsec: 4 } };
  try { Object.assign(db, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
  const fx = (x, d = 2) => x == null || !isFinite(x) ? '–' : (+x).toFixed(d), sum = a => a.reduce((p, q) => p + q, 0);
  const spark = (v, w = 320, h = 70) => { if (v.length < 2) return ''; const lo = Math.min(...v), hi = Math.max(...v), sx = w / (v.length - 1), sy = hi === lo ? 0 : (h - 4) / (hi - lo);
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:${h}px"><polyline fill="none" stroke="#10b981" stroke-width="1.5" points="${v.map((y, i) => (i * sx).toFixed(1) + ',' + (h - 2 - (y - lo) * sy).toFixed(1)).join(' ')}"/></svg>`; };
  const css = document.createElement('style');
  css.textContent = 'nav{display:flex;gap:6px;padding:8px 12px;border-bottom:1px solid var(--line);flex-wrap:wrap}nav button{background:#0f1213;color:var(--mu);border-color:var(--line)}nav button.on{background:var(--g);color:#032}.pane{display:none;padding:12px;gap:12px;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));align-content:start}.pane.on{display:grid}textarea{width:100%;min-height:70px;background:#0f1213;color:var(--tx);border:1px solid var(--line);border-radius:6px;padding:6px;font:inherit}.row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}th{text-align:right;color:var(--mu);font-weight:500}th:first-child{text-align:left}td.l{text-align:left}pre{white-space:pre-wrap;margin:0;font:inherit}';
  document.head.append(css);
  const main = document.querySelector('main'), nav = document.createElement('nav'); document.querySelector('header').after(nav);
  const TABS = ['Live', 'Backtest', 'Paper', 'Journal', 'Analytics', 'Calendar', 'AI'], panes = {}, R = {};
  const bar = document.createElement('span'); bar.id = 'newsbar'; bar.className = 'warn'; document.querySelector('header').append(bar);
  TABS.slice(1).forEach(t => { const s = document.createElement('section'); s.className = 'pane'; document.body.append(s); panes[t] = s; });
  function show(t) { main.style.display = t === 'Live' ? '' : 'none'; TABS.slice(1).forEach(k => panes[k].classList.toggle('on', k === t));
    [...nav.children].forEach(b => b.classList.toggle('on', b.textContent === t)); if (R[t]) R[t](); }
  TABS.forEach(t => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => show(t); nav.append(b); }); nav.children[0].classList.add('on');
  const card = (h, body, id) => `<div class="card" ${id ? `id="${id}"` : ''}><h2>${h}</h2>${body}</div>`;

  /* ---------- history + backtest ---------- */
  async function hist(ins, tf, count) {
    const now = Date.now() / 1000; let out;
    if (ins[2] === 'b') { let all = [], end = '';
      while (all.length < count) { let r; for (const h of ['data-api.binance.vision', 'api.binance.com']) { try { r = await fetch(`https://${h}/api/v3/klines?symbol=${ins[0]}&interval=${TF[tf].b}&limit=1000${end}`); if (r.ok) break; } catch (e) {} }
        if (!r || !r.ok) throw new Error('Binance unavailable'); const k = await r.json(); if (!k.length) break;
        all = k.map(x => ({ t: x[0] / 1000, o: +x[1], h: +x[2], l: +x[3], c: +x[4] })).concat(all); end = '&endTime=' + (k[0][0] - 1); }
      out = all; }
    else if (ins[2] === 'm') { const m = new Map(); let before = '';
      while (m.size < count) { const r = await fetch(`/api/mt5?symbol=${ins[0]}&tf=${tf}&count=1000${before}`), d = await r.json(); if (!r.ok) throw new Error(d.error || 'MT5 data error');
        const n = m.size; d.candles.forEach(x => m.set(x.t, x)); if (m.size === n) break; before = '&before=' + Math.min(...d.candles.map(x => x.t)); }
      out = [...m.values()].sort((x, y) => x.t - y.t); }
    else { const r = await fetch(`/api/candles?symbol=${encodeURIComponent(ins[0])}&interval=${TF[tf].t}&size=${count}`), d = await r.json(); if (!r.ok) throw new Error(d.error || 'data error'); out = d.candles; }
    return out.filter(c => c.t + TF[tf].s <= now).slice(-count); }
  R.Backtest = () => { const p = panes.Backtest; if (p.dataset.i) return; p.dataset.i = 1;
    p.innerHTML = card('Backtest (15M entries, 1H/4H bias)', `<div class="row2"><label>Round-trip cost (price units: spread+slippage)<input id="btCost" type="number" value="0" step="any"></label><label>Take profit (R)<input id="btR" type="number" value="2" step=".5"></label>
      <label>Risk % per trade<input id="btRisk" type="number" value="1" step=".25"></label><label>Instrument<input disabled id="btSym"></label></div>
      <button id="btRun" style="margin-top:10px">Run backtest</button><div class="mu" style="margin-top:6px">Fills at the next candle's open plus cost; if SL and TP touch in one candle, SL counts first. Uses only closed candles.</div>`) + '<div id="btOut" class="card"><h2>Results</h2>Not run yet.</div>';
    $('btSym').value = sel.value; sel.addEventListener('change', () => $('btSym').value = sel.value);
    $('btRun').onclick = async () => { const o = $('btOut'); o.innerHTML = '<h2>Results</h2>Downloading history…';
      try { const ins = INS.find(i => i[0] === sel.value), d = { '15m': await hist(ins, '15m', 5000), '1h': await hist(ins, '1h', 1300), '4h': await hist(ins, '4h', 330) };
        o.innerHTML = '<h2>Results</h2>Running…'; await new Promise(r => setTimeout(r, 30));
        const tr = Engine.backtest(d, { cost: +$('btCost').value || 0, targetR: +$('btR').value || 2 }), ev = Engine.evaluate(tr, +$('btRisk').value || 1);
        const rows = [['Trades', m => m.n, 0], ['Wins', m => m.wins, 0], ['Losses', m => m.losses, 0], ['Win rate %', m => m.winRate * 100, 1], ['Profit factor', m => m.profitFactor, 2], ['Net %', m => m.netPct, 2],
          ['Max drawdown %', m => m.maxDD, 2], ['Avg win (% of acct)', m => m.avgWin, 2], ['Avg loss (% of acct)', m => m.avgLoss, 2], ['Max consec. wins', m => m.maxConsecW, 0], ['Max consec. losses', m => m.maxConsecL, 0]];
        const days = ((d['15m'][d['15m'].length - 1].t - d['15m'][0].t) / 86400).toFixed(0), a = ev.all, oo = ev.outSample;
        const verdict = a.n < 30 ? `Only ${a.n} trades — far too few to conclude anything.` : oo.n < 10 || oo.netPct <= 0 || oo.profitFactor < 1 ? 'Did NOT hold up out-of-sample: do not trust this setup.' : 'Positive out-of-sample on this period only. That is not proof it will keep working.';
        o.innerHTML = `<h2>Results · ${esc(sel.value)} · ${days} days of 15M data</h2><div class="warn" style="margin-bottom:6px">${verdict}</div><table><tr><th></th><th>All</th><th>In-sample 70%</th><th>Out-of-sample 30%</th></tr>`
          + rows.map(r => `<tr><td class="l">${r[0]}</td>${[ev.all, ev.inSample, ev.outSample].map(m => `<td>${fx(r[1](m), r[2])}</td>`).join('')}</tr>`).join('') + `</table><div class="mu" style="margin:6px 0">Avg R per trade: ${fx(ev.avgR)} · Equity curve (all trades)</div>${spark(a.curve)}`;
      } catch (e) { o.innerHTML = '<h2>Results</h2><span class="warn">' + esc(e.message) + '</span>'; } }; };

  /* ---------- paper trading ---------- */
  const closedAll = () => db.paper.filter(t => t.status === 'closed').map(t => ({ t: t.exitT, sym: t.sym, dir: t.dir, pnl: t.pnl, r: t.r, src: 'paper', id: t.id, note: t.note, mood: t.mood }))
    .concat(db.manual.map(t => ({ t: t.t, sym: t.sym, dir: t.dir, pnl: t.pnl, r: null, src: 'manual', id: t.id, note: t.note, mood: t.mood }))).sort((a, b) => a.t - b.t);
  function limitIssues() { const c = closedAll(), bal = +$('bal').value || 1, L = db.limits, d0 = new Date(); d0.setHours(0, 0, 0, 0); const now = Date.now() / 1000, w = [];
    const dl = -sum(c.filter(t => t.t >= d0 / 1000).map(t => t.pnl)), wl = -sum(c.filter(t => t.t >= now - 7 * 86400).map(t => t.pnl));
    let cl = 0; for (let i = c.length - 1; i >= 0 && c[i].pnl < 0; i--) cl++;
    if (dl / bal * 100 >= L.dailyLoss) w.push(`Daily loss limit reached (${fx(dl / bal * 100)}% ≥ ${L.dailyLoss}%)`);
    if (wl / bal * 100 >= L.weeklyLoss) w.push(`Weekly loss limit reached (${fx(wl / bal * 100)}% ≥ ${L.weeklyLoss}%)`);
    if (cl >= L.maxConsec) w.push(`${cl} consecutive losses (limit ${L.maxConsec})`);
    if (db.paper.filter(t => t.status === 'open').length >= L.maxOpen) w.push(`Max open trades reached (${L.maxOpen})`); return w; }
  function finish(t, exit, j) { const sg = t.dir === 'BUY' ? 1 : -1; t.status = 'closed'; t.exit = exit; t.exitT = j; t.pnl = (exit - t.entry) * sg * t.lots * t.cs * t.qa; t.r = (exit - t.entry) * sg / Math.abs(t.entry - t.sl); }
  function updatePaper() { let ch = false; if (!cur || !cur.length) return;
    for (const t of db.paper.filter(x => x.status === 'open' && x.sym === sel.value)) { const bars = cur.filter(b => b.t >= t.openT); if (!bars.length) continue;
      const r = Engine.simulate(bars, 0, t.dir === 'BUY' ? 1 : -1, t.entry, t.sl, t.tp, 1e9); if (r.reason !== 'TIME') { finish(t, r.exit, bars[r.j].t + 900); ch = true; } }
    if (ch) save(); if (panes.Paper.classList.contains('on')) refreshPaper(); }
  function refreshPaper() { const iss = limitIssues(), last = cur && cur.length ? cur[cur.length - 1].c : null, op = db.paper.filter(t => t.status === 'open');
    $('ppLim').innerHTML = iss.length ? '<div class="warn">' + iss.map(esc).join('<br>') + '<br>New paper trades are blocked.</div>' : '<span class="mu">Within limits.</span>';
    $('ppOpen').innerHTML = op.length ? '<table>' + op.map(t => { const u = t.sym === sel.value && last != null ? (last - t.entry) * (t.dir === 'BUY' ? 1 : -1) * t.lots * t.cs * t.qa : null;
      return `<tr><td class="l">${esc(t.sym)} ${t.dir} ${t.lots}</td><td>${fx(t.entry, 5)} / SL ${fx(t.sl, 5)} / TP ${fx(t.tp, 5)}</td><td>${u == null ? 'open other symbol to update' : fx(u)}</td><td><button data-close="${t.id}">Close</button></td></tr>`; }).join('') + '</table>' : '<span class="mu">No open paper trades. (Open trades only update while their instrument is selected.)</span>';
    $('ppOpen').querySelectorAll('[data-close]').forEach(b => b.onclick = () => { const t = db.paper.find(x => x.id === b.dataset.close);
      if (t.sym !== sel.value || last == null) return alert('Select ' + t.sym + ' first so its latest price is loaded.'); finish(t, last, Math.floor(Date.now() / 1000)); save(); refreshPaper(); }); }
  R.Paper = () => { const p = panes.Paper; if (!p.dataset.i) { p.dataset.i = 1;
    p.innerHTML = card('Paper trade (simulated — no broker)', `<div class="row2"><label>Direction<select id="ppDir"><option>BUY</option><option>SELL</option></select></label><label>Lots<input id="ppLots" type="number" step="any"></label>
      <label>Entry<input id="ppEntry" type="number" step="any"></label><label>Stop loss<input id="ppSl" type="number" step="any"></label><label>Take profit<input id="ppTp" type="number" step="any"></label></div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button id="ppFill">Fill from current signal</button><button id="ppSize">Size from risk calculator</button><button id="ppGo">Open paper trade</button></div><div id="ppMsg" class="warn"></div>`)
      + card('Risk limits (hard stops)', `<div class="row2">${[['dailyLoss', 'Max daily loss %'], ['weeklyLoss', 'Max weekly loss %'], ['maxOpen', 'Max open trades'], ['maxConsec', 'Max consecutive losses']].map(k => `<label>${k[1]}<input data-lim="${k[0]}" type="number" value="${db.limits[k[0]]}"></label>`).join('')}</div><div id="ppLim" style="margin-top:8px"></div>`)
      + card('Open positions', '<div id="ppOpen"></div>');
    p.querySelectorAll('[data-lim]').forEach(i => i.oninput = () => { db.limits[i.dataset.lim] = +i.value; save(); refreshPaper(); });
    $('ppFill').onclick = () => { const s = window._s; if (!s || !s.entry) return $('ppMsg').textContent = 'No active BUY/SELL signal right now.'; $('ppMsg').textContent = '';
      $('ppDir').value = s.direction; $('ppEntry').value = s.entry; $('ppSl').value = s.stop_loss; $('ppTp').value = s.take_profits[1]; };
    $('ppSize').onclick = () => { try { $('ppLots').value = Engine.positionSize({ balance: +$('bal').value, riskPct: +$('risk').value, entry: +$('ppEntry').value, stop: +$('ppSl').value, contractSize: +$('cs').value, quoteToAccount: +$('qa').value }).lots; $('ppMsg').textContent = ''; } catch (e) { $('ppMsg').textContent = 'Fill entry and stop first.'; } };
    $('ppGo').onclick = () => { const dir = $('ppDir').value, e = +$('ppEntry').value, sl = +$('ppSl').value, tp = +$('ppTp').value, lots = +$('ppLots').value, m = $('ppMsg'), sg = dir === 'BUY' ? 1 : -1;
      if (![e, sl, tp, lots].every(x => x > 0) || (e - sl) * sg <= 0 || (tp - e) * sg <= 0) return m.textContent = 'Check values: BUY needs SL < entry < TP; SELL the reverse; lots > 0.';
      const iss = limitIssues(); if (iss.length) return m.textContent = 'Blocked: ' + iss.join('; ');
      db.paper.push({ id: String(Date.now()), sym: sel.value, dir, entry: e, sl, tp, lots, cs: +$('cs').value, qa: +$('qa').value, openT: Math.floor(Date.now() / 1000), status: 'open' }); save(); m.textContent = ''; refreshPaper(); }; }
    refreshPaper(); };

  /* ---------- journal ---------- */
  const MOODS = ['', 'calm', 'confident', 'fearful', 'greedy', 'revenge', 'bored', 'tired'];
  R.Journal = () => { const p = panes.Journal, c = closedAll().reverse(), sel_ = m => MOODS.map(x => `<option ${x === m ? 'selected' : ''}>${x}</option>`).join('');
    p.innerHTML = card('Log a real trade', `<div class="row2"><label>Instrument<input id="jSym"></label><label>Direction<select id="jDir"><option>BUY</option><option>SELL</option></select></label><label>Profit / loss (account currency)<input id="jPnl" type="number" step="any"></label>
      <label>Mood<select id="jMood">${sel_('')}</select></label></div><label>Notes / screenshot link<input id="jNote"></label><button id="jAdd" style="margin-top:8px">Add</button>`)
      + card('Trade history', c.length ? '<table>' + c.map(t => `<tr><td class="l">${new Date(t.t * 1000).toLocaleDateString()} ${esc(t.sym)} ${esc(t.dir)} <span class="mu">${t.src}</span></td><td class="${t.pnl >= 0 ? 'BUY' : 'SELL'}">${fx(t.pnl)}</td><td>${t.r == null ? '' : fx(t.r) + 'R'}</td>
        <td><input data-note="${t.src}:${t.id}" value="${esc(t.note)}" placeholder="note" style="width:130px"> <select data-mood="${t.src}:${t.id}">${sel_(t.mood)}</select></td></tr>`).join('') + '</table>' : '<span class="mu">No closed trades yet.</span>');
    $('jAdd').onclick = () => { const v = +$('jPnl').value; if (!$('jSym').value || !isFinite(v) || $('jPnl').value === '') return; db.manual.push({ id: String(Date.now()), t: Math.floor(Date.now() / 1000), sym: $('jSym').value, dir: $('jDir').value, pnl: v, note: $('jNote').value, mood: $('jMood').value }); save(); R.Journal(); };
    const find = k => { const [s, id] = k.split(':'); return (s === 'paper' ? db.paper : db.manual).find(t => t.id === id); };
    p.querySelectorAll('[data-note]').forEach(i => i.onchange = () => { find(i.dataset.note).note = i.value; save(); });
    p.querySelectorAll('[data-mood]').forEach(i => i.onchange = () => { find(i.dataset.mood).mood = i.value; save(); }); };

  /* ---------- analytics ---------- */
  R.Analytics = () => { const p = panes.Analytics, c = closedAll(); if (!c.length) { p.innerHTML = card('Performance', 'No closed trades yet. Paper trades and logged real trades appear here.'); return; }
    const m = Engine.metrics(c.map(t => t.pnl), +$('bal').value || 1000), grp = f => { const g = {}; c.forEach(t => (g[f(t)] = g[f(t)] || []).push(t.pnl)); return g; };
    const mon = t => { const d = new Date(t.t * 1000), x = new Date(d); x.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
    const tbl = (g, hdr) => `<table><tr><th>${hdr}</th><th>Trades</th><th>Win %</th><th>Net</th></tr>` + Object.entries(g).sort().map(([k, v]) => `<tr><td class="l">${esc(k)}</td><td>${v.length}</td><td>${fx(v.filter(x => x > 0).length / v.length * 100, 0)}</td><td>${fx(sum(v))}</td></tr>`).join('') + '</table>';
    const bySym = grp(t => t.sym), ins = [], perDay = grp(t => new Date(t.t * 1000).toDateString()), busy = Object.values(perDay).filter(v => v.length > 5).length;
    if (m.n < 20) ins.push(`Only ${m.n} trades — too few for reliable conclusions.`);
    const ranked = Object.entries(bySym).filter(([, v]) => v.length >= 3).map(([k, v]) => [k, sum(v)]).sort((a, b) => b[1] - a[1]);
    if (ranked.length > 1) ins.push(`Best instrument: ${ranked[0][0]} (${fx(ranked[0][1])}); weakest: ${ranked[ranked.length - 1][0]} (${fx(ranked[ranked.length - 1][1])}).`);
    if (busy) ins.push(`Overtrading: ${busy} day(s) with more than 5 trades.`);
    if (m.losses && m.wins && m.avgLoss > m.avgWin && m.winRate < .5) ins.push('Average loss is larger than average win with a sub-50% win rate — this loses money over time.');
    if (m.maxConsecL >= db.limits.maxConsec) ins.push(`A losing streak of ${m.maxConsecL} reached your streak limit.`);
    const bad = Object.entries(grp(t => t.mood || 'unlabeled')).filter(([k, v]) => ['revenge', 'greedy', 'fearful', 'bored', 'tired'].includes(k) && v.length >= 3 && sum(v) < 0); bad.forEach(([k, v]) => ins.push(`Trades logged as "${k}" lost ${fx(-sum(v))} in total.`));
    const nn = c.filter(t => !t.note).length; if (nn) ins.push(`${nn} trade(s) have no notes — add some so patterns can be found.`);
    p.innerHTML = card('Performance', `<table>${[['Trades', m.n], ['Win rate %', fx(m.winRate * 100, 1)], ['Profit factor', fx(m.profitFactor)], ['Net', fx(m.net)], ['Max drawdown %', fx(m.maxDD)], ['Avg win', fx(m.avgWin)], ['Avg loss', fx(m.avgLoss)], ['Max consec. losses', m.maxConsecL]].map(r => `<tr><td class="l">${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>${spark(m.curve)}`)
      + card('Observations (rule-based)', ins.length ? '<ul style="margin:0;padding-left:18px">' + ins.map(i => `<li>${esc(i)}</li>`).join('') + '</ul>' : 'Nothing notable.') + card('By instrument', tbl(bySym, 'Instrument'))
      + card('Weekly report', tbl(grp(mon), 'Week of')) + card('Monthly report', tbl(grp(t => new Date(t.t * 1000).toISOString().slice(0, 7)), 'Month')); };

  /* ---------- calendar + news warning ---------- */
  let cal = null, calT = 0;
  async function getCal() { if (cal && Date.now() - calT < 9e5) return cal; try { const r = await fetch('/api/calendar'), d = await r.json(); cal = r.ok ? d : { error: d.error }; } catch (e) { cal = { error: 'Calendar unavailable' }; } calT = Date.now(); return cal; }
  R.Calendar = async () => { const p = panes.Calendar; p.innerHTML = card('Economic calendar', 'Loading…'); const d = await getCal();
    if (d.error) { p.innerHTML = card('Economic calendar', '<span class="warn">' + esc(d.error) + '</span>'); return; } const now = Date.now() / 1000;
    const ev = d.events.filter(e => e.time > now - 3600 && /High|Medium/.test(e.impact)).sort((a, b) => a.time - b.time);
    p.innerHTML = card('This week · High/Medium impact', `<div class="mu">Source: ${esc(d.source)}. Verify critical events with an official source.</div><table><tr><th>Time</th><th>Ccy</th><th>Event</th><th>Fcst / Prev</th></tr>` + ev.map(e => `<tr><td class="l ${e.impact === 'High' ? 'SELL' : 'WAIT'}">${new Date(e.time * 1000).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(e.currency)}</td><td>${esc(e.title)}</td><td>${esc(e.forecast || '–')} / ${esc(e.previous || '–')}</td></tr>`).join('') + '</table>'); };
  async function newsCheck() { const d = await getCal(); if (d.error) { bar.textContent = ''; return; } const s = sel.value, cc = s.includes('/') ? s.split('/') : /^[A-Z]{6}$/.test(s) ? [s.slice(0, 3), s.slice(3)] : ['USD'], now = Date.now() / 1000;
    const hit = d.events.filter(e => e.impact === 'High' && cc.includes(e.currency) && Math.abs(e.time - now) <= 2700)[0];
    bar.textContent = hit ? `⚠ High-impact ${hit.currency} news: ${hit.title} ${hit.time > now ? 'in ' + Math.round((hit.time - now) / 60) + ' min' : 'just released'} — avoid new entries` : ''; }

  /* ---------- AI analyst ---------- */
  R.AI = () => { const p = panes.AI; if (p.dataset.i) return; p.dataset.i = 1;
    p.innerHTML = card('AI analyst (explains the engine; cannot predict or override it)', `<textarea id="aiQ" placeholder="e.g. Why is this a WAIT? What would invalidate it?"></textarea><div class="mu">Optional chart screenshot (analysed as unverified):</div><input type="file" id="aiF" accept="image/*">
      <div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap"><button id="aiGo">Ask</button><button data-q="Explain the current signal step by step.">Explain signal</button><button data-q="What would invalidate this setup?">Invalidation</button><button data-q="Is the market trending or ranging across the timeframes?">Trend vs range</button></div>`)
      + card('Answer', '<pre id="aiOut" class="mu">—</pre>');
    p.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { $('aiQ').value = b.dataset.q; $('aiGo').click(); });
    $('aiGo').onclick = async () => { const o = $('aiOut'), q = $('aiQ').value.trim(); if (!q) return; o.textContent = 'Thinking…'; let image = null; const f = $('aiF').files[0];
      try { if (f) { if (f.size > 3.5e6) throw new Error('Image too large (max 3.5 MB)'); image = { mediaType: f.type, data: await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); }) }; }
        const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q, symbol: sel.value, signal: window._s || null, image }) }), d = await r.json();
        o.className = ''; o.textContent = r.ok ? d.text : 'Error: ' + d.error; } catch (e) { o.textContent = 'Error: ' + e.message; } }; };

  /* ---------- chart levels + run hook ---------- */
  let lv = []; function levels() { lv.forEach(l => series.removePriceLine(l)); lv = []; if (!cur || cur.length < 20) return; const w = cur.slice(-300), last = w.length - 1, c = w[last].c, sw = Engine.swings(w).filter(s => s.conf <= last);
    const up = sw.filter(s => s.kind === 'high' && s.price > c).map(s => s.price), dn = sw.filter(s => s.kind === 'low' && s.price < c).map(s => s.price);
    if (up.length) lv.push(series.createPriceLine({ price: Math.min(...up), color: '#8a9699', lineWidth: 1, lineStyle: 1, title: 'Resistance' }));
    if (dn.length) lv.push(series.createPriceLine({ price: Math.max(...dn), color: '#8a9699', lineWidth: 1, lineStyle: 1, title: 'Support' })); }
  const _run = run; run = async function () { await _run(); try { updatePaper(); levels(); newsCheck(); } catch (e) { console.error(e); } };
  $('go').onclick = run; sel.onchange = run; run();
})();
/* Backtest, paper trading, journal, analytics, calendar, AI tabs. Data lives in this browser's localStorage (single user). */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'ta_v1', db = { paper: [], manual: [], limits: { dailyLoss: 3, weeklyLoss: 6, maxOpen: 3, maxConsec: 4 } };
  try { Object.assign(db, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
  const fx = (x, d = 2) => x == null || !isFinite(x) ? '–' : (+x).toFixed(d), sum = a => a.reduce((p, q) => p + q, 0);
  const spark = (v, w = 320, h = 70) => { if (v.length < 2) return ''; const lo = Math.min(...v), hi = Math.max(...v), sx = w / (v.length - 1), sy = hi === lo ? 0 : (h - 4) / (hi - lo);
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:${h}px"><polyline fill="none" stroke="#10b981" stroke-width="1.5" points="${v.map((y, i) => (i * sx).toFixed(1) + ',' + (h - 2 - (y - lo) * sy).toFixed(1)).join(' ')}"/></svg>`; };
  const css = document.createElement('style');
  css.textContent = 'nav{display:flex;gap:6px;padding:8px 12px;border-bottom:1px solid var(--line);flex-wrap:wrap}nav button{background:#0f1213;color:var(--mu);border-color:var(--line)}nav button.on{background:var(--g);color:#032}.pane{display:none;padding:12px;gap:12px;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));align-content:start}.pane.on{display:grid}textarea{width:100%;min-height:70px;background:#0f1213;color:var(--tx);border:1px solid var(--line);border-radius:6px;padding:6px;font:inherit}.row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}th{text-align:right;color:var(--mu);font-weight:500}th:first-child{text-align:left}td.l{text-align:left}pre{white-space:pre-wrap;margin:0;font:inherit}';
  document.head.append(css);
  const main = document.querySelector('main'), nav = document.createElement('nav'); document.querySelector('header').after(nav);
  const TABS = ['Live', 'Backtest', 'Paper', 'Journal', 'Analytics', 'Calendar', 'AI'], panes = {}, R = {};
  const bar = document.createElement('span'); bar.id = 'newsbar'; bar.className = 'warn'; document.querySelector('header').append(bar);
  TABS.slice(1).forEach(t => { const s = document.createElement('section'); s.className = 'pane'; document.body.append(s); panes[t] = s; });
  function show(t) { main.style.display = t === 'Live' ? '' : 'none'; TABS.slice(1).forEach(k => panes[k].classList.toggle('on', k === t));
    [...nav.children].forEach(b => b.classList.toggle('on', b.textContent === t)); if (R[t]) R[t](); }
  TABS.forEach(t => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => show(t); nav.append(b); }); nav.children[0].classList.add('on');
  const card = (h, body, id) => `<div class="card" ${id ? `id="${id}"` : ''}><h2>${h}</h2>${body}</div>`;

  /* ---------- history + backtest ---------- */
  async function hist(ins, tf, count) {
    const now = Date.now() / 1000; let out;
    if (ins[2] === 'b') { let all = [], end = '';
      while (all.length < count) { let r; for (const h of ['data-api.binance.vision', 'api.binance.com']) { try { r = await fetch(`https://${h}/api/v3/klines?symbol=${ins[0]}&interval=${TF[tf].b}&limit=1000${end}`); if (r.ok) break; } catch (e) {} }
        if (!r || !r.ok) throw new Error('Binance unavailable'); const k = await r.json(); if (!k.length) break;
        all = k.map(x => ({ t: x[0] / 1000, o: +x[1], h: +x[2], l: +x[3], c: +x[4] })).concat(all); end = '&endTime=' + (k[0][0] - 1); }
      out = all; }
    else if (ins[2] === 'm') { const m = new Map(); let before = '';
      while (m.size < count) { const r = await fetch(`/api/mt5?symbol=${ins[0]}&tf=${tf}&count=1000${before}`), d = await r.json(); if (!r.ok) throw new Error(d.error || 'MT5 data error');
        const n = m.size; d.candles.forEach(x => m.set(x.t, x)); if (m.size === n) break; before = '&before=' + Math.min(...d.candles.map(x => x.t)); }
      out = [...m.values()].sort((x, y) => x.t - y.t); }
    else { const r = await fetch(`/api/candles?symbol=${encodeURIComponent(ins[0])}&interval=${TF[tf].t}&size=${count}`), d = await r.json(); if (!r.ok) throw new Error(d.error || 'data error'); out = d.candles; }
    return out.filter(c => c.t + TF[tf].s <= now).slice(-count); }
  R.Backtest = () => { const p = panes.Backtest; if (p.dataset.i) return; p.dataset.i = 1;
    p.innerHTML = card('Backtest (15M entries, 1H/4H bias)', `<div class="row2"><label>Round-trip cost (price units: spread+slippage)<input id="btCost" type="number" value="0" step="any"></label><label>Take profit (R)<input id="btR" type="number" value="2" step=".5"></label>
      <label>Risk % per trade<input id="btRisk" type="number" value="1" step=".25"></label><label>Instrument<input disabled id="btSym"></label></div>
      <button id="btRun" style="margin-top:10px">Run backtest</button><div class="mu" style="margin-top:6px">Fills at the next candle's open plus cost; if SL and TP touch in one candle, SL counts first. Uses only closed candles.</div>`) + '<div id="btOut" class="card"><h2>Results</h2>Not run yet.</div>';
    $('btSym').value = sel.value; sel.addEventListener('change', () => $('btSym').value = sel.value);
    $('btRun').onclick = async () => { const o = $('btOut'); o.innerHTML = '<h2>Results</h2>Downloading history…';
      try { const ins = INS.find(i => i[0] === sel.value), d = { '15m': await hist(ins, '15m', 5000), '1h': await hist(ins, '1h', 1300), '4h': await hist(ins, '4h', 330) };
        o.innerHTML = '<h2>Results</h2>Running…'; await new Promise(r => setTimeout(r, 30));
        const tr = Engine.backtest(d, { cost: +$('btCost').value || 0, targetR: +$('btR').value || 2 }), ev = Engine.evaluate(tr, +$('btRisk').value || 1);
        const rows = [['Trades', m => m.n, 0], ['Wins', m => m.wins, 0], ['Losses', m => m.losses, 0], ['Win rate %', m => m.winRate * 100, 1], ['Profit factor', m => m.profitFactor, 2], ['Net %', m => m.netPct, 2],
          ['Max drawdown %', m => m.maxDD, 2], ['Avg win (% of acct)', m => m.avgWin, 2], ['Avg loss (% of acct)', m => m.avgLoss, 2], ['Max consec. wins', m => m.maxConsecW, 0], ['Max consec. losses', m => m.maxConsecL, 0]];
        const days = ((d['15m'][d['15m'].length - 1].t - d['15m'][0].t) / 86400).toFixed(0), a = ev.all, oo = ev.outSample;
        const verdict = a.n < 30 ? `Only ${a.n} trades — far too few to conclude anything.` : oo.n < 10 || oo.netPct <= 0 || oo.profitFactor < 1 ? 'Did NOT hold up out-of-sample: do not trust this setup.' : 'Positive out-of-sample on this period only. That is not proof it will keep working.';
        o.innerHTML = `<h2>Results · ${esc(sel.value)} · ${days} days of 15M data</h2><div class="warn" style="margin-bottom:6px">${verdict}</div><table><tr><th></th><th>All</th><th>In-sample 70%</th><th>Out-of-sample 30%</th></tr>`
          + rows.map(r => `<tr><td class="l">${r[0]}</td>${[ev.all, ev.inSample, ev.outSample].map(m => `<td>${fx(r[1](m), r[2])}</td>`).join('')}</tr>`).join('') + `</table><div class="mu" style="margin:6px 0">Avg R per trade: ${fx(ev.avgR)} · Equity curve (all trades)</div>${spark(a.curve)}`;
      } catch (e) { o.innerHTML = '<h2>Results</h2><span class="warn">' + esc(e.message) + '</span>'; } }; };

  /* ---------- paper trading ---------- */
  const closedAll = () => db.paper.filter(t => t.status === 'closed').map(t => ({ t: t.exitT, sym: t.sym, dir: t.dir, pnl: t.pnl, r: t.r, src: 'paper', id: t.id, note: t.note, mood: t.mood }))
    .concat(db.manual.map(t => ({ t: t.t, sym: t.sym, dir: t.dir, pnl: t.pnl, r: null, src: 'manual', id: t.id, note: t.note, mood: t.mood }))).sort((a, b) => a.t - b.t);
  function limitIssues() { const c = closedAll(), bal = +$('bal').value || 1, L = db.limits, d0 = new Date(); d0.setHours(0, 0, 0, 0); const now = Date.now() / 1000, w = [];
    const dl = -sum(c.filter(t => t.t >= d0 / 1000).map(t => t.pnl)), wl = -sum(c.filter(t => t.t >= now - 7 * 86400).map(t => t.pnl));
    let cl = 0; for (let i = c.length - 1; i >= 0 && c[i].pnl < 0; i--) cl++;
    if (dl / bal * 100 >= L.dailyLoss) w.push(`Daily loss limit reached (${fx(dl / bal * 100)}% ≥ ${L.dailyLoss}%)`);
    if (wl / bal * 100 >= L.weeklyLoss) w.push(`Weekly loss limit reached (${fx(wl / bal * 100)}% ≥ ${L.weeklyLoss}%)`);
    if (cl >= L.maxConsec) w.push(`${cl} consecutive losses (limit ${L.maxConsec})`);
    if (db.paper.filter(t => t.status === 'open').length >= L.maxOpen) w.push(`Max open trades reached (${L.maxOpen})`); return w; }
  function finish(t, exit, j) { const sg = t.dir === 'BUY' ? 1 : -1; t.status = 'closed'; t.exit = exit; t.exitT = j; t.pnl = (exit - t.entry) * sg * t.lots * t.cs * t.qa; t.r = (exit - t.entry) * sg / Math.abs(t.entry - t.sl); }
  function updatePaper() { let ch = false; if (!cur || !cur.length) return;
    for (const t of db.paper.filter(x => x.status === 'open' && x.sym === sel.value)) { const bars = cur.filter(b => b.t >= t.openT); if (!bars.length) continue;
      const r = Engine.simulate(bars, 0, t.dir === 'BUY' ? 1 : -1, t.entry, t.sl, t.tp, 1e9); if (r.reason !== 'TIME') { finish(t, r.exit, bars[r.j].t + 900); ch = true; } }
    if (ch) save(); if (panes.Paper.classList.contains('on')) refreshPaper(); }
  function refreshPaper() { const iss = limitIssues(), last = cur && cur.length ? cur[cur.length - 1].c : null, op = db.paper.filter(t => t.status === 'open');
    $('ppLim').innerHTML = iss.length ? '<div class="warn">' + iss.map(esc).join('<br>') + '<br>New paper trades are blocked.</div>' : '<span class="mu">Within limits.</span>';
    $('ppOpen').innerHTML = op.length ? '<table>' + op.map(t => { const u = t.sym === sel.value && last != null ? (last - t.entry) * (t.dir === 'BUY' ? 1 : -1) * t.lots * t.cs * t.qa : null;
      return `<tr><td class="l">${esc(t.sym)} ${t.dir} ${t.lots}</td><td>${fx(t.entry, 5)} / SL ${fx(t.sl, 5)} / TP ${fx(t.tp, 5)}</td><td>${u == null ? 'open other symbol to update' : fx(u)}</td><td><button data-close="${t.id}">Close</button></td></tr>`; }).join('') + '</table>' : '<span class="mu">No open paper trades. (Open trades only update while their instrument is selected.)</span>';
    $('ppOpen').querySelectorAll('[data-close]').forEach(b => b.onclick = () => { const t = db.paper.find(x => x.id === b.dataset.close);
      if (t.sym !== sel.value || last == null) return alert('Select ' + t.sym + ' first so its latest price is loaded.'); finish(t, last, Math.floor(Date.now() / 1000)); save(); refreshPaper(); }); }
  R.Paper = () => { const p = panes.Paper; if (!p.dataset.i) { p.dataset.i = 1;
    p.innerHTML = card('Paper trade (simulated — no broker)', `<div class="row2"><label>Direction<select id="ppDir"><option>BUY</option><option>SELL</option></select></label><label>Lots<input id="ppLots" type="number" step="any"></label>
      <label>Entry<input id="ppEntry" type="number" step="any"></label><label>Stop loss<input id="ppSl" type="number" step="any"></label><label>Take profit<input id="ppTp" type="number" step="any"></label></div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button id="ppFill">Fill from current signal</button><button id="ppSize">Size from risk calculator</button><button id="ppGo">Open paper trade</button></div><div id="ppMsg" class="warn"></div>`)
      + card('Risk limits (hard stops)', `<div class="row2">${[['dailyLoss', 'Max daily loss %'], ['weeklyLoss', 'Max weekly loss %'], ['maxOpen', 'Max open trades'], ['maxConsec', 'Max consecutive losses']].map(k => `<label>${k[1]}<input data-lim="${k[0]}" type="number" value="${db.limits[k[0]]}"></label>`).join('')}</div><div id="ppLim" style="margin-top:8px"></div>`)
      + card('Open positions', '<div id="ppOpen"></div>');
    p.querySelectorAll('[data-lim]').forEach(i => i.oninput = () => { db.limits[i.dataset.lim] = +i.value; save(); refreshPaper(); });
    $('ppFill').onclick = () => { const s = window._s; if (!s || !s.entry) return $('ppMsg').textContent = 'No active BUY/SELL signal right now.'; $('ppMsg').textContent = '';
      $('ppDir').value = s.direction; $('ppEntry').value = s.entry; $('ppSl').value = s.stop_loss; $('ppTp').value = s.take_profits[1]; };
    $('ppSize').onclick = () => { try { $('ppLots').value = Engine.positionSize({ balance: +$('bal').value, riskPct: +$('risk').value, entry: +$('ppEntry').value, stop: +$('ppSl').value, contractSize: +$('cs').value, quoteToAccount: +$('qa').value }).lots; $('ppMsg').textContent = ''; } catch (e) { $('ppMsg').textContent = 'Fill entry and stop first.'; } };
    $('ppGo').onclick = () => { const dir = $('ppDir').value, e = +$('ppEntry').value, sl = +$('ppSl').value, tp = +$('ppTp').value, lots = +$('ppLots').value, m = $('ppMsg'), sg = dir === 'BUY' ? 1 : -1;
      if (![e, sl, tp, lots].every(x => x > 0) || (e - sl) * sg <= 0 || (tp - e) * sg <= 0) return m.textContent = 'Check values: BUY needs SL < entry < TP; SELL the reverse; lots > 0.';
      const iss = limitIssues(); if (iss.length) return m.textContent = 'Blocked: ' + iss.join('; ');
      db.paper.push({ id: String(Date.now()), sym: sel.value, dir, entry: e, sl, tp, lots, cs: +$('cs').value, qa: +$('qa').value, openT: Math.floor(Date.now() / 1000), status: 'open' }); save(); m.textContent = ''; refreshPaper(); }; }
    refreshPaper(); };

  /* ---------- journal ---------- */
  const MOODS = ['', 'calm', 'confident', 'fearful', 'greedy', 'revenge', 'bored', 'tired'];
  R.Journal = () => { const p = panes.Journal, c = closedAll().reverse(), sel_ = m => MOODS.map(x => `<option ${x === m ? 'selected' : ''}>${x}</option>`).join('');
    p.innerHTML = card('Log a real trade', `<div class="row2"><label>Instrument<input id="jSym"></label><label>Direction<select id="jDir"><option>BUY</option><option>SELL</option></select></label><label>Profit / loss (account currency)<input id="jPnl" type="number" step="any"></label>
      <label>Mood<select id="jMood">${sel_('')}</select></label></div><label>Notes / screenshot link<input id="jNote"></label><button id="jAdd" style="margin-top:8px">Add</button>`)
      + card('Trade history', c.length ? '<table>' + c.map(t => `<tr><td class="l">${new Date(t.t * 1000).toLocaleDateString()} ${esc(t.sym)} ${esc(t.dir)} <span class="mu">${t.src}</span></td><td class="${t.pnl >= 0 ? 'BUY' : 'SELL'}">${fx(t.pnl)}</td><td>${t.r == null ? '' : fx(t.r) + 'R'}</td>
        <td><input data-note="${t.src}:${t.id}" value="${esc(t.note)}" placeholder="note" style="width:130px"> <select data-mood="${t.src}:${t.id}">${sel_(t.mood)}</select></td></tr>`).join('') + '</table>' : '<span class="mu">No closed trades yet.</span>');
    $('jAdd').onclick = () => { const v = +$('jPnl').value; if (!$('jSym').value || !isFinite(v) || $('jPnl').value === '') return; db.manual.push({ id: String(Date.now()), t: Math.floor(Date.now() / 1000), sym: $('jSym').value, dir: $('jDir').value, pnl: v, note: $('jNote').value, mood: $('jMood').value }); save(); R.Journal(); };
    const find = k => { const [s, id] = k.split(':'); return (s === 'paper' ? db.paper : db.manual).find(t => t.id === id); };
    p.querySelectorAll('[data-note]').forEach(i => i.onchange = () => { find(i.dataset.note).note = i.value; save(); });
    p.querySelectorAll('[data-mood]').forEach(i => i.onchange = () => { find(i.dataset.mood).mood = i.value; save(); }); };

  /* ---------- analytics ---------- */
  R.Analytics = () => { const p = panes.Analytics, c = closedAll(); if (!c.length) { p.innerHTML = card('Performance', 'No closed trades yet. Paper trades and logged real trades appear here.'); return; }
    const m = Engine.metrics(c.map(t => t.pnl), +$('bal').value || 1000), grp = f => { const g = {}; c.forEach(t => (g[f(t)] = g[f(t)] || []).push(t.pnl)); return g; };
    const mon = t => { const d = new Date(t.t * 1000), x = new Date(d); x.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
    const tbl = (g, hdr) => `<table><tr><th>${hdr}</th><th>Trades</th><th>Win %</th><th>Net</th></tr>` + Object.entries(g).sort().map(([k, v]) => `<tr><td class="l">${esc(k)}</td><td>${v.length}</td><td>${fx(v.filter(x => x > 0).length / v.length * 100, 0)}</td><td>${fx(sum(v))}</td></tr>`).join('') + '</table>';
    const bySym = grp(t => t.sym), ins = [], perDay = grp(t => new Date(t.t * 1000).toDateString()), busy = Object.values(perDay).filter(v => v.length > 5).length;
    if (m.n < 20) ins.push(`Only ${m.n} trades — too few for reliable conclusions.`);
    const ranked = Object.entries(bySym).filter(([, v]) => v.length >= 3).map(([k, v]) => [k, sum(v)]).sort((a, b) => b[1] - a[1]);
    if (ranked.length > 1) ins.push(`Best instrument: ${ranked[0][0]} (${fx(ranked[0][1])}); weakest: ${ranked[ranked.length - 1][0]} (${fx(ranked[ranked.length - 1][1])}).`);
    if (busy) ins.push(`Overtrading: ${busy} day(s) with more than 5 trades.`);
    if (m.losses && m.wins && m.avgLoss > m.avgWin && m.winRate < .5) ins.push('Average loss is larger than average win with a sub-50% win rate — this loses money over time.');
    if (m.maxConsecL >= db.limits.maxConsec) ins.push(`A losing streak of ${m.maxConsecL} reached your streak limit.`);
    const bad = Object.entries(grp(t => t.mood || 'unlabeled')).filter(([k, v]) => ['revenge', 'greedy', 'fearful', 'bored', 'tired'].includes(k) && v.length >= 3 && sum(v) < 0); bad.forEach(([k, v]) => ins.push(`Trades logged as "${k}" lost ${fx(-sum(v))} in total.`));
    const nn = c.filter(t => !t.note).length; if (nn) ins.push(`${nn} trade(s) have no notes — add some so patterns can be found.`);
    p.innerHTML = card('Performance', `<table>${[['Trades', m.n], ['Win rate %', fx(m.winRate * 100, 1)], ['Profit factor', fx(m.profitFactor)], ['Net', fx(m.net)], ['Max drawdown %', fx(m.maxDD)], ['Avg win', fx(m.avgWin)], ['Avg loss', fx(m.avgLoss)], ['Max consec. losses', m.maxConsecL]].map(r => `<tr><td class="l">${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>${spark(m.curve)}`)
      + card('Observations (rule-based)', ins.length ? '<ul style="margin:0;padding-left:18px">' + ins.map(i => `<li>${esc(i)}</li>`).join('') + '</ul>' : 'Nothing notable.') + card('By instrument', tbl(bySym, 'Instrument'))
      + card('Weekly report', tbl(grp(mon), 'Week of')) + card('Monthly report', tbl(grp(t => new Date(t.t * 1000).toISOString().slice(0, 7)), 'Month')); };

  /* ---------- calendar + news warning ---------- */
  let cal = null, calT = 0;
  async function getCal() { if (cal && Date.now() - calT < 9e5) return cal; try { const r = await fetch('/api/calendar'), d = await r.json(); cal = r.ok ? d : { error: d.error }; } catch (e) { cal = { error: 'Calendar unavailable' }; } calT = Date.now(); return cal; }
  R.Calendar = async () => { const p = panes.Calendar; p.innerHTML = card('Economic calendar', 'Loading…'); const d = await getCal();
    if (d.error) { p.innerHTML = card('Economic calendar', '<span class="warn">' + esc(d.error) + '</span>'); return; } const now = Date.now() / 1000;
    const ev = d.events.filter(e => e.time > now - 3600 && /High|Medium/.test(e.impact)).sort((a, b) => a.time - b.time);
    p.innerHTML = card('This week · High/Medium impact', `<div class="mu">Source: ${esc(d.source)}. Verify critical events with an official source.</div><table><tr><th>Time</th><th>Ccy</th><th>Event</th><th>Fcst / Prev</th></tr>` + ev.map(e => `<tr><td class="l ${e.impact === 'High' ? 'SELL' : 'WAIT'}">${new Date(e.time * 1000).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(e.currency)}</td><td>${esc(e.title)}</td><td>${esc(e.forecast || '–')} / ${esc(e.previous || '–')}</td></tr>`).join('') + '</table>'); };
  async function newsCheck() { const d = await getCal(); if (d.error) { bar.textContent = ''; return; } const s = sel.value, cc = s.includes('/') ? s.split('/') : /^[A-Z]{6}$/.test(s) ? [s.slice(0, 3), s.slice(3)] : ['USD'], now = Date.now() / 1000;
    const hit = d.events.filter(e => e.impact === 'High' && cc.includes(e.currency) && Math.abs(e.time - now) <= 2700)[0];
    bar.textContent = hit ? `⚠ High-impact ${hit.currency} news: ${hit.title} ${hit.time > now ? 'in ' + Math.round((hit.time - now) / 60) + ' min' : 'just released'} — avoid new entries` : ''; }

  /* ---------- AI analyst ---------- */
  R.AI = () => { const p = panes.AI; if (p.dataset.i) return; p.dataset.i = 1;
    p.innerHTML = card('AI analyst (explains the engine; cannot predict or override it)', `<textarea id="aiQ" placeholder="e.g. Why is this a WAIT? What would invalidate it?"></textarea><div class="mu">Optional chart screenshot (analysed as unverified):</div><input type="file" id="aiF" accept="image/*">
      <div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap"><button id="aiGo">Ask</button><button data-q="Explain the current signal step by step.">Explain signal</button><button data-q="What would invalidate this setup?">Invalidation</button><button data-q="Is the market trending or ranging across the timeframes?">Trend vs range</button></div>`)
      + card('Answer', '<pre id="aiOut" class="mu">—</pre>');
    p.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { $('aiQ').value = b.dataset.q; $('aiGo').click(); });
    $('aiGo').onclick = async () => { const o = $('aiOut'), q = $('aiQ').value.trim(); if (!q) return; o.textContent = 'Thinking…'; let image = null; const f = $('aiF').files[0];
      try { if (f) { if (f.size > 3.5e6) throw new Error('Image too large (max 3.5 MB)'); image = { mediaType: f.type, data: await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); }) }; }
        const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q, symbol: sel.value, signal: window._s || null, image }) }), d = await r.json();
        o.className = ''; o.textContent = r.ok ? d.text : 'Error: ' + d.error; } catch (e) { o.textContent = 'Error: ' + e.message; } }; };

  /* ---------- chart levels + run hook ---------- */
  let lv = []; function levels() { lv.forEach(l => series.removePriceLine(l)); lv = []; if (!cur || cur.length < 20) return; const w = cur.slice(-300), last = w.length - 1, c = w[last].c, sw = Engine.swings(w).filter(s => s.conf <= last);
    const up = sw.filter(s => s.kind === 'high' && s.price > c).map(s => s.price), dn = sw.filter(s => s.kind === 'low' && s.price < c).map(s => s.price);
    if (up.length) lv.push(series.createPriceLine({ price: Math.min(...up), color: '#8a9699', lineWidth: 1, lineStyle: 1, title: 'Resistance' }));
    if (dn.length) lv.push(series.createPriceLine({ price: Math.max(...dn), color: '#8a9699', lineWidth: 1, lineStyle: 1, title: 'Support' })); }
  const _run = run; run = async function () { await _run(); try { updatePaper(); levels(); newsCheck(); } catch (e) { console.error(e); } };
  $('go').onclick = run; sel.onchange = run; run();
})();
