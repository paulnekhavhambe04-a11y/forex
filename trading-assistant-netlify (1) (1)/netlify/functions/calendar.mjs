// Economic calendar from a free, UNOFFICIAL weekly feed (Forex Factory data via faireconomy). Verify important events elsewhere.
export default async () => {
  try { const r = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.json'); if (!r.ok) throw new Error('feed HTTP ' + r.status);
    const d = await r.json();
    return new Response(JSON.stringify({ source: 'faireconomy.media (unofficial)', events: d.map(e => ({ title: e.title, currency: e.country, time: Date.parse(e.date) / 1000, impact: e.impact, forecast: e.forecast, previous: e.previous })) }),
      { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=900' } });
  } catch (e) { return new Response(JSON.stringify({ error: 'Calendar unavailable: ' + e.message }), { status: 502, headers: { 'content-type': 'application/json' } }); }
};
export const config = { path: '/api/calendar' };
