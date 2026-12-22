/* Built-in library. Every entry uses the same script language that users write in the editor. */
'use strict';
const BUILTINS = [
  // ---------- trend ----------
  ['ma', 'Trend', `indicator('Moving Average');
const type = input('Type', 'EMA', {options: ['SMA','EMA','WMA','HMA','RMA','VWMA']});
const len  = input('Length', 20, {min: 1});
const src  = source();
plot(ta.ma(src, len, type), {title: 'MA', color: input('Color', '#d28e05'), width: 2});`],
  ['ribbon', 'Trend', `indicator('EMA Ribbon');
const a = plot(ta.ema(close, input('Fast', 20, {min: 1})), {title: 'Fast', color: '#338ced'});
const b = plot(ta.ema(close, input('Middle', 50, {min: 1})), {title: 'Middle', color: '#d28e05'});
const c = plot(ta.ema(close, input('Slow', 200, {min: 1})), {title: 'Slow', color: '#e24d8b', width: 2});`],
  ['bb', 'Volatility', `indicator('Bollinger Bands');
const b = ta.bb(source(), input('Length', 20, {min: 2}), input('Deviation', 2, {min: 0.1, step: 0.1}));
const col = input('Color', '#338ced');
fill(b.upper, b.lower, {color: col});
plot(b.upper, {title: 'Upper', color: col});
plot(b.mid,   {title: 'Middle', color: '#d28e05'});
plot(b.lower, {title: 'Lower', color: col});`],
  ['supertrend', 'Trend', `indicator('Supertrend');
const s = ta.supertrend(input('ATR length', 10, {min: 1}), input('Multiplier', 3, {min: 0.1, step: 0.1}));
plot(s.line, {title: 'Supertrend', color: i => s.dir[i] > 0 ? '#0aa88a' : '#eb6263', width: 2, style: 'step'});`],
  ['ichimoku', 'Trend', `indicator('Ichimoku Cloud');
const mid = len => { const h = ta.highest(high, len), l = ta.lowest(low, len); return series(i => (h[i] + l[i]) / 2); };
const conv = mid(input('Conversion', 9, {min: 1}));
const base = mid(input('Base', 26, {min: 1}));
const spanB = mid(input('Span B', 52, {min: 1}));
const move = input('Displacement', 26, {min: 0});
const spanA = series(i => (conv[i] + base[i]) / 2);
fill(spanA, spanB, {color: '#0aa88a', color2: '#eb6263', offset: move});
plot(conv, {title: 'Conversion', color: '#338ced'});
plot(base, {title: 'Base', color: '#e76624'});
plot(spanA, {title: 'Span A', color: '#0aa88a', width: 1, offset: move});
plot(spanB, {title: 'Span B', color: '#eb6263', width: 1, offset: move});`],
  ['psar', 'Trend', `indicator('Parabolic SAR');
plot(ta.psar(input('Step', 0.02, {min: 0.001, step: 0.01}), input('Max', 0.2, {min: 0.01, step: 0.05})), {title: 'SAR', color: input('Color', '#9887ef'), style: 'dots', width: 3});`],
  ['donchian', 'Volatility', `indicator('Donchian Channel');
const len = input('Length', 20, {min: 1});
const h = ta.highest(high, len), l = ta.lowest(low, len), col = input('Color', '#338ced');
fill(h, l, {color: col});
plot(h, {title: 'Upper', color: col});
plot(l, {title: 'Lower', color: col});
plot(i => (h[i] + l[i]) / 2, {title: 'Middle', color: '#d28e05'});`],
  ['keltner', 'Volatility', `indicator('Keltner Channel');
const m = ta.ema(close, input('Length', 20, {min: 1})), a = ta.atr(input('ATR length', 10, {min: 1}));
const k = input('Multiplier', 2, {min: 0.1, step: 0.1}), col = input('Color', '#0aa88a');
const u = plot(i => m[i] + k * a[i], {title: 'Upper', color: col});
const l = plot(i => m[i] - k * a[i], {title: 'Lower', color: col});
plot(m, {title: 'Middle', color: '#d28e05'});
fill(u, l, {color: col});`],
  ['vwap', 'Volume', `indicator('VWAP');
plot(ta.vwap(input('Reset every', 'Day', {options: ['Day','Week','Month']})), {title: 'VWAP', color: input('Color', '#e24d8b'), width: 2});`],
  // ---------- oscillators ----------
  ['rsi', 'Momentum', `indicator('RSI', {overlay: false});
const r = ta.rsi(source(), input('Length', 14, {min: 1}));
hline(input('Overbought', 70)); hline(50); hline(input('Oversold', 30));
plot(r, {title: 'RSI', color: input('Color', '#9887ef'), width: 2});`],
  ['macd', 'Momentum', `indicator('MACD', {overlay: false});
const m = ta.macd(source(), input('Fast', 12, {min: 1}), input('Slow', 26, {min: 1}), input('Signal', 9, {min: 1}));
plot(m.hist, {title: 'Histogram', style: 'histogram', color: i => m.hist[i] >= 0 ? '#0aa88a' : '#eb6263'});
plot(m.macd, {title: 'MACD', color: '#338ced'});
plot(m.signal, {title: 'Signal', color: '#d28e05'});
hline(0);`],
  ['stoch', 'Momentum', `indicator('Stochastic', {overlay: false});
const k = ta.sma(ta.stoch(close, high, low, input('Length', 14, {min: 1})), input('Smooth K', 3, {min: 1}));
hline(80); hline(20);
plot(k, {title: 'K', color: '#338ced'});
plot(ta.sma(k, input('Smooth D', 3, {min: 1})), {title: 'D', color: '#d28e05'});`],
  ['stochrsi', 'Momentum', `indicator('Stochastic RSI', {overlay: false});
const r = ta.rsi(close, input('RSI length', 14, {min: 1}));
const k = ta.sma(ta.stoch(r, r, r, input('Stoch length', 14, {min: 1})), input('Smooth K', 3, {min: 1}));
hline(80); hline(20);
plot(k, {title: 'K', color: '#338ced'});
plot(ta.sma(k, input('Smooth D', 3, {min: 1})), {title: 'D', color: '#d28e05'});`],
  ['adx', 'Trend', `indicator('ADX / DMI', {overlay: false});
const d = ta.adx(input('Length', 14, {min: 1}));
hline(25);
plot(d.adx, {title: 'ADX', color: '#d28e05', width: 2});
plot(d.plus, {title: '+DI', color: '#0aa88a'});
plot(d.minus, {title: '-DI', color: '#eb6263'});`],
  ['cci', 'Momentum', `indicator('CCI', {overlay: false});
hline(100); hline(0); hline(-100);
plot(ta.cci(input('Length', 20, {min: 1})), {title: 'CCI', color: input('Color', '#338ced')});`],
  ['willr', 'Momentum', `indicator('Williams %R', {overlay: false});
const s = ta.stoch(close, high, low, input('Length', 14, {min: 1}));
hline(-20); hline(-80);
plot(i => s[i] - 100, {title: '%R', color: input('Color', '#9887ef')});`],
  ['mfi', 'Volume', `indicator('Money Flow Index', {overlay: false});
hline(80); hline(20);
plot(ta.mfi(input('Length', 14, {min: 1})), {title: 'MFI', color: input('Color', '#e24d8b')});`],
  ['obv', 'Volume', `indicator('On Balance Volume', {overlay: false});
const o = ta.obv();
plot(o, {title: 'OBV', color: '#338ced'});
plot(ta.ema(o, input('Signal', 21, {min: 1})), {title: 'Signal', color: '#d28e05'});`],
  ['atr', 'Volatility', `indicator('ATR', {overlay: false});
plot(ta.atr(input('Length', 14, {min: 1})), {title: 'ATR', color: input('Color', '#e76624')});`],
  ['patterns', 'Patterns', `indicator('Candle Patterns');
const body = series(i => Math.abs(close[i] - open[i])), avg = ta.sma(body, 14);
const up = i => close[i] > open[i], dn = i => close[i] < open[i];
mark(i => i && up(i) && dn(i-1) && close[i] >= open[i-1] && open[i] <= close[i-1] && body[i] > avg[i], {text: 'Engulf', color: '#0aa88a', pos: 'below'});
mark(i => i && dn(i) && up(i-1) && open[i] >= close[i-1] && close[i] <= open[i-1] && body[i] > avg[i], {text: 'Engulf', color: '#eb6263', pos: 'above'});
mark(i => { const lo = Math.min(open[i], close[i]) - low[i], hi = high[i] - Math.max(open[i], close[i]); return lo > 2 * body[i] && hi < body[i] && body[i] > 0.2 * avg[i]; }, {text: 'Hammer', color: '#338ced', pos: 'below'});`],
  // ---------- strategies ----------
  ['s_ema', 'Strategy', `strategy('EMA Cross');
const fast = ta.ema(close, input('Fast', 20, {min: 1}));
const slow = ta.ema(close, input('Slow', 50, {min: 2}));
plot(fast, {title: 'Fast', color: '#338ced'});
plot(slow, {title: 'Slow', color: '#d28e05'});
longWhen(ta.crossover(fast, slow));
shortWhen(ta.crossunder(fast, slow));
risk();`],
  ['s_rsi', 'Strategy', `strategy('RSI Reversal', {overlay: false});
const r = ta.rsi(close, input('Length', 14, {min: 1}));
const lo = input('Oversold', 30), hi = input('Overbought', 70);
plot(r, {title: 'RSI', color: '#9887ef'});
hline(lo); hline(hi);
longWhen(ta.crossover(r, lo));
shortWhen(ta.crossunder(r, hi));
risk({sl: 5});`],
  ['s_macd', 'Strategy', `strategy('MACD + Trend Filter');
const m = ta.macd(close, input('Fast', 12, {min: 1}), input('Slow', 26, {min: 1}), input('Signal', 9, {min: 1}));
const trend = plot(ta.ema(close, input('Trend EMA', 200, {min: 1})), {title: 'Trend', color: '#d28e05', width: 2});
longWhen(and(ta.crossover(m.macd, m.signal), i => close[i] > trend[i]));
shortWhen(and(ta.crossunder(m.macd, m.signal), i => close[i] < trend[i]));
exitLong(ta.crossunder(m.macd, m.signal));
exitShort(ta.crossover(m.macd, m.signal));
risk();`],
  ['s_super', 'Strategy', `strategy('Supertrend Follow');
const s = ta.supertrend(input('ATR length', 10, {min: 1}), input('Multiplier', 3, {min: 0.1, step: 0.1}));
plot(s.line, {title: 'Supertrend', color: i => s.dir[i] > 0 ? '#0aa88a' : '#eb6263', width: 2, style: 'step'});
longWhen(ta.crossover(s.dir, 0));
shortWhen(ta.crossunder(s.dir, 0));
risk();`],
  ['s_bb', 'Strategy', `strategy('Bollinger Mean Reversion');
const b = ta.bb(close, input('Length', 20, {min: 2}), input('Deviation', 2, {min: 0.1, step: 0.1}));
plot(b.upper, {title: 'Upper', color: '#338ced'});
plot(b.mid,   {title: 'Middle', color: '#d28e05'});
plot(b.lower, {title: 'Lower', color: '#338ced'});
longWhen(ta.crossover(close, b.lower));
shortWhen(ta.crossunder(close, b.upper));
exitLong(ta.crossover(close, b.mid));
exitShort(ta.crossunder(close, b.mid));
risk({sl: 4});`],
  ['s_donchian', 'Strategy', `strategy('Donchian Breakout');
const h = ta.shift(ta.highest(high, input('Entry length', 20, {min: 1})), 1);
const l = ta.shift(ta.lowest(low, input('Entry length (short)', 20, {min: 1})), 1);
const x = input('Exit length', 10, {min: 1});
const xh = ta.shift(ta.highest(high, x), 1), xl = ta.shift(ta.lowest(low, x), 1);
plot(h, {title: 'Upper', color: '#0aa88a'});
plot(l, {title: 'Lower', color: '#eb6263'});
longWhen(i => close[i] > h[i]);
shortWhen(i => close[i] < l[i]);
exitLong(i => close[i] < xl[i]);
exitShort(i => close[i] > xh[i]);
risk();`],
].map(([id, cat, src]) => ({ id, cat, src }));

