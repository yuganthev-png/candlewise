/* Candlewise Pro server (Cloudflare Worker).
   - Checks licence keys kept in a KV namespace bound as LICENSES.
   - Writes an AI analysis of the chart data the app sends, with the Claude API.
   - /admin is a small page where the owner creates and revokes keys.
   Settings: secret ANTHROPIC_API_KEY, secret ADMIN_TOKEN; optional vars ALLOWED_ORIGIN, MODEL, DAILY_LIMIT, EFFORT.
   The Claude API is called with plain fetch because the Cloudflare dashboard editor deploys a single file
   with no npm packages. */

const DEFAULT_MODEL = 'claude-opus-5-6';
const json = (data, status, cors) => new Response(JSON.stringify(data), { status: status || 200, headers: { 'content-type': 'application/json', ...cors } });
const today = () => new Date().toISOString().slice(0, 10);
const KEY_RE = /^CW(-[A-HJ-NP-Z2-9]{4}){4}$/;

function newKey() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(16));
  let s = 'CW'; for (let i = 0; i < 16; i++) { if (i % 4 === 0) s += '-'; s += abc[b[i] % abc.length]; }
  return s;
}

/** The licence record, or an error message the app can show. */
async function licence(env, key) {
  if (!KEY_RE.test(key || '')) return { err: 'This licence key is not valid.' };
  const rec = await env.LICENSES.get('key:' + key, 'json');
  if (!rec) return { err: 'This licence key is not valid.' };
  if (rec.revoked) return { err: 'This licence key was revoked.' };
  if (rec.expires && Date.now() > rec.expires) return { err: 'This licence key has expired.' };
  return { rec };
}

/** Constant-time comparison for the admin token. */
function same(a, b) {
  const x = new TextEncoder().encode(a || ''), y = new TextEncoder().encode(b || '');
  let d = x.length ^ y.length; for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0 && x.length > 0;
}

function checkBody(b) {
  if (!b || typeof b !== 'object') return 'Bad request';
  if (typeof b.symbol !== 'string' || !/^[A-Z0-9:.\-]{2,40}$/.test(b.symbol)) return 'Bad symbol';
  if (typeof b.tf !== 'string' || !/^\d{1,2}[mhdwM]$/.test(b.tf)) return 'Bad timeframe';
  if (!Array.isArray(b.bars) || b.bars.length < 30 || b.bars.length > 300) return 'Need 30 to 300 candles';
  if (!b.bars.every(r => Array.isArray(r) && r.length === 6 && r.every(Number.isFinite))) return 'Bad candles';
  return null;
}

const SYSTEM = `You are the technical analyst inside Candlewise, a free crypto charting app. You write a short analysis of one chart for the person looking at it.

You receive the chart's closed candles (time, open, high, low, close, volume) and facts the app has already computed (moving averages, RSI, MACD, ADX, ATR, support and resistance levels, candle patterns, divergences, higher-timeframe readings, funding rate for futures). Treat the numbers as correct and build on them; do not invent indicators or news you were not given.

Write in this order, using these headings:
## Summary
Two or three sentences: the overall picture and how strong it is.
## Trend and structure
## Momentum and volume
## Key levels
The levels that matter most, with prices, and what a break of each would mean.
## Scenarios
A bullish case and a bearish case, each with the price that would confirm it and the price that would cancel it.
## Risks
What could make this reading wrong (low volume, conflicting timeframes, a volatility squeeze, funding, upcoming candle closes).

Rules:
- Quote prices with the precision of the data. Refer to timeframes the way the user does (1h, 4h, 1d).
- Describe probabilities and conditions, never certainties. Do not tell the reader to buy, sell, or use leverage, and do not give position sizes.
- Keep it under 400 words. Use short bullet points under each heading after the summary.
- End with one line: a reminder that this is an automated reading, not financial advice.`;

