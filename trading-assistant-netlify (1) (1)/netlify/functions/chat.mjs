// AI analyst: explains the engine's output only. Needs ANTHROPIC_API_KEY (server-side).
const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
const SYSTEM = `You are a trading analyst assistant inside a rule-based tool. You receive the engine's current analysis as JSON (may be null).
Rules: explain and answer questions using ONLY numbers present in that JSON or the user's message. Never invent prices, indicator values, news or probabilities.
If the JSON is null or lacks what is needed, say the data is unavailable. The confidence value is a checklist score, not a win probability. You cannot predict the market.
If an image is provided, label everything from it as "screenshot-based observation (unverified)" and do not state prices you cannot read. Never tell the user to override risk limits. Be concise and structured.`;
export default async (req) => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return j({ error: 'ANTHROPIC_API_KEY is not set on the server' }, 501);
  if (req.method !== 'POST') return j({ error: 'POST only' }, 405);
  let b; try { b = await req.json(); } catch { return j({ error: 'bad json' }, 400); }
  const q = String(b.question || '').slice(0, 2000); if (!q) return j({ error: 'empty question' }, 400);
  const content = [];
  if (b.image && /^image\/(png|jpeg|webp|gif)$/.test(b.image.mediaType || '') && (b.image.data || '').length < 5e6)
    content.push({ type: 'image', source: { type: 'base64', media_type: b.image.mediaType, data: b.image.data } });
  content.push({ type: 'text', text: `Symbol: ${String(b.symbol || '').slice(0, 20)}\nEngine analysis JSON: ${JSON.stringify(b.signal ?? null).slice(0, 6000)}\n\nQuestion: ${q}` });
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6', max_tokens: 900, system: SYSTEM, messages: [{ role: 'user', content }] }) });
  const d = await r.json(); if (!r.ok) return j({ error: d.error?.message || 'model error' }, 502);
  return j({ text: (d.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n') });
};
export const config = { path: '/api/chat' };
