// Read-only proxy for Twelve Data so the API key never reaches the browser.
const SYMBOLS = new Set(['XAU/USD','XAG/USD','EUR/USD','GBP/USD','USD/JPY','GBP/JPY','AUD/USD','USD/CAD','USD/CHF','NZD/USD']);
const INTERVALS = new Set(['15min', '1h', '4h']);
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60' } });
export default async (req) => {
  const key = process.env.TWELVE_DATA_KEY;
  if (!key) return json({ error: 'TWELVE_DATA_KEY is not set on the server' }, 501);
  const u = new URL(req.url), size = Math.min(5000, Math.max(60, +u.searchParams.get('size') || 300)), symbol = u.searchParams.get('symbol'), interval = u.searchParams.get('interval');
  if (!SYMBOLS.has(symbol) || !INTERVALS.has(interval)) return json({ error: 'unsupported symbol or interval' }, 400);
  const r = await fetch(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=${size}&timezone=UTC&order=asc&apikey=${key}`);
  const d = await r.json();
  if (d.status === 'error' || !Array.isArray(d.values)) return json({ error: d.message || 'provider error' }, 502);
  return json({ provider: 'Twelve Data', candles: d.values.map(v => ({ t: Date.parse(v.datetime.replace(' ', 'T') + 'Z') / 1000, o: +v.open, h: +v.high, l: +v.low, c: +v.close })) });
};
export const config = { path: '/api/candles' };