async function analyze(env, b) {
  const lang = b.lang === 'si' ? 'Sinhala (use common English trading terms such as support, resistance, RSI, where Sri Lankan traders would)' : 'English';
  const user = `Chart: ${b.symbol} on ${b.exchange || 'binance'}, timeframe ${b.tf}. Write the analysis in ${lang}.

Computed facts (JSON):
${JSON.stringify(b.facts || {})}

Closed candles, oldest first, as [unix ms, open, high, low, close, volume]:
${JSON.stringify(b.bars)}`;
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
    body: JSON.stringify({
      model: env.MODEL || DEFAULT_MODEL, max_tokens: 16000,
      output_config: { effort: env.EFFORT || 'medium' }, fallbacks: 'default',
      system: SYSTEM, messages: [{ role: 'user', content: user }],
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.log('Claude API error', r.status, JSON.stringify(j).slice(0, 500)); throw new Error(r.status === 429 || r.status === 529 ? 'The AI service is busy. Try again in a minute.' : 'The AI service failed. Try again later.'); }
  if (j.stop_reason === 'refusal') throw new Error('The AI could not write an analysis for this chart.');
  const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
  if (!text) throw new Error('The AI returned no text. Try again.');
  console.log('usage', JSON.stringify(j.usage || {}));
  return text;
}

const ADMIN_PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Candlewise Pro admin</title>
<style>body{font:15px system-ui;max-width:640px;margin:30px auto;padding:0 14px}input,button{font:inherit;padding:6px 9px;margin:3px 0}input{width:100%;box-sizing:border-box}pre{background:#f2f2f2;padding:10px;white-space:pre-wrap}</style>
<h1>Candlewise Pro: licence keys</h1>
<label>Admin token<input id=t type=password autocomplete=current-password></label>
<h2>New key</h2><label>Valid for days (0 = never expires)<input id=d type=number value=30 min=0></label><label>Note (buyer, payment reference)<input id=n maxlength=200></label><button id=c>Create key</button>
<h2>Check or revoke</h2><label>Key<input id=k></label><button id=i>Check</button> <button id=r>Revoke</button>
<pre id=o></pre>
<script>
const call=(p,b)=>fetch(p,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+t.value},body:JSON.stringify(b)}).then(r=>r.json()).then(j=>o.textContent=JSON.stringify(j,null,2)).catch(e=>o.textContent=e);
c.onclick=()=>call('/admin/create',{days:+d.value,note:n.value});i.onclick=()=>call('/admin/info',{key:k.value.trim()});r.onclick=()=>confirm('Revoke '+k.value+'?')&&call('/admin/revoke',{key:k.value.trim()});
</script>`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('origin') || '', allowed = (env.ALLOWED_ORIGIN || 'https://yuganthev-png.github.io').split(',').map(s => s.trim());
    const cors = allowed.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' } : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/admin' && req.method === 'GET') return new Response(ADMIN_PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY' } });
    if (req.method !== 'POST') return json({ error: 'Not found' }, 404, cors);
    if (+(req.headers.get('content-length') || 0) > 100000) return json({ error: 'Request too large' }, 413, cors);
    let b; try { b = await req.json(); } catch (e) { return json({ error: 'Bad request' }, 400, cors); }

    if (url.pathname.startsWith('/admin/')) {
      if (!same((req.headers.get('authorization') || '').replace(/^Bearer /, ''), env.ADMIN_TOKEN)) return json({ error: 'Wrong admin token' }, 401);
      if (url.pathname === '/admin/create') {
        const days = Math.max(0, Math.min(3650, +b.days || 0)), key = newKey();
        const rec = { created: Date.now(), expires: days ? Date.now() + days * 864e5 : 0, note: String(b.note || '').slice(0, 200) };
        await env.LICENSES.put('key:' + key, JSON.stringify(rec));
        return json({ key, ...rec, expiresText: rec.expires ? new Date(rec.expires).toISOString().slice(0, 10) : 'never' });
      }
      const key = String(b.key || '').toUpperCase(), rec = await env.LICENSES.get('key:' + key, 'json');
      if (!rec) return json({ error: 'No such key' }, 404);
      if (url.pathname === '/admin/revoke') { rec.revoked = Date.now(); await env.LICENSES.put('key:' + key, JSON.stringify(rec)); }
      const used = +(await env.LICENSES.get(`use:${key}:${today()}`) || 0);
      return json({ key, ...rec, usedToday: used });
    }

    const key = String(b.key || '').trim().toUpperCase(), { rec, err } = await licence(env, key);
    if (err) return json({ error: err }, 403, cors);
    const limit = +(env.DAILY_LIMIT || 20), useKey = `use:${key}:${today()}`, used = +(await env.LICENSES.get(useKey) || 0);
    if (url.pathname === '/activate') return json({ ok: true, expires: rec.expires || 0, left: Math.max(0, limit - used) }, 200, cors);
    if (url.pathname !== '/analyze') return json({ error: 'Not found' }, 404, cors);
    if (used >= limit) return json({ error: `Daily limit reached (${limit} analyses). It resets at 00:00 UTC.` }, 429, cors);
    const bad = checkBody(b); if (bad) return json({ error: bad }, 400, cors);
    // Count the use before calling the AI, so parallel requests cannot go over the limit by much.
    await env.LICENSES.put(useKey, String(used + 1), { expirationTtl: 2 * 86400 });
    try { return json({ text: await analyze(env, b), left: Math.max(0, limit - used - 1) }, 200, cors); }
    catch (e) { await env.LICENSES.put(useKey, String(used), { expirationTtl: 2 * 86400 }); return json({ error: e.message }, 502, cors); }
  },
};
