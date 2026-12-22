# Open Chart

Browser එකේම වැඩ කරන free crypto chart app එකක්. Account, API key, server, install කිසිවක් ඕන නෑ.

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
| `js/feed.js` | Binance data |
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
- Backtest එකේ futures funding ගාස්තු ඇතුළත් නෑ. අතීත ප්‍රතිඵලවලින් අනාගතය කියන්න බෑ.
