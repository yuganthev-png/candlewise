<p align="center"><img src="icon.svg" width="88" alt="Candlewise logo"></p>

<h1 align="center">Candlewise</h1>

<p align="center"><b>Free crypto charts in your browser.</b> Indicators, strategy backtesting, a screener, paper trading and bar replay.<br>No account, no paywall, no install.</p>

<p align="center"><a href="https://yuganthev-png.github.io/candlewise/"><b>Open Candlewise →</b></a></p>

![Candlewise chart with indicators, drawings and the paper trading panel](screenshot.png)

## Features

- **Live charts from Binance, Bybit and OKX**, spot and USDT perpetual futures, with funding rate and mark price. 14 timeframes from 1 minute to 1 month.
- **9 chart types:** candles, hollow candles, Heikin Ashi, bars, line, area, Renko, range bars and line break.
- **55+ indicators** with no limit on how many you add: RSI, MACD, Bollinger Bands, Supertrend, Ichimoku, VWAP, pivot points, ZigZag, auto support/resistance, squeeze, and more.
- **Strategies and backtesting:** profit, drawdown, win rate, profit factor and Sharpe, with fees and slippage. Every trade is marked on the chart.
- **Optimizer** that tests settings on the first 70% of history and checks them on the unseen last 30%.
- **Write your own** indicators and strategies in JavaScript, with access to higher timeframes (`security('1d')`).
- **Auto analysis (free):** one tap reads trend, momentum, volatility, volume, support and resistance, candle patterns, RSI divergences and two higher timeframes, and gives an overall score. with any indicator, then filter (`RSI < 30`) and sort.
- **Paper trading:** practise with 10,000 pretend USDT at live prices. Market, limit and stop orders, stop loss and take profit, leverage.
- **Live order book** and recent trades.
- **15 drawing tools:** trend lines, channels, pitchfork, Fibonacci retracement and extension, long/short position, brush and more. Each one can be recoloured, locked or hidden.
- **Compare** up to 4 coins on one chart, **multi-chart layouts** (up to 4), saved layouts and indicator templates.
- **Bar replay**, price alerts, volume profile, log scale, dark and light themes.
- **Installs like an app** on phones and desktops. English and Sinhala (සිංහල).

## How it works

Candlewise is a static web page. Your browser downloads market data straight from the public APIs of Binance, Bybit and OKX, so there is no server, no sign-up and nothing to pay for. Only the optional Pro AI analysis uses a small server (`worker/worker.js`, see [PRO-SETUP.md](PRO-SETUP.md)). Your charts, scripts, drawings and paper trades are saved in your own browser; use **Settings → Export workspace** to back them up.

## Script example

```js
strategy('EMA + RSI');
const e = ta.ema(close, input('EMA', 100));
const r = ta.rsi(close, input('RSI', 14));
plot(e, {title: 'EMA', color: '#d28e05'});
longWhen(i => close[i] > e[i] && r[i] < 40);
exitLong(i => r[i] > 70);
risk({sl: 3, tp: 6});
```

The script editor in the app has the full reference.

## Run it yourself

Download this repository and open `index.html`, or host the folder on any static host (GitHub Pages, Cloudflare Pages, Netlify). There is nothing to build.

| File | What it does |
|---|---|
| `js/engine.js` | Script engine (runs in a Web Worker), indicator maths, backtester, optimizer |
| `js/scripts.js` | Built-in indicators and strategies |
| `js/chart.js` | Canvas chart, chart types, drawings, compare, replay |
| `js/feed.js` | Binance spot and futures data |
| `js/trade.js` | Paper trading and order book |
| `js/screener.js` | Screener |
| `js/app.js` | Toolbar, panels, dialogs, alerts, tester, optimizer |
| `js/lang.js` | Sinhala translations |

## Limits

- Crypto only, from Binance. Binance is not available in some countries (for example the US), and there the data may not load.
- Alerts and paper orders work while the page is open.
- Scripts are JavaScript; TradingView Pine Script does not run as is.
- Backtests do not include futures funding costs. Past results do not predict future results.

## සිංහලෙන්

Candlewise කියන්නේ browser එකේම වැඩ කරන නොමිලේ crypto chart app එකක්. Account, API key, ගෙවීම් කිසිවක් ඕන නෑ. **⚙ Settings** එකෙන් භාෂාව සිංහල කරන්න පුළුවන්. Phone එකේ browser menu එකෙන් "Install app" / "Add to Home screen" තෝරලා app එකක් වගේ දාගන්නත් පුළුවන්.

## Disclaimer

Candlewise is for education and analysis. It is not financial advice. Paper trading uses pretend money and sends no orders to any exchange. Candlewise is not affiliated with TradingView or Binance.

## License

[MIT](LICENSE)
