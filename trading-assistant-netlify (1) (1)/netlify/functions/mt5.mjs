// MT5 candles via MetaApi (read-only). Secrets stay on the server. One page (<=1000 candles) per call; the browser pages backwards.
const TFS = new Set(['15m', '1h', '4h']);
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=30' } });
export default async (req) => {
  const token = process.env.METAAPI_TOKEN, acc = process.env.METAAPI_ACCOUNT_ID, region = process.env.METAAPI_REGION || 'new-york';
  if (!token || !acc) return json({ error: 'METAAPI_TOKEN / METAAPI_ACCOUNT_ID are not set on the server' }, 501);
  const allowed = new Set((process.env.MT5_SYMBOLS || 'XAUUSD,EURUSD,GBPUSD,USDJPY').split(',').map(s => s.trim()).filter(Boolean));
  const u = new URL(req.url), symbol = u.searchParams.get('symbol'), tf = u.searchParams.get('tf');
  const count = Math.min(1000, Math.max(60, +u.searchParams.get('count') || 300)), before = +u.searchParams.get('before') || 0;
  if (!allowed.has(symbol) || !TFS.has(tf)) return json({ error: 'unsupported symbol or timeframe' }, 400);
  const q = new URLSearchParams({ limit: String(count) }); if (before) q.set('startTime', new Date(before * 1000).toISOString());
  const url = `https://mt-market-data-client-api-v1.${region}.agiliumtrade.ai/users/current/accounts/${acc}/historical-market-data/symbols/${encodeURIComponent(symbol)}/timeframes/${tf}/candles?${q}`;
  let r; try { r = await fetch(url, { headers: { 'auth-token': token, Accept: 'application/json' } }); } catch (e) { return json({ error: 'MetaApi unreachable' }, 502); }
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch {} return json({ error: `MetaApi ${r.status}${m ? ': ' + m : ''}` }, 502); }
  const rows = await r.json(); if (!Array.isArray(rows)) return json({ error: 'unexpected MetaApi response' }, 502);
  const m = new Map(); for (const c of rows) { const t = Date.parse(c.time) / 1000; if ([t, c.open, c.high, c.low, c.close].every(isFinite)) m.set(t, { t, o: +c.open, h: +c.high, l: +c.low, c: +c.close }); }
  return json({ provider: `MT5 via MetaApi (${symbol})`, candles: [...m.values()].sort((a, b) => a.t - b.t) });
};
export const config = { path: '/api/mt5' };
