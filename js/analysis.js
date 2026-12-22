/* Auto analysis: reads the chart's closed candles and sums up trend, momentum, volatility, volume, key levels,
   candle patterns and divergences, plus the same reading on two higher timeframes. Free, runs in the browser.
   The optional AI write-up (Pro) sends this summary to the Candlewise server; see worker/worker.js. */
'use strict';

/* Pro settings. Leave `api` empty to hide the AI section (the free analysis always works). */
const PRO_CONFIG = { api: '', buyUrl: '', price: '' };

const TA = {
  /** First index from which `a` has `n` finite values in a row, or -1. */
  start(a, n) { let run = 0; for (let i = 0; i < a.length; i++) { run = Number.isFinite(a[i]) ? run + 1 : 0; if (run === n) return i; } return -1; },
  sma(a, n) { const o = new Array(a.length).fill(NaN); let s = 0, k = 0; for (let i = 0; i < a.length; i++) { if (!Number.isFinite(a[i])) { s = 0; k = 0; continue; } s += a[i]; k++; if (k > n) s -= a[i - n]; if (k >= n) o[i] = s / n; } return o; },
  ema(a, n, wilder) {
    const o = new Array(a.length).fill(NaN), i0 = this.start(a, n), k = wilder ? 1 / n : 2 / (n + 1); if (i0 < 0) return o;
    let e = 0; for (let j = i0 - n + 1; j <= i0; j++) e += a[j]; e /= n; o[i0] = e;
    for (let i = i0 + 1; i < a.length; i++) { e = a[i] * k + e * (1 - k); o[i] = e; }
    return o;
  },
  rsi(c, n = 14) {
    const up = c.map((x, i) => i ? Math.max(x - c[i - 1], 0) : NaN), dn = c.map((x, i) => i ? Math.max(c[i - 1] - x, 0) : NaN);
    const u = this.ema(up, n, true), d = this.ema(dn, n, true); return u.map((x, i) => d[i] === 0 ? 100 : 100 - 100 / (1 + x / d[i]));
  },
  tr: (h, l, c) => h.map((x, i) => i ? Math.max(x - l[i], Math.abs(x - c[i - 1]), Math.abs(l[i] - c[i - 1])) : x - l[i]),
  atr(h, l, c, n = 14) { return this.ema(this.tr(h, l, c), n, true); },
  macd(c) { const a = this.ema(c, 12), b = this.ema(c, 26), m = a.map((x, i) => x - b[i]), s = this.ema(m, 9); return { m, s, h: m.map((x, i) => x - s[i]) }; },
  stoch(h, l, c, n = 14) {
    const raw = c.map((x, i) => { if (i < n - 1) return NaN; let hi = -Infinity, lo = Infinity; for (let j = i - n + 1; j <= i; j++) { hi = Math.max(hi, h[j]); lo = Math.min(lo, l[j]); } return hi === lo ? 50 : (x - lo) / (hi - lo) * 100; });
    const k = this.sma(raw, 3); return { k, d: this.sma(k, 3) };
  },
  adx(h, l, c, n = 14) {
    const p = h.map((x, i) => { if (!i) return NaN; const u = x - h[i - 1], d = l[i - 1] - l[i]; return u > d && u > 0 ? u : 0; });
    const m = h.map((x, i) => { if (!i) return NaN; const u = x - h[i - 1], d = l[i - 1] - l[i]; return d > u && d > 0 ? d : 0; });
    const t = this.ema(this.tr(h, l, c).map((x, i) => i ? x : NaN), n, true), P = this.ema(p, n, true), M = this.ema(m, n, true);
    const pdi = P.map((x, i) => 100 * x / t[i]), mdi = M.map((x, i) => 100 * x / t[i]), dx = pdi.map((x, i) => 100 * Math.abs(x - mdi[i]) / (x + mdi[i] || 1));
    return { adx: this.ema(dx, n, true), pdi, mdi };
  },
  /** Swing points confirmed by `r` bars on each side. */
  pivots(h, l, r, from = 0) {
    const hi = [], lo = [];
    for (let i = Math.max(from, r); i < h.length - r; i++) {
      let ph = true, pl = true;
      for (let j = i - r; j <= i + r; j++) { if (j === i) continue; if (h[j] >= h[i]) ph = false; if (l[j] <= l[i]) pl = false; }
      if (ph) hi.push(i); if (pl) lo.push(i);
    }
    return { hi, lo };
  },
};

