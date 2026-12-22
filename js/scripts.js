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