BUILTINS.push(...[
  // ---------- more moving averages and overlays ----------
  ['dema', 'Trend', `indicator('DEMA');
plot(ta.dema(source(), input('Length', 20, {min: 1})), {title: 'DEMA', color: input('Color', '#338ced'), width: 2});`],
  ['tema', 'Trend', `indicator('TEMA');
plot(ta.tema(source(), input('Length', 20, {min: 1})), {title: 'TEMA', color: input('Color', '#e24d8b'), width: 2});`],
  ['alma', 'Trend', `indicator('ALMA');
plot(ta.alma(source(), input('Length', 21, {min: 2}), input('Offset', 0.85, {min: 0, max: 1, step: 0.05}), input('Sigma', 6, {min: 1})), {title: 'ALMA', color: input('Color', '#0aa88a'), width: 2});`],
  ['kama', 'Trend', `indicator('Kaufman Adaptive MA');
plot(ta.kama(close, input('Length', 10, {min: 2}), input('Fast', 2, {min: 1}), input('Slow', 30, {min: 2})), {title: 'KAMA', color: input('Color', '#9887ef'), width: 2});`],
  ['lsma', 'Trend', `indicator('Least Squares MA');
plot(ta.linreg(source(), input('Length', 25, {min: 2})), {title: 'LSMA', color: input('Color', '#e76624'), width: 2});`],
  ['envelope', 'Volatility', `indicator('Envelope');
const m = ta.ma(source(), input('Length', 20, {min: 1}), input('Type', 'SMA', {options: ['SMA','EMA','WMA']})), k = input('Percent', 2.5, {min: 0.1, step: 0.1}) / 100;
const u = plot(i => m[i] * (1 + k), {title: 'Upper', color: '#338ced'});
plot(m, {title: 'Basis', color: '#d28e05'});
const l = plot(i => m[i] * (1 - k), {title: 'Lower', color: '#338ced'});
fill(u, l, {color: '#338ced'});`],
  ['alligator', 'Trend', `indicator('Williams Alligator');
plot(ta.rma(hl2, input('Jaw', 13, {min: 1})), {title: 'Jaw', color: '#338ced', offset: input('Jaw offset', 8)});
plot(ta.rma(hl2, input('Teeth', 8, {min: 1})), {title: 'Teeth', color: '#eb6263', offset: input('Teeth offset', 5)});
plot(ta.rma(hl2, input('Lips', 5, {min: 1})), {title: 'Lips', color: '#0aa88a', offset: input('Lips offset', 3)});`],
  ['lrc', 'Trend', `indicator('Linear Regression Channel');
const len = input('Length', 100, {min: 10}), dev = input('Deviation', 2, {min: 0.1, step: 0.1}), k = n - 1;
if (k >= len) {
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let j = 0; j < len; j++) { const y = close[k - len + 1 + j]; sx += j; sy += y; sxy += j * y; sxx += j * j; }
  const b = (len * sxy - sx * sy) / (len * sxx - sx * sx), a = (sy - b * sx) / len;
  let e = 0; for (let j = 0; j < len; j++) e += (close[k - len + 1 + j] - (a + b * j)) ** 2;
  const sd = Math.sqrt(e / len), y0 = a, y1 = a + b * (len - 1), i0 = k - len + 1;
  line(i0, y0, k, y1, {color: '#338ced', width: 2});
  line(i0, y0 + dev * sd, k, y1 + dev * sd, {color: '#eb6263'});
  line(i0, y0 - dev * sd, k, y1 - dev * sd, {color: '#0aa88a'});
}`],
  ['pivots', 'Levels', `indicator('Pivot Points');
const d = security(input('Period', '1d', {options: ['1d','1w','1M']}));
const type = input('Type', 'Classic', {options: ['Classic','Fibonacci','Camarilla']});
const H = d.high, L = d.low, C = d.close, P = series(i => (H[i] + L[i] + C[i]) / 3), R = series(i => H[i] - L[i]);
const lv = type === 'Fibonacci' ? [['R3', i => P[i] + R[i]], ['R2', i => P[i] + .618 * R[i]], ['R1', i => P[i] + .382 * R[i]], ['S1', i => P[i] - .382 * R[i]], ['S2', i => P[i] - .618 * R[i]], ['S3', i => P[i] - R[i]]]
  : type === 'Camarilla' ? [['R3', i => C[i] + R[i] * 1.1 / 4], ['R2', i => C[i] + R[i] * 1.1 / 6], ['R1', i => C[i] + R[i] * 1.1 / 12], ['S1', i => C[i] - R[i] * 1.1 / 12], ['S2', i => C[i] - R[i] * 1.1 / 6], ['S3', i => C[i] - R[i] * 1.1 / 4]]
  : [['R3', i => H[i] + 2 * (P[i] - L[i])], ['R2', i => P[i] + R[i]], ['R1', i => 2 * P[i] - L[i]], ['S1', i => 2 * P[i] - H[i]], ['S2', i => P[i] - R[i]], ['S3', i => L[i] - 2 * (H[i] - P[i])]];
plot(P, {title: 'P', color: '#d28e05', style: 'step'});
for (const [t, f] of lv) plot(f, {title: t, color: t[0] === 'R' ? '#eb6263' : '#0aa88a', width: 1, style: 'step'});`],
  ['zigzag', 'Levels', `indicator('ZigZag');
const depth = input('Depth', 10, {min: 2}), col = input('Color', '#d28e05');
const ph = ta.pivothigh(high, depth, depth), pl = ta.pivotlow(low, depth, depth), pts = [];
for (let i = 0; i < n; i++) {
  for (const [v, hi] of [[ph[i], true], [pl[i], false]]) {
    if (v !== v) continue;
    const last = pts[pts.length - 1], p = {i: i - depth, v, hi};
    if (last && last.hi === hi) { if (hi ? v > last.v : v < last.v) pts[pts.length - 1] = p; } else pts.push(p);
  }
}
for (let k = 1; k < pts.length; k++) line(pts[k-1].i, pts[k-1].v, pts[k].i, pts[k].v, {color: col, width: 2});
for (const p of pts.slice(-12)) label(p.i, p.v, p.hi ? 'H' : 'L', {color: col, pos: p.hi ? 'above' : 'below'});`],
  ['autosr', 'Levels', `indicator('Support & Resistance');
const len = input('Pivot length', 15, {min: 2}), keep = input('Levels', 4, {min: 1, max: 20});
const ph = ta.pivothigh(high, len, len), pl = ta.pivotlow(low, len, len), hs = [], ls = [];
for (let i = 0; i < n; i++) { if (ph[i] === ph[i]) hs.push([i - len, ph[i]]); if (pl[i] === pl[i]) ls.push([i - len, pl[i]]); }
for (const [i, v] of hs.slice(-keep)) line(i, v, i + 1, v, {color: '#eb6263', extend: true});
for (const [i, v] of ls.slice(-keep)) line(i, v, i + 1, v, {color: '#0aa88a', extend: true});`],
  ['fractals', 'Patterns', `indicator('Williams Fractals');
const k = input('Periods', 2, {min: 1});
const ph = ta.pivothigh(high, k, k), pl = ta.pivotlow(low, k, k);
for (let i = 0; i < n; i++) { if (ph[i] === ph[i]) label(i - k, ph[i], '▼', {color: '#eb6263'}); if (pl[i] === pl[i]) label(i - k, pl[i], '▲', {color: '#0aa88a', pos: 'below'}); }`],
  ['chandelier', 'Volatility', `indicator('Chandelier Exit');
const len = input('ATR length', 22, {min: 1}), m = input('Multiplier', 3, {min: 0.1, step: 0.1}), a = ta.atr(len);
const hh = ta.highest(close, len), ll = ta.lowest(close, len);
plot(i => hh[i] - m * a[i], {title: 'Long stop', color: '#0aa88a', style: 'step'});
plot(i => ll[i] + m * a[i], {title: 'Short stop', color: '#eb6263', style: 'step'});`],
  // ---------- more oscillators ----------
  ['ao', 'Momentum', `indicator('Awesome Oscillator', {overlay: false});
const a = series(i => 0), f = ta.sma(hl2, 5), s = ta.sma(hl2, 34), ao = series(i => f[i] - s[i]);
plot(ao, {title: 'AO', style: 'histogram', color: i => ao[i] >= ao[i-1] ? '#0aa88a' : '#eb6263'});`],
  ['mom', 'Momentum', `indicator('Momentum', {overlay: false});
hline(0); plot(ta.mom(source(), input('Length', 10, {min: 1})), {title: 'MOM', color: input('Color', '#338ced')});`],
  ['roc', 'Momentum', `indicator('Rate of Change', {overlay: false});
hline(0); plot(ta.roc(source(), input('Length', 9, {min: 1})), {title: 'ROC', color: input('Color', '#338ced')});`],
  ['trix', 'Momentum', `indicator('TRIX', {overlay: false});
const len = input('Length', 18, {min: 1}), t = ta.ema(ta.ema(ta.ema(close, len), len), len);
hline(0); plot(i => 100 * (t[i] / t[i-1] - 1), {title: 'TRIX', color: '#e24d8b'});`],
  ['aroon', 'Trend', `indicator('Aroon', {overlay: false});
const a = ta.aroon(input('Length', 14, {min: 1}));
plot(a.up, {title: 'Up', color: '#0aa88a'}); plot(a.down, {title: 'Down', color: '#eb6263'});`],
  ['cmf', 'Volume', `indicator('Chaikin Money Flow', {overlay: false});
const c = ta.cmf(input('Length', 20, {min: 1}));
hline(0); plot(c, {title: 'CMF', style: 'histogram', color: i => c[i] >= 0 ? '#0aa88a' : '#eb6263'});`],
  ['chaikin', 'Volume', `indicator('Chaikin Oscillator', {overlay: false});
const ad = ta.ad(), f = ta.ema(ad, input('Fast', 3, {min: 1})), s = ta.ema(ad, input('Slow', 10, {min: 1}));
hline(0); plot(i => f[i] - s[i], {title: 'Chaikin', color: '#338ced'});`],
  ['adline', 'Volume', `indicator('Accumulation / Distribution', {overlay: false});
plot(ta.ad(), {title: 'A/D', color: '#338ced'});`],
  ['uo', 'Momentum', `indicator('Ultimate Oscillator', {overlay: false});
const bp = series(i => close[i] - Math.min(low[i], i ? close[i-1] : low[i])), tr = series(i => Math.max(high[i], i ? close[i-1] : high[i]) - Math.min(low[i], i ? close[i-1] : low[i]));
const avg = k => { const a = ta.sum(bp, k), b = ta.sum(tr, k); return series(i => b[i] ? a[i] / b[i] : NaN); };
const a = avg(input('Fast', 7, {min: 1})), b = avg(input('Middle', 14, {min: 1})), c = avg(input('Slow', 28, {min: 1}));
hline(70); hline(30); plot(i => 100 * (4 * a[i] + 2 * b[i] + c[i]) / 7, {title: 'UO', color: '#e76624'});`],
  ['vortex', 'Trend', `indicator('Vortex', {overlay: false});
const v = ta.vortex(input('Length', 14, {min: 2}));
plot(v.plus, {title: 'VI+', color: '#0aa88a'}); plot(v.minus, {title: 'VI-', color: '#eb6263'});`],
  ['cmo', 'Momentum', `indicator('Chande Momentum', {overlay: false});
hline(50); hline(0); hline(-50); plot(ta.cmo(source(), input('Length', 9, {min: 1})), {title: 'CMO', color: '#338ced'});`],
  ['tsi', 'Momentum', `indicator('True Strength Index', {overlay: false});
const t = ta.tsi(close, input('Long', 25, {min: 1}), input('Short', 13, {min: 1}));
hline(0); plot(t, {title: 'TSI', color: '#338ced'}); plot(ta.ema(t, input('Signal', 13, {min: 1})), {title: 'Signal', color: '#eb6263'});`],
  ['elder', 'Momentum', `indicator('Elder Ray', {overlay: false});
const e = ta.ema(close, input('Length', 13, {min: 1}));
hline(0);
plot(i => high[i] - e[i], {title: 'Bull power', style: 'histogram', color: '#0aa88a'});
plot(i => low[i] - e[i], {title: 'Bear power', style: 'histogram', color: '#eb6263'});`],
  ['fisher', 'Momentum', `indicator('Fisher Transform', {overlay: false});
const len = input('Length', 9, {min: 2}), h = ta.highest(hl2, len), l = ta.lowest(hl2, len), f = series(i => NaN);
let v = 0, p = 0;
for (let i = 0; i < n; i++) { if (h[i] !== h[i]) continue; v = 0.66 * ((hl2[i] - l[i]) / Math.max(h[i] - l[i], 1e-12) - 0.5) + 0.67 * v; v = Math.max(-0.999, Math.min(0.999, v)); p = 0.5 * Math.log((1 + v) / (1 - v)) + 0.5 * p; f[i] = p; }
hline(0); plot(f, {title: 'Fisher', color: '#338ced'}); plot(ta.shift(f, 1), {title: 'Trigger', color: '#d28e05'});`],
  ['hv', 'Volatility', `indicator('Historical Volatility', {overlay: false});
const r = series(i => i ? Math.log(close[i] / close[i-1]) : NaN), bar = n > 1 ? time[n-1] - time[n-2] : 864e5;
const k = Math.sqrt(365 * 864e5 / bar) * 100, s = ta.stdev(r, input('Length', 20, {min: 2}));
plot(i => s[i] * k, {title: 'HV %', color: '#e76624'});`],
  ['bbw', 'Volatility', `indicator('Bollinger Band Width', {overlay: false});
const b = ta.bb(close, input('Length', 20, {min: 2}), input('Deviation', 2, {min: 0.1, step: 0.1}));
plot(i => (b.upper[i] - b.lower[i]) / b.mid[i] * 100, {title: 'Width %', color: '#338ced'});`],
  ['bbp', 'Volatility', `indicator('Bollinger %B', {overlay: false});
const b = ta.bb(close, input('Length', 20, {min: 2}), input('Deviation', 2, {min: 0.1, step: 0.1}));
hline(1); hline(0.5); hline(0); plot(i => (close[i] - b.lower[i]) / (b.upper[i] - b.lower[i]), {title: '%B', color: '#338ced'});`],
  ['vol', 'Volume', `indicator('Volume', {overlay: false});
plot(volume, {title: 'Volume', style: 'histogram', color: i => close[i] >= open[i] ? '#0aa88a' : '#eb6263'});
plot(ta.sma(volume, input('MA length', 20, {min: 1})), {title: 'MA', color: '#d28e05'});`],
  ['squeeze', 'Volatility', `indicator('Squeeze Momentum', {overlay: false});
const len = input('Length', 20, {min: 2}), b = ta.bb(close, len, input('BB deviation', 2, {step: 0.1})), m = ta.sma(close, len), a = ta.atr(len), k = input('KC multiplier', 1.5, {step: 0.1});
const hh = ta.highest(high, len), ll = ta.lowest(low, len), x = series(i => close[i] - ((hh[i] + ll[i]) / 2 + m[i]) / 2), v = ta.linreg(x, len);
plot(v, {title: 'Momentum', style: 'histogram', color: i => v[i] >= 0 ? (v[i] > v[i-1] ? '#0aa88a' : '#00a888') : (v[i] < v[i-1] ? '#eb6263' : '#f18a59')});
plot(i => 0, {title: 'Squeeze', style: 'dots', width: 3, color: i => b.upper[i] < m[i] + k * a[i] && b.lower[i] > m[i] - k * a[i] ? '#eb6263' : '#898781'});`],
  ['coppock', 'Momentum', `indicator('Coppock Curve', {overlay: false});
const a = ta.roc(close, input('Long ROC', 14, {min: 1})), b = ta.roc(close, input('Short ROC', 11, {min: 1}));
hline(0); plot(ta.wma(series(i => a[i] + b[i]), input('WMA length', 10, {min: 1})), {title: 'Coppock', color: '#338ced'});`],
  ['mtfrsi', 'Momentum', `indicator('RSI (higher timeframe)', {overlay: false});
const d = security(input('Timeframe', '4h', {options: ['15m','1h','4h','1d','1w']}));
hline(70); hline(50); hline(30);
plot(d.align(d.ta.rsi(d.raw.close, input('Length', 14, {min: 1}))), {title: 'RSI', color: '#9887ef', width: 2, style: 'step'});`],
  ['mtfema', 'Trend', `indicator('EMA (higher timeframe)');
const d = security(input('Timeframe', '1d', {options: ['1h','4h','1d','1w']}));
plot(d.align(d.ta.ema(d.raw.close, input('Length', 50, {min: 1}))), {title: 'HTF EMA', color: input('Color', '#e24d8b'), width: 2, style: 'step'});`],
].map(([id, cat, src]) => ({ id, cat, src })));

const SCRIPT_TEMPLATE = `// price > EMA and RSI turning up = buy
strategy('My strategy');

const len   = input('EMA length', 100, {min: 1});
const trend = ta.ema(close, len);
const rsi   = ta.rsi(close, input('RSI length', 14, {min: 1}));

plot(trend, {title: 'EMA', color: '#d28e05', width: 2});

longWhen(i => close[i] > trend[i] && rsi[i] > 40 && rsi[i-1] <= 40);
exitLong(i => rsi[i] > 70 || close[i] < trend[i]);

risk({sl: 3, tp: 0});
`;

function scriptMeta(src) {
  const m = /\b(indicator|strategy)\s*\(\s*(['"`])(.*?)\2/.exec(src || '');
  return { kind: m ? m[1] : 'indicator', title: m ? m[3] : 'Untitled script' };
}
