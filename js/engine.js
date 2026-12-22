/* Script engine: runs every indicator and strategy inside a Web Worker.
   The page itself never evaluates script code, so a bad script cannot freeze or read the page. */
'use strict';

function workerMain() {
  // Scripts only get price data. Remove network and storage access.
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'Worker', 'BroadcastChannel', 'WebTransport', 'navigator']) {
    let o = self;
    while (o) { try { delete o[k]; } catch (e) {} o = Object.getPrototypeOf(o); }
    try { Object.defineProperty(self, k, { value: undefined, configurable: false }); } catch (e) {}
  }
  const send = self.postMessage.bind(self);
  const nan = n => new Float64Array(n).fill(NaN);

  function makeTA(B) {
    const { open: O, high: H, low: L, close: C, volume: V, time: T } = B, N = C.length;
    const map = f => { const r = nan(N); for (let i = 0; i < N; i++) r[i] = f(i); return r; };
    // Seeded exponential smoothing. a = 2/(n+1) gives EMA, a = 1/n gives Wilder's RMA.
    const smooth = (s, n, a) => {
      const r = nan(s.length); let c = 0, sum = 0, p = NaN;
      for (let i = 0; i < s.length; i++) {
        const x = s[i]; if (x !== x) continue;
        if (c < n) { sum += x; if (++c === n) r[i] = p = sum / n; }
        else r[i] = p = p + a * (x - p);
      }
      return r;
    };
    const win = (s, n, f) => { const r = nan(s.length); for (let i = n - 1; i < s.length; i++) r[i] = f(i - n + 1, i); return r; };
    const ta = {
      sma(s, n) {
        const r = nan(s.length); let sum = 0, c = 0;
        for (let i = 0; i < s.length; i++) {
          if (s[i] !== s[i]) { sum = 0; c = 0; continue; }
          sum += s[i]; c++;
          if (c > n) { sum -= s[i - n]; c = n; }
          if (c === n) r[i] = sum / n;
        }
        return r;
      },
      ema: (s, n) => smooth(s, n, 2 / (n + 1)),
      rma: (s, n) => smooth(s, n, 1 / n),
      wma: (s, n) => win(s, n, (a, b) => { let x = 0; for (let i = a; i <= b; i++) x += s[i] * (i - a + 1); return x / (n * (n + 1) / 2); }),
      hma(s, n) {
        const a = ta.wma(s, Math.max(1, Math.round(n / 2))), b = ta.wma(s, n);
        return ta.wma(a.map((x, i) => 2 * x - b[i]), Math.max(1, Math.round(Math.sqrt(n))));
      },
      vwma: (s, n) => win(s, n, (a, b) => { let x = 0, v = 0; for (let i = a; i <= b; i++) { x += s[i] * V[i]; v += V[i]; } return v ? x / v : NaN; }),
      ma(s, n, type) { const f = { SMA: 'sma', EMA: 'ema', WMA: 'wma', HMA: 'hma', RMA: 'rma', VWMA: 'vwma' }[type] || 'sma'; return ta[f](s, n); },
      stdev: (s, n) => win(s, n, (a, b) => { let m = 0; for (let i = a; i <= b; i++) m += s[i]; m /= n; let q = 0; for (let i = a; i <= b; i++) q += (s[i] - m) ** 2; return Math.sqrt(q / n); }),
      highest: (s, n) => win(s, n, (a, b) => { let m = -Infinity; for (let i = a; i <= b; i++) { if (s[i] !== s[i]) return NaN; if (s[i] > m) m = s[i]; } return m; }),
      lowest: (s, n) => win(s, n, (a, b) => { let m = Infinity; for (let i = a; i <= b; i++) { if (s[i] !== s[i]) return NaN; if (s[i] < m) m = s[i]; } return m; }),
      shift: (s, k) => { const r = nan(s.length); for (let i = 0; i < r.length; i++) if (i - k >= 0 && i - k < r.length) r[i] = s[i - k]; return r; },
      change: (s, k = 1) => { const r = nan(s.length); for (let i = k; i < r.length; i++) r[i] = s[i] - s[i - k]; return r; },
      tr: () => map(i => i ? Math.max(H[i] - L[i], Math.abs(H[i] - C[i - 1]), Math.abs(L[i] - C[i - 1])) : H[i] - L[i]),
      atr: n => ta.rma(ta.tr(), n),
      rsi(s, n) {
        const d = ta.change(s), u = ta.rma(d.map(x => x > 0 ? x : x === x ? 0 : NaN), n), w = ta.rma(d.map(x => x < 0 ? -x : x === x ? 0 : NaN), n);
        return u.map((x, i) => x !== x ? NaN : w[i] === 0 ? (x === 0 ? 50 : 100) : 100 - 100 / (1 + x / w[i]));
      },
      macd(s, f, sl, sg) {
        const a = ta.ema(s, f), b = ta.ema(s, sl), macd = a.map((x, i) => x - b[i]), signal = ta.ema(macd, sg);
        return { macd, signal, hist: macd.map((x, i) => x - signal[i]) };
      },
      stoch(s, h, l, n) { const a = ta.highest(h, n), b = ta.lowest(l, n); return s.map((x, i) => a[i] === b[i] ? 50 : 100 * (x - b[i]) / (a[i] - b[i])); },
      bb(s, n, m) { const mid = ta.sma(s, n), d = ta.stdev(s, n); return { mid, upper: mid.map((x, i) => x + m * d[i]), lower: mid.map((x, i) => x - m * d[i]) }; },
      cci(n) { const p = map(i => (H[i] + L[i] + C[i]) / 3), m = ta.sma(p, n); return win(p, n, (a, b) => { let q = 0; for (let i = a; i <= b; i++) q += Math.abs(p[i] - m[b]); q /= n; return q ? (p[b] - m[b]) / (0.015 * q) : 0; }); },
      mfi(n) {
        const p = map(i => (H[i] + L[i] + C[i]) / 3);
        const r = nan(N);
        for (let i = n; i < N; i++) { let u = 0, d = 0; for (let j = i - n + 1; j <= i; j++) { const m = p[j] * V[j]; if (p[j] > p[j - 1]) u += m; else if (p[j] < p[j - 1]) d += m; } r[i] = d ? 100 - 100 / (1 + u / d) : u ? 100 : 50; }
        return r;
      },
      obv() { let s = 0; return map(i => { if (i) s += Math.sign(C[i] - C[i - 1]) * V[i]; return s; }); },
      vwap(period = 'Day') {
        let pv = 0, v = 0, key = null;
        return map(i => {
          const d = new Date(T[i]);
          const k = period === 'Month' ? d.getUTCFullYear() * 12 + d.getUTCMonth() : period === 'Week' ? Math.floor((T[i] / 864e5 + 3) / 7) : Math.floor(T[i] / 864e5);
          if (k !== key) { key = k; pv = v = 0; }
          pv += (H[i] + L[i] + C[i]) / 3 * V[i]; v += V[i];
          return v ? pv / v : NaN;
        });
      },
      adx(n) {
        const p = nan(N), m = nan(N);
        for (let i = 1; i < N; i++) { const u = H[i] - H[i - 1], d = L[i - 1] - L[i]; p[i] = u > d && u > 0 ? u : 0; m[i] = d > u && d > 0 ? d : 0; }
        const tr = ta.tr(); tr[0] = NaN;
        const a = ta.rma(tr, n), ps = ta.rma(p, n), ms = ta.rma(m, n);
        const plus = ps.map((x, i) => a[i] ? 100 * x / a[i] : x === x ? 0 : NaN), minus = ms.map((x, i) => a[i] ? 100 * x / a[i] : x === x ? 0 : NaN);
        const adx = ta.rma(plus.map((x, i) => { const s = x + minus[i]; return s !== s ? NaN : s ? 100 * Math.abs(x - minus[i]) / s : 0; }), n);
        return { adx, plus, minus };
      },
      supertrend(n, mult) {
        const a = ta.atr(n), line = nan(N), dir = new Float64Array(N); let up = NaN, lo = NaN, d = 1;
        for (let i = 0; i < N; i++) {
          if (a[i] !== a[i]) continue;
          const m = (H[i] + L[i]) / 2, u = m + mult * a[i], l = m - mult * a[i], pu = up, pl = lo;
          up = pu === pu && C[i - 1] < pu ? Math.min(u, pu) : u;
          lo = pl === pl && C[i - 1] > pl ? Math.max(l, pl) : l;
          if (d < 0 && C[i] > pu) d = 1; else if (d > 0 && C[i] < pl) d = -1;
          dir[i] = d; line[i] = d > 0 ? lo : up;
        }
        return { line, dir };
      },
      psar(step = 0.02, max = 0.2) {
        const r = nan(N); if (N < 2) return r;
        let up = C[1] >= C[0], s = up ? L[0] : H[0], ep = up ? H[1] : L[1], af = step; r[1] = s;
        for (let i = 2; i < N; i++) {
          s += af * (ep - s);
          if (up) { s = Math.min(s, L[i - 1], L[i - 2]); if (L[i] < s) { up = false; s = ep; ep = L[i]; af = step; } else if (H[i] > ep) { ep = H[i]; af = Math.min(max, af + step); } }
          else { s = Math.max(s, H[i - 1], H[i - 2]); if (H[i] > s) { up = true; s = ep; ep = H[i]; af = step; } else if (L[i] < ep) { ep = L[i]; af = Math.min(max, af + step); } }
          r[i] = s;
        }
        return r;
      },
      sum: (s, n) => win(s, n, (a, b) => { let x = 0; for (let i = a; i <= b; i++) x += s[i]; return x; }),
      cum: s => { let x = 0; return s.map(v => v === v ? (x += v) : x); },
      dema(s, n) { const a = ta.ema(s, n), b = ta.ema(a, n); return a.map((x, i) => 2 * x - b[i]); },
      tema(s, n) { const a = ta.ema(s, n), b = ta.ema(a, n), c = ta.ema(b, n); return a.map((x, i) => 3 * x - 3 * b[i] + c[i]); },
      alma(s, n, off = 0.85, sig = 6) { const m = off * (n - 1), sd = n / sig, w = Array.from({ length: n }, (_, k) => Math.exp(-((k - m) ** 2) / (2 * sd * sd))), ws = w.reduce((a, b) => a + b); return win(s, n, a => { let x = 0; for (let k = 0; k < n; k++) x += s[a + k] * w[k]; return x / ws; }); },
      kama(s, n, fast = 2, slow = 30) {
        const r = nan(s.length), f = 2 / (fast + 1), sl = 2 / (slow + 1);
        for (let i = n; i < s.length; i++) {
          let vol = 0; for (let k = i - n + 1; k <= i; k++) vol += Math.abs(s[k] - s[k - 1]);
          const er = vol ? Math.abs(s[i] - s[i - n]) / vol : 0, sc = (er * (f - sl) + sl) ** 2, p = r[i - 1] === r[i - 1] ? r[i - 1] : s[i - 1];
          r[i] = p + sc * (s[i] - p);
        }
        return r;
      },
      linreg: (s, n, off = 0) => win(s, n, (a, b) => { let sx = 0, sy = 0, sxy = 0, sxx = 0; for (let i = a; i <= b; i++) { const x = i - a; sx += x; sy += s[i]; sxy += x * s[i]; sxx += x * x; } const sl = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), ic = (sy - sl * sx) / n; return ic + sl * (n - 1 - off); }),
      mom: (s, n) => ta.change(s, n),
      roc: (s, n) => { const r = nan(s.length); for (let i = n; i < s.length; i++) r[i] = 100 * (s[i] / s[i - n] - 1); return r; },
      cmo(s, n) { const d = ta.change(s), u = ta.sum(d.map(x => x > 0 ? x : x === x ? 0 : NaN), n), w = ta.sum(d.map(x => x < 0 ? -x : x === x ? 0 : NaN), n); return u.map((x, i) => x + w[i] ? 100 * (x - w[i]) / (x + w[i]) : 0); },
      aroon(n) {
        const up = nan(N), down = nan(N);
        for (let i = n; i < N; i++) { let hi = i, lo = i; for (let k = i - n; k <= i; k++) { if (H[k] >= H[hi]) hi = k; if (L[k] <= L[lo]) lo = k; } up[i] = 100 * (n - (i - hi)) / n; down[i] = 100 * (n - (i - lo)) / n; }
        return { up, down };
      },
      ad() { let s = 0; return map(i => { const r = H[i] - L[i]; if (r) s += ((C[i] - L[i]) - (H[i] - C[i])) / r * V[i]; return s; }); },
      cmf(n) { const mf = map(i => { const r = H[i] - L[i]; return r ? ((C[i] - L[i]) - (H[i] - C[i])) / r * V[i] : 0; }), a = ta.sum(mf, n), b = ta.sum(V, n); return a.map((x, i) => b[i] ? x / b[i] : 0); },
      // Pivot found at bar i-r, reported on bar i once r bars to its right have closed (no look-ahead).
      pivothigh(s, l, r) { const o = nan(s.length); for (let i = l + r; i < s.length; i++) { const c = i - r; let ok = true; for (let k = c - l; k <= c + r && ok; k++) if (k !== c && s[k] >= s[c] && (k > c || s[k] > s[c])) ok = false; if (ok) o[i] = s[c]; } return o; },
      pivotlow(s, l, r) { const o = nan(s.length); for (let i = l + r; i < s.length; i++) { const c = i - r; let ok = true; for (let k = c - l; k <= c + r && ok; k++) if (k !== c && s[k] <= s[c] && (k > c || s[k] < s[c])) ok = false; if (ok) o[i] = s[c]; } return o; },
      tsi(s, l, sh) { const m = ta.change(s), a = ta.ema(ta.ema(m, l), sh), b = ta.ema(ta.ema(m.map(Math.abs), l), sh); return a.map((x, i) => b[i] ? 100 * x / b[i] : NaN); },
      vortex(n) { const p = map(i => i ? Math.abs(H[i] - L[i - 1]) : NaN), m = map(i => i ? Math.abs(L[i] - H[i - 1]) : NaN), t = ta.sum(ta.tr().map((x, i) => i ? x : NaN), n), a = ta.sum(p, n), b = ta.sum(m, n); return { plus: a.map((x, i) => x / t[i]), minus: b.map((x, i) => x / t[i]) }; },
      correlation(a, b, n) { return win(a, n, (p, q) => { let ma = 0, mb = 0; for (let i = p; i <= q; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let c = 0, va = 0, vb = 0; for (let i = p; i <= q; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return va && vb ? c / Math.sqrt(va * vb) : NaN; }); },
      crossover: (a, b) => { const g = typeof b === 'number' ? () => b : i => b[i]; return map(i => i && a[i] > g(i) && a[i - 1] <= g(i - 1) ? 1 : 0); },
      crossunder: (a, b) => { const g = typeof b === 'number' ? () => b : i => b[i]; return map(i => i && a[i] < g(i) && a[i - 1] >= g(i - 1) ? 1 : 0); },
    };
    return ta;
  }

  const HEAD = "'use strict';{"; // the block lets scripts reuse names such as n or time
  const NAMES = ['open', 'high', 'low', 'close', 'volume', 'time', 'hl2', 'hlc3', 'ohlc4', 'ta', 'n', 'series', 'when', 'and', 'or', 'not', 'indicator', 'strategy', 'input', 'source', 'plot', 'fill', 'hline', 'mark', 'longWhen', 'shortWhen', 'exitLong', 'exitShort', 'risk', 'log', 'security', 'line', 'label'];
  const compiled = new Map();
  function compile(src) {
    let f = compiled.get(src);
    if (!f) { f = new Function(...NAMES, HEAD + src + "\n}"); if (compiled.size > 100) compiled.clear(); compiled.set(src, f); }
    return f;
  }

  function evaluate(src, params, B) {
    const N = B.close.length, ta = makeTA(B), out = { title: 'Script', kind: 'indicator', overlay: true, inputs: [], plots: [], fills: [], hlines: [], marks: [], logs: [], lines: [], labels: [], need: [] };
    const sec = {}, sig = { long: null, short: null, exitLong: null, exitShort: null }, rk = { sl: 0, tp: 0, trail: 0 };
    const mk = f => { const r = nan(N); for (let i = 0; i < N; i++) r[i] = f(i); return r; };
    const toBool = c => { const r = new Uint8Array(N); for (let i = 0; i < N; i++) { const x = typeof c === 'function' ? c(i) : c[i]; r[i] = x && x === x ? 1 : 0; } return r; };
    const toNum = s => { if (typeof s === 'number') return new Float64Array(N).fill(s); if (typeof s === 'function') return mk(s); if (s && s.length === N) return Float64Array.from(s, x => x == null ? NaN : x); throw new Error('plot() needs a series with one value per bar'); };
    const toCol = c => typeof c === 'function' ? Array.from({ length: N }, (_, i) => String(c(i))) : Array.isArray(c) ? c.map(String) : String(c || '#338ced');
    const add = k => c => { const b = toBool(c); if (sig[k]) for (let i = 0; i < N; i++) b[i] |= sig[k][i]; sig[k] = b; };
    const input = (name, def, o = {}) => {
      name = String(name);
      let v = params && name in params ? params[name] : def;
      if (typeof def === 'number') { v = Number(v); if (!Number.isFinite(v)) v = def; if (o.min != null) v = Math.max(o.min, v); if (o.max != null) v = Math.min(o.max, v); }
      else if (typeof def === 'boolean') v = !!v;
      else if (o.options && !o.options.includes(v)) v = def;
      out.inputs.push({ name, def, value: v, min: o.min, max: o.max, step: o.step, options: o.options ? o.options.map(String) : undefined });
      return v;
    };
    const src_ = { open: B.open, high: B.high, low: B.low, close: B.close, hl2: mk(i => (B.high[i] + B.low[i]) / 2), hlc3: mk(i => (B.high[i] + B.low[i] + B.close[i]) / 3), ohlc4: mk(i => (B.open[i] + B.high[i] + B.low[i] + B.close[i]) / 4) };
    const api = {
      open: B.open, high: B.high, low: B.low, close: B.close, volume: B.volume, time: B.time, hl2: src_.hl2, hlc3: src_.hlc3, ohlc4: src_.ohlc4, ta, n: N,
      series: mk, when: toBool,
      and: (...a) => { const b = a.map(toBool); return toBool(i => b.every(x => x[i])); },
      or: (...a) => { const b = a.map(toBool); return toBool(i => b.some(x => x[i])); },
      not: a => { const b = toBool(a); return toBool(i => !b[i]); },
      indicator: (t, o = {}) => { out.title = String(t); out.overlay = o.overlay !== false; },
      strategy: (t, o = {}) => { out.title = String(t); out.kind = 'strategy'; out.overlay = o.overlay !== false; },
      input,
      source: (name = 'Source', def = 'close') => src_[input(name, def, { options: Object.keys(src_) })],
      plot: (s, o = {}) => { const data = toNum(s); out.plots.push({ title: String(o.title || ''), data, color: toCol(o.color), width: +o.width || 1.5, style: o.style || 'line', offset: o.offset | 0 }); return data; },
      fill: (a, b, o = {}) => { out.fills.push({ a: toNum(a), b: toNum(b), color: String(o.color || '#338ced'), color2: String(o.color2 || o.color || '#338ced'), offset: o.offset | 0 }); },
      hline: (p, o = {}) => { out.hlines.push({ price: +p, color: String(o.color || '#898781') }); },
      mark: (c, o = {}) => { const b = toBool(c), at = []; for (let i = 0; i < N; i++) if (b[i]) at.push(i); out.marks.push({ at, text: String(o.text || ''), color: String(o.color || '#338ced'), pos: o.pos === 'above' ? 'above' : 'below' }); },
      longWhen: add('long'), shortWhen: add('short'), exitLong: add('exitLong'), exitShort: add('exitShort'),
      risk: (o = {}) => { rk.sl = input('Stop loss %', o.sl || 0, { min: 0, max: 100, step: 0.1 }); rk.tp = input('Take profit %', o.tp || 0, { min: 0, step: 0.1 }); rk.trail = input('Trailing stop %', o.trail || 0, { min: 0, max: 100, step: 0.1 }); },
      log: (...a) => { if (out.logs.length < 50) out.logs.push(a.map(String).join(' ')); },
      // Higher-timeframe bars. Each chart bar sees only the last higher-timeframe bar that had closed by then.
      security: tf => {
        tf = String(tf); if (sec[tf]) return sec[tf];
        const h = B.htf && B.htf[tf], r = { open: nan(N), high: nan(N), low: nan(N), close: nan(N), volume: nan(N), time: nan(N) }, idx = new Int32Array(N).fill(-1);
        // r.align(x) maps a series computed on the higher-timeframe bars (r.raw, with r.ta) onto chart bars
        r.align = s => { const o = nan(N); for (let i = 0; i < N; i++) if (idx[i] >= 0) o[i] = s[idx[i]]; return o; };
        if (!h) { if (!out.need.includes(tf)) out.need.push(tf); r.raw = { open: nan(0), high: nan(0), low: nan(0), close: nan(0), volume: nan(0), time: nan(0) }; r.ta = makeTA(r.raw); return sec[tf] = r; }
        let k = -1; const M = h.time.length;
        for (let i = 0; i < N; i++) {
          const end = B.time[i] + B.ms;
          while (k + 1 < M && (k + 2 < M ? h.time[k + 2] : h.time[k + 1] + h.ms) <= end) k++;
          idx[i] = k;
        }
        for (const f of ['open', 'high', 'low', 'close', 'volume', 'time']) r[f] = r.align(h[f]);
        r.raw = h; r.ta = makeTA(h);
        return sec[tf] = r;
      },
      line: (i1, p1, i2, p2, o = {}) => { if (out.lines.length < 500) out.lines.push({ i1: +i1, p1: +p1, i2: +i2, p2: +p2, color: String(o.color || '#338ced'), width: +o.width || 1.5, dash: !!o.dash, extend: !!o.extend }); },
      label: (i, p, text, o = {}) => { if (out.labels.length < 500) out.labels.push({ i: +i, p: +p, text: String(text), color: String(o.color || '#338ced'), pos: o.pos === 'below' ? 'below' : 'above' }); },
    };
    compile(src)(...NAMES.map(k => api[k]));
    return { out, sig, rk };
  }

  /* Backtest. A signal on the close of bar i-1 is filled at the open of bar i, so there is no look-ahead.
     Stops are checked inside each bar; if a bar touches stop and target, the stop is assumed to come first. */
  function simulate(B, sig, rk, cfg, from, to) {
    const { open: O, high: H, low: L, close: C, time: T } = B, fee = cfg.fee / 100, slip = cfg.slip / 100;
    const at = (k, i) => sig[k] ? sig[k][i] : 0, allowL = cfg.side !== 'short', allowS = cfg.side !== 'long';
    let eq = cfg.capital, pos = null, inBars = 0;
    const trades = [], equity = new Float64Array(Math.max(0, to - from));
    const enter = (dir, i) => { const p = O[i] * (1 + dir * slip), notional = eq * cfg.size / 100, f = notional * fee; pos = { dir, i, price: p, qty: notional / p, fee: f, peak: p }; eq -= f; };
    const leave = (i, px, why) => {
      const p = px * (1 - pos.dir * slip), f = p * pos.qty * fee, gross = (p - pos.price) * pos.dir * pos.qty; eq += gross - f;
      const pnl = gross - f - pos.fee;
      trades.push({ dir: pos.dir, i1: pos.i, i2: i, t1: T[pos.i], t2: T[i], p1: pos.price, p2: p, pnl, pct: pnl / (pos.price * pos.qty) * 100, why }); pos = null;
    };
    for (let i = from; i < to; i++) {
      if (i > from && eq > 0) {
        const j = i - 1, l = at('long', j) && !at('exitLong', j), s = at('short', j) && !at('exitShort', j);
        if (pos && pos.dir > 0 && (at('exitLong', j) || (s && !l))) leave(i, O[i], 'signal');
        else if (pos && pos.dir < 0 && (at('exitShort', j) || (l && !s))) leave(i, O[i], 'signal');
        if (!pos && eq > 0) { if (l && !s && allowL) enter(1, i); else if (s && !l && allowS) enter(-1, i); }
      }
      if (pos) {
        inBars++;
        const d = pos.dir, adverse = d > 0 ? L[i] : H[i], best = d > 0 ? H[i] : L[i];
        let stop = rk.sl ? pos.price * (1 - d * rk.sl / 100) : null, why = 'stop';
        if (rk.trail) { const t = pos.peak * (1 - d * rk.trail / 100); if (stop == null || (t - stop) * d > 0) { stop = t; why = 'trail'; } }
        const tp = rk.tp ? pos.price * (1 + d * rk.tp / 100) : null;
        if (stop != null && (adverse - stop) * d <= 0) leave(i, (O[i] - stop) * d < 0 ? O[i] : stop, why);
        else if (tp != null && (best - tp) * d >= 0) leave(i, (O[i] - tp) * d > 0 ? O[i] : tp, 'target');
        else pos.peak = d > 0 ? Math.max(pos.peak, H[i]) : Math.min(pos.peak, L[i]);
      }
      let e = eq + (pos ? (C[i] - pos.price) * pos.dir * pos.qty : 0);
      if (e <= 0) { if (pos) { leave(i, C[i], 'liquidated'); } eq = 0; e = 0; }
      equity[i - from] = e;
    }
    const last = equity.length ? equity[equity.length - 1] : cfg.capital;
    let peak = cfg.capital, dd = 0, sum = 0, sq = 0, k = 0, prev = cfg.capital, win = 0, loss = 0, wins = 0;
    for (const e of equity) { if (e > peak) peak = e; dd = Math.max(dd, (peak - e) / peak); if (prev > 0) { const r = e / prev - 1; sum += r; sq += r * r; k++; } prev = e; }
    for (const t of trades) { if (t.pnl > 0) { win += t.pnl; wins++; } else loss -= t.pnl; }
    const mean = sum / k, sd = Math.sqrt(Math.max(0, sq / k - mean * mean)), perYear = to - from > 1 ? 365 * 864e5 / ((T[to - 1] - T[from]) / (to - 1 - from)) : 0;
    const stats = {
      net: last - cfg.capital, netPct: (last / cfg.capital - 1) * 100, bhPct: to > from ? (C[to - 1] / C[from] - 1) * 100 : 0,
      trades: trades.length, winRate: trades.length ? wins / trades.length * 100 : NaN, pf: loss ? win / loss : win ? Infinity : NaN,
      maxDD: dd * 100, sharpe: sd > 0 ? mean / sd * Math.sqrt(perYear) : NaN,
      avgPct: trades.length ? trades.reduce((a, t) => a + t.pct, 0) / trades.length : NaN, exposure: to > from ? inBars / (to - from) * 100 : 0,
      from: T[from], to: T[to - 1],
    };
    return { stats, trades, equity, open: pos && { dir: pos.dir, i1: pos.i, t1: T[pos.i], p1: pos.price, pnl: (C[to - 1] - pos.price) * pos.dir * pos.qty - pos.fee } };
  }

  function describe(e) {
    let line = null; const m = /<anonymous>:(\d+):\d+/.exec(e && e.stack || '');
    if (m && !(e instanceof SyntaxError)) line = Math.max(1, +m[1] - 2);
    return { message: String(e && e.message || e), line };
  }

  let bars = null;
  self.onmessage = ev => {
    const m = ev.data;
    try {
      if (m.bars) bars = m.bars;
      if (m.type === 'run') {
        const { out, sig, rk } = evaluate(m.src, m.params, bars);
        if (out.need.length) { send({ id: m.id, ok: { need: out.need } }); return; }
        if (out.kind === 'strategy') {
          out.test = simulate(bars, sig, rk, m.cfg, 0, bars.close.length);
          const j = bars.close.length - 2; // last closed bar
          out.signal = j < 0 ? null : { t: bars.time[j], long: !!(sig.long && sig.long[j]), short: !!(sig.short && sig.short[j]), exit: !!((sig.exitLong && sig.exitLong[j]) || (sig.exitShort && sig.exitShort[j])) };
        }
        send({ id: m.id, ok: out });
      } else if (m.type === 'last') { // screener: newest value of every plot
        const { out } = evaluate(m.src, m.params, bars), k = bars.close.length - 1;
        send({ id: m.id, ok: { title: out.title, need: out.need, cols: out.plots.map(q => ({ title: q.title, v: q.data[k - q.offset] })) } });
      } else if (m.type === 'optimize') {
        const N = bars.close.length, split = Math.floor(N * 0.7), rows = [];
        m.sets.forEach((p, q) => {
          const { sig, rk } = evaluate(m.src, { ...m.params, ...p }, bars);
          rows.push({ p, a: simulate(bars, sig, rk, m.cfg, 0, split).stats, b: simulate(bars, sig, rk, m.cfg, split, N).stats });
          if (q % 10 === 9) send({ id: m.id, progress: (q + 1) / m.sets.length });
        });
        send({ id: m.id, ok: { rows, splitTime: bars.time[split] } });
      }
    } catch (e) { send({ id: m.id, error: describe(e) }); }
  };
}

