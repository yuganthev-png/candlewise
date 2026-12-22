/* Sinhala UI text. Keys are the English text; anything missing falls back to English. */
'use strict';
const SI = {
  'Loading…': 'දත්ත ලබාගනිමින්…', 'Could not load data': 'දත්ත ලබාගත නොහැකි විය', 'Try again': 'නැවත උත්සාහ කරන්න',
  'Settings': 'සැකසුම්', 'Show / hide': 'පෙන්වන්න / සඟවන්න', 'Open code': 'කේතය බලන්න', 'Remove': 'ඉවත් කරන්න', 'Close': 'වසන්න',
  'Candles': 'Candles', 'Hollow candles': 'Hollow candles', 'Heikin Ashi': 'Heikin Ashi', 'Bars': 'Bars', 'Line': 'රේඛාව', 'Area': 'Area',
  'Indicators': 'Indicators', 'Strategies': 'Strategies', 'Replay': 'Replay', 'Alert': 'ඇඟවීම', 'Image': 'පින්තූරය', '1 chart': 'Chart 1', '2 side by side': 'Chart 2 (පැත්තට)', '2 stacked': 'Chart 2 (උඩ-යට)', '4 charts': 'Chart 4',
  'Watchlist': 'Watchlist', 'Alerts': 'ඇඟවීම්', 'Side panel': 'පැති පුවරුව',
  'Strategy tester': 'Strategy පරීක්ෂාව', 'Optimizer': 'Optimizer', 'Script editor': 'Script ලියන්න',
  'live': 'සජීවී', 'connecting': 'සම්බන්ධ වෙමින්', 'offline': 'සම්බන්ධතාව නැත',
  'Cursor': 'Cursor', 'Trend line': 'Trend line', 'Ray': 'Ray', 'Horizontal line': 'තිරස් රේඛාව', 'Vertical line': 'සිරස් රේඛාව', 'Rectangle': 'කොටුව', 'Fibonacci': 'Fibonacci', 'Measure': 'මැනීම', 'Long / short position': 'Long / short (R:R)', 'Text': 'අකුරු', 'Magnet': 'Magnet (මිලට ඇලෙන)', 'Undo': 'ආපසු ගන්න', 'Delete all drawings': 'ඇඳි සියල්ල මකන්න', 'Drawing colour': 'අඳින පාට',
  'Search coins': 'Coin සොයන්න', 'Search': 'සොයන්න', 'No matches': 'කිසිවක් හමු නොවීය', 'Add to watchlist': 'Watchlist එකට දාන්න',
  'My scripts': 'මගේ scripts', 'New script': 'අලුත් script එකක්', 'Reset': 'මුල් අගයන්', 'Done': 'හරි', 'Delete': 'මකන්න', 'Added': 'එකතු කළා',
  'This indicator has no settings.': 'මේ indicator එකට සැකසුම් නැත.', 'Notify me when this strategy gives a signal': 'Strategy signal එකක් ආවම දැනුම් දෙන්න',
  'Alert at': 'ඇඟවීමක්:', 'Alert price': 'ඇඟවිය යුතු මිල', 'Add alert': 'ඇඟවීම එකතු කරන්න', 'Reached': 'ළඟා විය', 'waiting': 'බලා සිටී', 'done': 'අවසන්', 'Alert set': 'ඇඟවීම සකස් කළා',
  'No alerts yet. Right-click the chart at a price to add one.': 'තවම ඇඟවීම් නැත. Chart එකේ අවශ්‍ය මිල උඩ right-click කරලා එකක් දාන්න.', 'Alerts work while this page is open.': 'ඇඟවීම් වැඩ කරන්නේ මේ page එක open කරලා තියෙනකොට විතරයි.',
  'Draw horizontal line here': 'මෙතන තිරස් රේඛාවක් අඳින්න', 'Replay from here': 'මෙතන ඉඳන් Replay', 'Reset view': 'Chart එක මුල් තත්ත්වයට', 'Delete drawing': 'ඇඳි එක මකන්න', 'Edit text': 'අකුරු වෙනස් කරන්න',
  'Click a bar to start the replay': 'Replay පටන්ගන්න ඕන candle එක click කරන්න', 'Next bar': 'ඊළඟ candle', 'Play': 'Play', 'Pause': 'නවත්වන්න', 'Exit replay': 'Replay එකෙන් ඉවත් වෙන්න',
  'Add a strategy to see how it would have performed.': 'Strategy එකක් දාලා, ඒක පරණ data මත කොහොම වැඩ කළාද කියලා බලන්න.', 'Choose a strategy': 'Strategy එකක් තෝරන්න', 'Write my own': 'මගේම එකක් ලියන්න',
  'Strategy': 'Strategy', 'Capital': 'ආරම්භක මුදල', 'Fee % per side': 'ගාස්තුව % (එක් පැත්තකට)', 'Slippage %': 'Slippage %', 'Position size %': 'යොදන ප්‍රමාණය %', 'Direction': 'දිශාව', 'Long and short': 'Long සහ Short', 'Long only': 'Long විතරයි', 'Short only': 'Short විතරයි', 'History (bars)': 'ඉතිහාසය (bars)',
  'Net profit': 'ශුද්ධ ලාභය', 'Buy and hold': 'ගෙන තබාගත්තා නම්', 'Max drawdown': 'උපරිම පහළ යාම', 'Win rate': 'දිනුම් අනුපාතය', 'Profit factor': 'Profit factor', 'Trades': 'Trades', 'Sharpe': 'Sharpe', 'Time in market': 'වෙළඳපොළේ සිටි කාලය',
  'Entry': 'Entry', 'Exit': 'Exit', 'Side': 'Side', 'Result': 'ප්‍රතිඵලය', 'Reason': 'හේතුව', 'open': 'තවම open', 'signal': 'signal', 'stop': 'stop loss', 'trail': 'trailing stop', 'target': 'take profit', 'liquidated': 'liquidated',
  'Fewer than 30 trades: too few to trust the result.': 'Trades 30කට වඩා අඩුයි. මේ ප්‍රතිඵලය විශ්වාස කරන්න ප්‍රමාණවත් නෑ.',
  'Past results do not predict future results. Signals fill at the next bar open, with fees and slippage included. Funding costs are not included.': 'අතීත ප්‍රතිඵලවලින් අනාගතය කියන්න බෑ. Signal එකක් ආවම ඊළඟ candle එකේ open මිලට fill වෙනවා. ගාස්තු සහ slippage ඇතුළත්. Funding ගාස්තු ඇතුළත් නෑ.',
  'Tests every combination on the first 70% of history, then checks it on the unseen last 30%. Trust only settings that do well in both.': 'සියලු combinations ඉතිහාසයේ මුල් 70% මත test කරලා, අන්තිම 30% මත ආයෙ පරීක්ෂා කරනවා. දෙකේම හොඳට කරන settings විතරක් විශ්වාස කරන්න.',
  'From': 'සිට', 'To': 'දක්වා', 'Step': 'පියවර', 'combinations': 'combinations', 'Run': 'Run', 'Stop': 'නවත්වන්න', 'Sort by': 'පෙළගැස්ම', 'First 70%': 'මුල් 70%', 'Last 30%': 'අන්තිම 30%', 'Too many combinations (limit 2000).': 'Combinations වැඩියි (උපරිම 2000).', 'Click a row to use its settings.': 'ඒ settings භාවිත කරන්න පේළිය click කරන්න.', 'Settings applied': 'Settings යෙදුවා', 'Parameter': 'Parameter',
  'Save and add to chart': 'Save කරලා chart එකට දාන්න', 'Saved': 'Save කළා', 'This is a built-in script. Saving makes your own copy.': 'මේක built-in script එකක්. Save කළාම ඔයාගේම copy එකක් හැදෙනවා.', 'Error': 'දෝෂය', 'line': 'පේළිය',
  'Language': 'භාෂාව', 'Theme': 'තේමාව', 'Dark': 'අඳුරු', 'Light': 'එළිය', 'Rising colour': 'ඉහළ යන පාට', 'Falling colour': 'පහළ යන පාට', 'Log scale': 'Log scale', 'Volume': 'Volume', 'Volume profile': 'Volume profile',
  'Export workspace': 'සියල්ල backup කරන්න', 'Import workspace': 'Backup එකක් ගන්න', 'Export chart data (CSV)': 'Chart data CSV', 'Everything is stored only in this browser.': 'සියල්ල save වෙන්නේ මේ browser එකේ විතරයි.', 'That file is not a valid workspace.': 'ඒ file එක හරි backup එකක් නෙවෙයි.', 'This replaces your current charts, scripts, drawings and alerts.': 'දැන් තියෙන charts, scripts, drawings සහ alerts වෙනුවට මේක වැටෙනවා.', 'Replace': 'Replace කරන්න', 'Cancel': 'අවලංගු කරන්න', 'Could not save: browser storage is full.': 'Save කරන්න බැරි වුණා: browser storage පිරිලා.', 'Delete this script?': 'මේ script එක මකන්නද?', 'More timeframes': 'තවත් timeframes',
};
const HELP = {
  en: `<p><b>Data:</b> <code>open high low close volume time</code>. <code>close[i]</code> is bar i, <code>close[i-1]</code> the bar before.</p>
<p><b>Start with:</b> <code>indicator('Name', {overlay:false})</code> or <code>strategy('Name')</code></p>
<p><b>Setting:</b> <code>input('Length', 14)</code></p>
<p><b>Maths:</b> <code>ta.sma ema wma hma rma vwma(series, n)</code>, <code>ta.rsi(s,n)</code>, <code>ta.macd(s,12,26,9)</code>, <code>ta.bb(s,n,2)</code>, <code>ta.atr(n)</code>, <code>ta.adx(n)</code>, <code>ta.supertrend(n,m)</code>, <code>ta.stoch(c,h,l,n)</code>, <code>ta.vwap()</code>, <code>ta.highest lowest stdev(s,n)</code>, <code>ta.crossover crossunder(a,b)</code></p>
<p><b>Draw:</b> <code>plot(series, {title,color,width,style})</code> with style <code>line step dots histogram</code>; <code>hline(70)</code>, <code>fill(a,b)</code>, <code>mark(i => …, {text,pos})</code></p>
<p><b>Trade:</b> <code>longWhen shortWhen exitLong exitShort(i => …)</code>, <code>risk({sl:3, tp:6, trail:0})</code></p>
<p>The language is JavaScript, not Pine Script. Never read future bars such as <code>close[i+1]</code>: the test would look better than reality.</p>`,
  si: `<p><b>Data:</b> <code>open high low close volume time</code>. <code>close[i]</code> කියන්නේ i වෙනි candle එක, <code>close[i-1]</code> කලින් එක.</p>
<p><b>පටන්ගන්න:</b> <code>indicator('Name', {overlay:false})</code> හෝ <code>strategy('Name')</code></p>
<p><b>Setting එකක්:</b> <code>input('Length', 14)</code></p>
<p><b>ගණනය:</b> <code>ta.sma ema wma hma rma vwma(series, n)</code>, <code>ta.rsi(s,n)</code>, <code>ta.macd(s,12,26,9)</code>, <code>ta.bb(s,n,2)</code>, <code>ta.atr(n)</code>, <code>ta.adx(n)</code>, <code>ta.supertrend(n,m)</code>, <code>ta.stoch(c,h,l,n)</code>, <code>ta.vwap()</code>, <code>ta.highest lowest stdev(s,n)</code>, <code>ta.crossover crossunder(a,b)</code></p>
<p><b>අඳින්න:</b> <code>plot(series, {title,color,width,style})</code>, style: <code>line step dots histogram</code>; <code>hline(70)</code>, <code>fill(a,b)</code>, <code>mark(i => …, {text,pos})</code></p>
<p><b>Trade:</b> <code>longWhen shortWhen exitLong exitShort(i => …)</code>, <code>risk({sl:3, tp:6, trail:0})</code></p>
<p>භාෂාව JavaScript, Pine Script නෙවෙයි. <code>close[i+1]</code> වගේ අනාගත candles කියවන්න එපා: එතකොට test එක ඇත්තට වඩා හොඳට පේනවා.</p>`,
};
