# Candlewise

Browser එකේම වැඩ කරන free crypto chart app එකක්. Account, API key, server, install කිසිවක් ඕන නෑ.

## තියෙන දේවල්

- Spot සහ Futures (perpetual) charts, funding rate සහ mark price
- Chart වර්ග 9ක්: candles, hollow, Heikin Ashi, bars, line, area, Renko, range bars, line break
- Indicators 55+ සහ strategies 6ක්, backtest සහ optimizer
- Scripts වල වෙනත් timeframe එකක data: `security('1d')`
- Paper trading: බොරු USDT 10,000කින් live මිලට buy/sell, stop loss / take profit
- Live order book සහ recent trades
- Screener: coins 200ක් දක්වා ඕන indicator එකකින් scan කරලා filter කරන්න
- Coins 4ක් දක්වා එක chart එකේ සසඳන්න
- Drawing tools 15ක්, drawing එකින් එක පාට / පළල / lock / hide
- Chart layouts සහ indicator templates save කරන්න

## භාවිත කරන හැටි

`index.html` double-click කරන්න. Internet තියෙන්න ඕන (මිල ගණන් Binance public API එකෙන් එනවා).

## හැමෝටම දෙන හැටි

මේක static site එකක්. `index.html`, `style.css` සහ `js` folder එක GitHub Pages, Cloudflare Pages හෝ Netlify වගේ free host එකකට දැම්මම ඇති. Server එකක් හෝ database එකක් ඕන නෑ.

## Files

| File | වැඩේ |
|---|---|
| `js/engine.js` | Script engine, ගණනය කිරීම් (`ta.*`), backtest |
| `js/scripts.js` | Built-in indicators සහ strategies |
| `js/chart.js` | Chart එක, drawings, replay |
| `js/feed.js` | Binance spot සහ futures data |
| `js/trade.js` | Paper trading සහ order book |
| `js/screener.js` | Screener |
| `js/app.js` | Toolbar, dialogs, alerts, tester, optimizer |
| `js/lang.js` | සිංහල පරිවර්තන |

## Script උදාහරණයක්

```js
strategy('EMA + RSI');
const e = ta.ema(close, input('EMA', 100));
const r = ta.rsi(close, input('RSI', 14));
plot(e, {title: 'EMA', color: '#d28e05'});
longWhen(i => close[i] > e[i] && r[i] < 40);
exitLong(i => r[i] > 70);
risk({sl: 3, tp: 6});
```

## Shortcuts

අකුරක් type කරන්න: coin සොයන්න · `Del`: drawing මකන්න · `Ctrl+Z`: undo · `+` / `-`: zoom · `Ctrl+Enter`: script save

## Limits

- ඇඟවීම් වැඩ කරන්නේ page එක open කරලා තියෙනකොට විතරයි.
- Settings, scripts සහ drawings save වෙන්නේ ඒ browser එකේ විතරයි. සැකසුම් එකෙන් backup කරගන්න පුළුවන්.
- Script භාෂාව JavaScript. TradingView Pine Script කෙළින්ම වැඩ කරන්නේ නෑ.
- Paper trading පුහුණුවට විතරයි. ඇත්ත exchange එකකට orders යන්නේ නෑ.
- Backtest එකේ futures funding ගාස්තු ඇතුළත් නෑ. අතීත ප්‍රතිඵලවලින් අනාගතය කියන්න බෑ.