/* Serial job queue with a time limit. A newer job with the same key replaces a waiting one. */
class Engine {
  constructor() { this.queue = []; this.cur = null; this.id = 0; this.url = URL.createObjectURL(new Blob(['(' + workerMain + ')()'], { type: 'text/javascript' })); this.spawn(); }
  spawn() {
    this.w = new Worker(this.url);
    this.w.onmessage = e => {
      const c = this.cur, m = e.data; if (!c || m.id !== c.id) return;
      if (m.progress != null) { this.arm(c); c.onProgress && c.onProgress(m.progress); return; }
      this.finish(m.error ? { error: m.error } : m.ok);
    };
    this.w.onerror = e => { e.preventDefault(); this.kill('Script crashed: ' + e.message); };
  }
  arm(c) { clearTimeout(c.timer); c.timer = setTimeout(() => this.kill('Script took too long and was stopped (is there an endless loop?)'), c.timeout); }
  kill(message) { this.w.terminate(); this.spawn(); this.finish({ error: { message, line: null } }); }
  finish(r) { const c = this.cur; if (!c) return; clearTimeout(c.timer); this.cur = null; c.resolve(r); this.next(); }
  cancel() { this.queue.forEach(q => q.resolve(null)); this.queue = []; if (this.cur) { this.w.terminate(); this.spawn(); this.finish(null); } }
  run(key, msg, opt = {}) {
    return new Promise(resolve => {
      this.queue = this.queue.filter(q => { if (q.key === key) { q.resolve(null); return false; } return true; });
      this.queue.push({ id: ++this.id, key, msg, resolve, timeout: opt.timeout || 6000, onProgress: opt.onProgress });
      this.next();
    });
  }
  next() {
    if (this.cur || !this.queue.length) return;
    const c = this.cur = this.queue.shift(); this.arm(c);
    this.w.postMessage({ ...c.msg, id: c.id });
  }
}