const HIGHER = { '1m': ['5m', '15m'], '3m': ['15m', '1h'], '5m': ['15m', '1h'], '15m': ['1h', '4h'], '30m': ['2h', '4h'], '1h': ['4h', '1d'], '2h': ['6h', '1d'], '4h': ['1d', '1w'], '6h': ['1d', '1w'], '12h': ['1d', '1w'], '1d': ['1w', '1M'], '3d': ['1w', '1M'], '1w': ['1M'], '1M': [] };

const Analysis = {
  /** Reads closed candles {t,o,h,l,c,v} (oldest first). Returns null when there are fewer than 60. */
  compute(b) {
    const n = b.c.length; if (n < 60) return null;
    const { o, h, l, c, v } = b, i = n - 1, px = c[i], pct = (a, z) => (a / z - 1) * 100, sgn = x => x > 0 ? 1 : x < 0 ? -1 : 0;
    const e20 = TA.ema(c, 20), e50 = TA.ema(c, 50), e200 = TA.ema(c, 200), rsi = TA.rsi(c), mac = TA.macd(c), st = TA.stoch(h, l, c), ad = TA.adx(h, l, c), atr = TA.atr(h, l, c);
    const fin = Number.isFinite, A = atr[i];
    const out = { price: px, time: b.t[i], groups: [], levels: { res: [], sup: [] }, signals: [] };
    const row = (name, value, vote, note) => ({ name, value, vote, note });

    // Trend: moving averages and their slope.
    const trend = [];
    if (fin(e20[i])) trend.push(row('Price vs EMA 20', pct(px, e20[i]), sgn(px - e20[i])));
    if (fin(e50[i])) trend.push(row('Price vs EMA 50', pct(px, e50[i]), sgn(px - e50[i])));
    if (fin(e200[i])) trend.push(row('Price vs EMA 200', pct(px, e200[i]), sgn(px - e200[i])));
    if (fin(e50[i]) && fin(e20[i])) trend.push(row('EMA 20 vs EMA 50', pct(e20[i], e50[i]), sgn(e20[i] - e50[i])));
    if (fin(e200[i])) trend.push(row('EMA 50 vs EMA 200', pct(e50[i], e200[i]), sgn(e50[i] - e200[i]), e50[i] > e200[i] ? 'Golden cross zone' : 'Death cross zone'));
    if (fin(e50[i - 10])) { const s = pct(e50[i], e50[i - 10]); trend.push(row('EMA 50 slope (10 bars)', s, Math.abs(s) < 0.05 * A / px * 100 ? 0 : sgn(s))); }
    const sw = TA.pivots(h, l, 3, n - 120), H = sw.hi.slice(-2), L = sw.lo.slice(-2);
    if (H.length === 2 && L.length === 2) {
      const hh = h[H[1]] > h[H[0]], hl = l[L[1]] > l[L[0]];
      out.structure = hh && hl ? 'Higher highs and higher lows' : !hh && !hl ? 'Lower highs and lower lows' : 'Mixed swings (range)';
      trend.push(row('Market structure', null, hh && hl ? 1 : !hh && !hl ? -1 : 0, out.structure));
    }
    out.groups.push({ key: 'Trend', rows: trend });

    // Momentum: oscillators.
    const mom = [];
    if (fin(rsi[i])) mom.push(row('RSI 14', rsi[i], rsi[i] > 55 ? 1 : rsi[i] < 45 ? -1 : 0, rsi[i] >= 70 ? 'Overbought' : rsi[i] <= 30 ? 'Oversold' : ''));
    if (fin(mac.h[i])) { let cross = ''; for (let k = i; k > i - 3; k--) if (sgn(mac.h[k]) !== sgn(mac.h[k - 1])) cross = mac.h[i] > 0 ? 'Fresh bullish cross' : 'Fresh bearish cross'; mom.push(row('MACD histogram', mac.h[i], sgn(mac.h[i]), cross)); }
    if (fin(st.d[i])) mom.push(row('Stochastic %K', st.k[i], st.k[i] > st.d[i] ? 1 : -1, st.k[i] >= 80 ? 'Overbought' : st.k[i] <= 20 ? 'Oversold' : ''));
    if (fin(ad.adx[i])) { const x = ad.adx[i]; out.strength = x < 20 ? 'Weak trend / range' : x < 40 ? 'Trending' : 'Strong trend'; mom.push(row('ADX 14', x, x >= 20 ? sgn(ad.pdi[i] - ad.mdi[i]) : 0, out.strength)); }
    const roc = pct(px, c[i - 10]); mom.push(row('Change, 10 bars', roc, Math.abs(roc) < 0.5 * A / px * 100 ? 0 : sgn(roc)));
    out.groups.push({ key: 'Momentum', rows: mom });

    // Volatility.
    const vol = [], m20 = TA.sma(c, 20), sd = c.map((x, k) => { if (!fin(m20[k])) return NaN; let s = 0; for (let j = k - 19; j <= k; j++) s += (c[j] - m20[k]) ** 2; return Math.sqrt(s / 20); });
    vol.push(row('ATR 14 (% of price)', A / px * 100, 0));
    if (fin(sd[i])) {
      const up = m20[i] + 2 * sd[i], lo = m20[i] - 2 * sd[i], pb = (px - lo) / (up - lo || 1), width = c.map((x, k) => 4 * sd[k] / m20[k]), w = width.slice(-120).filter(fin), rank = w.filter(x => x < width[i]).length / w.length;
      vol.push(row('Bollinger %B', pb * 100, 0, pb > 1 ? 'Above upper band' : pb < 0 ? 'Below lower band' : ''));
      vol.push(row('Band width rank (120 bars)', rank * 100, 0, rank <= 0.1 ? 'Squeeze: a big move often follows' : rank >= 0.9 ? 'Very wide: volatile' : ''));
      out.squeeze = rank <= 0.1;
    }
    out.groups.push({ key: 'Volatility', rows: vol });

    // Volume.
    const vv = [], vs = TA.sma(v, 20);
    if (fin(vs[i]) && vs[i] > 0) { const r = v[i] / vs[i]; vv.push(row('Volume vs 20-bar average', r, 0, r >= 2 ? 'Very high' : r >= 1.3 ? 'High' : r <= 0.6 ? 'Low' : '')); }
    const obv = []; let ob = 0; for (let k = 0; k < n; k++) { ob += k ? sgn(c[k] - c[k - 1]) * v[k] : 0; obv.push(ob); }
    const os = sgn(obv[i] - obv[i - 20]), ps = sgn(c[i] - c[i - 20]);
    vv.push(row('On-balance volume (20 bars)', null, os, os === ps ? 'Confirms the price move' : 'Disagrees with price'));
    out.groups.push({ key: 'Volume', rows: vv });

    // Key levels: clustered swing points of the last 300 bars.
    const pv = TA.pivots(h, l, 5, n - 300), pts = [...pv.hi.map(k => h[k]), ...pv.lo.map(k => l[k])].sort((a, z) => a - z), cl = [];
    for (const p of pts) { const last = cl[cl.length - 1]; if (last && p - last.min <= 0.8 * A) { last.sum += p; last.k++; } else cl.push({ sum: p, k: 1, min: p }); }
    const lv = cl.map(x => ({ p: x.sum / x.k, touches: x.k }));
    out.levels.res = lv.filter(x => x.p > px).sort((a, z) => a.p - z.p).slice(0, 3).map(x => ({ ...x, d: pct(x.p, px) }));
    out.levels.sup = lv.filter(x => x.p < px).sort((a, z) => z.p - a.p).slice(0, 3).map(x => ({ ...x, d: pct(x.p, px) }));

    // Candle patterns on the last closed bars.
    const body = k => Math.abs(c[k] - o[k]), rng = k => h[k] - l[k] || 1e-12, upW = k => h[k] - Math.max(o[k], c[k]), loW = k => Math.min(o[k], c[k]) - l[k], green = k => c[k] > o[k];
    const fell = c[i - 1] < c[i - 6], rose = c[i - 1] > c[i - 6], sig = (name, dir) => out.signals.push({ name, dir });
    if (body(i) <= 0.1 * rng(i)) sig('Doji (indecision)', 0);
    else if (loW(i) >= 2 * body(i) && upW(i) <= body(i) && fell) sig('Hammer', 1);
    else if (upW(i) >= 2 * body(i) && loW(i) <= body(i) && rose) sig('Shooting star', -1);
    if (green(i) && !green(i - 1) && c[i] >= o[i - 1] && o[i] <= c[i - 1] && body(i) > body(i - 1)) sig('Bullish engulfing', 1);
    if (!green(i) && green(i - 1) && c[i] <= o[i - 1] && o[i] >= c[i - 1] && body(i) > body(i - 1)) sig('Bearish engulfing', -1);
    if (!green(i - 2) && body(i - 2) > 0.6 * rng(i - 2) && body(i - 1) < 0.3 * body(i - 2) && green(i) && c[i] > (o[i - 2] + c[i - 2]) / 2) sig('Morning star', 1);
    if (green(i - 2) && body(i - 2) > 0.6 * rng(i - 2) && body(i - 1) < 0.3 * body(i - 2) && !green(i) && c[i] < (o[i - 2] + c[i - 2]) / 2) sig('Evening star', -1);
    if ([0, 1, 2].every(k => green(i - k) && body(i - k) > 0.5 * rng(i - k)) && c[i] > c[i - 1] && c[i - 1] > c[i - 2]) sig('Three white soldiers', 1);
    if ([0, 1, 2].every(k => !green(i - k) && body(i - k) > 0.5 * rng(i - k)) && c[i] < c[i - 1] && c[i - 1] < c[i - 2]) sig('Three black crows', -1);

    // RSI divergence between the last two swing points of the last 60 bars.
    const dv = TA.pivots(h, l, 3, n - 60), dl = dv.lo.slice(-2), dh = dv.hi.slice(-2);
    if (dl.length === 2 && l[dl[1]] < l[dl[0]] && rsi[dl[1]] > rsi[dl[0]] + 2) sig('Bullish RSI divergence', 1);
    if (dh.length === 2 && h[dh[1]] > h[dh[0]] && rsi[dh[1]] < rsi[dh[0]] - 2) sig('Bearish RSI divergence', -1);

    // Score: trend votes and momentum votes (plus patterns) each count half.
    const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
    out.trendScore = avg(trend.map(x => x.vote));
    out.momScore = avg([...mom.map(x => x.vote), ...out.signals.filter(x => x.dir).map(x => x.dir)]);
    out.score = (out.trendScore + out.momScore) / 2;
    out.verdict = Analysis.label(out.score);
    out.atr = A; out.rsi = rsi[i]; out.e20 = e20[i]; out.e50 = e50[i]; out.e200 = e200[i]; out.macdH = mac.h[i]; out.adx = ad.adx[i];
    return out;
  },
  label: s => s >= 0.5 ? 'Strong bullish' : s > 0.1 ? 'Bullish' : s <= -0.5 ? 'Strong bearish' : s < -0.1 ? 'Bearish' : 'Neutral',
  /** Closed candles of a chart, from its raw (time-based) data. */
  closed(ch) { const r = ch.raw, n = r.t.length - 1, sl = a => a.slice(Math.max(0, n - 1000), n); return { t: sl(r.t), o: sl(r.o), h: sl(r.h), l: sl(r.l), c: sl(r.c), v: sl(r.v) }; },

  // ---------- side panel ----------
  ui(body) {
    this.body = body; const ch = app.chart;
    if (!ch || ch.loading || ch.raw.t.length < 61) { body.innerHTML = `<p class="empty">${esc(app.tr('Loading…'))}</p>`; return; }
    const key = ch.cfg.symbol + '|' + ch.cfg.tf + '|' + ch.raw.t[ch.raw.t.length - 2];
    if (this.key !== key) { this.key = key; this.res = this.compute(this.closed(ch)); this.mtf = null; this.loadMTF(ch); }
    if (this.aiFor && this.aiFor !== ch.cfg.symbol + '|' + ch.cfg.tf) this.ai = null;
    this.render();
  },
  async loadMTF(ch) {
    const sym = ch.cfg.symbol, tf = ch.cfg.tf, key = this.key, out = [];
    for (const t of HIGHER[tf] || []) {
      try { const rows = await Feed.klines(sym, t, undefined, 400); const F = j => rows.slice(0, -1).map(r => +r[j]), r = this.compute({ t: F(0), o: F(1), h: F(2), l: F(3), c: F(4), v: F(5) }); if (r) out.push({ tf: t, score: r.score, verdict: r.verdict, rsi: r.rsi, structure: r.structure }); } catch (e) { out.push({ tf: t, err: e.message }); }
    }
    if (this.key === key) { this.mtf = out; this.render(); }
  },
  render() {
    const b = this.body; if (!b || !b.isConnected || app.state.sideTab !== 'analysis') return;
    const T = app.tr, r = this.res, ch = app.chart, prec = ch.prec || 2;
    if (!r) { b.innerHTML = `<p class="empty">${esc(T('Not enough candles to analyse'))}</p>`; return; }
    const tone = s => s > 0.1 ? 'up' : s < -0.1 ? 'down' : 'muted', chip = v => `<span class="chip ${v > 0 ? 'up' : v < 0 ? 'down' : 'muted'}">${esc(T(v > 0 ? 'Bullish' : v < 0 ? 'Bearish' : 'Neutral'))}</span>`;
    const num = (x, name) => x == null ? '' : /RSI|Stoch|ADX|%B|rank/.test(name) ? x.toFixed(1) : /Volume vs/.test(name) ? x.toFixed(2) + '×' : /MACD/.test(name) ? fmtP(x, prec) : (x >= 0 && !/ATR/.test(name) ? '+' : '') + x.toFixed(2) + '%';
    const g = Math.round((r.score + 1) * 50), lvl = (x, cls) => `<div class="lv"><span class="${cls}">${fmtP(x.p, prec)}</span><span class="muted">${x.d >= 0 ? '+' : ''}${x.d.toFixed(2)}%</span><span class="muted">${x.touches}× ${esc(T('touches'))}</span></div>`;
    b.innerHTML = `<div class="an">
      <div class="an-head"><b>${esc(ch.cfg.symbol)}</b> · ${esc(ch.cfg.tf)}<span class="grow"></span><span class="muted">${esc(T('Closed candles'))}</span></div>
      <div class="verdict ${tone(r.score)}">${esc(T(r.verdict))}</div>
      <div class="gauge" role="img" aria-label="${esc(T('Score'))} ${(r.score * 100).toFixed(0)}"><i style="left:${g}%"></i></div>
      <div class="gl muted"><span>${esc(T('Bearish'))}</span><span>${esc(T('Score'))} ${r.score >= 0 ? '+' : ''}${(r.score * 100).toFixed(0)}</span><span>${esc(T('Bullish'))}</span></div>
      <p class="muted small">${esc(T('Trend'))} ${(r.trendScore * 100).toFixed(0)} · ${esc(T('Momentum'))} ${(r.momScore * 100).toFixed(0)}${r.strength ? ' · ' + esc(T(r.strength)) : ''}</p>
      ${r.signals.length ? `<h4>${esc(T('Signals'))}</h4>` + r.signals.map(s => `<div class="li">${chip(s.dir)} ${esc(T(s.name))}</div>`).join('') : ''}
      <h4>${esc(T('Key levels'))}</h4>
      ${r.levels.res.slice().reverse().map(x => lvl(x, 'down')).join('') || `<p class="muted small">${esc(T('No resistance found above'))}</p>`}
      <div class="lv now"><b>${fmtP(r.price, prec)}</b><span class="muted">${esc(T('Price'))}</span></div>
      ${r.levels.sup.map(x => lvl(x, 'up')).join('') || `<p class="muted small">${esc(T('No support found below'))}</p>`}
      <label class="chk"><input type="checkbox" data-lv${app.state.anLevels ? ' checked' : ''}> ${esc(T('Show levels on chart'))}</label>
      ${r.groups.map(gr => `<h4>${esc(T(gr.key))}</h4>` + gr.rows.map(x => `<div class="arow"><span>${esc(T(x.name))}${x.note ? `<small class="muted">${esc(T(x.note))}</small>` : ''}</span><span class="num">${num(x.value, x.name)}</span>${x.vote !== 0 || gr.key === 'Trend' || gr.key === 'Momentum' ? chip(x.vote) : '<span></span>'}</div>`).join('')).join('')}
      <h4>${esc(T('Higher timeframes'))}</h4>
      ${this.mtf ? (this.mtf.length ? this.mtf.map(m => m.err ? `<div class="arow"><span>${esc(m.tf)}</span><span class="muted small">${esc(m.err)}</span><span></span></div>` : `<div class="arow"><span>${esc(m.tf)}<small class="muted">${esc(T(m.structure || ''))}</small></span><span class="num">RSI ${m.rsi.toFixed(0)}</span><span class="chip ${tone(m.score)}">${esc(T(m.verdict))}</span></div>`).join('') : `<p class="muted small">${esc(T('None'))}</p>`) : `<p class="muted small">${esc(T('Loading…'))}</p>`}
      ${this.aiHTML()}
      <p class="note">${esc(T('Automatic reading of indicators. It is not financial advice and cannot predict the future.'))}</p></div>`;
    b.querySelector('[data-lv]').onchange = e => { app.state.anLevels = e.target.checked; app.save(); app.charts.forEach(c => c.redraw()); };
    this.aiBind(b);
  },
  /** Support and resistance lines for the chart, when switched on. */
  lines(sym) {
    const r = this.res; if (!app.state.anLevels || !r || !this.key || !this.key.startsWith(sym + '|')) return [];
    return [...r.levels.res.map(x => ({ price: x.p, color: 'down', dash: true, text: 'R ' + fmtP(x.p, app.chart.prec || 2) })), ...r.levels.sup.map(x => ({ price: x.p, color: 'up', dash: true, text: 'S ' + fmtP(x.p, app.chart.prec || 2) }))];
  },
  /** Called when a chart has new data; refreshes the panel once a candle closes. */
  onData(ch) { if (ch === app.chart && app.state.sideTab === 'analysis' && this.body && this.body.isConnected) { const k = ch.cfg.symbol + '|' + ch.cfg.tf + '|' + ch.raw.t[ch.raw.t.length - 2]; if (k !== this.key) this.ui(this.body); } },

  // ---------- AI write-up (Pro) ----------
  licence() { try { return JSON.parse(localStorage.getItem('candlewise.pro')) || null; } catch (e) { return null; } },
  aiHTML() {
    if (!PRO_CONFIG.api) return '';
    const T = app.tr, lic = this.licence(), a = this.ai;
    return `<h4>${esc(T('AI analysis'))} <span class="chip pro">Pro</span></h4>
      ${a && a.text ? `<div class="ai-out">${md(a.text)}</div><p class="muted small">${a.left != null ? esc(T('Left today')) + ': ' + a.left : ''}</p>` : ''}
      ${a && a.err ? `<p class="note warn">${esc(a.err)}</p>` : ''}
      <div class="row"><button class="primary" data-ai${a && a.busy ? ' disabled' : ''}>${esc(T(a && a.busy ? 'Writing analysis…' : lic ? 'Write AI analysis' : 'Get Pro'))}</button>${lic ? `<button class="quiet" data-lic>${esc(T('Licence'))}</button>` : ''}</div>
      ${a && a.busy ? `<p class="muted small">${esc(T('This takes about 30–60 seconds.'))}</p>` : ''}`;
  },
  aiBind(b) {
    const go = b.querySelector('[data-ai]'), li = b.querySelector('[data-lic]');
    if (go) go.onclick = () => this.licence() ? this.runAI() : this.proDlg();
    if (li) li.onclick = () => this.proDlg();
  },
  async call(path, data) {
    const r = await fetch(PRO_CONFIG.api.replace(/\/$/, '') + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(180000) });
    const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || 'HTTP ' + r.status); return j;
  },
  proDlg() {
    const T = app.tr, lic = this.licence();
    const b = app.dialog('Candlewise Pro', `<p>${esc(T('Pro adds an AI-written analysis of the chart you are looking at: trend, key levels, scenarios and risks, in English or Sinhala.'))}</p>
      ${PRO_CONFIG.price ? `<p><b>${esc(PRO_CONFIG.price)}</b></p>` : ''}${PRO_CONFIG.buyUrl ? `<p><a href="${esc(PRO_CONFIG.buyUrl)}" target="_blank" rel="noopener">${esc(T('How to buy Pro'))} ↗</a></p>` : ''}
      <form><label class="field">${esc(T('Licence key'))}<input class="search" name="k" autocomplete="off" spellcheck="false" placeholder="CW-XXXX-XXXX-XXXX-XXXX" value="${esc(lic ? lic.key : '')}"></label>
      <p class="msg muted small">${lic ? esc(T('Active until')) + ': ' + (lic.expires ? new Date(lic.expires).toLocaleDateString() : '–') : ''}</p>
      <div class="actions">${lic ? `<button type="button" class="quiet" data-out>${esc(T('Remove key'))}</button>` : ''}<button class="primary">${esc(T('Activate'))}</button></div></form>`);
    const f = b.querySelector('form'), msg = b.querySelector('.msg');
    f.onsubmit = async e => {
      e.preventDefault(); const key = f.k.value.trim().toUpperCase(); if (!key) return; msg.textContent = T('Checking…');
      try { const r = await this.call('/activate', { key }); localStorage.setItem('candlewise.pro', JSON.stringify({ key, expires: r.expires })); $('dlg').close(); app.toast(T('Pro is active')); this.render(); }
      catch (err) { msg.textContent = err.message; }
    };
    const out = b.querySelector('[data-out]'); if (out) out.onclick = () => { localStorage.removeItem('candlewise.pro'); $('dlg').close(); this.render(); };
  },
  async runAI() {
    const ch = app.chart, r = this.res, lic = this.licence(); if (!r || !lic || (this.ai && this.ai.busy)) return;
    const d = this.closed(ch), k0 = Math.max(0, d.c.length - 150), rd = x => +x.toPrecision(7);
    const bars = d.t.slice(k0).map((t, k) => [t, rd(d.o[k0 + k]), rd(d.h[k0 + k]), rd(d.l[k0 + k]), rd(d.c[k0 + k]), rd(d.v[k0 + k])]);
    const facts = { verdict: r.verdict, score: +r.score.toFixed(2), trendScore: +r.trendScore.toFixed(2), momentumScore: +r.momScore.toFixed(2), strength: r.strength, structure: r.structure, squeeze: !!r.squeeze,
      ema20: r.e20 && rd(r.e20), ema50: r.e50 && rd(r.e50), ema200: Number.isFinite(r.e200) ? rd(r.e200) : null, rsi14: +r.rsi.toFixed(1), macdHist: rd(r.macdH), adx14: +r.adx.toFixed(1), atr14: rd(r.atr),
      resistance: r.levels.res.map(x => ({ price: rd(x.p), touches: x.touches })), support: r.levels.sup.map(x => ({ price: rd(x.p), touches: x.touches })),
      signals: r.signals.map(s => s.name), higherTimeframes: (this.mtf || []).filter(m => !m.err).map(m => ({ tf: m.tf, verdict: m.verdict, rsi: +m.rsi.toFixed(1), structure: m.structure })), funding: ch.fund ? { rate: +ch.fund.r, mark: +ch.fund.p } : null };
    this.aiFor = ch.cfg.symbol + '|' + ch.cfg.tf; this.ai = { busy: true }; this.render();
    try { const j = await this.call('/analyze', { key: lic.key, symbol: ch.cfg.symbol, exchange: exOf(ch.cfg.symbol), tf: ch.cfg.tf, lang: app.state.lang, bars, facts }); this.ai = { text: j.text, left: j.left }; }
    catch (e) { this.ai = { err: e.message }; if (/licen[cs]e|expired|revoked/i.test(e.message)) localStorage.removeItem('candlewise.pro'); }
    this.render();
  },
};

/** Minimal, safe Markdown for AI text: escapes everything, then adds headings, lists and bold. */
function md(s) {
  const out = []; let list = false;
  for (const raw of String(s).split('\n')) {
    let line = esc(raw.trim()).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    const li = /^[-*•]\s+(.*)/.exec(line), hd = /^#{1,4}\s+(.*)/.exec(line);
    if (li) { if (!list) { out.push('<ul>'); list = true; } out.push(`<li>${li[1]}</li>`); continue; }
    if (list) { out.push('</ul>'); list = false; }
    if (hd) out.push(`<h5>${hd[1]}</h5>`); else if (line) out.push(`<p>${line}</p>`);
  }
  if (list) out.push('</ul>');
  return out.join('');
}

// Refresh the open Analysis tab when a candle closes.
setInterval(() => { if (typeof app !== 'undefined' && app.chart) Analysis.onData(app.chart); }, 5000);
